import { DdbKeys, TrainUpdatedEventSchema, type JourneyRecord } from '@fog-mode/api-types';
import { evaluateConnection, getStationConfig } from '@fog-mode/core';
import { createAdaptersFromEnv, logJson, type RuntimeAdapters } from '@fog-mode/shared';

/**
 * Real AWS Lambda handler for Evaluate Risk (SQS consumer with partial batch failure support).
 * Queries DynamoDB WatchIndex, evaluates affected journeys using @fog-mode/core,
 * persists updated risk state, and publishes RiskChanged to EventBridge.
 */
export function buildEvaluateLambda(adapters?: RuntimeAdapters) {
  let cached: RuntimeAdapters | undefined = adapters;
  const getAdapters = () => (cached ??= createAdaptersFromEnv());

  return async (sqsEvent: { Records: Array<{ messageId?: string; body: string }> }) => {
    const a = getAdapters();
    const batchItemFailures: Array<{ itemIdentifier: string }> = [];

    for (let i = 0; i < (sqsEvent.Records ?? []).length; i++) {
      const rec = sqsEvent.Records[i]!;
      const id = rec.messageId ?? String(i);
      try {
        const envelope = JSON.parse(rec.body);
        // EventBridge → SQS wraps event in { detail: ... }; support both wrapped and direct payloads
        const detail = envelope.detail ?? envelope;
        const ev = TrainUpdatedEventSchema.parse(detail);

        const watch = DdbKeys.watchIndexPrefix(ev.serviceId, ev.serviceDate);
        const watchers = await a.storage.queryPrefix(watch.PK, watch.SKPrefix);

        for (const w of watchers) {
          const userId = String(w.data.userId ?? '');
          const journeyId = String(w.data.journeyId ?? '');
          if (!userId || !journeyId) continue;

          const jKey = DdbKeys.journey(userId, journeyId);
          const jItem = await a.storage.getItem(jKey.PK, jKey.SK);
          if (!jItem) continue;
          const journey = jItem.data as unknown as JourneyRecord;

          const nowIso = new Date().toISOString();
          const leg1State = await a.storage.getItem(
            DdbKeys.trainState(journey.legs[0].serviceRef, journey.legs[0].serviceDate ?? journey.legs[0].depart.slice(0, 10)).PK,
            'LATEST'
          );
          const leg2State = await a.storage.getItem(
            DdbKeys.trainState(journey.legs[1].serviceRef, journey.legs[1].serviceDate ?? journey.legs[1].depart.slice(0, 10)).PK,
            'LATEST'
          );

          const toTrainStateInput = (rec: any) => {
            if (!rec?.data) return undefined;
            const d = rec.data;
            return {
              serviceId: String(d.serviceId ?? ''),
              serviceDate: String(d.serviceDate ?? ''),
              stop: String(d.stopCode ?? d.stop ?? ''),
              delayEstimateSec: Number(d.delayEstimateSec ?? d.delaySec ?? 0),
              estimateKind: (d.kind ?? d.estimateKind ?? 'estimate') as any,
              platform: d.platform,
              status: (d.status ?? 'on_time') as any,
              sourceTs: String(d.sourceTs ?? nowIso),
              version: Number(rec.version ?? d.version ?? 1),
              weatherCorrelation: d.weatherCorrelation,
              holdProbability: d.holdProbability,
              holdDurationSec: d.holdDurationSec,
              terminatedAtStop: d.terminatedAtStop,
            };
          };

          const evaluation = evaluateConnection({
            journey,
            station: getStationConfig(journey.interchange),
            nowIso,
            feedOutage: false,
            leg1State: toTrainStateInput(leg1State),
            leg2State: toTrainStateInput(leg2State),
          });

          const updated: JourneyRecord = {
            ...journey,
            pSurvive: evaluation.pSurvive,
            ci: evaluation.ci,
            confidence: evaluation.confidence,
            status: evaluation.verdict,
            dataAgeSec: evaluation.dataAgeSec,
            lastEvaluation: evaluation,
            updatedAt: nowIso,
          };

          await a.storage.putItem({
            ...jKey,
            ...DdbKeys.gsi2UserStatus(journey.userId, updated.status, journey.journeyId),
            EntityType: 'Journey',
            TTL: jItem.TTL,
            data: updated as unknown as Record<string, unknown>,
          });

          const pub = await a.eventBus.publishEvent('RiskChanged', {
            userId: journey.userId,
            journeyId: journey.journeyId,
            pSurvive: evaluation.pSurvive,
            ci: evaluation.ci,
            confidence: evaluation.confidence,
            verdict: evaluation.verdict,
            dataAgeSec: evaluation.dataAgeSec,
            evaluatedAt: nowIso,
            tauPnrSec: evaluation.tauPnrSec,
            reasons: evaluation.factors.map((f) => f.label),
          });
          if (!pub.ok) {
            throw new Error(`EventBridge RiskChanged publish failed: ${pub.error}`);
          }
        }

        logJson('INFO', 'lambda.evaluate', 'Evaluated WatchIndex journeys', {
          serviceId: ev.serviceId,
          watchersCount: watchers.length,
        });
        await a.metrics.emitCount('prediction_recalculations', watchers.length);
      } catch (err) {
        await a.metrics.emitCount('events_failed', 1);
        logJson('ERROR', 'lambda.evaluate', 'Failed SQS record — returning for retry/DLQ', {
          messageId: id,
          error: err instanceof Error ? err.message : String(err),
        });
        batchItemFailures.push({ itemIdentifier: id });
      }
    }

    return { batchItemFailures };
  };
}

export const handler = buildEvaluateLambda();
