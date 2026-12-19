import { FogModeRuntime, logJson } from '@fog-mode/shared';

/**
 * Alert Policy Lambda (Blueprint Section 7.2 & 8.7).
 * Applies expected-cost policy + hysteresis + conditional put in Alert Ledger before SNS publish.
 */
export function createPolicyHandler(runtime: FogModeRuntime) {
  return async (event: { journeyId: string }) => {
    const journey = runtime.getJourneyByIdAnyUser(event.journeyId);
    if (!journey) return { statusCode: 404, reason: 'journey_not_found' };
    const { decision } = runtime.evaluateAndDecide(journey);
    logJson('INFO', 'policy', 'Alert policy decision recorded', {
      journeyId: journey.journeyId,
      action: decision.action,
      stateHash: decision.stateHash,
      expectedGain: decision.expectedGain,
      interruptCost: decision.interruptCost,
    });
    return { statusCode: 200, decision };
  };
}
