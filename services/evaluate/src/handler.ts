import { TrainUpdatedEventSchema } from '@fog-mode/api-types';
import { DdbKeys } from '@fog-mode/api-types';
import { FogModeRuntime, logJson } from '@fog-mode/shared';

/**
 * Evaluate Lambda (SQS consumer with DLQ, Blueprint Section 7.1–7.2).
 * Looks up affected journeys via the watch index and triggers probabilistic evaluation.
 */
export function createEvaluateHandler(runtime: FogModeRuntime) {
  return async (sqsEvent: { Records: Array<{ body: string }> }) => {
    const batchItemFailures: Array<{ itemIdentifier: string }> = [];
    for (let i = 0; i < sqsEvent.Records.length; i++) {
      const rec = sqsEvent.Records[i]!;
      try {
        const parsed = TrainUpdatedEventSchema.parse(JSON.parse(rec.body));
        const watch = DdbKeys.watchIndexPrefix(parsed.serviceId, parsed.serviceDate);
        const watchers = runtime.queryPrefix(watch.PK, watch.SKPrefix);
        for (const w of watchers) {
          const j = runtime.getJourneyByIdAnyUser(String(w.data.journeyId));
          if (j) runtime.evaluateAndDecide(j);
        }
        logJson('INFO', 'evaluate', 'Evaluated affected journeys', {
          serviceId: parsed.serviceId,
          affectedCount: watchers.length,
        });
      } catch (err) {
        logJson('ERROR', 'evaluate', 'Failed SQS record', { error: String(err) });
        batchItemFailures.push({ itemIdentifier: String(i) });
      }
    }
    return { batchItemFailures };
  };
}
