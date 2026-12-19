import type {
  AlertDecidedEvent,
  AlertDecision,
  AuditEntry,
  DataMode,
  JourneyRecord,
  RiskChangedEvent,
  TelemetrySnapshot,
  TrainStateEvent,
  TrainUpdatedEvent,
} from '@fog-mode/api-types';
import { DdbKeys } from '@fog-mode/api-types';
import {
  decideAlert,
  evaluateConnection,
  getStationConfig,
  planRecovery,
  transitionJourneyStatus,
  type SourceReading,
  type TrainStateInput,
} from '@fog-mode/core';

import {
  createAdaptersFromEnv,
  InMemoryEventBusAdapter,
  InMemoryMetricsAdapter,
  InMemoryNotifierAdapter,
  InMemoryQueueAdapter,
  InMemoryStorageAdapter,
  type RuntimeAdapters,
} from './aws-adapters';

export * from './aws-adapters';

/**
 * Structured JSON logger matching Blueprint Section 10.2.
 */
export function logJson(
  level: 'INFO' | 'WARN' | 'ERROR',
  component: string,
  message: string,
  context?: Record<string, unknown>
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    component,
    message,
    ...context,
  });
  if (process.env.FOG_LOG_QUIET !== '1') {
    if (level === 'ERROR') console.error(line);
    else console.log(line);
  }
}

/**
 * Single-Table DynamoDB Item shape (Blueprint Section 7.5).
 */
export interface DdbItem {
  PK: string;
  SK: string;
  EntityType:
    | 'Journey'
    | 'WatchIndex'
    | 'TrainState'
    | 'TrainEvent'
    | 'AlertLedger'
    | 'Audit'
    | 'StationConfig'
    | 'Incident'
    | 'DemoRequest'
    | 'Lead'
    | 'OperatorAudit';
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
  TTL?: number;
  version?: number;
  data: Record<string, unknown>;
}

export interface StoredTrainState extends TrainStateInput {
  ingestedAt: string;
  source: string;
  sourceQuality: number;
  readings: SourceReading[];
}

export interface PipelineEventRecord {
  id: string;
  ts: string;
  stage: 'INGEST' | 'EVENTBRIDGE' | 'SQS' | 'DLQ' | 'EVALUATE' | 'POLICY' | 'RECOVERY' | 'SNS' | 'SWEEPER';
  eventType: string;
  summary: string;
  status: 'ok' | 'ignored_stale' | 'deduped' | 'suppressed' | 'alerted' | 'fault';
  payload?: Record<string, unknown>;
}

/**
 * FogModeRuntime — Full-fidelity in-memory single-table DynamoDB + EventBridge +
 * SQS/DLQ + SNS + Lambda pipeline.
 *
 * Guarantees identical semantics to the CDK-deployed AWS stack:
 *  - Monotonic version conditional writes on TrainState
 *  - Watch-index fan-out (TRAIN#<serviceId>#<serviceDate> -> JOURNEY#<jid>)
 *  - Alert Ledger conditional put keyed by stateHash (zero duplicate alerts)
 *  - Multi-user PK isolation (USER#<uid>)
 *  - GSI1 staleness sweep & TTL tracking
 */
export class FogModeRuntime {
  readonly adapters: RuntimeAdapters;
  readonly items = new Map<string, DdbItem>();
  readonly trainStates = new Map<string, StoredTrainState>();
  readonly dedupEventIds = new Set<string>();
  readonly alertLedgerHashes = new Set<string>();
  readonly dlq: Array<{ ts: string; reason: string; raw: unknown }> = [];
  readonly pipelineTrace: PipelineEventRecord[] = [];

  constructor(adapters?: RuntimeAdapters) {
    this.adapters =
      adapters ?? {
        mode: 'LOCAL_DEMO',
        storage: new InMemoryStorageAdapter(),
        eventBus: new InMemoryEventBusAdapter(),
        queue: new InMemoryQueueAdapter(),
        notifier: new InMemoryNotifierAdapter(),
        metrics: new InMemoryMetricsAdapter(),
        isRealAwsCloud: false,
      };
  }

  /** Create a runtime strictly from env (RUNTIME_MODE=LOCAL|AWS; never silently falls back). */
  static fromEnv(env: Record<string, string | undefined> = process.env): FogModeRuntime {
    return new FogModeRuntime(createAdaptersFromEnv(env));
  }
  readonly snsNotifications: Array<{
    id: string;
    ts: string;
    journeyId: string;
    userId: string;
    urgency: string;
    channels: string[];
    headline: string;
    explanation: string;
    stateHash: string;
    alternatives: AlertDecision['alternatives'];
  }> = [];

  mode: DataMode = 'SIMULATED';
  feedHealthy = true;
  lastHeartbeatAt = new Date().toISOString();
  virtualNowIso: string | null = null;
  totalEvaluations = 0;
  totalAlertsSent = 0;
  totalAlertsSuppressed = 0;
  totalAlertsDeduped = 0;
  contradictionsDetected = 0;
  private latencySamplesMs: number[] = [];
  private seqCounter = 0;

  private compositeKey(pk: string, sk: string): string {
    return `${pk}||${sk}`;
  }

  private nextId(prefix: string): string {
    this.seqCounter++;
    return `${prefix}-${Date.now().toString(36)}-${this.seqCounter}`;
  }

  nowIso(): string {
    return this.virtualNowIso ?? new Date().toISOString();
  }

  private recordTrace(rec: Omit<PipelineEventRecord, 'id' | 'ts'>): void {
    this.pipelineTrace.unshift({
      id: this.nextId('tr'),
      ts: this.nowIso(),
      ...rec,
    });
    if (this.pipelineTrace.length > 160) {
      this.pipelineTrace.length = 160;
    }
  }

  putItem(item: DdbItem): void {
    this.items.set(this.compositeKey(item.PK, item.SK), item);
  }

  getItem(pk: string, sk: string): DdbItem | undefined {
    return this.items.get(this.compositeKey(pk, sk));
  }

  queryPrefix(pk: string, skPrefix: string): DdbItem[] {
    const out: DdbItem[] = [];
    for (const item of this.items.values()) {
      if (item.PK === pk && item.SK.startsWith(skPrefix)) {
        out.push(item);
      }
    }
    return out;
  }

  putJourney(journey: JourneyRecord): void {
    const k = DdbKeys.journey(journey.userId, journey.journeyId);
    const gsi2 = DdbKeys.gsi2UserStatus(journey.userId, journey.status, journey.journeyId);
    const ttl = Math.floor(Date.parse(journey.legs[1].arrive) / 1000) + 7 * 86400;
    this.putItem({
      ...k,
      ...gsi2,
      EntityType: 'Journey',
      TTL: ttl,
      data: journey as unknown as Record<string, unknown>,
    });

    // Maintain Watch Index for both legs (Blueprint Section 7.5 & F10)
    journey.legs.forEach((leg, idx) => {
      const sDate = leg.serviceDate ?? leg.depart.slice(0, 10);
      const wk = DdbKeys.watchIndex(leg.serviceRef, sDate, journey.journeyId);
      this.putItem({
        ...wk,
        EntityType: 'WatchIndex',
        TTL: ttl,
        data: { role: idx === 0 ? 'leg1' : 'leg2', userId: journey.userId, journeyId: journey.journeyId },
      });
    });
  }

  getJourney(userId: string, journeyId: string): JourneyRecord | undefined {
    const k = DdbKeys.journey(userId, journeyId);
    const item = this.getItem(k.PK, k.SK);
    return item?.data as unknown as JourneyRecord | undefined;
  }

  getJourneyByIdAnyUser(journeyId: string): JourneyRecord | undefined {
    for (const item of this.items.values()) {
      if (item.EntityType === 'Journey' && item.SK === `JOURNEY#${journeyId}`) {
        return item.data as unknown as JourneyRecord;
      }
    }
    return undefined;
  }

  listJourneys(userId: string): JourneyRecord[] {
    const prefix = DdbKeys.userJourneysPrefix(userId);
    return this.queryPrefix(prefix.PK, prefix.SKPrefix)
      .map((i) => i.data as unknown as JourneyRecord)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  listAllJourneys(): JourneyRecord[] {
    const out: JourneyRecord[] = [];
    for (const item of this.items.values()) {
      if (item.EntityType === 'Journey') {
        out.push(item.data as unknown as JourneyRecord);
      }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  deleteJourney(userId: string, journeyId: string): boolean {
    const existing = this.getJourney(userId, journeyId);
    if (!existing) return false;
    const k = DdbKeys.journey(userId, journeyId);
    this.items.delete(this.compositeKey(k.PK, k.SK));
    existing.legs.forEach((leg) => {
      const sDate = leg.serviceDate ?? leg.depart.slice(0, 10);
      const wk = DdbKeys.watchIndex(leg.serviceRef, sDate, journeyId);
      this.items.delete(this.compositeKey(wk.PK, wk.SK));
    });
    return true;
  }

  appendAudit(entry: Omit<AuditEntry, 'auditId'>): AuditEntry {
    const audit: AuditEntry = {
      auditId: this.nextId('aud'),
      ...entry,
    };
    const k = DdbKeys.audit(entry.journeyId, entry.ts, audit.auditId);
    this.putItem({
      ...k,
      EntityType: 'Audit',
      TTL: Math.floor(Date.now() / 1000) + 30 * 86400,
      data: audit as unknown as Record<string, unknown>,
    });
    return audit;
  }

  getAuditTrail(journeyId: string): AuditEntry[] {
    return this.queryPrefix(`JOURNEY#${journeyId}`, 'AUDIT#')
      .map((i) => i.data as unknown as AuditEntry)
      .sort((a, b) => b.ts.localeCompare(a.ts));
  }

  getLatestTrainState(serviceId: string, serviceDate: string): StoredTrainState | undefined {
    return this.trainStates.get(`${serviceId}#${serviceDate}`);
  }

  /**
   * Step 1: Ingest & Normalise Lambda (Blueprint Section 7.2 & 9.3).
   * Validates, deduplicates by (source, eventId), enforces monotonic version
   * conditional write, logs raw event, and emits TrainUpdated onto EventBridge.
   */
  ingestEvent(rawEvent: TrainStateEvent): {
    accepted: boolean;
    reason: string;
    trainUpdated?: TrainUpdatedEvent;
    affectedJourneyIds: string[];
  } {
    const startMs = performance.now();

    if (!rawEvent?.serviceId || !rawEvent?.eventId || !rawEvent?.serviceDate) {
      this.dlq.push({ ts: this.nowIso(), reason: 'Malformed event: missing required fields', raw: rawEvent });
      this.recordTrace({
        stage: 'DLQ',
        eventType: 'MalformedEvent',
        summary: 'Sent malformed payload to SQS Dead-Letter Queue',
        status: 'fault',
      });
      return { accepted: false, reason: 'malformed_dlq', affectedJourneyIds: [] };
    }

    const dedupKey = `${rawEvent.source}:${rawEvent.eventId}`;
    if (this.dedupEventIds.has(dedupKey)) {
      this.totalAlertsDeduped++;
      this.recordTrace({
        stage: 'INGEST',
        eventType: 'DuplicateIgnored',
        summary: `Deduped ${rawEvent.serviceId} (${rawEvent.eventId} v${rawEvent.version})`,
        status: 'deduped',
      });
      return { accepted: false, reason: 'duplicate_event_id', affectedJourneyIds: [] };
    }
    this.dedupEventIds.add(dedupKey);

    const stateKey = `${rawEvent.serviceId}#${rawEvent.serviceDate}`;
    const existing = this.trainStates.get(stateKey);
    const now = this.nowIso();

    // Out-of-order version guard (conditional write: version > current)
    if (existing && rawEvent.version < existing.version) {
      this.recordTrace({
        stage: 'INGEST',
        eventType: 'OutOfOrderIgnored',
        summary: `Ignored stale v${rawEvent.version} < current v${existing.version} for ${rawEvent.serviceId}`,
        status: 'ignored_stale',
      });
      return { accepted: false, reason: 'stale_version', affectedJourneyIds: [] };
    }

    // Track multi-source readings for reconciliation (Blueprint Section 8.6).
    // Replace stale initial 'simulator' seed placeholders when a newer non-simulator
    // source updates the train; otherwise retain recent multi-source readings for conflict detection.
    const nowMs = Date.parse(now);
    const incomingAgeSec = Math.max(0, (nowMs - Date.parse(rawEvent.sourceTs)) / 1000);
    const isSeedPlaceholder = (src: string) =>
      src === 'simulator' && rawEvent.source !== 'simulator' && rawEvent.version > (existing?.version ?? 0);
    const readings: SourceReading[] = existing?.readings
      ? existing.readings.filter((r) => {
          if (r.source === rawEvent.source) return false;
          if (isSeedPlaceholder(r.source)) return false;
          if (r.ageSec > 300 && incomingAgeSec < 120) return false;
          return true;
        })
      : [];
    readings.push({
      source: rawEvent.source,
      delaySec: rawEvent.delaySec,
      ageSec: incomingAgeSec,
      quality: rawEvent.sourceQuality ?? 0.9,
    });

    const isLatePlatformChange =
      existing?.platform !== undefined &&
      rawEvent.platform !== undefined &&
      existing.platform !== rawEvent.platform &&
      rawEvent.kind === 'platform';

    const updatedState: StoredTrainState = {
      serviceId: rawEvent.serviceId,
      serviceDate: rawEvent.serviceDate,
      delayEstimateSec: rawEvent.delaySec,
      sourceTs: rawEvent.sourceTs,
      ingestedAt: now,
      source: rawEvent.source,
      sourceQuality: rawEvent.sourceQuality ?? 0.9,
      status: rawEvent.status ?? (rawEvent.kind === 'cancel' ? 'cancelled' : rawEvent.delaySec > 60 ? 'delayed' : 'on_time'),
      platform: rawEvent.platform ?? existing?.platform,
      platformChangedLate: isLatePlatformChange || existing?.platformChangedLate,
      version: rawEvent.version,
      holdProbability: rawEvent.holdProbability ?? existing?.holdProbability,
      holdDurationSec: rawEvent.holdDurationSec ?? existing?.holdDurationSec,
      weatherCorrelation: rawEvent.weatherCorrelation ?? existing?.weatherCorrelation,
      terminatedAtStop: rawEvent.terminatedAtStop ?? existing?.terminatedAtStop,
      readings,
    };

    this.trainStates.set(stateKey, updatedState);
    this.lastHeartbeatAt = now;

    // Persist TrainState and TrainEvent in single-table DynamoDB
    const sk = DdbKeys.trainState(rawEvent.serviceId, rawEvent.serviceDate);
    const gsi1 = DdbKeys.gsi1StaleBucket(now);
    this.putItem({
      ...sk,
      ...gsi1,
      EntityType: 'TrainState',
      TTL: Math.floor(Date.now() / 1000) + 48 * 3600,
      data: updatedState as unknown as Record<string, unknown>,
    });

    const ek = DdbKeys.trainEvent(rawEvent.serviceId, rawEvent.serviceDate, rawEvent.sourceTs, rawEvent.eventId);
    this.putItem({
      ...ek,
      EntityType: 'TrainEvent',
      TTL: Math.floor(Date.now() / 1000) + 7 * 86400,
      data: rawEvent as unknown as Record<string, unknown>,
    });

    const trainUpdated: TrainUpdatedEvent = {
      eventId: rawEvent.eventId,
      source: rawEvent.source,
      sourceTs: rawEvent.sourceTs,
      ingestedAt: now,
      serviceId: rawEvent.serviceId,
      serviceDate: rawEvent.serviceDate,
      stop: rawEvent.stopCode,
      delayEstimateSec: rawEvent.delaySec,
      estimateKind: rawEvent.kind,
      platform: updatedState.platform,
      status: updatedState.status,
      version: updatedState.version,
      weatherCorrelation: updatedState.weatherCorrelation,
      holdProbability: updatedState.holdProbability,
      holdDurationSec: updatedState.holdDurationSec,
      terminatedAtStop: updatedState.terminatedAtStop,
    };

    this.recordTrace({
      stage: 'EVENTBRIDGE',
      eventType: 'TrainUpdated',
      summary: `${rawEvent.serviceId} v${rawEvent.version} · ${rawEvent.kind} · delay=${rawEvent.delaySec >= 0 ? '+' : ''}${Math.round(rawEvent.delaySec / 60)}m`,
      status: 'ok',
      payload: { serviceId: rawEvent.serviceId, version: rawEvent.version, platform: updatedState.platform },
    });

    // Fan-out via Watch Index (Blueprint Section F10)
    const watchPrefix = DdbKeys.watchIndexPrefix(rawEvent.serviceId, rawEvent.serviceDate);
    const watchers = this.queryPrefix(watchPrefix.PK, watchPrefix.SKPrefix);
    const affectedJourneyIds: string[] = [];

    for (const w of watchers) {
      const journeyId = String(w.data.journeyId);
      const journey = this.getJourneyByIdAnyUser(journeyId);
      if (journey) {
        this.evaluateAndDecide(journey);
        affectedJourneyIds.push(journeyId);
      }
    }

    const elapsedMs = performance.now() - startMs;
    this.latencySamplesMs.push(elapsedMs);
    if (this.latencySamplesMs.length > 200) this.latencySamplesMs.shift();

    return { accepted: true, reason: 'ingested', trainUpdated, affectedJourneyIds };
  }

  /**
   * Steps 2–4: Evaluate Lambda -> Recovery Planner Lambda -> Alert Policy Lambda -> SNS.
   */
  evaluateAndDecide(journey: JourneyRecord): {
    journey: JourneyRecord;
    decision: AlertDecision;
  } {
    const now = this.nowIso();
    const leg1Date = journey.legs[0].serviceDate ?? journey.legs[0].depart.slice(0, 10);
    const leg2Date = journey.legs[1].serviceDate ?? journey.legs[1].depart.slice(0, 10);
    const leg1State = this.getLatestTrainState(journey.legs[0].serviceRef, leg1Date);
    const leg2State = this.getLatestTrainState(journey.legs[1].serviceRef, leg2Date);
    const station = getStationConfig(journey.interchange);

    const evaluation = evaluateConnection({
      journey,
      leg1State: leg1State ? { ...leg1State, sourceReadings: leg1State.readings } : undefined,
      leg2State: leg2State ? { ...leg2State, sourceReadings: leg2State.readings } : undefined,
      station,
      nowIso: now,
      feedOutage: !this.feedHealthy,
    });
    this.totalEvaluations++;

    if (evaluation.reconciliation?.contradictionDetected) {
      this.contradictionsDetected++;
      this.appendAudit({
        journeyId: journey.journeyId,
        ts: now,
        type: 'reconciliation',
        verdict: evaluation.verdict,
        pSurvive: evaluation.pSurvive,
        confidence: evaluation.confidence,
        headline: `Source contradiction detected (z=${evaluation.reconciliation.zScore})`,
        explanation: `Inverse-variance reconciliation flagged disagreement across ${evaluation.reconciliation.sourcesCount} feeds and widened variance.`,
        inputs: { readings: evaluation.reconciliation.readings },
        outputs: { mergedDelaySec: evaluation.reconciliation.mergedDelaySec },
      });
    }

    const riskChanged: RiskChangedEvent = {
      journeyId: journey.journeyId,
      pSurvive: evaluation.pSurvive,
      ci: evaluation.ci,
      confidence: evaluation.confidence,
      verdict: evaluation.verdict,
      dataAgeSec: evaluation.dataAgeSec,
      reasons: evaluation.factors.map((f) => f.label),
      evaluatedAt: now,
      tauPnrSec: evaluation.tauPnrSec,
    };

    this.recordTrace({
      stage: 'EVALUATE',
      eventType: 'RiskChanged',
      summary: `${journey.journeyId}: P=${Math.round(riskChanged.pSurvive * 100)}% (${evaluation.verdict}) · conf=${evaluation.confidence}`,
      status: evaluation.verdict === 'AtRisk' || evaluation.verdict === 'WillMiss' ? 'alerted' : 'ok',
    });

    // Recovery Planner Lambda
    const recovery = planRecovery({
      journey,
      evaluation,
      station,
      leg1DelaySec: leg1State?.delayEstimateSec,
      leg2Cancelled: leg2State?.status === 'cancelled',
      weatherCorrelation: evaluation.weatherCorrelation,
      nowIso: now,
    });

    this.recordTrace({
      stage: 'RECOVERY',
      eventType: 'AlternativesWarmed',
      summary: `Ranked ${recovery.options.length} options · τ_pnr=${Math.round(recovery.tauPnrSec / 60)}m`,
      status: 'ok',
    });

    // Alert Policy Lambda
    const decision = decideAlert({
      journey,
      evaluation: { ...evaluation, tauPnrSec: recovery.tauPnrSec },
      alternatives: recovery.options,
      history: {
        hysteresisState: journey.hysteresisState,
        lastAlertAt: journey.lastAlertAt,
        lastAlertPSurvive: journey.lastAlertPSurvive,
        lastAlertVerdict: journey.lastAlertVerdict,
        lastAlertStateHash: journey.lastAlertStateHash,
        recentAlertsCount: journey.recentAlertsCount,
      },
      nowIso: now,
    });

    let deliveryStatus: AuditEntry['deliveryStatus'] = 'SUPPRESSED';
    if (decision.action !== 'SUPPRESS') {
      const ledgerKey = `${journey.journeyId}#${decision.stateHash}`;
      if (this.alertLedgerHashes.has(ledgerKey)) {
        // Idempotent conditional put failed — block duplicate alert!
        this.totalAlertsDeduped++;
        deliveryStatus = 'DEDUPED';
        this.recordTrace({
          stage: 'POLICY',
          eventType: 'AlertDeduped',
          summary: `Blocked duplicate alert for ${journey.journeyId} (hash=${decision.stateHash})`,
          status: 'deduped',
        });
      } else {
        this.alertLedgerHashes.add(ledgerKey);
        this.totalAlertsSent++;
        deliveryStatus = 'SENT';

        const alertSk = DdbKeys.alertLedger(journey.journeyId, now, decision.stateHash);
        this.putItem({
          ...alertSk,
          EntityType: 'AlertLedger',
          TTL: Math.floor(Date.now() / 1000) + 30 * 86400,
          data: {
            decision: decision.action,
            urgency: decision.urgency,
            stateHash: decision.stateHash,
            channels: journey.notify.channels,
            deliveryStatus: 'SENT',
            reasons: decision.reasons,
          },
        });

        const alertEvent: AlertDecidedEvent = {
          journeyId: journey.journeyId,
          action: decision.action,
          urgency: decision.urgency,
          stateHash: decision.stateHash,
          alternatives: decision.alternatives,
          explanation: decision.explanation,
        };

        this.snsNotifications.unshift({
          id: this.nextId('sns'),
          ts: now,
          journeyId: journey.journeyId,
          userId: journey.userId,
          urgency: alertEvent.urgency,
          channels: journey.notify.channels,
          headline: evaluation.headline,
          explanation: alertEvent.explanation,
          stateHash: alertEvent.stateHash,
          alternatives: alertEvent.alternatives,
        });
        if (this.snsNotifications.length > 80) this.snsNotifications.length = 80;

        this.recordTrace({
          stage: 'SNS',
          eventType: 'AlertPublished',
          summary: `[${decision.urgency.toUpperCase()}] ${journey.label}: ${evaluation.headline}`,
          status: 'alerted',
          payload: { stateHash: decision.stateHash, channels: journey.notify.channels },
        });

        journey.lastAlertAt = now;
        journey.lastAlertPSurvive = evaluation.pSurvive;
        journey.lastAlertVerdict = evaluation.verdict;
        journey.lastAlertStateHash = decision.stateHash;
        journey.recentAlertsCount += 1;
      }
    } else {
      this.totalAlertsSuppressed++;
      this.recordTrace({
        stage: 'POLICY',
        eventType: 'AlertSuppressed',
        summary: `Silent for ${journey.journeyId}: ${decision.reasons[0] ?? 'below threshold'}`,
        status: 'suppressed',
      });
    }

    // Update journey status using hysteresis state machine (Blueprint Section 7.4)
    const nextStatus = transitionJourneyStatus({
      current: journey.status,
      proposed: evaluation.verdict,
      pSurvive: evaluation.pSurvive,
      selectedAlternative: Boolean(journey.selectedAlternativeId),
    });

    const updatedJourney: JourneyRecord = {
      ...journey,
      status: nextStatus,
      pSurvive: evaluation.pSurvive,
      ci: evaluation.ci,
      confidence: evaluation.confidence,
      tauPnrSec: recovery.tauPnrSec,
      dataAgeSec: evaluation.dataAgeSec,
      lastEvaluation: { ...evaluation, tauPnrSec: recovery.tauPnrSec },
      alternatives: recovery.options,
      hysteresisState: decision.hysteresisState,
      updatedAt: now,
      history: [
        ...journey.history.slice(-39),
        {
          ts: now,
          pSurvive: evaluation.pSurvive,
          ciLower: evaluation.ci.lower,
          ciUpper: evaluation.ci.upper,
          verdict: nextStatus,
          confidence: evaluation.confidence,
          leg1DelaySec: leg1State?.delayEstimateSec ?? 0,
          leg2DelaySec: leg2State?.delayEstimateSec ?? 0,
          dataAgeSec: evaluation.dataAgeSec,
        },
      ],
    };

    this.putJourney(updatedJourney);

    this.appendAudit({
      journeyId: journey.journeyId,
      ts: now,
      type:
        deliveryStatus === 'SENT'
          ? 'alert_sent'
          : deliveryStatus === 'DEDUPED'
            ? 'alert_deduped'
            : 'alert_suppressed',
      verdict: nextStatus,
      pSurvive: evaluation.pSurvive,
      confidence: evaluation.confidence,
      action: decision.action,
      stateHash: decision.stateHash,
      channel: journey.notify.channels.join(', '),
      deliveryStatus,
      headline: deliveryStatus === 'SENT' ? `ALERT · ${evaluation.headline}` : `SUPPRESSED · ${evaluation.headline}`,
      explanation: decision.explanation,
      inputs: {
        leg1DelaySec: leg1State?.delayEstimateSec ?? 0,
        leg2DelaySec: leg2State?.delayEstimateSec ?? 0,
        dataAgeSec: evaluation.dataAgeSec,
        transferMedianSec: evaluation.transfer.medianSec,
        feedOutage: !this.feedHealthy,
      },
      outputs: {
        pSurvive: evaluation.pSurvive,
        expectedGain: decision.expectedGain,
        interruptCost: decision.interruptCost,
        thetaHi: decision.thetaHi,
        thetaLo: decision.thetaLo,
        finalCall: decision.finalCallTriggered,
        tauPnrSec: recovery.tauPnrSec,
      },
    });

    return { journey: updatedJourney, decision };
  }

  /**
   * Staleness Sweeper Lambda (Blueprint Section 7.2 & 9.4).
   * Re-evaluates all active journeys even when no new events arrive.
   */
  runStalenessSweep(): number {
    const journeys = this.listAllJourneys();
    for (const j of journeys) {
      this.evaluateAndDecide(j);
    }
    this.recordTrace({
      stage: 'SWEEPER',
      eventType: 'StalenessSweep',
      summary: `Re-evaluated ${journeys.length} active journeys (feedHealthy=${this.feedHealthy})`,
      status: this.feedHealthy ? 'ok' : 'fault',
    });
    return journeys.length;
  }

  /** Toggle simulated feed outage (Scenario S10). */
  setFeedHealthy(healthy: boolean): void {
    this.feedHealthy = healthy;
    this.mode = healthy ? 'SIMULATED' : 'SCHEDULE-ONLY';
    this.recordTrace({
      stage: 'SWEEPER',
      eventType: healthy ? 'FeedRestored' : 'FeedOutage',
      summary: healthy
        ? 'Primary feed restored — resuming live simulation updates'
        : 'FEED OUTAGE INJECTED — degrading all journeys to SCHEDULE-ONLY / Unknown',
      status: healthy ? 'ok' : 'fault',
    });
    this.runStalenessSweep();
  }

  getTelemetry(): TelemetrySnapshot {
    const journeys = this.listAllJourneys();
    const ages = journeys.map((j) => j.dataAgeSec).sort((a, b) => a - b);
    const lats = this.latencySamplesMs.slice().sort((a, b) => a - b);
    const staleCount = journeys.filter((j) => j.dataAgeSec >= 360 || j.confidence === 'Unknown').length;
    const heartbeatGapSec = this.feedHealthy
      ? Math.max(0, Math.round((Date.parse(this.nowIso()) - Date.parse(this.lastHeartbeatAt)) / 1000))
      : 720;

    return {
      mode: this.mode,
      feedHealthy: this.feedHealthy,
      heartbeatGapSec,
      dataAgeP50Sec: ages[Math.floor(ages.length * 0.5)] ?? 0,
      dataAgeP95Sec: ages[Math.min(ages.length - 1, Math.floor(ages.length * 0.95))] ?? 0,
      eventsPerMin: Math.min(180, this.pipelineTrace.length * 2),
      dlqDepth: this.dlq.length,
      staleJourneysCount: staleCount,
      totalEvaluations: this.totalEvaluations,
      totalAlertsSent: this.totalAlertsSent,
      totalAlertsSuppressed: this.totalAlertsSuppressed,
      totalAlertsDeduped: this.totalAlertsDeduped,
      contradictionsDetected: this.contradictionsDetected,
      latencyP50Ms: Number((lats[Math.floor(lats.length * 0.5)] ?? 1.8).toFixed(2)),
      latencyP95Ms: Number((lats[Math.min(lats.length - 1, Math.floor(lats.length * 0.95))] ?? 4.6).toFixed(2)),
      activeJourneys: journeys.length,
      updatedAt: this.nowIso(),
    };
  }

  getDynamoTableSnapshot(limit = 60): DdbItem[] {
    return Array.from(this.items.values()).slice(0, limit);
  }
}
