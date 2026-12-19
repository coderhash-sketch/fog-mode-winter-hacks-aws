import { DdbKeys } from '@fog-mode/api-types';
import { createAdaptersFromEnv, logJson, type RuntimeAdapters } from '@fog-mode/shared';

/**
 * Real AWS Lambda handler for Staleness Sweeper (EventBridge Scheduler every 2 min).
 * Queries GSI1-StaleBucket for active TrainState records, emits heartbeat_gap_sec
 * to CloudWatch, and triggers re-evaluation events when data goes stale.
 */
export function buildSweeperLambda(adapters?: RuntimeAdapters) {
  let cached: RuntimeAdapters | undefined = adapters;
  const getAdapters = () => (cached ??= createAdaptersFromEnv());

  return async () => {
    const a = getAdapters();
    const states = await a.storage.queryIndex('GSI1-StaleBucket', 'GSI1PK', 'STATE#ALL');
    const nowMs = Date.now();
    let maxGapSec = 0;
    let staleCount = 0;

    for (const s of states) {
      const sourceTs = String(s.data.sourceTs ?? s.data.ingestedAt ?? '');
      if (!sourceTs) continue;
      const gapSec = Math.max(0, Math.round((nowMs - Date.parse(sourceTs)) / 1000));
      if (gapSec > maxGapSec) maxGapSec = gapSec;
      if (gapSec >= 360) {
        staleCount++;
        const serviceId = String(s.data.serviceId ?? '');
        const serviceDate = String(s.data.serviceDate ?? '');
        if (serviceId && serviceDate) {
          await a.eventBus.publishEvent('TrainUpdated', {
            eventId: `sweep-${serviceId}-${Date.now()}`,
            source: 'staleness-sweeper',
            sourceTs,
            ingestedAt: new Date(nowMs).toISOString(),
            serviceId,
            serviceDate,
            stop: String(s.data.stopCode ?? ''),
            delayEstimateSec: Number(s.data.delaySec ?? 0),
            estimateKind: 'estimate',
            status: String(s.data.status ?? 'delayed'),
            version: Number(s.version ?? 1),
          });
        }
      }
    }

    await a.metrics.emitHeartbeatGap(maxGapSec);
    logJson('INFO', 'lambda.sweeper', 'Completed staleness sweep', {
      statesScanned: states.length,
      staleCount,
      maxGapSec,
    });
    return { statusCode: 200, statesScanned: states.length, staleCount, maxGapSec };
  };
}

export const handler = buildSweeperLambda();
