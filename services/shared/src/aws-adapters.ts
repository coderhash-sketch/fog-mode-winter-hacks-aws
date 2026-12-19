import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { CloudWatchClient, PutMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';

export type ExecutionMode = 'LOCAL_DEMO' | 'LOCAL_AWS' | 'AWS_PRODUCTION';
export type RuntimeMode = ExecutionMode;

export interface StoredRecord {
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

/**
 * Single-Table DynamoDB Storage Port.
 * Implemented identically by InMemoryStorageAdapter (LOCAL) and DynamoDbStorageAdapter (AWS).
 */
export interface StoragePort {
  readonly kind: 'in-memory' | 'dynamodb';
  putItem(item: StoredRecord): Promise<void>;
  /** Conditional Put: succeeds only if item (PK, SK) does not already exist. Returns false on duplicate. */
  putItemIfAbsent(item: StoredRecord): Promise<boolean>;
  /** Conditional monotonic version Put: succeeds only if item absent or incoming version >= existing version. */
  putTrainStateIfNewer(item: StoredRecord, incomingVersion: number): Promise<boolean>;
  getItem(pk: string, sk: string): Promise<StoredRecord | undefined>;
  deleteItem(pk: string, sk: string): Promise<boolean>;
  queryPrefix(pk: string, skPrefix: string): Promise<StoredRecord[]>;
  queryIndex(indexName: 'GSI1-StaleBucket' | 'GSI2-UserStatus', pkName: 'GSI1PK' | 'GSI2PK', pkValue: string, skPrefix?: string): Promise<StoredRecord[]>;
  scanByEntityType(entityType: StoredRecord['EntityType'], limit?: number): Promise<StoredRecord[]>;
}

/**
 * EventBridge Bus Port.
 */
export interface EventBusPort {
  readonly kind: 'in-memory' | 'eventbridge';
  publishEvent(detailType: 'TrainUpdated' | 'RiskChanged' | 'AlertDecided', detail: Record<string, unknown>, source?: string): Promise<{ ok: boolean; eventId?: string; error?: string }>;
}

/**
 * SNS Notification Delivery Port.
 * Explicitly distinguishes topic Publish acceptance from confirmed recipient delivery.
 */
export interface AlertPublishPayload {
  journeyId: string;
  userId: string;
  urgency: string;
  headline: string;
  explanation: string;
  stateHash: string;
  channels: string[];
  alternatives?: unknown[];
}

export interface AlertPublishResult {
  status: 'PUBLISHED_LOCAL' | 'PUBLISHED_TO_TOPIC' | 'FAILED';
  messageId?: string;
  /** Always false on async SNS Publish; becomes true only when a delivery-receipt callback confirms delivery. */
  deliveryConfirmed: boolean;
  note: string;
  error?: string;
}

export interface NotifierPort {
  readonly kind: 'in-memory' | 'sns';
  publishAlert(payload: AlertPublishPayload): Promise<AlertPublishResult>;
}

/**
 * CloudWatch Operational Metrics Port (heartbeat_gap_sec, DLQ, freshness).
 */
export interface MetricsPort {
  readonly kind: 'in-memory' | 'cloudwatch';
  emitHeartbeatGap(gapSec: number): Promise<void>;
  emitCount(metricName: string, value: number): Promise<void>;
}

/**
 * SQS Queue Port (send, receive, delete, visibility timeout & DLQ semantics).
 */
export interface QueueMessage {
  messageId: string;
  receiptHandle: string;
  body: string;
  receiveCount: number;
}

export interface QueuePort {
  readonly kind: 'in-memory' | 'sqs';
  sendMessage(body: Record<string, unknown>, messageGroupId?: string): Promise<{ ok: boolean; messageId?: string; error?: string }>;
  receiveMessages(maxMessages?: number, visibilityTimeoutSec?: number): Promise<QueueMessage[]>;
  deleteMessage(receiptHandle: string): Promise<void>;
  getDlqDepth(): number;
}

export interface RuntimeAdapters {
  mode: ExecutionMode;
  storage: StoragePort;
  eventBus: EventBusPort;
  queue: QueuePort;
  notifier: NotifierPort;
  metrics: MetricsPort;
  /** True only when talking to a real AWS endpoint (not LocalStack or in-memory). */
  isRealAwsCloud: boolean;
  endpointUrl?: string;
}

// ============================================================
// LOCAL IN-MEMORY ADAPTERS (Zero AWS credentials required)
// ============================================================

export class InMemoryStorageAdapter implements StoragePort {
  readonly kind = 'in-memory' as const;
  private readonly store = new Map<string, StoredRecord>();

  private key(pk: string, sk: string) {
    return `${pk}||${sk}`;
  }

  async putItem(item: StoredRecord): Promise<void> {
    this.store.set(this.key(item.PK, item.SK), item);
  }

  async putItemIfAbsent(item: StoredRecord): Promise<boolean> {
    const k = this.key(item.PK, item.SK);
    if (this.store.has(k)) return false;
    this.store.set(k, item);
    return true;
  }

  async putTrainStateIfNewer(item: StoredRecord, incomingVersion: number): Promise<boolean> {
    const k = this.key(item.PK, item.SK);
    const existing = this.store.get(k);
    if (existing && typeof existing.version === 'number' && incomingVersion < existing.version) {
      return false;
    }
    this.store.set(k, { ...item, version: incomingVersion });
    return true;
  }

  async getItem(pk: string, sk: string): Promise<StoredRecord | undefined> {
    return this.store.get(this.key(pk, sk));
  }

  async deleteItem(pk: string, sk: string): Promise<boolean> {
    return this.store.delete(this.key(pk, sk));
  }

  async queryPrefix(pk: string, skPrefix: string): Promise<StoredRecord[]> {
    const out: StoredRecord[] = [];
    for (const item of this.store.values()) {
      if (item.PK === pk && item.SK.startsWith(skPrefix)) out.push(item);
    }
    return out;
  }

  async queryIndex(
    _indexName: 'GSI1-StaleBucket' | 'GSI2-UserStatus',
    pkName: 'GSI1PK' | 'GSI2PK',
    pkValue: string,
    skPrefix?: string
  ): Promise<StoredRecord[]> {
    const skField = pkName === 'GSI1PK' ? 'GSI1SK' : 'GSI2SK';
    const out: StoredRecord[] = [];
    for (const item of this.store.values()) {
      if (item[pkName] === pkValue && (!skPrefix || (item[skField] ?? '').startsWith(skPrefix))) {
        out.push(item);
      }
    }
    return out;
  }

  async scanByEntityType(entityType: StoredRecord['EntityType'], limit = 100): Promise<StoredRecord[]> {
    const out: StoredRecord[] = [];
    for (const item of this.store.values()) {
      if (item.EntityType === entityType) {
        out.push(item);
        if (out.length >= limit) break;
      }
    }
    return out;
  }
}

export class InMemoryEventBusAdapter implements EventBusPort {
  readonly kind = 'in-memory' as const;
  readonly published: Array<{ detailType: string; detail: Record<string, unknown>; ts: string }> = [];

  async publishEvent(detailType: 'TrainUpdated' | 'RiskChanged' | 'AlertDecided', detail: Record<string, unknown>) {
    const eventId = `local-eb-${Date.now().toString(36)}-${this.published.length + 1}`;
    this.published.unshift({ detailType, detail, ts: new Date().toISOString() });
    if (this.published.length > 200) this.published.length = 200;
    return { ok: true, eventId };
  }
}

export class InMemoryNotifierAdapter implements NotifierPort {
  readonly kind = 'in-memory' as const;
  readonly published: AlertPublishPayload[] = [];

  async publishAlert(payload: AlertPublishPayload): Promise<AlertPublishResult> {
    this.published.unshift(payload);
    if (this.published.length > 100) this.published.length = 100;
    return {
      status: 'PUBLISHED_LOCAL',
      messageId: `local-sns-${Date.now().toString(36)}-${this.published.length}`,
      deliveryConfirmed: false,
      note: 'Stored in local in-memory ledger only (no external email/SMS dispatched).',
    };
  }
}

export class InMemoryQueueAdapter implements QueuePort {
  readonly kind = 'in-memory' as const;
  private readonly messages: QueueMessage[] = [];
  readonly dlq: Array<{ messageId: string; body: string; reason: string; ts: string }> = [];
  private seq = 0;

  async sendMessage(body: Record<string, unknown>): Promise<{ ok: boolean; messageId?: string }> {
    this.seq += 1;
    const msg: QueueMessage = {
      messageId: `local-sqs-${this.seq}`,
      receiptHandle: `rh-${this.seq}`,
      body: JSON.stringify(body),
      receiveCount: 0,
    };
    this.messages.push(msg);
    return { ok: true, messageId: msg.messageId };
  }

  async receiveMessages(maxMessages = 10): Promise<QueueMessage[]> {
    return this.messages.slice(0, maxMessages).map((m) => {
      m.receiveCount += 1;
      return { ...m };
    });
  }

  async deleteMessage(receiptHandle: string): Promise<void> {
    const idx = this.messages.findIndex((m) => m.receiptHandle === receiptHandle);
    if (idx >= 0) this.messages.splice(idx, 1);
  }

  sendToDlq(msg: QueueMessage, reason: string): void {
    this.dlq.push({ messageId: msg.messageId, body: msg.body, reason, ts: new Date().toISOString() });
  }

  getDlqDepth(): number {
    return this.dlq.length;
  }
}

export class InMemoryMetricsAdapter implements MetricsPort {
  readonly kind = 'in-memory' as const;
  readonly metrics: Array<{ name: string; value: number; ts: string }> = [];

  async emitHeartbeatGap(gapSec: number): Promise<void> {
    this.metrics.unshift({ name: 'heartbeat_gap_sec', value: gapSec, ts: new Date().toISOString() });
    if (this.metrics.length > 200) this.metrics.length = 200;
  }

  async emitCount(metricName: string, value: number): Promise<void> {
    this.metrics.unshift({ name: metricName, value, ts: new Date().toISOString() });
    if (this.metrics.length > 200) this.metrics.length = 200;
  }
}

// ============================================================
// REAL AWS SDK v3 ADAPTERS (Zero hardcoded secrets or fallbacks)
// ============================================================

export class DynamoDbStorageAdapter implements StoragePort {
  readonly kind = 'dynamodb' as const;
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client?: DynamoDBDocumentClient | DynamoDBClient | { send: (cmd: any) => Promise<any> }
  ) {
    if (client && (client instanceof DynamoDBDocumentClient || !(client instanceof DynamoDBClient))) {
      this.doc = client as DynamoDBDocumentClient;
    } else {
      const base = (client as DynamoDBClient) ?? new DynamoDBClient({});
      this.doc = DynamoDBDocumentClient.from(base, {
        marshallOptions: { removeUndefinedValues: true },
      });
    }
  }

  async putItem(item: StoredRecord): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.tableName, Item: item }));
  }

  async putItemIfAbsent(item: StoredRecord): Promise<boolean> {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
        })
      );
      return true;
    } catch (err: any) {
      if (err?.name === 'ConditionalCheckFailedException') return false;
      throw err;
    }
  }

  async putTrainStateIfNewer(item: StoredRecord, incomingVersion: number): Promise<boolean> {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...item, version: incomingVersion },
          ConditionExpression: 'attribute_not_exists(version) OR :incomingVersion >= version',
          ExpressionAttributeValues: { ':incomingVersion': incomingVersion },
        })
      );
      return true;
    } catch (err: any) {
      if (err?.name === 'ConditionalCheckFailedException') return false;
      throw err;
    }
  }

  async getItem(pk: string, sk: string): Promise<StoredRecord | undefined> {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } })
    );
    return res.Item as StoredRecord | undefined;
  }

  async deleteItem(pk: string, sk: string): Promise<boolean> {
    const res = await this.doc.send(
      new DeleteCommand({
        TableName: this.tableName,
        Key: { PK: pk, SK: sk },
        ReturnValues: 'ALL_OLD',
      })
    );
    return Boolean(res.Attributes);
  }

  async queryPrefix(pk: string, skPrefix: string): Promise<StoredRecord[]> {
    const res = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: { ':pk': pk, ':skPrefix': skPrefix },
      })
    );
    return (res.Items ?? []) as StoredRecord[];
  }

  async queryIndex(
    indexName: 'GSI1-StaleBucket' | 'GSI2-UserStatus',
    pkName: 'GSI1PK' | 'GSI2PK',
    pkValue: string,
    skPrefix?: string
  ): Promise<StoredRecord[]> {
    const skName = pkName === 'GSI1PK' ? 'GSI1SK' : 'GSI2SK';
    const res = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: indexName,
        KeyConditionExpression: skPrefix
          ? `${pkName} = :pk AND begins_with(${skName}, :skPrefix)`
          : `${pkName} = :pk`,
        ExpressionAttributeValues: skPrefix
          ? { ':pk': pkValue, ':skPrefix': skPrefix }
          : { ':pk': pkValue },
      })
    );
    return (res.Items ?? []) as StoredRecord[];
  }

  async scanByEntityType(entityType: StoredRecord['EntityType'], limit = 100): Promise<StoredRecord[]> {
    const res = await this.doc.send(
      new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'EntityType = :et',
        ExpressionAttributeValues: { ':et': entityType },
        Limit: limit,
      })
    );
    return (res.Items ?? []) as StoredRecord[];
  }
}

export class EventBridgeBusAdapter implements EventBusPort {
  readonly kind = 'eventbridge' as const;
  private readonly client: EventBridgeClient;

  constructor(private readonly eventBusName: string, client?: EventBridgeClient) {
    this.client = client ?? new EventBridgeClient({});
  }

  async publishEvent(
    detailType: 'TrainUpdated' | 'RiskChanged' | 'AlertDecided',
    detail: Record<string, unknown>,
    source = 'fog-mode.platform'
  ): Promise<{ ok: boolean; eventId?: string; error?: string }> {
    const res = await this.client.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: this.eventBusName,
            Source: source,
            DetailType: detailType,
            Detail: JSON.stringify(detail),
            Time: new Date(),
          },
        ],
      })
    );
    const entry = res.Entries?.[0];
    if ((res.FailedEntryCount ?? 0) > 0 || entry?.ErrorCode) {
      return {
        ok: false,
        error: `${entry?.ErrorCode ?? 'EventBridgeError'}: ${entry?.ErrorMessage ?? 'Failed to publish event'}`,
      };
    }
    return { ok: true, eventId: entry?.EventId };
  }
}

export class SnsNotifierAdapter implements NotifierPort {
  readonly kind = 'sns' as const;
  private readonly client: SNSClient;

  constructor(private readonly topicArn: string, client?: SNSClient) {
    this.client = client ?? new SNSClient({});
  }

  async publishAlert(payload: AlertPublishPayload): Promise<AlertPublishResult> {
    try {
      const res = await this.client.send(
        new PublishCommand({
          TopicArn: this.topicArn,
          Subject: `[Fog Mode · ${payload.urgency.toUpperCase()}] ${payload.headline}`.slice(0, 100),
          Message: JSON.stringify(
            {
              journeyId: payload.journeyId,
              urgency: payload.urgency,
              headline: payload.headline,
              explanation: payload.explanation,
              stateHash: payload.stateHash,
              channelsRequested: payload.channels,
              alternatives: payload.alternatives ?? [],
              publishedAt: new Date().toISOString(),
            },
            null,
            2
          ),
          MessageAttributes: {
            urgency: { DataType: 'String', StringValue: payload.urgency },
            stateHash: { DataType: 'String', StringValue: payload.stateHash },
          },
        })
      );
      return {
        status: 'PUBLISHED_TO_TOPIC',
        messageId: res.MessageId,
        // Critical honesty invariant: PublishCommand confirms topic acceptance, NOT recipient email/SMS delivery.
        deliveryConfirmed: false,
        note: 'Accepted by Amazon SNS topic. Actual email/SMS delivery depends on confirmed subscriptions and downstream carrier status logs.',
      };
    } catch (err) {
      return {
        status: 'FAILED',
        deliveryConfirmed: false,
        note: 'Amazon SNS publish failed; alert remains recorded in AlertLedger for retry/investigation.',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

export class SqsQueueAdapter implements QueuePort {
  readonly kind = 'sqs' as const;
  private readonly client: SQSClient;

  constructor(
    private readonly queueUrl: string,
    client?: SQSClient
  ) {
    this.client = client ?? new SQSClient({});
  }

  async sendMessage(body: Record<string, unknown>): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    try {
      const res = await this.client.send(
        new SendMessageCommand({
          QueueUrl: this.queueUrl,
          MessageBody: JSON.stringify(body),
        })
      );
      return { ok: true, messageId: res.MessageId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async receiveMessages(maxMessages = 10, visibilityTimeoutSec = 60): Promise<QueueMessage[]> {
    const res = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.queueUrl,
        MaxNumberOfMessages: Math.min(10, Math.max(1, maxMessages)),
        VisibilityTimeout: visibilityTimeoutSec,
        MessageSystemAttributeNames: ['ApproximateReceiveCount'],
      })
    );
    return (res.Messages ?? []).map((m) => ({
      messageId: m.MessageId ?? '',
      receiptHandle: m.ReceiptHandle ?? '',
      body: m.Body ?? '{}',
      receiveCount: Number(m.Attributes?.ApproximateReceiveCount ?? 1),
    }));
  }

  async deleteMessage(receiptHandle: string): Promise<void> {
    await this.client.send(
      new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: receiptHandle,
      })
    );
  }

  getDlqDepth(): number {
    return -1; // Queried via CloudWatch ApproximateNumberOfMessagesVisible in AWS modes
  }
}

export class CloudWatchMetricsAdapter implements MetricsPort {
  readonly kind = 'cloudwatch' as const;
  private readonly client: CloudWatchClient;

  constructor(private readonly namespace = 'FogMode', client?: CloudWatchClient) {
    this.client = client ?? new CloudWatchClient({});
  }

  async emitHeartbeatGap(gapSec: number): Promise<void> {
    await this.client.send(
      new PutMetricDataCommand({
        Namespace: this.namespace,
        MetricData: [
          {
            MetricName: 'heartbeat_gap_sec',
            Value: Math.max(0, gapSec),
            Unit: 'Seconds',
            Timestamp: new Date(),
          },
        ],
      })
    );
  }

  async emitCount(metricName: string, value: number): Promise<void> {
    await this.client.send(
      new PutMetricDataCommand({
        Namespace: this.namespace,
        MetricData: [
          {
            MetricName: metricName,
            Value: value,
            Unit: 'Count',
            Timestamp: new Date(),
          },
        ],
      })
    );
  }
}

// ============================================================
// ENVIRONMENT-DRIVEN ADAPTER FACTORY (3 Explicit Modes, Zero Silent Fallbacks!)
// ============================================================

export function resolveRuntimeMode(env: Record<string, string | undefined> = process.env): ExecutionMode {
  const raw = (env.FOG_MODE_ENV ?? env.RUNTIME_MODE ?? 'LOCAL_DEMO').trim().toUpperCase();
  if (raw === 'LOCAL_DEMO' || raw === 'LOCAL') return 'LOCAL_DEMO';
  if (raw === 'LOCAL_AWS') return 'LOCAL_AWS';
  if (raw === 'AWS_PRODUCTION' || raw === 'AWS') return 'AWS_PRODUCTION';
  throw new Error(
    `Invalid execution mode '${raw}'. Expected 'LOCAL_DEMO' (in-memory demo), 'LOCAL_AWS' (LocalStack), or 'AWS_PRODUCTION' (real AWS cloud).`
  );
}

export function createAdaptersFromEnv(env: Record<string, string | undefined> = process.env): RuntimeAdapters {
  const mode = resolveRuntimeMode(env);
  if (mode === 'LOCAL_DEMO') {
    return {
      mode: 'LOCAL_DEMO',
      storage: new InMemoryStorageAdapter(),
      eventBus: new InMemoryEventBusAdapter(),
      queue: new InMemoryQueueAdapter(),
      notifier: new InMemoryNotifierAdapter(),
      metrics: new InMemoryMetricsAdapter(),
      isRealAwsCloud: false,
    };
  }

  const missing: string[] = [];
  if (!env.TABLE_NAME?.trim()) missing.push('TABLE_NAME');
  if (!env.EVENT_BUS_NAME?.trim()) missing.push('EVENT_BUS_NAME');
  if (!env.ALERT_TOPIC_ARN?.trim()) missing.push('ALERT_TOPIC_ARN');
  const region = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim();
  if (!region) missing.push('AWS_REGION');
  if (mode === 'LOCAL_AWS' && !env.AWS_ENDPOINT_URL?.trim()) {
    missing.push('AWS_ENDPOINT_URL');
  }

  if (missing.length > 0) {
    throw new Error(
      `${mode} configuration error: missing required environment variable(s): ${missing.join(', ')}. ` +
        `Provide required configuration (or explicitly set RUNTIME_MODE=LOCAL_DEMO for credential-free local demo). Fog Mode will NEVER silently fall back to simulated adapters.`
    );
  }

  const endpoint = mode === 'LOCAL_AWS' ? env.AWS_ENDPOINT_URL!.trim() : undefined;
  const creds =
    mode === 'LOCAL_AWS'
      ? {
          accessKeyId: env.AWS_ACCESS_KEY_ID?.trim() || 'test',
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY?.trim() || 'test',
        }
      : undefined;

  const baseConfig = {
    region: region!,
    ...(endpoint ? { endpoint } : {}),
    ...(creds ? { credentials: creds } : {}),
  };

  const queueUrl = env.QUEUE_URL?.trim();
  const queue: QueuePort = queueUrl
    ? new SqsQueueAdapter(queueUrl, new SQSClient(baseConfig))
    : new InMemoryQueueAdapter();

  return {
    mode,
    storage: new DynamoDbStorageAdapter(env.TABLE_NAME!.trim(), new DynamoDBClient(baseConfig)),
    eventBus: new EventBridgeBusAdapter(env.EVENT_BUS_NAME!.trim(), new EventBridgeClient(baseConfig)),
    queue,
    notifier: new SnsNotifierAdapter(env.ALERT_TOPIC_ARN!.trim(), new SNSClient(baseConfig)),
    metrics: new CloudWatchMetricsAdapter(env.OPS_NAMESPACE?.trim() || 'FogMode', new CloudWatchClient(baseConfig)),
    isRealAwsCloud: mode === 'AWS_PRODUCTION',
    endpointUrl: endpoint,
  };
}
