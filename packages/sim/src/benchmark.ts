import type { BenchmarkReport, PolicyBenchmarkMetrics } from '@fog-mode/api-types';
import {
  createSeededRng,
  decideAlert,
  DEFAULT_PARAMETERS,
  evaluateConnection,
  getStationConfig,
  planRecovery,
  type FogModeParameters,
  type PolicyHistory,
  type TrainStateInput,
} from '@fog-mode/core';

interface SyntheticEpisode {
  id: string;
  journey: Parameters<typeof evaluateConnection>[0]['journey'] & {
    corridor: 'uk-thames';
    notify: { channels: ('in_app' | 'email' | 'push' | 'sms')[]; quietHours: { enabled: boolean; startHour: number; endHour: number } };
  };
  nowIso: string;
  observations: Array<{
    offsetSec: number;
    leg1: TrainStateInput;
    leg2: TrainStateInput;
    dataAgeSec: number;
  }>;
  groundTruthConnected: boolean;
  comfortableMargin: boolean;
  optimalRecoveryFound: boolean;
  fogActive: boolean;
}

function generateEpisodes(numRuns: number, seed: string, fogFraction = 0.25): SyntheticEpisode[] {
  const rng = createSeededRng(seed);
  const episodes: SyntheticEpisode[] = [];
  const baseMs = Date.parse('2026-12-19T18:00:00.000Z');
  const station = getStationConfig('RDG');

  for (let i = 0; i < numRuns; i++) {
    const fogActive = rng.bernoulli(fogFraction);
    const rho = fogActive ? 0.68 : 0.08;
    const slackMin = 6 + Math.floor(rng.next() * 11); // 6..16 min
    const headwayMin = rng.bernoulli(0.35) ? 60 : rng.bernoulli(0.5) ? 30 : 12;
    const isLastService = headwayMin >= 60 && rng.bernoulli(0.3);
    const stepFree = rng.bernoulli(0.18);
    const liftOutage = stepFree && rng.bernoulli(0.25);

    const leg1ArrMs = baseMs + 30 * 60_000;
    const leg2DepMs = leg1ArrMs + slackMin * 60_000;
    const leg2ArrMs = leg2DepMs + 26 * 60_000;

    // Generative ground truth delays (correlated during fog!)
    const zShared = rng.normal();
    const trueBaseDelay1 = (fogActive ? 420 : 140) + rng.next() * 420;
    const trueBaseDelay2 = (fogActive ? 210 : 40) + rng.next() * 160;
    const trueDelay1 = Math.max(-60, trueBaseDelay1 + rho * zShared * 160 + rng.skewedError(140, 0.35));
    const trueDelay2 = Math.max(-30, trueBaseDelay2 + rho * zShared * 110 + rng.skewedError(90, 0.25));
    const trueTransfer = stepFree
      ? (liftOutage ? 720 : 460) * (0.85 + rng.next() * 0.3)
      : (260 + rng.next() * 160);
    const leg2Cancelled = rng.bernoulli(fogActive ? 0.06 : 0.02);

    const actualMargin = leg2DepMs / 1000 + trueDelay2 - (leg1ArrMs / 1000 + trueDelay1) - trueTransfer - 45;
    const groundTruthConnected = !leg2Cancelled && actualMargin >= 0;
    const comfortableMargin = !leg2Cancelled && actualMargin >= 180;

    const journey = {
      journeyId: `bench-${i}`,
      corridor: 'uk-thames' as const,
      interchange: 'RDG',
      legs: [
        {
          from: 'PAD',
          to: 'RDG',
          depart: new Date(baseMs).toISOString(),
          arrive: new Date(leg1ArrMs).toISOString(),
          serviceRef: `GW1${i % 90}`,
          serviceDate: '2026-12-19',
          platform: 'P7',
          headwayMin: 15,
          isLastService: false,
        },
        {
          from: 'RDG',
          to: 'OXF',
          depart: new Date(leg2DepMs).toISOString(),
          arrive: new Date(leg2ArrMs).toISOString(),
          serviceRef: `GW2${i % 90}`,
          serviceDate: '2026-12-19',
          platform: rng.bernoulli(0.5) ? 'P12' : 'P15',
          headwayMin,
          isLastService,
        },
      ] as [any, any],
      profile: {
        stepFree,
        luggage: rng.bernoulli(0.3) ? ('heavy' as const) : ('light' as const),
        pace: stepFree ? ('assisted' as const) : ('normal' as const),
        unfamiliarStation: false,
        withChildren: false,
      },
      notify: {
        channels: ['in_app' as const],
        quietHours: { enabled: false, startHour: 23, endHour: 6 },
      },
      status: 'Monitoring' as const,
      liftOutageOverride: liftOutage,
      boardedDifferentTrain: false,
    };

    // Build 4 noisy progressive observations approaching Reading
    const observations = [300, 600, 900, 1200].map((offsetSec, step) => {
      const obsNowMs = baseMs + offsetSec * 1000;
      const stale = step === 2 && rng.bernoulli(0.28);
      const dataAgeSec = stale ? 480 + rng.next() * 360 : 20 + rng.next() * 60;
      const noiseScale = Math.max(0.3, 1 - step * 0.22);
      const obsDelay1 = Math.max(0, trueDelay1 + rng.normal() * 145 * noiseScale);
      const obsDelay2 = Math.max(0, trueDelay2 + rng.normal() * 85 * noiseScale);
      const srcTs = new Date(obsNowMs - dataAgeSec * 1000).toISOString();

      return {
        offsetSec,
        dataAgeSec,
        leg1: {
          serviceId: journey.legs[0].serviceRef,
          serviceDate: '2026-12-19',
          delayEstimateSec: Math.round(obsDelay1),
          sourceTs: srcTs,
          status: obsDelay1 > 60 ? ('delayed' as const) : ('on_time' as const),
          platform: 'P7',
          version: step + 1,
          weatherCorrelation: rho,
        },
        leg2: {
          serviceId: journey.legs[1].serviceRef,
          serviceDate: '2026-12-19',
          delayEstimateSec: Math.round(obsDelay2),
          sourceTs: srcTs,
          status: leg2Cancelled && step >= 2 ? ('cancelled' as const) : obsDelay2 > 60 ? ('delayed' as const) : ('on_time' as const),
          platform: journey.legs[1].platform,
          version: step + 1,
          weatherCorrelation: rho,
        },
      };
    });

    // Quick oracle check for recovery optimality
    const dummyEval = evaluateConnection({
      journey,
      leg1State: observations[observations.length - 1]!.leg1,
      leg2State: observations[observations.length - 1]!.leg2,
      station,
      nowIso: new Date(baseMs + 1200 * 1000).toISOString(),
      samplesOverride: 250,
      seedOverride: `${seed}-opt-${i}`,
    });
    const rec = planRecovery({
      journey,
      evaluation: dummyEval,
      station,
      leg1DelaySec: trueDelay1,
      leg2Cancelled,
      weatherCorrelation: rho,
      nowIso: new Date(baseMs + 1200 * 1000).toISOString(),
    });
    const optimalRecoveryFound = rec.options.length > 0 && rec.options[0]!.type !== 'no_viable_service';

    episodes.push({
      id: journey.journeyId,
      journey,
      nowIso: new Date(baseMs).toISOString(),
      observations,
      groundTruthConnected,
      comfortableMargin,
      optimalRecoveryFound,
      fogActive,
    });
  }
  return episodes;
}

/** ROC-AUC via Mann-Whitney U statistic. */
function computeAuc(preds: number[], labels: number[]): number {
  const pos: number[] = [];
  const neg: number[] = [];
  for (let i = 0; i < preds.length; i++) {
    if (labels[i] === 1) pos.push(preds[i]!);
    else neg.push(preds[i]!);
  }
  if (pos.length === 0 || neg.length === 0) return 0.5;
  let concordant = 0;
  for (const p of pos) {
    for (const n of neg) {
      if (p > n) concordant += 1;
      else if (p === n) concordant += 0.5;
    }
  }
  return concordant / (pos.length * neg.length);
}

function computeCalibration(preds: number[], labels: number[], numBins = 10) {
  const bins = Array.from({ length: numBins }, (_, i) => ({
    binCenter: (i + 0.5) / numBins,
    sumPred: 0,
    sumLabel: 0,
    count: 0,
  }));

  let brier = 0;
  let logLoss = 0;

  for (let i = 0; i < preds.length; i++) {
    const p = Math.max(1e-4, Math.min(1 - 1e-4, preds[i]!));
    const y = labels[i]!;
    brier += (p - y) * (p - y);
    logLoss += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
    const idx = Math.min(numBins - 1, Math.floor(p * numBins));
    bins[idx]!.sumPred += p;
    bins[idx]!.sumLabel += y;
    bins[idx]!.count++;
  }

  let ece = 0;
  const reliabilityBins = bins.map((b) => {
    if (b.count === 0) {
      return { binCenter: Number(b.binCenter.toFixed(2)), predictedMean: Number(b.binCenter.toFixed(2)), observedFreq: 0, count: 0 };
    }
    const predMean = b.sumPred / b.count;
    const obsFreq = b.sumLabel / b.count;
    ece += (b.count / preds.length) * Math.abs(predMean - obsFreq);
    return {
      binCenter: Number(b.binCenter.toFixed(2)),
      predictedMean: Number(predMean.toFixed(3)),
      observedFreq: Number(obsFreq.toFixed(3)),
      count: b.count,
    };
  });

  return {
    brierScore: Number((brier / preds.length).toFixed(4)),
    logLoss: Number((logLoss / preds.length).toFixed(4)),
    ece: Number(ece.toFixed(4)),
    auc: Number(computeAuc(preds, labels).toFixed(4)),
    reliabilityBins,
  };
}

function p95(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0;
}

function evaluatePolicy(
  episodes: SyntheticEpisode[],
  policyName: 'Fog Mode (Probabilistic + Cost)' | 'B0: 5-min Delay Threshold' | 'B1: Deterministic Slack (5-min transfer)' | 'B2: Oracle (Upper Bound)' | 'B3: Alert on Every Change',
  params: FogModeParameters = DEFAULT_PARAMETERS
): PolicyBenchmarkMetrics {
  const station = getStationConfig('RDG');
  const preds: number[] = [];
  const labels: number[] = [];
  const alertCounts: number[] = [];
  let missedWithoutWarning = 0;
  let totalMisses = 0;
  let falseAlerts = 0;
  let totalComfortable = 0;
  let flaps = 0;
  const leadTimesMin: number[] = [];
  let optimalRecoveries = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const missScores: number[] = [];
  const missLabels: number[] = [];

  for (const ep of episodes) {
    const baseMs = Date.parse(ep.nowIso);
    let alertsSent = 0;
    let lastState = false;
    let epFlaps = 0;
    let firstAlertLeadMin = 0;
    let lastPSurvive = 0.5;

    const history: PolicyHistory = {
      hysteresisState: 'safe',
      recentAlertsCount: 0,
    };

    for (const obs of ep.observations) {
      const obsNowIso = new Date(baseMs + obs.offsetSec * 1000).toISOString();
      let shouldAlert = false;
      let pSurv = 0.5;

      if (policyName === 'Fog Mode (Probabilistic + Cost)') {
        const evalRes = evaluateConnection({
          journey: ep.journey,
          leg1State: obs.leg1,
          leg2State: obs.leg2,
          station,
          nowIso: obsNowIso,
          params,
          samplesOverride: 400, // fast benchmark mode
          seedOverride: `${ep.id}-${obs.offsetSec}`,
        });
        pSurv = evalRes.pSurvive;
        const rec = planRecovery({
          journey: ep.journey,
          evaluation: evalRes,
          station,
          leg1DelaySec: obs.leg1.delayEstimateSec,
          leg2Cancelled: obs.leg2.status === 'cancelled',
          weatherCorrelation: obs.leg1.weatherCorrelation,
          nowIso: obsNowIso,
        });
        const dec = decideAlert({
          journey: ep.journey,
          evaluation: evalRes,
          alternatives: rec.options,
          history,
          nowIso: obsNowIso,
          params,
        });
        history.hysteresisState = dec.hysteresisState;
        if (dec.action === 'ALERT' || dec.action === 'ESCALATE') {
          shouldAlert = true;
          history.lastAlertAt = obsNowIso;
          history.lastAlertPSurvive = evalRes.pSurvive;
          history.lastAlertVerdict = evalRes.verdict;
          history.lastAlertStateHash = dec.stateHash;
          history.recentAlertsCount++;
          if (alertsSent === 0) firstAlertLeadMin = Math.max(0, evalRes.tauPnrSec / 60);
        }
      } else if (policyName === 'B0: 5-min Delay Threshold') {
        shouldAlert = obs.leg1.delayEstimateSec >= 300 || obs.leg2.status === 'cancelled';
        pSurv = obs.leg1.delayEstimateSec >= 300 ? 0.25 : 0.8;
        if (shouldAlert && alertsSent === 0) firstAlertLeadMin = (1800 - obs.offsetSec) / 60;
      } else if (policyName === 'B1: Deterministic Slack (5-min transfer)') {
        const slack = (Date.parse(ep.journey.legs[1].depart) - Date.parse(ep.journey.legs[0].arrive)) / 1000;
        const margin = slack + obs.leg2.delayEstimateSec - obs.leg1.delayEstimateSec - 300;
        shouldAlert = margin < 0 || obs.leg2.status === 'cancelled';
        pSurv = margin < 0 ? 0.15 : 0.85;
        if (shouldAlert && alertsSent === 0) firstAlertLeadMin = (1800 - obs.offsetSec) / 60;
      } else if (policyName === 'B2: Oracle (Upper Bound)') {
        shouldAlert = !ep.groundTruthConnected && alertsSent === 0;
        pSurv = ep.groundTruthConnected ? 0.99 : 0.01;
        if (shouldAlert) firstAlertLeadMin = 15;
      } else {
        // B3: Alert on every change
        shouldAlert = true;
        pSurv = obs.leg1.delayEstimateSec > 180 ? 0.4 : 0.7;
        if (alertsSent === 0) firstAlertLeadMin = (1800 - obs.offsetSec) / 60;
      }

      if (shouldAlert) alertsSent++;
      if (obs !== ep.observations[0] && shouldAlert !== lastState) epFlaps++;
      lastState = shouldAlert;
      lastPSurvive = pSurv;
    }

    preds.push(lastPSurvive);
    labels.push(ep.groundTruthConnected ? 1 : 0);
    alertCounts.push(alertsSent);
    flaps += epFlaps;
    if (alertsSent > 0) leadTimesMin.push(firstAlertLeadMin);
    if (!ep.groundTruthConnected) {
      totalMisses++;
      if (alertsSent === 0) {
        missedWithoutWarning++;
        fn++;
      } else {
        tp++;
      }
    } else if (alertsSent > 0) {
      fp++;
    }
    if (ep.comfortableMargin) {
      totalComfortable++;
      if (alertsSent > 0) falseAlerts++;
    }
    missScores.push(1 - lastPSurvive);
    missLabels.push(ep.groundTruthConnected ? 0 : 1);
    if (ep.optimalRecoveryFound) optimalRecoveries++;
  }

  const cal = computeCalibration(preds, labels, 10);
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  // Precision-Recall AUC (trapezoidal integration over miss risk threshold)
  const pairs = missScores.map((s, idx) => ({ s, y: missLabels[idx]! })).sort((a, b) => b.s - a.s);
  const totalPos = pairs.filter((p) => p.y === 1).length;
  let prAuc = 0;
  if (totalPos > 0) {
    let cumTp = 0;
    let cumFp = 0;
    let prevRecall = 0;
    for (const p of pairs) {
      if (p.y === 1) cumTp++;
      else cumFp++;
      const curRecall = cumTp / totalPos;
      const curPrec = cumTp / (cumTp + cumFp);
      prAuc += (curRecall - prevRecall) * curPrec;
      prevRecall = curRecall;
    }
  }
  const meanAlerts = alertCounts.reduce((a, b) => a + b, 0) / alertCounts.length;
  const meanLead = leadTimesMin.length > 0 ? leadTimesMin.reduce((a, b) => a + b, 0) / leadTimesMin.length : 0;

  return {
    policyName,
    runs: episodes.length,
    ...cal,
    prAuc: Number(prAuc.toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    missedAlertRate: Number((totalMisses > 0 ? missedWithoutWarning / totalMisses : 0).toFixed(4)),
    falseAlertRate: Number((totalComfortable > 0 ? falseAlerts / totalComfortable : 0).toFixed(4)),
    alertsPerJourneyMean: Number(meanAlerts.toFixed(2)),
    alertsPerJourneyP95: p95(alertCounts),
    leadTimeMeanMin: Number(meanLead.toFixed(1)),
    flapCountMean: Number((flaps / episodes.length).toFixed(2)),
    recoveryOptimalShare: Number((optimalRecoveries / episodes.length).toFixed(3)),
  };
}

/**
 * Runs the full reproducible benchmark suite (Blueprint Section 8.10 & 11).
 */
export function runBenchmark(opts?: {
  numRuns?: number;
  seed?: string;
  fogFraction?: number;
}): BenchmarkReport {
  const numRuns = Math.min(400, Math.max(20, opts?.numRuns ?? 120));
  const seed = opts?.seed ?? 'fog-mode-bench-2026';
  const fogFraction = opts?.fogFraction ?? 0.28;

  const episodes = generateEpisodes(numRuns, seed, fogFraction);

  const policies: PolicyBenchmarkMetrics[] = [
    evaluatePolicy(episodes, 'Fog Mode (Probabilistic + Cost)'),
    evaluatePolicy(episodes, 'B0: 5-min Delay Threshold'),
    evaluatePolicy(episodes, 'B1: Deterministic Slack (5-min transfer)'),
    evaluatePolicy(episodes, 'B2: Oracle (Upper Bound)'),
    evaluatePolicy(episodes, 'B3: Alert on Every Change'),
  ];

  // Sensitivity analysis (Blueprint Section 8.10)
  const sensitivityConfigs: Array<{ param: string; value: string; params: FogModeParameters }> = [
    { param: 'thetaHiBase', value: '0.24 (sensitive)', params: { ...DEFAULT_PARAMETERS, thetaHiBase: 0.24 } },
    { param: 'thetaHiBase', value: '0.34 (default)', params: { ...DEFAULT_PARAMETERS } },
    { param: 'thetaHiBase', value: '0.46 (conservative)', params: { ...DEFAULT_PARAMETERS, thetaHiBase: 0.46 } },
    { param: 'stalenessKappa', value: '0.18 (low drift)', params: { ...DEFAULT_PARAMETERS, stalenessKappa: 0.18 } },
    { param: 'stalenessKappa', value: '0.54 (high drift)', params: { ...DEFAULT_PARAMETERS, stalenessKappa: 0.54 } },
  ];

  const sensitivity = sensitivityConfigs.map((cfg) => {
    const res = evaluatePolicy(episodes.slice(0, Math.min(60, numRuns)), 'Fog Mode (Probabilistic + Cost)', cfg.params);
    return {
      param: cfg.param,
      value: cfg.value,
      missedAlertRate: res.missedAlertRate,
      falseAlertRate: res.falseAlertRate,
      alertsPerJourney: res.alertsPerJourneyMean,
      brierScore: res.brierScore,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    datasetVersion: 'synthetic-fog-v1.0',
    datasetSource: 'Fog Mode generative simulator (no real-world NTES ground truth yet)',
    modelVersion: 'mc-survival-2.0-dijkstra',
    realWorldValidated: false,
    seed,
    numRuns,
    fogFraction,
    disclaimer:
      'SIMULATION CAVEAT: Metrics are measured against a synthetic generative simulator with known ground truth (seed published above). Simulator-based results validate inference and policy under the stated model, NOT real-world railway accuracy.',
    policies,
    sensitivity,
  };
}

/** Generates a clean SVG Reliability Diagram for benchmark artifacts (Blueprint P2). */
export function renderReliabilityDiagramSvg(report: BenchmarkReport): string {
  const fogPolicy = report.policies[0];
  if (!fogPolicy) return '';
  const w = 540;
  const h = 380;
  const pad = 54;
  const plotW = w - pad * 2;
  const plotH = h - pad * 2;

  const toX = (v: number) => pad + v * plotW;
  const toY = (v: number) => h - pad - v * plotH;

  const points = fogPolicy.reliabilityBins
    .filter((b) => b.count > 0)
    .map((b) => `${toX(b.predictedMean).toFixed(1)},${toY(b.observedFreq).toFixed(1)}`)
    .join(' ');

  const circles = fogPolicy.reliabilityBins
    .filter((b) => b.count > 0)
    .map(
      (b) =>
        `<circle cx="${toX(b.predictedMean).toFixed(1)}" cy="${toY(b.observedFreq).toFixed(1)}" r="${Math.min(10, 3 + Math.sqrt(b.count))}" fill="#00F0FF" fill-opacity="0.85" stroke="#0B1221" stroke-width="1.5"/>`
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="background:#050A14;font-family:Inter,system-ui,sans-serif">
  <text x="${pad}" y="28" fill="#E2E8F0" font-size="14" font-weight="600">Fog Mode Calibration — Reliability Diagram (Seed: ${report.seed}, N=${report.numRuns})</text>
  <rect x="${pad}" y="${pad}" width="${plotW}" height="${plotH}" fill="#0A1224" stroke="#1E293B" stroke-width="1"/>
  <line x1="${toX(0)}" y1="${toY(0)}" x2="${toX(1)}" y2="${toY(1)}" stroke="#64748B" stroke-dasharray="5,5" stroke-width="1.5"/>
  <polyline points="${points}" fill="none" stroke="#00F0FF" stroke-width="2.5"/>
  ${circles}
  <text x="${w / 2}" y="${h - 14}" text-anchor="middle" fill="#94A3B8" font-size="11">Predicted P(connection survives)</text>
  <text x="16" y="${h / 2}" text-anchor="middle" fill="#94A3B8" font-size="11" transform="rotate(-90 16 ${h / 2})">Observed Frequency</text>
  <text x="${w - pad}" y="${h - pad - 12}" text-anchor="end" fill="#8B5CF6" font-size="11">Brier=${fogPolicy.brierScore} · ECE=${fogPolicy.ece} · AUC=${fogPolicy.auc}</text>
</svg>`;
}
