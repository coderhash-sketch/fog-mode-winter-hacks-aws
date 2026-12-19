import type { DataMode, TrainStateEvent } from '@fog-mode/api-types';
import { hashString } from '@fog-mode/core';

export * from './providers';

/**
 * TrainDataSource port interface (Blueprint Section 9.1).
 * All feeds (Simulator, Replay, Live Darwin-RDM) normalise into canonical TrainStateEvent.
 */
export interface TrainDataSource {
  readonly name: string;
  readonly mode: DataMode;
  isHealthy(): boolean;
  readEvents(cursor?: string): Promise<TrainStateEvent[]>;
}

/** Primary demo adapter: synthetic scenario events. */
export class SimulatorAdapter implements TrainDataSource {
  readonly name = 'simulator';
  readonly mode: DataMode = 'SIMULATED';
  private healthy = true;
  private queue: TrainStateEvent[] = [];

  setHealthy(healthy: boolean): void {
    this.healthy = healthy;
  }

  enqueue(event: TrainStateEvent): void {
    this.queue.push(event);
  }

  isHealthy(): boolean {
    return this.healthy;
  }

  async readEvents(): Promise<TrainStateEvent[]> {
    if (!this.healthy) return [];
    const batch = this.queue;
    this.queue = [];
    return batch;
  }
}

/** Recorded/synthetic event log replay adapter. */
export class ReplayAdapter implements TrainDataSource {
  readonly name = 'replay';
  readonly mode: DataMode = 'REPLAY';
  private index = 0;

  constructor(private readonly events: TrainStateEvent[]) {}

  isHealthy(): boolean {
    return true;
  }

  async readEvents(cursor?: string): Promise<TrainStateEvent[]> {
    const start = cursor ? Number(cursor) : this.index;
    const slice = this.events.slice(start);
    this.index = this.events.length;
    return slice;
  }

  reset(): void {
    this.index = 0;
  }
}

/**
 * Raw UK National Rail Darwin Push Port v18 subset schema (JSON representation).
 * Blueprint Section 3.2 & 9.1: RDM offers Kafka JSON/Avro/XML with 60s heartbeats.
 * Disabled by default behind DARWIN_ENABLED feature flag when credentials are absent.
 */
export interface DarwinPushPortMessage {
  rid: string;
  ssd: string; // YYYY-MM-DD service date
  tpl: string; // TIPLOC / station code
  seq: number;
  pta?: string; // planned time of arrival
  ptd?: string; // planned time of departure
  eta?: string; // estimated time of arrival
  etd?: string; // estimated time of departure
  ata?: string; // actual time of arrival
  plat?: string;
  can?: boolean;
  ts: string; // ISO source timestamp
  delaySec?: number;
}

export function normaliseDarwinMessage(msg: DarwinPushPortMessage, version: number): TrainStateEvent {
  const kind = msg.can ? 'cancel' : msg.ata ? 'actual' : msg.eta || msg.etd ? 'estimate' : 'schedule';
  const time = msg.ata ?? msg.eta ?? msg.etd ?? msg.pta ?? msg.ptd ?? msg.ts;
  const eventId = `darwin-${hashString(`${msg.rid}|${msg.tpl}|${msg.ts}|${msg.plat ?? ''}|${kind}`)}`;
  return {
    source: 'darwin-rdm',
    eventId,
    serviceId: msg.rid,
    serviceDate: msg.ssd,
    stopSeq: msg.seq,
    stopCode: msg.tpl,
    kind,
    time,
    delaySec: msg.delaySec ?? 0,
    platform: msg.plat,
    status: msg.can ? 'cancelled' : (msg.delaySec ?? 0) > 60 ? 'delayed' : 'on_time',
    sourceTs: msg.ts,
    ingestedAt: new Date().toISOString(),
    version,
    sourceQuality: 0.92,
  };
}

/**
 * Feature-flagged Live Darwin-RDM adapter.
 * Honest runtime behaviour: reports unavailable unless explicit RDM credentials
 * are supplied, so the fallback chain cleanly drops to REPLAY or SIMULATED.
 */
export class LiveDarwinAdapter implements TrainDataSource {
  readonly name = 'darwin-rdm';
  readonly mode: DataMode = 'LIVE';

  constructor(
    private readonly config: {
      enabled: boolean;
      endpoint?: string;
      apiKey?: string;
    }
  ) {}

  isHealthy(): boolean {
    return Boolean(this.config.enabled && this.config.endpoint && this.config.apiKey);
  }

  async readEvents(): Promise<TrainStateEvent[]> {
    if (!this.isHealthy()) {
      // Honest degradation — never fabricate live data
      return [];
    }
    // Live Kafka consumer runs as a Fargate task or poller (ADR-006), pushing into Ingest.
    return [];
  }
}

/** Fallback chain selector (Blueprint Section 9.8). */
export function resolveActiveDataSource(candidates: TrainDataSource[]): {
  source: TrainDataSource;
  mode: DataMode;
  fallbackReason?: string;
} {
  for (const c of candidates) {
    if (c.isHealthy()) {
      return {
        source: c,
        mode: c.mode,
        fallbackReason: c === candidates[0] ? undefined : `Primary feed unavailable — fell back to ${c.mode}.`,
      };
    }
  }
  const fallback = candidates[candidates.length - 1] ?? new SimulatorAdapter();
  return {
    source: fallback,
    mode: 'SCHEDULE-ONLY',
    fallbackReason: 'All live/replay feeds unavailable — degraded to schedule-only mode.',
  };
}
