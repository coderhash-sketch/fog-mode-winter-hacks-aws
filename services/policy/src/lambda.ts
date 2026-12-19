import { DdbKeys, type JourneyRecord } from '@fog-mode/api-types';
import { decideAlert } from '@fog-mode/core';
import { createAdaptersFromEnv, logJson, type RuntimeAdapters } from '@fog-mode/shared';

/**
 * Real AWS Lambda handler for Alert Policy (EventBridge RiskChanged consumer).
 * Applies expected-cost policy + hysteresis + conditional DynamoDB AlertLedger Put
 * before publishing to Amazon SNS. Explicitly logs deliveryConfirmed: false until
 * downstream delivery receipt arrives.
 */
export function buildPolicyLambda(adapters?: RuntimeAdapters) {
  let cached: RuntimeAdapters | undefined = adapters;
  const getAdapters = () => (cached ??= createAdaptersFromEnv());

  return async (event: { detail?: { userId?: string; journeyId?: string }; userId?: string; journeyId?: string }) => {
    const a = getAdapters();
    const detail = event.detail ?? event;
    const userId = detail.userId;
    const journeyId = detail.journeyId;
    if (!userId || !journeyId) {
      return { statusCode: 400, reason: 'missing_user_or_journey_id' };
    }

    const jKey = DdbKeys.journey(userId, journeyId);
    const jItem = await a.storage.getItem(jKey.PK, jKey.SK);
    if (!jItem) return { statusCode: 404, reason: 'journey_not_found' };
    const journey = jItem.data as unknown as JourneyRecord;
    if (!journey.lastEvaluation) return { statusCode: 200, action: 'SUPPRESS', reason: 'no_evaluation' };

    const nowIso = new Date().toISOString();
    const decision = decideAlert({
      journey,
      evaluation: journey.lastEvaluation,
      alternatives: journey.alternatives ?? [],
      history: {
        hysteresisState: journey.hysteresisState,
        lastAlertAt: journey.lastAlertAt,
        lastAlertPSurvive: journey.lastAlertPSurvive,
        lastAlertVerdict: journey.lastAlertVerdict,
        lastAlertStateHash: journey.lastAlertStateHash,
        recentAlertsCount: journey.recentAlertsCount,
      },
      nowIso,
    });

    if (decision.action === 'SUPPRESS') {
      logJson('INFO', 'lambda.policy', 'Alert suppressed by policy', {
        journeyId,
        reasons: decision.reasons,
      });
      return { statusCode: 200, action: 'SUPPRESS', stateHash: decision.stateHash };
    }

    // Conditional idempotent AlertLedger Put — prevents duplicate alerts across retries/lambdas
    const ledgerKey = {
      PK: `ALERTLEDGER#${journeyId}`,
      SK: `HASH#${decision.stateHash}`,
    };
    const claimed = await a.storage.putItemIfAbsent({
      ...ledgerKey,
      EntityType: 'AlertLedger',
      TTL: Math.floor(Date.now() / 1000) + 30 * 86400,
      data: {
        decision: decision.action,
        urgency: decision.urgency,
        stateHash: decision.stateHash,
        channels: journey.notify.channels,
        status: 'CLAIMED',
        createdAt: nowIso,
      },
    });
    if (!claimed) {
      logJson('INFO', 'lambda.policy', 'Duplicate alert blocked by DynamoDB AlertLedger', {
        journeyId,
        stateHash: decision.stateHash,
      });
      return { statusCode: 200, action: 'DEDUPED', stateHash: decision.stateHash };
    }

    // Publish to Amazon SNS (deliveryConfirmed remains false until carrier receipt!)
    const pub = await a.notifier.publishAlert({
      journeyId,
      userId,
      urgency: decision.urgency,
      headline: journey.lastEvaluation.headline,
      explanation: decision.explanation,
      stateHash: decision.stateHash,
      channels: journey.notify.channels,
      alternatives: decision.alternatives,
    });

    await a.storage.putItem({
      ...ledgerKey,
      EntityType: 'AlertLedger',
      TTL: Math.floor(Date.now() / 1000) + 30 * 86400,
      data: {
        decision: decision.action,
        urgency: decision.urgency,
        stateHash: decision.stateHash,
        channels: journey.notify.channels,
        publishStatus: pub.status,
        messageId: pub.messageId,
        deliveryConfirmed: pub.deliveryConfirmed,
        note: pub.note,
        error: pub.error,
        updatedAt: new Date().toISOString(),
      },
    });

    if (pub.status === 'FAILED') {
      await a.metrics.emitCount('sns_publish_failures', 1);
      logJson('ERROR', 'lambda.policy', 'SNS publish failed', { journeyId, error: pub.error });
      return { statusCode: 502, action: 'FAILED', publish: pub };
    }

    journey.lastAlertAt = nowIso;
    journey.lastAlertPSurvive = journey.lastEvaluation.pSurvive;
    journey.lastAlertVerdict = journey.lastEvaluation.verdict;
    journey.lastAlertStateHash = decision.stateHash;
    journey.hysteresisState = decision.hysteresisState;
    journey.recentAlertsCount = (journey.recentAlertsCount ?? 0) + 1;
    await a.storage.putItem({ ...jItem, data: journey as unknown as Record<string, unknown> });

    await a.metrics.emitCount('alerts_generated', 1);
    logJson('INFO', 'lambda.policy', 'Alert published to SNS topic', {
      journeyId,
      messageId: pub.messageId,
      deliveryConfirmed: pub.deliveryConfirmed,
    });
    return { statusCode: 200, action: decision.action, publish: pub };
  };
}

export const handler = buildPolicyLambda();
