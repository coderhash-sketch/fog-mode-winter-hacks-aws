import type {
  ConfidenceLevel,
  FactorContribution,
  JourneyRecord,
  JourneyStatus,
  RiskEvaluation,
  StationConfig,
} from '@fog-mode/api-types';
import { DEFAULT_PARAMETERS, type FogModeParameters } from './parameters';
import { createSeededRng, normalCdf } from './rng';
import { estimateTransferDistribution } from './transfer';
import { reconcileSources, type SourceReading } from './reconciliation';

export interface TrainStateInput {
  serviceId: string;
  serviceDate: string;
  delayEstimateSec: number;
  sourceTs: string; // ISO
  status: 'on_time' | 'delayed' | 'cancelled' | 'terminated' | 'diverted' | 'held';
  platform?: string;
  platformChangedLate?: boolean;
  version: number;
  holdProbability?: number;
  holdDurationSec?: number;
  weatherCorrelation?: number;
  terminatedAtStop?: string;
  sourceReadings?: SourceReading[];
}

export interface EvaluateInput {
  journey: Pick<
    JourneyRecord,
    | 'journeyId'
    | 'legs'
    | 'interchange'
    | 'profile'
    | 'liftOutageOverride'
    | 'status'
    | 'boardedDifferentTrain'
  >;
  leg1State?: TrainStateInput;
  leg2State?: TrainStateInput;
  station: StationConfig;
  nowIso: string;
  feedOutage?: boolean;
  crowdFactorOverride?: number;
  params?: FogModeParameters;
  /** Optional override for Monte Carlo sample count (e.g. for fast sensitivity scans) */
  samplesOverride?: number;
  /** Override for deterministic replay seed */
  seedOverride?: string;
}

/**
 * Delay forecast uncertainty sigma(tau, age) (Blueprint Section 8.4):
 *   sigma_base(tau) = s0 + s1 * sqrt(max(tau, 0))
 *   sigma(tau, age) = sqrt(sigma_base(tau)^2 + (kappa * age)^2)
 */
export function computeDelaySigma(
  tauSec: number,
  ageSec: number,
  params: FogModeParameters = DEFAULT_PARAMETERS
): number {
  const sigmaBase =
    params.delaySigmaBaseFloorSec + params.delaySigmaHorizonCoeff * Math.sqrt(Math.max(0, tauSec));
  const drift = params.stalenessKappa * Math.max(0, ageSec);
  return Math.sqrt(sigmaBase * sigmaBase + drift * drift);
}

/** Confidence classification (Blueprint Section 8.5). */
export function classifyConfidence(opts: {
  maxAgeSec: number;
  effectiveSigmaSec: number;
  feedOutage: boolean;
  hasLiveLeg1: boolean;
  hasLiveLeg2: boolean;
  contradictionDetected: boolean;
  params: FogModeParameters;
}): ConfidenceLevel {
  if (opts.feedOutage || !opts.hasLiveLeg1) return 'Unknown';
  if (opts.maxAgeSec >= opts.params.unknownAgeThresholdSec) return 'Unknown';
  if (
    opts.contradictionDetected ||
    opts.maxAgeSec >= opts.params.staleThresholdSec ||
    opts.effectiveSigmaSec >= 240 ||
    !opts.hasLiveLeg2
  ) {
    return 'Low';
  }
  if (opts.maxAgeSec >= opts.params.staleThresholdSec * 0.45 || opts.effectiveSigmaSec >= 135) {
    return 'Medium';
  }
  return 'High';
}

/** Wilson-like / Beta credible interval approximation widened by staleness parameter uncertainty. */
function computeCredibleInterval(
  hits: number,
  n: number,
  paramUncertaintyBoost: number
): { lower: number; upper: number; level: number } {
  const p = hits / n;
  // Standard Beta(hits+1, n-hits+1) posterior variance plus epistemic variance
  const alpha = hits + 1;
  const beta = n - hits + 1;
  const betaStd = Math.sqrt((alpha * beta) / (Math.pow(alpha + beta, 2) * (alpha + beta + 1)));
  const totalStd = Math.sqrt(betaStd * betaStd + paramUncertaintyBoost * paramUncertaintyBoost);
  const z = 1.645; // 90% credible interval
  return {
    lower: Number(Math.max(0, p - z * totalStd).toFixed(3)),
    upper: Number(Math.min(1, p + z * totalStd).toFixed(3)),
    level: 0.9,
  };
}

/** Format human-friendly seconds to minutes string */
function fmtMin(sec: number): string {
  const m = sec / 60;
  return `${m >= 0 ? '' : '-'}${Math.abs(m).toFixed(1)} min`;
}

/**
 * Probabilistic Connection Survival Engine (Blueprint Sections 8.2–8.5, 8.8).
 *
 * Computes P_survive = P(not cancelled) * P(A1 + T + b <= D2' | not cancelled)
 * using N = 2,000 seeded Monte Carlo draws with skewed forecast error,
 * log-normal transfer time, correlated fog shocks, and operator hold window.
 * Also computes closed-form Gaussian comparison for benchmarking & validation.
 */
export function evaluateConnection(input: EvaluateInput): RiskEvaluation {
  const params = input.params ?? DEFAULT_PARAMETERS;
  const N = input.samplesOverride ?? params.monteCarloSamples;
  const nowMs = Date.parse(input.nowIso);

  const leg1 = input.journey.legs[0];
  const leg2 = input.journey.legs[1];
  const s1Ms = Date.parse(leg1.arrive);
  const s2Ms = Date.parse(leg2.depart);
  const schedSlackSec = (s2Ms - s1Ms) / 1000;

  const hasLiveLeg1 = Boolean(input.leg1State) && !input.feedOutage;
  const hasLiveLeg2 = Boolean(input.leg2State) && !input.feedOutage;

  const leg1AgeSec = input.leg1State
    ? Math.max(0, (nowMs - Date.parse(input.leg1State.sourceTs)) / 1000)
    : params.unknownAgeThresholdSec + 60;
  const leg2AgeSec = input.leg2State
    ? Math.max(0, (nowMs - Date.parse(input.leg2State.sourceTs)) / 1000)
    : params.staleThresholdSec + 60;
  const dataAgeSec = Math.max(leg1AgeSec, hasLiveLeg2 ? leg2AgeSec : leg1AgeSec);
  const isStale = dataAgeSec >= params.staleThresholdSec || !hasLiveLeg1;

  // Multi-source reconciliation (Blueprint Section 8.6)
  const reconciliation =
    input.leg1State?.sourceReadings && input.leg1State.sourceReadings.length > 1
      ? reconcileSources(input.leg1State.sourceReadings, params.delaySigmaBaseFloorSec + 18, params)
      : undefined;

  const m1Sec = reconciliation
    ? reconciliation.mergedDelaySec
    : (input.leg1State?.delayEstimateSec ?? 0);
  const m2Sec = input.leg2State?.delayEstimateSec ?? 0;

  const tau1Sec = (s1Ms + m1Sec * 1000 - nowMs) / 1000;
  const tau2Sec = (s2Ms + m2Sec * 1000 - nowMs) / 1000;

  let sigma1 = computeDelaySigma(tau1Sec, leg1AgeSec, params);
  if (reconciliation?.contradictionDetected) {
    sigma1 = Math.sqrt(sigma1 * sigma1 + reconciliation.mergedVarianceSec2);
  }
  const sigma2 = computeDelaySigma(tau2Sec, hasLiveLeg2 ? leg2AgeSec : params.staleThresholdSec, params);

  // Feed outage widens uncertainty dramatically — never show false certainty (S10)
  const effectiveSigma1Sec = input.feedOutage ? Math.max(sigma1, 360) : sigma1;
  const effectiveSigma2Sec = input.feedOutage ? Math.max(sigma2, 240) : sigma2;

  const weatherCorrelation = Math.max(
    0,
    Math.min(
      0.95,
      input.leg1State?.weatherCorrelation ?? input.leg2State?.weatherCorrelation ?? 0
    )
  );

  // Adaptive transfer-time distribution (Blueprint Section 8.4)
  const transferEst = estimateTransferDistribution({
    station: input.station,
    fromPlatform: input.leg1State?.platform ?? leg1.platform,
    toPlatform: input.leg2State?.platform ?? leg2.platform,
    profile: input.journey.profile,
    platformChangedLate: Boolean(input.leg2State?.platformChangedLate || input.leg1State?.platformChangedLate),
    liftOutageOverride: input.journey.liftOutageOverride,
    crowdFactorOverride: input.crowdFactorOverride,
    params,
  });

  // Deterministic seed tied to journey + time bucket (Blueprint Section 8.8)
  const bucket = Math.floor(nowMs / 1000 / params.rngBucketSec);
  const seed = input.seedOverride ?? `${input.journey.journeyId}:${bucket}`;
  const rng = createSeededRng(seed);

  const leg2Cancelled = input.leg2State?.status === 'cancelled';
  const leg1TerminatedEarly =
    input.leg1State?.status === 'terminated' || input.leg1State?.status === 'diverted';

  const holdProb = Math.max(
    0,
    Math.min(
      1,
      input.leg2State?.holdProbability ??
        (input.leg2State?.status === 'held' ? 0.85 : 0)
    )
  );
  const holdDurationSec = input.leg2State?.holdDurationSec ?? input.station.defaultHoldMaxSec;

  // Monte Carlo simulation (N draws)
  let hits = 0;
  let hitsWithoutHold = 0;
  let holdAppliedCount = 0;
  let marginSum = 0;
  let marginSqSum = 0;
  const margins: number[] = new Array(N);

  const rho = weatherCorrelation;
  const sqrtOneMinusRhoSq = Math.sqrt(Math.max(0, 1 - rho * rho));

  for (let i = 0; i < N; i++) {
    // Shared fog/weather shock links Leg 1 and Leg 2 delays (Blueprint Section 8.3 & S9)
    const zShared = rng.normal();
    const z1Indep = rng.skewedError(effectiveSigma1Sec, params.delaySkewRatio);
    const z2Indep = rng.skewedError(effectiveSigma2Sec, params.delaySkewRatio * 0.7);

    const d1Err = rho * zShared * effectiveSigma1Sec + sqrtOneMinusRhoSq * z1Indep;
    const d2Err = rho * zShared * effectiveSigma2Sec + sqrtOneMinusRhoSq * z2Indep;

    // Physical lower bound: trains generally don't arrive wildly earlier than -3 min
    const d1 = Math.max(-180, m1Sec + d1Err);
    const d2 = Math.max(-60, m2Sec + d2Err);
    const transferSec = rng.logNormal(transferEst.muLog, transferEst.sigmaLog);

    if (leg2Cancelled || leg1TerminatedEarly) {
      const m = -1800 - transferSec;
      margins[i] = m;
      marginSum += m;
      marginSqSum += m * m;
      continue;
    }

    const baseMargin = schedSlackSec + d2 - d1 - transferSec - params.boardingBufferSec;
    if (baseMargin >= 0) {
      hitsWithoutHold++;
    }

    // Operator hold only activates when arrival falls within hold eligibility window
    let holdAdded = 0;
    if (holdProb > 0 && baseMargin < 0 && -baseMargin <= params.holdEligibilityWindowSec) {
      if (rng.bernoulli(holdProb)) {
        holdAdded = holdDurationSec;
        holdAppliedCount++;
      }
    }

    const finalMargin = baseMargin + holdAdded;
    margins[i] = finalMargin;
    marginSum += finalMargin;
    marginSqSum += finalMargin * finalMargin;

    if (finalMargin >= 0) hits++;
  }

  const pSurvive = leg2Cancelled || leg1TerminatedEarly ? 0 : hits / N;
  const pSurviveNoHold = leg2Cancelled || leg1TerminatedEarly ? 0 : hitsWithoutHold / N;
  const holdBoostProb = Math.max(0, pSurvive - pSurviveNoHold);

  const expectedMarginSec = marginSum / N;
  const marginVar = Math.max(1, marginSqSum / N - expectedMarginSec * expectedMarginSec);
  const marginStdSec = Math.sqrt(marginVar);

  // Closed-form Gaussian approximation for comparison (Blueprint Section 8.3)
  const transferMeanSec = Math.exp(transferEst.muLog + (transferEst.sigmaLog * transferEst.sigmaLog) / 2);
  const transferVarSec =
    (Math.exp(transferEst.sigmaLog * transferEst.sigmaLog) - 1) * transferMeanSec * transferMeanSec;
  const gaussMean =
    schedSlackSec + m2Sec - m1Sec - transferMeanSec - params.boardingBufferSec + holdProb * Math.min(holdDurationSec, 120);
  const gaussVar =
    effectiveSigma1Sec * effectiveSigma1Sec +
    effectiveSigma2Sec * effectiveSigma2Sec -
    2 * rho * effectiveSigma1Sec * effectiveSigma2Sec +
    transferVarSec;
  const pSurviveGaussian =
    leg2Cancelled || leg1TerminatedEarly
      ? 0
      : normalCdf(gaussMean / Math.sqrt(Math.max(1, gaussVar)));

  const confidence = classifyConfidence({
    maxAgeSec: dataAgeSec,
    effectiveSigmaSec: Math.max(effectiveSigma1Sec, effectiveSigma2Sec),
    feedOutage: Boolean(input.feedOutage),
    hasLiveLeg1,
    hasLiveLeg2,
    contradictionDetected: Boolean(reconciliation?.contradictionDetected),
    params,
  });

  // Parameter uncertainty widens credible interval under stale / contradictory / outage data
  const epistemicBoost =
    input.feedOutage
      ? 0.22
      : confidence === 'Unknown'
        ? 0.19
        : reconciliation?.contradictionDetected
          ? 0.15
          : confidence === 'Low'
            ? 0.11
            : confidence === 'Medium'
              ? 0.055
              : 0.025;

  const ci = computeCredibleInterval(hits, N, epistemicBoost);

  // Point-of-No-Return clock (conservative: 6 min before leg 1 scheduled arrival or alternative cutoff)
  const tauPnrSec = Math.max(-600, Math.round((s1Ms + m1Sec * 1000 - nowMs) / 1000 - 300));

  // Verdict classification
  let verdict: JourneyStatus;
  if (leg2Cancelled || leg1TerminatedEarly || pSurvive < 0.12) {
    verdict = 'WillMiss';
  } else if (confidence === 'Unknown' && pSurvive >= 0.45) {
    // Honest "I don't know" — never say "Safe" during a feed outage (S10)
    verdict = 'Unknown';
  } else if (pSurvive < 0.58 || (confidence === 'Unknown' && pSurvive < 0.45)) {
    verdict = 'AtRisk';
  } else if (pSurvive < 0.82 || isStale) {
    verdict = 'Tight';
  } else {
    verdict = 'Safe';
  }

  // Build 24-bin margin histogram for UI visualization
  const binCount = 24;
  const minBin = -900; // -15 min
  const maxBin = 900; // +15 min
  const binWidth = (maxBin - minBin) / binCount;
  const histogram = Array.from({ length: binCount }, (_, idx) => {
    const start = minBin + idx * binWidth;
    const end = start + binWidth;
    return {
      binStartSec: Math.round(start),
      binEndSec: Math.round(end),
      count: 0,
      survived: (start + end) / 2 >= 0,
    };
  });
  for (let i = 0; i < N; i++) {
    const val = margins[i] ?? 0;
    const rawIdx = Math.floor((val - minBin) / binWidth);
    const idx = Math.max(0, Math.min(binCount - 1, rawIdx));
    histogram[idx]!.count++;
  }

  // Explainable factor breakdown (Blueprint Section F6 / US-4)
  const factors: FactorContribution[] = [
    {
      id: 'sched_slack',
      label: 'Scheduled slack',
      impactSec: Math.round(schedSlackSec),
      direction: schedSlackSec >= 480 ? 'positive' : 'negative',
      detail: `${fmtMin(schedSlackSec)} scheduled between Leg 1 arrival and Leg 2 departure.`,
    },
    {
      id: 'leg1_delay',
      label: 'Leg 1 delay forecast',
      impactSec: Math.round(-m1Sec),
      direction: m1Sec > 60 ? 'negative' : m1Sec < -30 ? 'positive' : 'neutral',
      detail:
        m1Sec > 0
          ? `${leg1.serviceRef} running +${fmtMin(m1Sec)} late (±${fmtMin(effectiveSigma1Sec)} uncertainty).`
          : `${leg1.serviceRef} running on time (±${fmtMin(effectiveSigma1Sec)} uncertainty).`,
    },
    {
      id: 'transfer_time',
      label: 'Personalised transfer',
      impactSec: Math.round(-transferEst.breakdown.medianSec),
      direction: transferEst.breakdown.medianSec > 420 ? 'negative' : 'neutral',
      detail: `${transferEst.breakdown.fromPlatform} → ${transferEst.breakdown.toPlatform}: median ${fmtMin(transferEst.breakdown.medianSec)} (p90 ${fmtMin(transferEst.breakdown.p90Sec)}).`,
    },
  ];

  if (m2Sec !== 0 || leg2Cancelled) {
    factors.push({
      id: 'leg2_status',
      label: leg2Cancelled ? 'Leg 2 cancelled' : 'Leg 2 schedule shift',
      impactSec: leg2Cancelled ? -1800 : Math.round(m2Sec),
      direction: leg2Cancelled ? 'negative' : m2Sec > 0 ? 'positive' : 'negative',
      detail: leg2Cancelled
        ? `${leg2.serviceRef} has been cancelled by operator.`
        : `${leg2.serviceRef} departs ${m2Sec > 0 ? '+' : ''}${fmtMin(m2Sec)} vs timetable.`,
    });
  }

  if (holdProb > 0) {
    factors.push({
      id: 'operator_hold',
      label: 'Operator hold prior',
      impactSec: Math.round(holdProb * holdDurationSec),
      direction: 'positive',
      detail: `Estimated ${Math.round(holdProb * 100)}% chance Leg 2 waits up to ${fmtMin(holdDurationSec)} (+${Math.round(holdBoostProb * 100)} pts survival).`,
    });
  }

  if (dataAgeSec >= params.staleThresholdSec || input.feedOutage) {
    factors.push({
      id: 'staleness',
      label: input.feedOutage ? 'Feed outage' : 'Data staleness',
      impactSec: Math.round(-effectiveSigma1Sec),
      direction: 'negative',
      detail: input.feedOutage
        ? 'No live data — schedule-only mode with widened uncertainty.'
        : `Last update ${Math.round(dataAgeSec / 60)} min ago; forecast uncertainty inflated.`,
    });
  }

  if (reconciliation?.contradictionDetected) {
    factors.push({
      id: 'contradiction',
      label: 'Source contradiction',
      impactSec: -Math.round(Math.sqrt(reconciliation.mergedVarianceSec2)),
      direction: 'negative',
      detail: `Feeds disagree (z=${reconciliation.zScore}); variance widened instead of silently averaging.`,
    });
  }

  if (weatherCorrelation > 0.25) {
    factors.push({
      id: 'fog_correlation',
      label: 'Shared-fate fog',
      impactSec: -Math.round(weatherCorrelation * 120),
      direction: 'negative',
      detail: `Regional fog correlates delays (ρ=${weatherCorrelation.toFixed(2)}); backup services may also slip.`,
    });
  }

  // Plain-language headline & explanation (no LLM needed, Blueprint Section F6)
  const pct = Math.round(pSurvive * 100);
  const loPct = Math.round(ci.lower * 100);
  const hiPct = Math.round(ci.upper * 100);

  let headline: string;
  if (leg2Cancelled) {
    headline = `Leg 2 (${leg2.serviceRef}) cancelled — switch to next viable service`;
  } else if (leg1TerminatedEarly) {
    headline = `Leg 1 terminated early${input.leg1State?.terminatedAtStop ? ` at ${input.leg1State.terminatedAtStop}` : ''} — re-routing required`;
  } else if (input.feedOutage) {
    headline = `No live data — schedule-only mode (${pct}% estimate, low certainty)`;
  } else if (verdict === 'Unknown') {
    headline = `Low confidence — last update ${Math.round(dataAgeSec / 60)} min ago`;
  } else if (verdict === 'Safe') {
    headline = `Connection safe — ${pct}% survival (${loPct}–${hiPct}%)`;
  } else if (verdict === 'Tight') {
    headline = `Connection tight — ${pct}% survival (${loPct}–${hiPct}%)`;
  } else if (verdict === 'AtRisk') {
    headline = `Connection at risk — ${pct}% survival (${loPct}–${hiPct}%)`;
  } else {
    headline = `Likely miss — only ${pct}% survival (${loPct}–${hiPct}%)`;
  }

  const explanationParts = [
    `Slack ${fmtMin(schedSlackSec)} vs Leg 1 forecast ${m1Sec >= 0 ? '+' : ''}${fmtMin(m1Sec)} and personalised transfer ${fmtMin(transferEst.breakdown.medianSec)} (${transferEst.breakdown.fromPlatform}→${transferEst.breakdown.toPlatform}).`,
  ];
  if (input.feedOutage) {
    explanationParts.push('Live feed is down; refusing to declare this journey Safe.');
  } else if (isStale) {
    explanationParts.push(`Data is ${Math.round(dataAgeSec / 60)} min old, lowering confidence to ${confidence}.`);
  }
  if (transferEst.breakdown.liftOutageActive) {
    explanationParts.push('Primary lift is out of service, adding a step-free detour.');
  }
  if (holdProb > 0) {
    explanationParts.push(`Operator hold prior contributes +${Math.round(holdBoostProb * 100)} percentage points (not guaranteed).`);
  }
  if (reconciliation?.contradictionDetected) {
    explanationParts.push(`Two feeds disagree (z=${reconciliation.zScore}), so uncertainty has been inflated.`);
  }
  if (weatherCorrelation > 0.3) {
    explanationParts.push('Fog correlation reduces confidence in downstream recovery services.');
  }

  return {
    journeyId: input.journey.journeyId,
    evaluatedAt: input.nowIso,
    pSurvive: Number(pSurvive.toFixed(4)),
    pSurviveGaussian: Number(pSurviveGaussian.toFixed(4)),
    ci,
    confidence,
    verdict,
    dataAgeSec: Math.round(dataAgeSec),
    leg1AgeSec: Math.round(leg1AgeSec),
    leg2AgeSec: Math.round(leg2AgeSec),
    isStale,
    feedOutage: Boolean(input.feedOutage),
    slackSec: Math.round(schedSlackSec),
    expectedMarginSec: Math.round(expectedMarginSec),
    marginStdSec: Math.round(marginStdSec),
    tauPnrSec,
    holdBoostProb: Number(holdBoostProb.toFixed(4)),
    holdAppliedProbability: Number((holdAppliedCount / N).toFixed(4)),
    weatherCorrelation: Number(weatherCorrelation.toFixed(2)),
    effectiveSigma1Sec: Math.round(effectiveSigma1Sec),
    effectiveSigma2Sec: Math.round(effectiveSigma2Sec),
    transfer: transferEst.breakdown,
    reconciliation,
    factors,
    explanation: explanationParts.join(' '),
    headline,
    marginHistogram: histogram,
    monteCarloSamples: N,
    seed,
  };
}
