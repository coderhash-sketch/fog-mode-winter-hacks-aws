import { describe, expect, it } from 'vitest';
import {
  findOptimalPlatformPath,
  getStationConfig,
  propagateDisruption,
  validateJourney,
} from '@fog-mode/core';
import {
  AuthorizedThirdPartyProvider,
  HistoricalDataProvider,
  OfficialRailwayProvider,
  SyntheticSimulationProvider,
} from '@fog-mode/adapters';
import { FogModeApp } from '../services/journey-api/src/app';

describe('Part 18 — Full S1–S15 Scenario & Core Upgrade Verification', () => {
  const base = Date.parse('2026-12-19T18:00:00.000Z');
  const at = (min: number) => new Date(base + min * 60_000).toISOString();

  it('Primary Success Scenario: Delhi → Prayagraj → Kanpur (90m window) validates cleanly', async () => {
    const payload = {
      label: 'Delhi → Prayagraj → Kanpur',
      corridor: 'delhi-ncr' as const,
      interchange: 'PRYJ',
      legs: [
        { from: 'NDLS', to: 'PRYJ', depart: at(0), arrive: at(60), serviceRef: '22436', serviceDate: '2026-12-19', platform: 'P4', headwayMin: 20, isLastService: false },
        { from: 'PRYJ', to: 'CNB', depart: at(150), arrive: at(195), serviceRef: '12418', serviceDate: '2026-12-19', platform: 'P10', headwayMin: 60, isLastService: false },
      ] as [any, any],
      profile: { stepFree: false, luggage: 'light' as const, pace: 'normal' as const, unfamiliarStation: false, withChildren: false },
      notify: { channels: ['in_app' as const], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    };
    const v = validateJourney(payload);
    expect(v.valid).toBe(true);
    expect(v.scheduledTransferMin).toBe(90);

    const app = new FogModeApp(false);
    const created = await app.handle({ method: 'POST', path: '/journeys', query: {}, headers: { 'x-demo-user': 'meera' }, body: payload });
    expect(created.status).toBe(201);
    expect((created.body as any).status).toBe('Safe');
  });

  it('Journey Validation rejects mismatched interchange & negative transfer window', () => {
    const bad = validateJourney({
      corridor: 'delhi-ncr',
      interchange: 'PRYJ',
      legs: [
        { from: 'NDLS', to: 'CNB', depart: at(0), arrive: at(60), serviceRef: '22436', headwayMin: 20, isLastService: false },
        { from: 'PRYJ', to: 'HWH', depart: at(40), arrive: at(90), serviceRef: '12418', headwayMin: 60, isLastService: false },
      ],
      profile: { stepFree: false, luggage: 'light', pace: 'normal', unfamiliarStation: false, withChildren: false },
      notify: { channels: ['in_app'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    });
    expect(bad.valid).toBe(false);
    expect(bad.issues.some((i) => i.code === 'LEG1_INTERCHANGE_MISMATCH')).toBe(true);
    expect(bad.issues.some((i) => i.code === 'NEGATIVE_TRANSFER_WINDOW')).toBe(true);
  });

  it('Dijkstra platform pathfinding computes shortest path & surfaces unverified lift status', () => {
    const station = getStationConfig('PRYJ');
    const normal = findOptimalPlatformPath({
      station,
      fromPlatform: 'P4',
      toPlatform: 'P10',
      profile: { stepFree: false, luggage: 'light', pace: 'normal', unfamiliarStation: false, withChildren: false },
    });
    expect(normal.algorithm).toBe('dijkstra');
    expect(normal.pathNodes[0]).toBe('P4');
    expect(normal.pathNodes[normal.pathNodes.length - 1]).toBe('P10');
    expect(normal.minimumSafeTransferSec).toBeGreaterThan(normal.expectedTransferSec);
    expect(normal.liftStatusLabel).toBe('Availability unverified');

    const liftOut = findOptimalPlatformPath({
      station,
      fromPlatform: 'P4',
      toPlatform: 'P10',
      profile: { stepFree: true, luggage: 'heavy', pace: 'assisted', unfamiliarStation: true, withChildren: false },
      liftStatus: 'out_of_order',
    });
    expect(liftOut.expectedTransferSec).toBeGreaterThan(normal.expectedTransferSec);
    expect(liftOut.liftStatusLabel).toBe('Lift out of order');
  });

  it('Modular RailwayDataProvider adapters report honest connection status', async () => {
    const official = new OfficialRailwayProvider(false);
    const thirdParty = new AuthorizedThirdPartyProvider();
    const historical = new HistoricalDataProvider([]);
    const synthetic = new SyntheticSimulationProvider();

    expect(official.healthCheck().connected).toBe(false);
    expect(thirdParty.healthCheck().connected).toBe(false);
    expect(historical.healthCheck().connected).toBe(false);
    expect(synthetic.healthCheck().connected).toBe(true);
    expect(synthetic.verificationStatus).toBe('simulated');

    const recs = await synthetic.fetchUpdates(['22436']);
    expect(recs[0]?.verificationStatus).toBe('simulated');
    expect(recs[0]?.sourceTs).toBeDefined();
    expect(recs[0]?.ingestedAt).toBeDefined();
  });

  it('S1–S14 scenario matrix executes end-to-end with audit entries', async () => {
    const app = new FogModeApp(false);
    const ids = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13', 's14', 'delhi-fog'];
    for (const id of ids) {
      const res = await app.handle({ method: 'POST', path: `/sim/scenarios/${id}/run`, query: {}, headers: { 'x-demo-user': 'tester' } });
      expect(res.status).toBe(201);
      const body = res.body as any;
      expect(body.audit.length).toBeGreaterThan(0);
      expect(body.journey.pSurvive).toBeGreaterThanOrEqual(0);
      expect(body.journey.pSurvive).toBeLessThanOrEqual(1);
    }
  });

  it('S15: Multiple disruptions propagate through several journey legs', () => {
    const res = propagateDisruption(
      [
        { legId: 'L1', serviceId: '22436', from: 'NDLS', to: 'PRYJ', scheduledBufferSec: 540, transferMedianSec: 360, delayMeanSec: 420, delaySigmaSec: 180, nextHeadwaySec: 3600 },
        { legId: 'L2', serviceId: '12418', from: 'PRYJ', to: 'CNB', scheduledBufferSec: 600, transferMedianSec: 320, delayMeanSec: 280, delaySigmaSec: 160, nextHeadwaySec: 3600 },
        { legId: 'L3', serviceId: '12004', from: 'CNB', to: 'LKO', scheduledBufferSec: 480, transferMedianSec: 240, delayMeanSec: 180, delaySigmaSec: 140, nextHeadwaySec: 1800 },
      ],
      0.72,
      1000,
      's15-test'
    );
    expect(res.legResults.length).toBe(3);
    expect(res.jointReliabilityScore).toBeLessThan(0.5);
  });

  it('Malformed poison events route cleanly to DLQ without crashing pipeline', async () => {
    const app = new FogModeApp(false);
    const res = await app.handle({ method: 'POST', path: '/sim/inject-event', query: {}, headers: {}, body: { rawEvent: { bad: true } } });
    expect(res.status).toBe(200);
    expect((res.body as any).reason).toBe('malformed_dlq');
    const tel = await app.handle({ method: 'GET', path: '/telemetry', query: {}, headers: {} });
    expect((tel.body as any).dlq.length).toBe(1);
  });
});
