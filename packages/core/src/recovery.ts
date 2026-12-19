import type {
  JourneyRecord,
  RecoveryOption,
  RiskEvaluation,
  StationConfig,
} from '@fog-mode/api-types';
import { getStationConfig, TIMETABLE_SERVICES } from './stations';
import { estimateTransferDistribution } from './transfer';
import { normalCdf } from './rng';

/**
 * Dynamic Recovery Planner (Blueprint Sections 8.9, F5).
 *
 * Enumerates feasible candidate onward services (same interchange + alternate
 * interchange where relevant), evaluates each via the transfer & delay model,
 * flags shared-fate fog risk so the planner never labels an equally delayed
 * backup train as "safe" (Scenario S9), and returns ranked options.
 */
export function planRecovery(opts: {
  journey: Pick<JourneyRecord, 'journeyId' | 'corridor' | 'legs' | 'interchange' | 'profile' | 'liftOutageOverride'>;
  evaluation: RiskEvaluation;
  station?: StationConfig;
  leg1DelaySec?: number;
  leg2Cancelled?: boolean;
  weatherCorrelation?: number;
  nowIso: string;
}): { options: RecoveryOption[]; tauPnrSec: number } {
  const station = opts.station ?? getStationConfig(opts.journey.interchange);
  const leg1 = opts.journey.legs[0];
  const leg2 = opts.journey.legs[1];
  const leg1SchedArrMs = Date.parse(leg1.arrive);
  const leg2SchedDepMs = Date.parse(leg2.depart);
  const leg2SchedArrMs = Date.parse(leg2.arrive);
  const leg1DelaySec = opts.leg1DelaySec ?? Math.max(0, opts.evaluation.slackSec - opts.evaluation.expectedMarginSec - opts.evaluation.transfer.medianSec);
  const expectedLeg1ArrMs = leg1SchedArrMs + leg1DelaySec * 1000;
  const fog = opts.weatherCorrelation ?? opts.evaluation.weatherCorrelation;
  const nowMs = Date.parse(opts.nowIso);

  // Anchor timetable offsets relative to 30 min before leg 1 scheduled arrival
  const anchorMs = leg1SchedArrMs - 30 * 60_000;

  const options: RecoveryOption[] = [];

  // Option 0: Stay on current booked Leg 2 (unless cancelled)
  if (!opts.leg2Cancelled) {
    options.push({
      optionId: `stay-${leg2.serviceRef}`,
      type: opts.evaluation.holdBoostProb > 0.08 ? 'wait_for_hold' : 'stay',
      serviceId: leg2.serviceRef,
      serviceName: leg2.serviceName ?? `Booked ${leg2.serviceRef}`,
      interchange: opts.journey.interchange,
      platform: opts.evaluation.transfer.toPlatform,
      departTime: leg2.depart,
      arriveDestTime: leg2.arrive,
      expectedExtraDelayMin: 0,
      pSurvive: opts.evaluation.pSurvive,
      confidence: opts.evaluation.confidence,
      changes: 0,
      costDelta: 0,
      headwayMin: leg2.headwayMin,
      sharedFateWarning: fog > 0.35,
      label: opts.evaluation.holdBoostProb > 0.08 ? 'Stay & wait for operator hold' : 'Stay on booked connection',
      reason:
        opts.evaluation.pSurvive >= 0.8
          ? 'High survival probability on booked train.'
          : opts.evaluation.holdBoostProb > 0.08
            ? `Operator hold adds +${Math.round(opts.evaluation.holdBoostProb * 100)} pts, but not guaranteed.`
            : `Only ${Math.round(opts.evaluation.pSurvive * 100)}% chance of making booked Leg 2.`,
    });
  }

  // Enumerate candidate timetable services for this corridor & destination
  const candidates = TIMETABLE_SERVICES.filter(
    (s) =>
      s.corridor === opts.journey.corridor &&
      s.serviceId !== leg2.serviceRef &&
      (s.to === leg2.to || s.interchange === opts.journey.interchange)
  );

  for (const svc of candidates) {
    const depMs = anchorMs + svc.departOffsetMin * 60_000;
    const arrMs = anchorMs + svc.arriveOffsetMin * 60_000;

    // Skip departures that already left before scheduled leg 2 unless alternate interchange
    if (depMs < leg2SchedDepMs - 5 * 60_000 && svc.interchange === opts.journey.interchange) {
      continue;
    }

    const candStation = getStationConfig(svc.interchange);
    const transferEst = estimateTransferDistribution({
      station: candStation,
      fromPlatform: opts.evaluation.transfer.fromPlatform,
      toPlatform: svc.platform,
      profile: opts.journey.profile,
      liftOutageOverride: opts.journey.liftOutageOverride,
    });

    // Under fog, backup services suffer correlated delays too (Blueprint Section S9)
    const fogDelaySec = fog > 0.2 ? fog * svc.fogExposure * 480 : 0;
    const effectiveDepMs = depMs + fogDelaySec * 1000 * 0.45;
    const effectiveArrMs = arrMs + fogDelaySec * 1000;
    const marginSec = (effectiveDepMs - expectedLeg1ArrMs) / 1000 - transferEst.breakdown.medianSec - 45;
    const marginSigma = Math.sqrt(
      Math.pow(opts.evaluation.effectiveSigma1Sec, 2) +
        Math.pow(transferEst.breakdown.p90Sec - transferEst.breakdown.medianSec, 2) +
        Math.pow(fog * 180, 2)
    );
    const pSurv = Math.max(0.02, Math.min(0.99, normalCdf(marginSec / Math.max(60, marginSigma))));

    // Shared-fate warning if fog degrades backup reliability
    const sharedFateWarning = fog > 0.35 && svc.fogExposure >= 0.6;
    const extraDelayMin = Math.max(0, Math.round((effectiveArrMs - leg2SchedArrMs) / 60_000));

    const isAltInterchange = svc.interchange !== opts.journey.interchange;
    options.push({
      optionId: `alt-${svc.serviceId}`,
      type: isAltInterchange ? 'reroute_interchange' : 'take_next',
      serviceId: svc.serviceId,
      serviceName: svc.serviceName,
      interchange: svc.interchange,
      platform: svc.platform,
      departTime: new Date(effectiveDepMs).toISOString(),
      arriveDestTime: new Date(effectiveArrMs).toISOString(),
      expectedExtraDelayMin: extraDelayMin,
      pSurvive: Number(pSurv.toFixed(3)),
      confidence: sharedFateWarning ? 'Low' : fog > 0.2 ? 'Medium' : opts.evaluation.confidence,
      changes: svc.changes,
      costDelta: svc.costDelta,
      headwayMin: svc.headwayMin,
      sharedFateWarning,
      label: isAltInterchange ? `Reroute via ${candStation.name}` : `Next service: ${svc.serviceName}`,
      reason: sharedFateWarning
        ? `Fog affects this corridor too (est. +${Math.round(fogDelaySec / 60)}m delay); not guaranteed safe.`
        : isAltInterchange
          ? `Alternate interchange reduces crowding; arrives +${extraDelayMin} min vs plan.`
          : `Arrives +${extraDelayMin} min vs booked plan with ${Math.round(pSurv * 100)}% survival.`,
    });
  }

  // Fallback honest message if no viable candidate exists (Blueprint US-3)
  const viable = options.filter((o) => o.pSurvive >= 0.25 && o.type !== 'stay');
  if (viable.length === 0 && (opts.leg2Cancelled || opts.evaluation.pSurvive < 0.3)) {
    options.push({
      optionId: 'no-viable-service',
      type: 'no_viable_service',
      serviceId: 'NONE',
      serviceName: 'No viable onward service today',
      interchange: opts.journey.interchange,
      expectedExtraDelayMin: 999,
      pSurvive: 0,
      confidence: 'Unknown',
      changes: 0,
      costDelta: 0,
      sharedFateWarning: fog > 0.3,
      label: 'No viable service today',
      reason: 'All remaining departures fall below safe feasibility threshold. Consider station assistance or taxi recovery.',
    });
  }

  // Rank: feasible options first, then earliest arrival at B (extraDelay), then risk, then changes
  options.sort((a, b) => {
    const aFeasible = a.pSurvive >= 0.55 ? 1 : 0;
    const bFeasible = b.pSurvive >= 0.55 ? 1 : 0;
    if (aFeasible !== bFeasible) return bFeasible - aFeasible;
    if (a.type === 'no_viable_service') return 1;
    if (b.type === 'no_viable_service') return -1;
    if (a.expectedExtraDelayMin !== b.expectedExtraDelayMin) {
      return a.expectedExtraDelayMin - b.expectedExtraDelayMin;
    }
    if (Math.abs(a.pSurvive - b.pSurvive) > 0.05) {
      return b.pSurvive - a.pSurvive;
    }
    return a.changes - b.changes;
  });

  // Compute Point-of-No-Return relative to best non-stay alternative
  const bestAlt = options.find((o) => o.type !== 'stay' && o.type !== 'no_viable_service');
  const pnrAnchorMs = bestAlt?.departTime
    ? Math.min(Date.parse(bestAlt.departTime), leg1SchedArrMs + leg1DelaySec * 1000)
    : leg1SchedArrMs + leg1DelaySec * 1000;
  const tauPnrSec = Math.max(-300, Math.round((pnrAnchorMs - nowMs) / 1000 - 240));

  return {
    options: options.slice(0, 5),
    tauPnrSec,
  };
}
