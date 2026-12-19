import type { CreateJourneyRequest } from '@fog-mode/api-types';
import { getStationConfig } from './stations';
import { findOptimalPlatformPath } from './pathfinding';

/**
 * Journey Validation Engine (Transformation Part 3.2).
 *
 * Strictly checks consistency before monitoring starts:
 *  - Leg 1 reaches the selected interchange station
 *  - Leg 2 departs from the same interchange station
 *  - Leg 2 departs after Leg 1 arrives (handles cross-midnight UTC ISO timestamps)
 *  - Service dates are valid
 *  - Scheduled transfer window vs Minimum Safe Transfer Time
 */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface JourneyValidationResult {
  valid: boolean;
  scheduledTransferMin: number;
  minimumSafeTransferMin: number;
  issues: ValidationIssue[];
  summary: string;
}

export function validateJourney(req: CreateJourneyRequest): JourneyValidationResult {
  const issues: ValidationIssue[] = [];
  const [leg1, leg2] = req.legs;
  const interchange = req.interchange.trim().toUpperCase();

  // 1. Origin != destination check
  if (leg1.from.toUpperCase() === leg1.to.toUpperCase()) {
    issues.push({
      code: 'SAME_LEG1_STATIONS',
      severity: 'error',
      field: 'legs[0]',
      message: `Leg 1 origin and destination cannot both be ${leg1.from}.`,
    });
  }
  if (leg2.from.toUpperCase() === leg2.to.toUpperCase()) {
    issues.push({
      code: 'SAME_LEG2_STATIONS',
      severity: 'error',
      field: 'legs[1]',
      message: `Leg 2 origin and destination cannot both be ${leg2.from}.`,
    });
  }

  // 2. Interchange compatibility
  if (leg1.to.toUpperCase() !== interchange) {
    issues.push({
      code: 'LEG1_INTERCHANGE_MISMATCH',
      severity: 'error',
      field: 'legs[0].to',
      message: `First train arrives at ${leg1.to}, which does not match interchange ${interchange}.`,
    });
  }
  if (leg2.from.toUpperCase() !== interchange) {
    issues.push({
      code: 'LEG2_INTERCHANGE_MISMATCH',
      severity: 'error',
      field: 'legs[1].from',
      message: `Connecting train departs from ${leg2.from}, which does not match interchange ${interchange}.`,
    });
  }

  // 3. Chronological ordering
  const l1Dep = Date.parse(leg1.depart);
  const l1Arr = Date.parse(leg1.arrive);
  const l2Dep = Date.parse(leg2.depart);
  const l2Arr = Date.parse(leg2.arrive);

  if (Number.isNaN(l1Dep) || Number.isNaN(l1Arr) || Number.isNaN(l2Dep) || Number.isNaN(l2Arr)) {
    issues.push({
      code: 'INVALID_TIMESTAMP',
      severity: 'error',
      field: 'legs',
      message: 'One or more scheduled departure/arrival timestamps are invalid ISO-8601 values.',
    });
  } else {
    if (l1Arr <= l1Dep) {
      issues.push({
        code: 'LEG1_TIME_ORDER',
        severity: 'error',
        field: 'legs[0]',
        message: 'Leg 1 arrival must be after its departure.',
      });
    }
    if (l2Arr <= l2Dep) {
      issues.push({
        code: 'LEG2_TIME_ORDER',
        severity: 'error',
        field: 'legs[1]',
        message: 'Leg 2 arrival must be after its departure.',
      });
    }
    if (l2Dep <= l1Arr) {
      issues.push({
        code: 'NEGATIVE_TRANSFER_WINDOW',
        severity: 'error',
        field: 'legs[1].depart',
        message: 'Connecting train is scheduled to depart before or at the same time as the first train arrives.',
      });
    }
  }

  const scheduledTransferMin = Number.isNaN(l2Dep - l1Arr) ? 0 : Math.max(0, (l2Dep - l1Arr) / 60_000);

  // 4. Minimum Safe Transfer Time via Dijkstra graph search
  const station = getStationConfig(interchange);
  const path = findOptimalPlatformPath({
    station,
    fromPlatform: leg1.platform ?? station.platforms[0]?.id ?? 'P4',
    toPlatform: leg2.platform ?? station.platforms[station.platforms.length - 1]?.id ?? 'P12',
    profile: req.profile,
    liftStatus: station.liftOutOfOrder ? 'out_of_order' : 'unverified',
  });
  const minimumSafeTransferMin = Number((path.minimumSafeTransferSec / 60).toFixed(1));

  if (scheduledTransferMin > 0 && scheduledTransferMin < minimumSafeTransferMin) {
    issues.push({
      code: 'TIGHT_TRANSFER_WINDOW',
      severity: 'warning',
      field: 'transfer',
      message: `Scheduled transfer (${scheduledTransferMin.toFixed(0)}m) is below the Minimum Safe Transfer Time (${minimumSafeTransferMin}m) for your profile.`,
    });
  }

  // 5. Honest incomplete-data communication
  if (!leg1.platform || !leg2.platform) {
    issues.push({
      code: 'PLATFORM_UNCONFIRMED',
      severity: 'warning',
      field: 'platform',
      message: 'Platform assignments are unconfirmed — using conservative station transfer assumptions.',
    });
  }
  if (req.profile.stepFree && path.liftStatus === 'unverified') {
    issues.push({
      code: 'LIFT_AVAILABILITY_UNVERIFIED',
      severity: 'warning',
      field: 'profile.stepFree',
      message: `Lift availability at ${station.name} is unverified — buffer added.`,
    });
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  const summary = hasErrors
    ? `Journey validation failed with ${issues.filter((i) => i.severity === 'error').length} error(s).`
    : issues.length > 0
      ? `Valid journey with ${issues.length} advisory note(s).`
      : `Valid journey — ${scheduledTransferMin.toFixed(0)}m transfer window meets Minimum Safe Transfer (${minimumSafeTransferMin}m).`;

  return {
    valid: !hasErrors,
    scheduledTransferMin: Number(scheduledTransferMin.toFixed(1)),
    minimumSafeTransferMin,
    issues,
    summary,
  };
}
