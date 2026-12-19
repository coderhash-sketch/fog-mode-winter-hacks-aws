import type { PassengerProfile, StationConfig, TransferBreakdown } from '@fog-mode/api-types';
import { DEFAULT_PARAMETERS, type FogModeParameters } from './parameters';

/**
 * Adaptive Transfer-Time Intelligence (Blueprint Sections 8.4 & F8).
 *
 * Computes parametric log-normal parameters (mu_T, s_T) for platform-to-platform
 * transfer time T:
 *   T_median = (dist / speed) + stairs*p_stairs + lift_wait + find_platform
 *              all adjusted by passenger multipliers, crowding, lift outage,
 *              and late platform-change re-routing penalty.
 */
export interface TransferEstimate {
  muLog: number;
  sigmaLog: number;
  breakdown: TransferBreakdown;
}

const PACE_SPEED_MPS: Record<PassengerProfile['pace'], number> = {
  fast: 1.55,
  normal: 1.18,
  slow: 0.85,
  assisted: 0.62,
};

const LUGGAGE_MULTIPLIER: Record<PassengerProfile['luggage'], number> = {
  none: 1.0,
  light: 1.12,
  heavy: 1.38,
};

export function findPlatformEdge(station: StationConfig, fromPlatform: string, toPlatform: string) {
  if (fromPlatform === toPlatform) {
    return {
      from: fromPlatform,
      to: toPlatform,
      distanceM: 25,
      stairs: 0,
      requiresLift: false,
      baseFindSec: 15,
      crowdingFactor: 1.0,
    };
  }
  const direct = station.edges.find(
    (e) =>
      (e.from === fromPlatform && e.to === toPlatform) ||
      (e.from === toPlatform && e.to === fromPlatform)
  );
  if (direct) return direct;

  // Compute worst-case station-level prior when platform pair is unknown (Blueprint Section 9.5)
  const maxDist = Math.max(...station.edges.map((e) => e.distanceM), 280);
  const maxStairs = Math.max(...station.edges.map((e) => e.stairs), 2);
  const maxFind = Math.max(...station.edges.map((e) => e.baseFindSec), 75);
  return {
    from: fromPlatform,
    to: toPlatform,
    distanceM: maxDist,
    stairs: maxStairs,
    requiresLift: true,
    baseFindSec: maxFind,
    crowdingFactor: station.defaultCrowdFactor * 1.12,
  };
}

export function estimateTransferDistribution(opts: {
  station: StationConfig;
  fromPlatform?: string;
  toPlatform?: string;
  profile: PassengerProfile;
  platformChangedLate?: boolean;
  liftOutageOverride?: boolean;
  crowdFactorOverride?: number;
  params?: FogModeParameters;
}): TransferEstimate {
  const params = opts.params ?? DEFAULT_PARAMETERS;
  const fromPlat = opts.fromPlatform ?? opts.station.platforms[0]?.id ?? 'P7';
  const toPlat = opts.toPlatform ?? opts.station.platforms[opts.station.platforms.length - 1]?.id ?? 'P12';
  const unknownPlatform = !opts.fromPlatform || !opts.toPlatform;

  const edge = findPlatformEdge(opts.station, fromPlat, toPlat);
  const liftOutage = Boolean(opts.liftOutageOverride || opts.station.liftOutOfOrder);

  const speed = PACE_SPEED_MPS[opts.profile.pace] / (opts.profile.paceMultiplier ?? 1.0);
  const luggageMult = LUGGAGE_MULTIPLIER[opts.profile.luggage];
  const childrenMult = opts.profile.withChildren ? 1.22 : 1.0;
  const unfamiliarAdd = opts.profile.unfamiliarStation ? 65 : 0;
  const crowdMult = opts.crowdFactorOverride ?? (edge.crowdingFactor || opts.station.defaultCrowdFactor);

  // Lift outage detour multiplier for step-free passengers (Scenario S11)
  const stepFree = opts.profile.stepFree || opts.profile.pace === 'assisted';
  const effectiveDistanceM =
    stepFree && liftOutage ? edge.distanceM * 2.15 + 160 : stepFree ? edge.distanceM * 1.22 : edge.distanceM;

  const walkSec = (effectiveDistanceM / speed) * luggageMult * childrenMult * crowdMult;

  const stairsPenaltySec = stepFree
    ? 0
    : edge.stairs * (opts.profile.luggage === 'heavy' ? 42 : 24) * childrenMult;

  let liftWaitSec = 0;
  if (stepFree) {
    liftWaitSec = liftOutage
      ? 260 * crowdMult // Detour to alternate distant lift / assisted ramp
      : 68 * crowdMult;
  } else if (opts.profile.luggage === 'heavy' && edge.stairs >= 2 && !liftOutage) {
    liftWaitSec = 45 * crowdMult;
  }

  const findPlatformSec = (edge.baseFindSec + unfamiliarAdd) * (unknownPlatform ? 1.35 : 1.0);
  const platformChangePenaltySec = opts.platformChangedLate ? params.latePlatformPenaltySec : 0;

  const medianSec = Math.max(
    60,
    Math.round(walkSec + stairsPenaltySec + liftWaitSec + findPlatformSec + platformChangePenaltySec)
  );

  let sigmaLog = params.transferLogSigma;
  if (unknownPlatform) sigmaLog += 0.1;
  if (opts.platformChangedLate) sigmaLog += params.latePlatformSigmaAdd;
  if (stepFree && liftOutage) sigmaLog += 0.11;
  if (opts.profile.unfamiliarStation) sigmaLog += 0.05;

  const muLog = Math.log(medianSec);
  // 90th percentile of log-normal: exp(mu + 1.2816 * sigma)
  const p90Sec = Math.round(Math.exp(muLog + 1.2816 * sigmaLog));

  const notes: string[] = [];
  if (unknownPlatform) notes.push('Platform unassigned — using conservative station prior.');
  if (opts.platformChangedLate) notes.push(`Late platform change to ${toPlat} adds re-routing penalty.`);
  if (stepFree && liftOutage) notes.push('PRIMARY LIFT OUT OF ORDER — rerouted via extended step-free ramp.');
  else if (stepFree) notes.push('Step-free lift path selected.');
  if (opts.profile.luggage === 'heavy') notes.push('Heavy luggage slows stairs & lifts.');
  if (opts.profile.withChildren) notes.push('Accompanied pace buffer applied.');
  if (opts.profile.unfamiliarStation) notes.push('Wayfinding buffer added for unfamiliar station.');
  if (notes.length === 0) notes.push(`Direct route ${fromPlat} → ${toPlat} via main concourse.`);

  return {
    muLog,
    sigmaLog,
    breakdown: {
      fromPlatform: fromPlat,
      toPlatform: toPlat,
      medianSec,
      p90Sec,
      distanceM: Math.round(effectiveDistanceM),
      walkSec: Math.round(walkSec),
      stairsPenaltySec: Math.round(stairsPenaltySec),
      liftWaitSec: Math.round(liftWaitSec),
      findPlatformSec: Math.round(findPlatformSec),
      crowdMultiplier: Number(crowdMult.toFixed(2)),
      platformChangePenaltySec: Math.round(platformChangePenaltySec),
      stepFreeRouteUsed: stepFree,
      liftOutageActive: stepFree && liftOutage,
      routeNotes: notes.join(' '),
    },
  };
}

/**
 * Bayesian conjugate normal-normal update on log transfer time (Blueprint Section F8).
 * Lets the engine personalize mean/variance from observed passenger transfers.
 */
export function bayesianUpdateTransferPrior(
  priorMuLog: number,
  priorSigmaLog: number,
  observedTransferSec: number,
  obsSigmaLog = 0.22
): { muLog: number; sigmaLog: number } {
  const y = Math.log(Math.max(30, observedTransferSec));
  const priorPrec = 1 / (priorSigmaLog * priorSigmaLog);
  const obsPrec = 1 / (obsSigmaLog * obsSigmaLog);
  const postVar = 1 / (priorPrec + obsPrec);
  const postMu = postVar * (priorPrec * priorMuLog + obsPrec * y);
  return {
    muLog: postMu,
    sigmaLog: Math.sqrt(postVar),
  };
}
