import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  bayesianUpdateTransferPrior,
  computeDelaySigma,
  decideAlert,
  estimateTransferDistribution,
  evaluateConnection,
  getStationConfig,
  planRecovery,
  propagateDisruption,
  reconcileSources,
  transitionJourneyStatus,
} from './index';

const BASE_NOW = '2026-12-19T18:10:00.000Z';
const makeJourney = (slackMin = 10, stepFree = false, headwayMin = 60, isLastService = false) => {
  const baseMs = Date.parse('2026-12-19T18:00:00.000Z');
  const arr1 = new Date(baseMs + 30 * 60_000).toISOString();
  const dep2 = new Date(baseMs + (30 + slackMin) * 60_000).toISOString();
  const arr2 = new Date(baseMs + (56 + slackMin) * 60_000).toISOString();
  return {
    journeyId: 'test-j1',
    corridor: 'uk-thames' as const,
    interchange: 'RDG',
    legs: [
      { from: 'PAD', to: 'RDG', depart: new Date(baseMs).toISOString(), arrive: arr1, serviceRef: 'GW101', serviceDate: '2026-12-19', platform: 'P7', headwayMin: 15, isLastService: false },
      { from: 'RDG', to: 'OXF', depart: dep2, arrive: arr2, serviceRef: 'GW201', serviceDate: '2026-12-19', platform: 'P12', headwayMin, isLastService },
    ] as [any, any],
    profile: { stepFree, luggage: 'light' as const, pace: stepFree ? ('assisted' as const) : ('normal' as const), unfamiliarStation: false, withChildren: false },
    notify: { channels: ['in_app' as const], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    status: 'Monitoring' as const,
    liftOutageOverride: false,
    boardedDifferentTrain: false,
  };
};

describe('@fog-mode/core — Probabilistic Survival Engine', () => {
  const station = getStationConfig('RDG');

  it('produces Safe verdict when on time with generous slack', () => {
    const res = evaluateConnection({
      journey: makeJourney(15),
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
      station,
      nowIso: BASE_NOW,
    });
    expect(res.pSurvive).toBeGreaterThan(0.9);
    expect(res.verdict).toBe('Safe');
    expect(res.confidence).toBe('High');
  });

  it('returns P(survive) = 0 and WillMiss on Leg 2 cancellation (S7)', () => {
    const res = evaluateConnection({
      journey: makeJourney(12),
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'cancelled', platform: 'P12', version: 2 },
      station,
      nowIso: BASE_NOW,
    });
    expect(res.pSurvive).toBe(0);
    expect(res.verdict).toBe('WillMiss');
  });

  it('raises survival probability when operator hold is applied (S6)', () => {
    const journey = makeJourney(8);
    const noHold = evaluateConnection({
      journey,
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 360, sourceTs: BASE_NOW, status: 'delayed', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
      station,
      nowIso: BASE_NOW,
      seedOverride: 'hold-test',
    });
    const withHold = evaluateConnection({
      journey,
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 360, sourceTs: BASE_NOW, status: 'delayed', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'held', platform: 'P12', version: 2, holdProbability: 0.9, holdDurationSec: 240 },
      station,
      nowIso: BASE_NOW,
      seedOverride: 'hold-test',
    });
    expect(withHold.pSurvive).toBeGreaterThan(noHold.pSurvive);
    expect(withHold.holdBoostProb).toBeGreaterThan(0);
  });

  it('widens uncertainty and lowers confidence on stale data (S4)', () => {
    const staleTs = new Date(Date.parse(BASE_NOW) - 12 * 60_000).toISOString();
    const freshSigma = computeDelaySigma(1200, 30);
    const staleSigma = computeDelaySigma(1200, 720);
    expect(staleSigma).toBeGreaterThan(freshSigma);

    const res = evaluateConnection({
      journey: makeJourney(10),
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 120, sourceTs: staleTs, status: 'delayed', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
      station,
      nowIso: BASE_NOW,
    });
    expect(res.isStale).toBe(true);
    expect(res.confidence).toBe('Low');
  });

  it('refuses to declare Safe during a feed outage (S10)', () => {
    const res = evaluateConnection({
      journey: makeJourney(15),
      station,
      nowIso: BASE_NOW,
      feedOutage: true,
    });
    expect(res.confidence).toBe('Unknown');
    expect(res.verdict).toBe('Unknown');
  });

  it('is 100% deterministic for the same seed', () => {
    const args = {
      journey: makeJourney(9),
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 210, sourceTs: BASE_NOW, status: 'delayed' as const, platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time' as const, platform: 'P12', version: 1 },
      station,
      nowIso: BASE_NOW,
      seedOverride: 'deterministic-42',
    };
    const r1 = evaluateConnection(args);
    const r2 = evaluateConnection(args);
    expect(r1.pSurvive).toBe(r2.pSurvive);
    expect(r1.ci).toEqual(r2.ci);
  });

  it('increases transfer time sharply for step-free lift outage (S11)', () => {
    const normal = estimateTransferDistribution({
      station,
      fromPlatform: 'P7',
      toPlatform: 'P15',
      profile: { stepFree: true, luggage: 'heavy', pace: 'assisted', unfamiliarStation: false, withChildren: false },
      liftOutageOverride: false,
    });
    const outage = estimateTransferDistribution({
      station,
      fromPlatform: 'P7',
      toPlatform: 'P15',
      profile: { stepFree: true, luggage: 'heavy', pace: 'assisted', unfamiliarStation: false, withChildren: false },
      liftOutageOverride: true,
    });
    expect(outage.breakdown.medianSec).toBeGreaterThan(normal.breakdown.medianSec);
    expect(outage.breakdown.liftOutageActive).toBe(true);
  });

  it('detects multi-source contradiction and inflates variance (Blueprint 8.6)', () => {
    const rec = reconcileSources([
      { source: 'operator', delaySec: 180, ageSec: 30, quality: 0.9 },
      { source: 'crowd', delaySec: 840, ageSec: 30, quality: 0.75 },
    ]);
    expect(rec?.contradictionDetected).toBe(true);
    expect(rec?.zScore).toBeGreaterThan(2.2);
  });

  it('enforces Bayesian transfer-time prior update', () => {
    const post = bayesianUpdateTransferPrior(Math.log(300), 0.25, 480);
    expect(Math.exp(post.muLog)).toBeGreaterThan(300);
    expect(post.sigmaLog).toBeLessThan(0.25);
  });

  it('silences alerts when passenger boarded a different train (S14)', () => {
    const j = { ...makeJourney(6), boardedDifferentTrain: true };
    const ev = evaluateConnection({
      journey: j,
      leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: 600, sourceTs: BASE_NOW, status: 'delayed', platform: 'P7', version: 1 },
      leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
      station,
      nowIso: BASE_NOW,
    });
    const rec = planRecovery({ journey: j, evaluation: ev, station, nowIso: BASE_NOW });
    const dec = decideAlert({
      journey: j,
      evaluation: ev,
      alternatives: rec.options,
      history: { hysteresisState: 'safe', recentAlertsCount: 0 },
      nowIso: BASE_NOW,
    });
    expect(dec.action).toBe('SUPPRESS');
  });

  it('applies hysteresis against AtRisk/Tight flapping', () => {
    expect(transitionJourneyStatus({ current: 'AtRisk', proposed: 'Tight', pSurvive: 0.62 })).toBe('AtRisk');
    expect(transitionJourneyStatus({ current: 'AtRisk', proposed: 'Tight', pSurvive: 0.72 })).toBe('Tight');
  });

  it('computes joint reliability under fog differently from naive marginal product', () => {
    const prop = propagateDisruption([
      { legId: 'L1', serviceId: 'A', from: 'PAD', to: 'RDG', scheduledBufferSec: 540, transferMedianSec: 300, delayMeanSec: 200, delaySigmaSec: 150, nextHeadwaySec: 1800 },
      { legId: 'L2', serviceId: 'B', from: 'RDG', to: 'OXF', scheduledBufferSec: 540, transferMedianSec: 260, delayMeanSec: 160, delaySigmaSec: 150, nextHeadwaySec: 1800 },
    ], 0.75, 1200, 'prop-1');
    expect(prop.jointReliabilityScore).toBeGreaterThanOrEqual(0);
    expect(prop.jointReliabilityScore).toBeLessThanOrEqual(1);
    expect(Math.abs(prop.jointReliabilityScore - prop.naiveMarginalProduct)).toBeGreaterThan(0.001);
  });

  // Property-based tests (Blueprint Section 11 & P1)
  it('property: P(survive) always in [0, 1] and monotonically non-increasing in Leg 1 delay', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 600 }),
        fc.integer({ min: 0, max: 900 }),
        fc.integer({ min: 5, max: 20 }),
        (baseDelay, extraDelay, slackMin) => {
          const j = makeJourney(slackMin);
          const r1 = evaluateConnection({
            journey: j,
            leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: baseDelay, sourceTs: BASE_NOW, status: 'delayed', platform: 'P7', version: 1 },
            leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
            station,
            nowIso: BASE_NOW,
            samplesOverride: 300,
            seedOverride: 'prop-monotonic',
          });
          const r2 = evaluateConnection({
            journey: j,
            leg1State: { serviceId: 'GW101', serviceDate: '2026-12-19', delayEstimateSec: baseDelay + extraDelay, sourceTs: BASE_NOW, status: 'delayed', platform: 'P7', version: 2 },
            leg2State: { serviceId: 'GW201', serviceDate: '2026-12-19', delayEstimateSec: 0, sourceTs: BASE_NOW, status: 'on_time', platform: 'P12', version: 1 },
            station,
            nowIso: BASE_NOW,
            samplesOverride: 300,
            seedOverride: 'prop-monotonic',
          });
          expect(r1.pSurvive).toBeGreaterThanOrEqual(0);
          expect(r1.pSurvive).toBeLessThanOrEqual(1);
          expect(r2.pSurvive).toBeGreaterThanOrEqual(0);
          expect(r2.pSurvive).toBeLessThanOrEqual(1);
          // Allow tiny MC noise tolerance of 0.04 when using common random numbers
          expect(r2.pSurvive).toBeLessThanOrEqual(r1.pSurvive + 0.04);
        }
      ),
      { numRuns: 25 }
    );
  });
});
