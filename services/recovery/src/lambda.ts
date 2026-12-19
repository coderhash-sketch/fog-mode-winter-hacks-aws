import { DdbKeys, type JourneyRecord } from '@fog-mode/api-types';
import { getStationConfig, planRecovery } from '@fog-mode/core';
import { createAdaptersFromEnv, logJson, type RuntimeAdapters } from '@fog-mode/shared';

/**
 * Real AWS Lambda handler for Recovery Planner (EventBridge RiskChanged consumer).
 * Pre-warms ranked feasible recovery alternatives and persists them back to DynamoDB.
 */
export function buildRecoveryLambda(adapters?: RuntimeAdapters) {
  let cached: RuntimeAdapters | undefined = adapters;
  const getAdapters = () => (cached ??= createAdaptersFromEnv());

  return async (event: { detail?: { userId?: string; journeyId?: string }; userId?: string; journeyId?: string }) => {
    const a = getAdapters();
    const detail = event.detail ?? event;
    const userId = detail.userId;
    const journeyId = detail.journeyId;
    if (!userId || !journeyId) return { statusCode: 400, options: [] };

    const jKey = DdbKeys.journey(userId, journeyId);
    const jItem = await a.storage.getItem(jKey.PK, jKey.SK);
    if (!jItem) return { statusCode: 404, options: [] };
    const journey = jItem.data as unknown as JourneyRecord;
    if (!journey.lastEvaluation) return { statusCode: 200, options: [] };

    const plan = planRecovery({
      journey,
      evaluation: journey.lastEvaluation,
      station: getStationConfig(journey.interchange),
      nowIso: new Date().toISOString(),
    });

    journey.alternatives = plan.options;
    journey.tauPnrSec = plan.tauPnrSec;
    await a.storage.putItem({ ...jItem, data: journey as unknown as Record<string, unknown> });

    logJson('INFO', 'lambda.recovery', 'Persisted recovery plan to DynamoDB', {
      journeyId,
      optionsCount: plan.options.length,
      tauPnrSec: plan.tauPnrSec,
    });
    return { statusCode: 200, optionsCount: plan.options.length, tauPnrSec: plan.tauPnrSec };
  };
}

export const handler = buildRecoveryLambda();
