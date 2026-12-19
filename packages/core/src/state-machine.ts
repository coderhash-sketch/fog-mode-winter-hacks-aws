import type { JourneyStatus } from '@fog-mode/api-types';

/**
 * Journey State Machine with hysteresis & dwell protection (Blueprint Section 7.4).
 */
const ALLOWED_TRANSITIONS: Record<JourneyStatus, JourneyStatus[]> = {
  Planned: ['Monitoring', 'Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Cancelled'],
  Monitoring: ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Cancelled'],
  Safe: ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Completed', 'Cancelled'],
  Tight: ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Completed', 'Cancelled'],
  AtRisk: ['Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Recovering', 'Completed', 'Cancelled'],
  WillMiss: ['WillMiss', 'AtRisk', 'Recovering', 'Unknown', 'Cancelled'],
  Unknown: ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown', 'Cancelled'],
  Recovering: ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Recovering', 'Completed', 'Cancelled'],
  Completed: ['Completed'],
  Cancelled: ['Cancelled'],
};

export function transitionJourneyStatus(opts: {
  current: JourneyStatus;
  proposed: JourneyStatus;
  pSurvive: number;
  selectedAlternative?: boolean;
}): JourneyStatus {
  if (opts.current === 'Completed' || opts.current === 'Cancelled') {
    return opts.current;
  }
  if (opts.selectedAlternative) {
    return 'Recovering';
  }

  const allowed = ALLOWED_TRANSITIONS[opts.current];
  if (!allowed.includes(opts.proposed)) {
    return opts.current;
  }

  // Hysteresis against flapping between AtRisk and Tight
  if (opts.current === 'AtRisk' && opts.proposed === 'Tight' && opts.pSurvive < 0.68) {
    return 'AtRisk';
  }
  // Hysteresis between Tight and Safe
  if (opts.current === 'Tight' && opts.proposed === 'Safe' && opts.pSurvive < 0.87) {
    return 'Tight';
  }

  return opts.proposed;
}
