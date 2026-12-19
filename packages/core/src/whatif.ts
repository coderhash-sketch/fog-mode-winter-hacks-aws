import type { JourneyRecord, StationConfig } from '@fog-mode/api-types';
import { evaluateConnection, type TrainStateInput } from './survival';
import { planRecovery } from './recovery';

export interface WhatIfScenario {
  label: string;
  leg1DelaySec: number;
  leg2DelaySec: number;
  dataAgeSec: number;
  crowdFactor: number;
  liftOutage: boolean;
  stepFree: boolean;
  holdProbability: number;
  weatherCorrelation: number;
  latePlatformChange: boolean;
  feedOutage: boolean;
}

export interface WhatIfResult {
  label: string;
  pSurvive: number;
  ciLower: number;
  ciUpper: number;
  verdict: JourneyRecord['status'];
  confidence: JourneyRecord['confidence'];
  transferMedianMin: number;
  expectedExtraDelayMin: number;
  bestOptionLabel: string;
  explanation: string;
}

/**
 * Counterfactual What-If Engine (Blueprint Section F9).
 * Reuses the exact survival + recovery engine across user-adjusted scenarios.
 */
export function runWhatIf(opts: {
  journey: Pick<
    JourneyRecord,
    'journeyId' | 'corridor' | 'legs' | 'interchange' | 'profile' | 'liftOutageOverride' | 'status' | 'boardedDifferentTrain'
  >;
  station: StationConfig;
  nowIso: string;
  override: WhatIfScenario;
}): WhatIfResult {
  const nowMs = Date.parse(opts.nowIso);
  const sourceTs = new Date(nowMs - opts.override.dataAgeSec * 1000).toISOString();

  const leg1State: TrainStateInput = {
    serviceId: opts.journey.legs[0].serviceRef,
    serviceDate: opts.journey.legs[0].serviceDate ?? opts.nowIso.slice(0, 10),
    delayEstimateSec: opts.override.leg1DelaySec,
    sourceTs,
    status: opts.override.leg1DelaySec > 60 ? 'delayed' : 'on_time',
    platform: opts.journey.legs[0].platform,
    version: 1,
    weatherCorrelation: opts.override.weatherCorrelation,
  };

  const leg2State: TrainStateInput = {
    serviceId: opts.journey.legs[1].serviceRef,
    serviceDate: opts.journey.legs[1].serviceDate ?? opts.nowIso.slice(0, 10),
    delayEstimateSec: opts.override.leg2DelaySec,
    sourceTs,
    status: opts.override.holdProbability > 0.3 ? 'held' : opts.override.leg2DelaySec > 60 ? 'delayed' : 'on_time',
    platform: opts.journey.legs[1].platform,
    platformChangedLate: opts.override.latePlatformChange,
    version: 1,
    holdProbability: opts.override.holdProbability,
    holdDurationSec: opts.station.defaultHoldMaxSec,
    weatherCorrelation: opts.override.weatherCorrelation,
  };

  const evaluation = evaluateConnection({
    journey: {
      ...opts.journey,
      profile: { ...opts.journey.profile, stepFree: opts.override.stepFree },
      liftOutageOverride: opts.override.liftOutage,
    },
    leg1State,
    leg2State,
    station: opts.station,
    nowIso: opts.nowIso,
    feedOutage: opts.override.feedOutage,
    crowdFactorOverride: opts.override.crowdFactor,
    seedOverride: `whatif:${opts.journey.journeyId}:${opts.override.label}`,
    samplesOverride: 1500,
  });

  const recovery = planRecovery({
    journey: {
      ...opts.journey,
      profile: { ...opts.journey.profile, stepFree: opts.override.stepFree },
      liftOutageOverride: opts.override.liftOutage,
    },
    evaluation,
    station: opts.station,
    leg1DelaySec: opts.override.leg1DelaySec,
    weatherCorrelation: opts.override.weatherCorrelation,
    nowIso: opts.nowIso,
  });

  const best = recovery.options[0];
  return {
    label: opts.override.label,
    pSurvive: evaluation.pSurvive,
    ciLower: evaluation.ci.lower,
    ciUpper: evaluation.ci.upper,
    verdict: evaluation.verdict,
    confidence: evaluation.confidence,
    transferMedianMin: Number((evaluation.transfer.medianSec / 60).toFixed(1)),
    expectedExtraDelayMin: best?.expectedExtraDelayMin ?? 0,
    bestOptionLabel: best?.label ?? 'Stay on booked connection',
    explanation: evaluation.explanation,
  };
}
