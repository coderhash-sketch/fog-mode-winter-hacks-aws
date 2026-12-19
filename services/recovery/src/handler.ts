import { getStationConfig, planRecovery } from '@fog-mode/core';
import { FogModeRuntime, logJson } from '@fog-mode/shared';

/**
 * Recovery Planner Lambda (Blueprint Section 7.2 & 8.9).
 * Pre-warms ranked recovery options whenever RiskChanged indicates rising risk.
 */
export function createRecoveryHandler(runtime: FogModeRuntime) {
  return async (event: { journeyId: string }) => {
    const journey = runtime.getJourneyByIdAnyUser(event.journeyId);
    if (!journey || !journey.lastEvaluation) {
      return { statusCode: 404, options: [] };
    }
    const plan = planRecovery({
      journey,
      evaluation: journey.lastEvaluation,
      station: getStationConfig(journey.interchange),
      nowIso: runtime.nowIso(),
    });
    journey.alternatives = plan.options;
    journey.tauPnrSec = plan.tauPnrSec;
    runtime.putJourney(journey);
    logJson('INFO', 'recovery', 'Warmed recovery alternatives', {
      journeyId: journey.journeyId,
      optionsCount: plan.options.length,
      tauPnrSec: plan.tauPnrSec,
    });
    return { statusCode: 200, ...plan };
  };
}
