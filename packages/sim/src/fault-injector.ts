import type { TrainStateEvent } from '@fog-mode/api-types';
import { createSeededRng } from '@fog-mode/core';

export interface FaultConfig {
  dropRate?: number; // [0, 1]
  duplicateRate?: number; // [0, 1]
  reorderRate?: number; // [0, 1]
  extraDelaySec?: number;
  killFeedAfterIdx?: number;
  seed?: string;
}

/**
 * Deterministic fault injector (Blueprint Section 9.7 & 11).
 * Drops, duplicates, reorders, delays events, and kills the feed to test resilience.
 */
export function injectFaults(events: TrainStateEvent[], config: FaultConfig): {
  events: TrainStateEvent[];
  droppedCount: number;
  duplicatedCount: number;
  reorderedCount: number;
  feedKilled: boolean;
} {
  const rng = createSeededRng(config.seed ?? 'fault-injector');
  const out: TrainStateEvent[] = [];
  let droppedCount = 0;
  let duplicatedCount = 0;
  let reorderedCount = 0;
  let feedKilled = false;

  for (let i = 0; i < events.length; i++) {
    if (config.killFeedAfterIdx !== undefined && i >= config.killFeedAfterIdx) {
      feedKilled = true;
      break;
    }

    const ev = events[i]!;
    if (config.dropRate && rng.bernoulli(config.dropRate)) {
      droppedCount++;
      continue;
    }

    const modified: TrainStateEvent = config.extraDelaySec
      ? { ...ev, delaySec: ev.delaySec + config.extraDelaySec }
      : ev;

    out.push(modified);

    if (config.duplicateRate && rng.bernoulli(config.duplicateRate)) {
      out.push({ ...modified });
      duplicatedCount++;
    }
  }

  if (config.reorderRate && out.length > 1) {
    for (let i = 0; i < out.length - 1; i++) {
      if (rng.bernoulli(config.reorderRate)) {
        const tmp = out[i]!;
        out[i] = out[i + 1]!;
        out[i + 1] = tmp;
        reorderedCount++;
      }
    }
  }

  return { events: out, droppedCount, duplicatedCount, reorderedCount, feedKilled };
}
