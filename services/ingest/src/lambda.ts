import { DdbKeys, TrainStateEventSchema } from '@fog-mode/api-types';
import { createAdaptersFromEnv, logJson, type RuntimeAdapters } from '@fog-mode/shared';

/**
 * Real AWS Lambda handler for Ingest & Normalise.
 * Validates schema, writes idempotent TrainEvent + monotonic TrainState to DynamoDB,
 * emits heartbeat_gap_sec metric to CloudWatch, and publishes TrainUpdated to EventBridge.
 */
export function buildIngestLambda(adapters?: RuntimeAdapters) {
  let cached: RuntimeAdapters | undefined = adapters;
  const getAdapters = () => (cached ??= createAdaptersFromEnv());

  return async (rawEvent: unknown) => {
    const a = getAdapters();
    const payload = typeof rawEvent === 'string' ? JSON.parse(rawEvent) : rawEvent;
    const parsed = TrainStateEventSchema.safeParse(payload);
    await a.metrics.emitCount('events_received', 1);
    if (!parsed.success) {
      await a.metrics.emitCount('ingest_malformed_events', 1);
      logJson('WARN', 'lambda.ingest', 'Schema validation failed', { issues: parsed.error.issues });
      return { statusCode: 400, accepted: false, reason: 'schema_validation_failed' };
    }

    const ev = parsed.data;
    const nowIso = new Date().toISOString();
    const ttl = Math.floor(Date.now() / 1000) + 14 * 86400;

    // 1. Idempotent raw event dedup via conditional Put on DynamoDB
    const evtKey = DdbKeys.trainEvent(ev.serviceId, ev.serviceDate, ev.sourceTs, `${ev.source}:${ev.eventId}`);
    const isNew = await a.storage.putItemIfAbsent({
      ...evtKey,
      EntityType: 'TrainEvent',
      TTL: ttl,
      data: { ...ev, ingestedAt: nowIso },
    });
    if (!isNew) {
      await a.metrics.emitCount('ingest_duplicate_events', 1);
      logJson('INFO', 'lambda.ingest', 'Duplicate event ignored', { eventId: ev.eventId, serviceId: ev.serviceId });
      return { statusCode: 200, accepted: false, reason: 'duplicate_event_id' };
    }

    // 2. Monotonic version conditional write on TrainState
    const stateKey = DdbKeys.trainState(ev.serviceId, ev.serviceDate);
    const updated = await a.storage.putTrainStateIfNewer(
      {
        ...stateKey,
        EntityType: 'TrainState',
        ...DdbKeys.gsi1StaleBucket(nowIso),
        TTL: ttl,
        data: { ...ev, ingestedAt: nowIso },
      },
      ev.version
    );
    if (!updated) {
      logJson('INFO', 'lambda.ingest', 'Stale out-of-order version ignored', {
        serviceId: ev.serviceId,
        incomingVersion: ev.version,
      });
      return { statusCode: 200, accepted: false, reason: 'stale_version' };
    }

    // 3. Emit CloudWatch freshness & processed metrics
    const gapSec = Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(ev.sourceTs)) / 1000));
    await a.metrics.emitHeartbeatGap(gapSec);
    await a.metrics.emitCount('events_processed', 1);

    // 4. Publish TrainUpdated to Amazon EventBridge
    const pub = await a.eventBus.publishEvent('TrainUpdated', {
      eventId: ev.eventId,
      source: ev.source,
      sourceTs: ev.sourceTs,
      ingestedAt: nowIso,
      serviceId: ev.serviceId,
      serviceDate: ev.serviceDate,
      stop: ev.stopCode,
      delayEstimateSec: ev.delaySec,
      estimateKind: ev.kind,
      platform: ev.platform,
      status: ev.status,
      version: ev.version,
      weatherCorrelation: ev.weatherCorrelation,
      holdProbability: ev.holdProbability,
      holdDurationSec: ev.holdDurationSec,
      terminatedAtStop: ev.terminatedAtStop,
    });
    if (!pub.ok) {
      logJson('ERROR', 'lambda.ingest', 'EventBridge publish failed', { error: pub.error });
      throw new Error(`EventBridge publish failed: ${pub.error}`);
    }

    logJson('INFO', 'lambda.ingest', 'Ingested and published TrainUpdated', {
      eventId: ev.eventId,
      serviceId: ev.serviceId,
      version: ev.version,
      ebEventId: pub.eventId,
    });
    return { statusCode: 200, accepted: true, eventId: pub.eventId, heartbeatGapSec: gapSec };
  };
}

export const handler = buildIngestLambda();
