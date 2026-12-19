import type {
  AlertAction,
  AlertDecision,
  AlertUrgency,
  JourneyRecord,
  RecoveryOption,
  RiskEvaluation,
} from '@fog-mode/api-types';
import { DEFAULT_PARAMETERS, type FogModeParameters } from './parameters';
import { computeStateHash } from './rng';

export interface PolicyHistory {
  hysteresisState: 'safe' | 'alerted';
  lastAlertAt?: string;
  lastAlertPSurvive?: number;
  lastAlertVerdict?: JourneyRecord['status'];
  lastAlertStateHash?: string;
  recentAlertsCount: number;
}

export interface PolicyInput {
  journey: Pick<JourneyRecord, 'journeyId' | 'legs' | 'notify' | 'boardedDifferentTrain'>;
  evaluation: RiskEvaluation;
  alternatives: RecoveryOption[];
  history: PolicyHistory;
  nowIso: string;
  params?: FogModeParameters;
}

/**
 * Expected-cost alert benefit B(tau_pnr, headway) (Blueprint Section 8.7).
 * Larger when the next Leg 2 service is infrequent (high headway) or last service,
 * and when there is still time to act (tau_pnr > 0).
 */
export function computeAlertBenefit(
  tauPnrSec: number,
  headwayMin: number,
  isLastService: boolean,
  params: FogModeParameters = DEFAULT_PARAMETERS
): number {
  const base = headwayMin * params.benefitPerHeadwayMin + (isLastService ? params.lastServiceBenefitBonus : 0);
  // Time-to-act factor: highest when passenger can still act before PNR
  if (tauPnrSec <= -180) return base * 0.2;
  if (tauPnrSec <= 0) return base * 0.65;
  if (tauPnrSec <= 600) return base * 1.15;
  return base * 0.92;
}

/** Interruption cost C_int(n) = C0 * (1 + phi * n_recent) (Blueprint Section 8.7). */
export function computeInterruptCost(
  recentAlertsCount: number,
  params: FogModeParameters = DEFAULT_PARAMETERS
): number {
  return params.interruptCostBase * (1 + params.interruptFatiguePhi * recentAlertsCount);
}

/** Dynamic hysteresis thresholds modulated by headway / last service (Blueprint Section 8.7 rule 5). */
export function computeHysteresisThresholds(
  headwayMin: number,
  isLastService: boolean,
  params: FogModeParameters = DEFAULT_PARAMETERS
): { thetaHi: number; thetaLo: number } {
  let thetaHi = params.thetaHiBase;
  if (isLastService) {
    thetaHi -= 0.14; // Very sensitive for last train of the day
  } else if (headwayMin <= 12) {
    thetaHi += 0.18; // Frequent metro-style leg: miss is cheap, suppress noise
  } else if (headwayMin >= 55) {
    thetaHi -= 0.08; // Hourly leg: miss hurts badly
  }
  thetaHi = Math.max(0.16, Math.min(0.65, thetaHi));
  const thetaLo = Math.max(0.08, thetaHi - 0.16);
  return {
    thetaHi: Number(thetaHi.toFixed(3)),
    thetaLo: Number(thetaLo.toFixed(3)),
  };
}

function isQuietHours(nowIso: string, quietHours?: JourneyRecord['notify']['quietHours']): boolean {
  if (!quietHours?.enabled) return false;
  const hour = new Date(nowIso).getUTCHours();
  const { startHour, endHour } = quietHours;
  if (startHour < endHour) return hour >= startHour && hour < endHour;
  return hour >= startHour || hour < endHour;
}

/**
 * Expected-Cost Alert Policy with Hysteresis, Material-Change Gate, Cooldown,
 * Final-Call Guard, and Alert Ledger State Hash (Blueprint Sections 8.7 & 8.8).
 */
export function decideAlert(input: PolicyInput): AlertDecision {
  const params = input.params ?? DEFAULT_PARAMETERS;
  const leg2 = input.journey.legs[1];
  const { evaluation, alternatives, history } = input;
  const pMiss = Number((1 - evaluation.pSurvive).toFixed(4));
  const reasons: string[] = [];

  // Quick correction: passenger already boarded a different train (Scenario S14)
  if (input.journey.boardedDifferentTrain) {
    const stateHash = computeStateHash({
      journeyId: input.journey.journeyId,
      verdict: evaluation.verdict,
      pSurviveBucket: Math.round(evaluation.pSurvive * 20) / 20,
      confidence: evaluation.confidence,
      topAltId: alternatives[0]?.optionId ?? 'none',
      reasonCode: 'boarded_diff',
    });
    return {
      journeyId: input.journey.journeyId,
      action: 'SUPPRESS',
      urgency: 'none',
      stateHash,
      expectedGain: 0,
      interruptCost: 0,
      pMiss,
      thetaHi: params.thetaHiBase,
      thetaLo: params.thetaLoBase,
      finalCallTriggered: false,
      materialChange: false,
      cooldownOk: true,
      quietHoursActive: false,
      hysteresisState: 'safe',
      reasons: ['Passenger indicated they boarded a different train — silencing alerts.'],
      alternatives,
      explanation: 'Monitoring silenced after manual train update.',
      decidedAt: input.nowIso,
    };
  }

  const { thetaHi, thetaLo } = computeHysteresisThresholds(leg2.headwayMin, leg2.isLastService, params);
  const benefit = computeAlertBenefit(evaluation.tauPnrSec, leg2.headwayMin, leg2.isLastService, params);
  const expectedGain = Number((pMiss * benefit).toFixed(2));
  const interruptCost = Number(computeInterruptCost(history.recentAlertsCount, params).toFixed(2));

  const nowMs = Date.parse(input.nowIso);
  const lastAlertMs = history.lastAlertAt ? Date.parse(history.lastAlertAt) : 0;
  const elapsedSinceAlertSec = history.lastAlertAt ? (nowMs - lastAlertMs) / 1000 : Infinity;

  const isEscalation =
    evaluation.verdict === 'WillMiss' ||
    (history.lastAlertVerdict === 'Tight' && evaluation.verdict === 'AtRisk');

  const cooldownOk = elapsedSinceAlertSec >= params.alertCooldownSec || isEscalation;
  const quietHoursActive = isQuietHours(input.nowIso, input.journey.notify.quietHours);

  const deltaP =
    history.lastAlertPSurvive !== undefined
      ? Math.abs(evaluation.pSurvive - history.lastAlertPSurvive)
      : 1.0;

  const materialChange =
    history.lastAlertVerdict === undefined ||
    evaluation.verdict !== history.lastAlertVerdict ||
    deltaP >= params.materialDeltaP ||
    (evaluation.tauPnrSec <= params.finalCallTauMinSec && elapsedSinceAlertSec >= 120);

  // Hysteresis state update (Blueprint Section 8.7 rule 1)
  let nextHysteresis: 'safe' | 'alerted' = history.hysteresisState;
  if (history.hysteresisState === 'safe' && pMiss >= thetaHi) {
    nextHysteresis = 'alerted';
  } else if (history.hysteresisState === 'alerted' && pMiss <= thetaLo) {
    nextHysteresis = 'safe';
  }

  // Final-call guard protects against being too late due to cost-model misspecification
  const finalCallTriggered =
    evaluation.tauPnrSec <= params.finalCallTauMinSec &&
    evaluation.tauPnrSec > -120 &&
    pMiss >= params.finalCallPmissFloor;

  const topAltId = alternatives.find((a) => a.type !== 'stay')?.optionId ?? 'stay';

  let action: AlertAction = 'SUPPRESS';
  let urgency: AlertUrgency = 'none';
  let reasonCode = 'below_cost';

  // Rule 6: Unknown state / feed outage emits lower-urgency "no recent data" notice, never a false Safe claim
  if (evaluation.feedOutage || evaluation.confidence === 'Unknown') {
    if (!history.lastAlertAt || history.lastAlertVerdict !== 'Unknown' || elapsedSinceAlertSec >= params.alertCooldownSec) {
      action = 'NOTICE_STALE';
      urgency = evaluation.tauPnrSec <= 600 ? 'medium' : 'low';
      reasonCode = evaluation.feedOutage ? 'feed_outage' : 'stale_unknown';
      reasons.push(
        evaluation.feedOutage
          ? 'Live feed unavailable — notifying user of schedule-only mode.'
          : `Data age (${Math.round(evaluation.dataAgeSec / 60)} min) exceeds threshold — emitting low-confidence notice.`
      );
    } else {
      reasonCode = 'stale_cooldown';
      reasons.push('Already sent staleness notice within cooldown window.');
    }
  } else if (evaluation.verdict === 'WillMiss' && evaluation.pSurvive === 0) {
    // Immediate critical alert on cancellation / early termination (Scenario S7, S8)
    action = history.lastAlertVerdict === 'WillMiss' ? 'SUPPRESS' : 'ESCALATE';
    if (action === 'ESCALATE') {
      urgency = 'critical';
      reasonCode = 'cancelled_or_certain_miss';
      reasons.push('Leg 2 cancelled or Leg 1 terminated early — immediate critical recovery alert.');
      nextHysteresis = 'alerted';
    } else {
      reasonCode = 'already_notified_miss';
      reasons.push('Critical miss alert already delivered; suppressing duplicate.');
    }
  } else if (evaluation.verdict === 'Safe' || evaluation.verdict === 'Tight') {
    // Scenario S1 & S2: Tight with comfortable survival stays silent (no push)
    nextHysteresis = pMiss <= thetaLo ? 'safe' : history.hysteresisState;
    reasonCode = evaluation.verdict === 'Safe' ? 'safe_silent' : 'tight_no_push';
    reasons.push(
      evaluation.verdict === 'Safe'
        ? `Survival probability ${Math.round(evaluation.pSurvive * 100)}% is safely above threshold.`
        : `Tight (${Math.round(evaluation.pSurvive * 100)}%) but expected gain (${expectedGain}) < interruption cost (${interruptCost}) or inside hysteresis band.`
    );
  } else {
    // AtRisk or WillMiss: apply expected-cost + hysteresis + material-change + cooldown + final-call guard
    const costTriggered = expectedGain >= interruptCost && nextHysteresis === 'alerted';

    if ((costTriggered || finalCallTriggered) && materialChange && cooldownOk) {
      if (quietHoursActive && !isEscalation && !finalCallTriggered) {
        action = 'SUPPRESS';
        reasonCode = 'quiet_hours';
        reasons.push('Suppressed non-critical alert due to user quiet hours.');
      } else {
        action = isEscalation && history.lastAlertAt ? 'ESCALATE' : 'ALERT';
        urgency = finalCallTriggered || evaluation.verdict === 'WillMiss' ? 'critical' : 'high';
        reasonCode = finalCallTriggered ? 'final_call' : 'expected_cost';
        reasons.push(
          finalCallTriggered
            ? `Final-call guard triggered (τ_pnr=${Math.round(evaluation.tauPnrSec / 60)}m, p_miss=${Math.round(pMiss * 100)}%).`
            : `Expected gain (${expectedGain}) ≥ interruption cost (${interruptCost}) with p_miss=${Math.round(pMiss * 100)}% ≥ θ_hi=${Math.round(thetaHi * 100)}%.`
        );
      }
    } else if (!cooldownOk) {
      reasonCode = 'cooldown_active';
      reasons.push(`Cooldown active (${Math.round(elapsedSinceAlertSec)}s / ${params.alertCooldownSec}s) — preventing alert fatigue.`);
    } else if (!materialChange) {
      reasonCode = 'no_material_change';
      reasons.push(`Change in P(survive) (${Math.round(deltaP * 100)} pts) below material threshold (${Math.round(params.materialDeltaP * 100)} pts).`);
    } else {
      reasonCode = 'below_cost';
      reasons.push(`Expected gain (${expectedGain}) < interruption cost (${interruptCost}); holding alert.`);
    }
  }

  const stateHash = computeStateHash({
    journeyId: input.journey.journeyId,
    verdict: evaluation.verdict,
    pSurviveBucket: Math.round(evaluation.pSurvive * 20) / 20,
    confidence: evaluation.confidence,
    topAltId,
    reasonCode,
  });

  // Deduplication check against previous alert state hash
  if (action !== 'SUPPRESS' && history.lastAlertStateHash === stateHash) {
    action = 'SUPPRESS';
    urgency = 'none';
    reasons.push(`Duplicate stateHash ${stateHash} blocked by alert ledger idempotency.`);
  }

  const bestAlt = alternatives.find((a) => a.type !== 'stay');
  const altText = bestAlt
    ? `Next option: ${bestAlt.serviceName}${bestAlt.expectedExtraDelayMin < 900 ? ` (+${bestAlt.expectedExtraDelayMin}m)` : ''}.`
    : 'No viable onward service found today.';

  return {
    journeyId: input.journey.journeyId,
    action,
    urgency,
    stateHash,
    expectedGain,
    interruptCost,
    pMiss,
    thetaHi,
    thetaLo,
    finalCallTriggered,
    materialChange,
    cooldownOk,
    quietHoursActive,
    hysteresisState: nextHysteresis,
    reasons,
    alternatives,
    explanation: action === 'SUPPRESS' ? reasons.join(' ') : `${evaluation.headline}. ${altText} ${reasons[0] ?? ''}`,
    decidedAt: input.nowIso,
  };
}
