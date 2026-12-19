import { TrainStateEventSchema } from '@fog-mode/api-types';
import { FogModeRuntime, logJson } from '@fog-mode/shared';

/**
 * Ingest & Normalise Lambda handler (Blueprint Section 7.2 & 9.3).
 * Thin shell over the shared single-table runtime / AWS DynamoDB + EventBridge ports.
 */
export function createIngestHandler(runtime: FogModeRuntime) {
  return async (event: unknown) => {
    const parsed = TrainStateEventSchema.safeParse(event);
    if (!parsed.success) {
      runtime.dlq.push({ ts: runtime.nowIso(), reason: parsed.error.message, raw: event });
      logJson('WARN', 'ingest', 'Malformed event routed to DLQ', { issues: parsed.error.issues });
      return { statusCode: 400, accepted: false, reason: 'schema_validation_failed' };
    }
    const result = runtime.ingestEvent(parsed.data);
    logJson('INFO', 'ingest', 'Processed TrainStateEvent', {
      eventId: parsed.data.eventId,
      serviceId: parsed.data.serviceId,
      version: parsed.data.version,
      accepted: result.accepted,
      reason: result.reason,
      fanOutCount: result.affectedJourneyIds.length,
    });
    return { statusCode: 200, ...result };
  };
}
