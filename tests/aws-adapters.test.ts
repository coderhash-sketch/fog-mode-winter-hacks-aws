import { describe, expect, it, vi } from 'vitest';
import {
  CloudWatchMetricsAdapter,
  createAdaptersFromEnv,
  DynamoDbStorageAdapter,
  EventBridgeBusAdapter,
  InMemoryEventBusAdapter,
  InMemoryMetricsAdapter,
  InMemoryNotifierAdapter,
  InMemoryQueueAdapter,
  InMemoryStorageAdapter,
  SnsNotifierAdapter,
  SqsQueueAdapter,
  type RuntimeAdapters,
} from '../services/shared/src/aws-adapters';
import { buildIngestLambda } from '../services/ingest/src/lambda';
import { buildEvaluateLambda } from '../services/evaluate/src/lambda';
import { buildPolicyLambda } from '../services/policy/src/lambda';
import { buildRecoveryLambda } from '../services/recovery/src/lambda';
import { buildSweeperLambda } from '../services/sweeper/src/lambda';
import { buildJourneyApiLambda } from '../services/journey-api/src/lambda';
import { FogModeApp } from '../services/journey-api/src/app';
import { EnterpriseStore } from '../services/journey-api/src/enterprise';
import { DdbKeys, type JourneyRecord } from '@fog-mode/api-types';

function makeLocalAdapters(): RuntimeAdapters {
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

describe('AWS SDK v3 Adapters, Environment Selection & Real Lambda Entrypoints', () => {
  it('selects LOCAL_DEMO, LOCAL_AWS (LocalStack), and AWS_PRODUCTION modes strictly without silent fallbacks', () => {
    const local = createAdaptersFromEnv({});
    expect(local.mode).toBe('LOCAL_DEMO');
    expect(local.isRealAwsCloud).toBe(false);
    expect(local.storage.kind).toBe('in-memory');
    expect(local.queue.kind).toBe('in-memory');

    // LOCAL_AWS requires AWS_ENDPOINT_URL
    expect(() =>
      createAdaptersFromEnv({
        RUNTIME_MODE: 'LOCAL_AWS',
        TABLE_NAME: 't',
        EVENT_BUS_NAME: 'b',
        ALERT_TOPIC_ARN: 'arn:aws:sns:ap-south-1:000000000000:alerts',
        AWS_REGION: 'ap-south-1',
      })
    ).toThrow(/AWS_ENDPOINT_URL/);

    const localAws = createAdaptersFromEnv({
      RUNTIME_MODE: 'LOCAL_AWS',
      TABLE_NAME: 'FogModeSingleTable-local',
      EVENT_BUS_NAME: 'fog-mode-events-local',
      ALERT_TOPIC_ARN: 'arn:aws:sns:ap-south-1:000000000000:fog-mode-alerts-local',
      QUEUE_URL: 'http://localhost:4566/000000000000/fog-mode-eval-local',
      AWS_ENDPOINT_URL: 'http://localhost:4566',
      AWS_REGION: 'ap-south-1',
    });
    expect(localAws.mode).toBe('LOCAL_AWS');
    expect(localAws.isRealAwsCloud).toBe(false);
    expect(localAws.endpointUrl).toBe('http://localhost:4566');
    expect(localAws.queue.kind).toBe('sqs');

    // AWS_PRODUCTION MUST throw an actionable error — never silently fall back
    expect(() => createAdaptersFromEnv({ RUNTIME_MODE: 'AWS_PRODUCTION' })).toThrow(/TABLE_NAME/);
    expect(() => createAdaptersFromEnv({ RUNTIME_MODE: 'AWS_PRODUCTION', TABLE_NAME: 't' })).toThrow(/EVENT_BUS_NAME/);
    expect(() =>
      createAdaptersFromEnv({
        RUNTIME_MODE: 'AWS_PRODUCTION',
        TABLE_NAME: 'FogModeSingleTable-prod',
        EVENT_BUS_NAME: 'fog-mode-events-prod',
        ALERT_TOPIC_ARN: 'arn:aws:sns:ap-south-1:123456789012:fog-mode-alerts-prod',
      })
    ).toThrow(/AWS_REGION/);

    const aws = createAdaptersFromEnv({
      RUNTIME_MODE: 'AWS_PRODUCTION',
      TABLE_NAME: 'FogModeSingleTable-prod',
      EVENT_BUS_NAME: 'fog-mode-events-prod',
      ALERT_TOPIC_ARN: 'arn:aws:sns:ap-south-1:123456789012:fog-mode-alerts-prod',
      QUEUE_URL: 'https://sqs.ap-south-1.amazonaws.com/123456789012/fog-mode-eval-prod',
      AWS_REGION: 'ap-south-1',
    });
    expect(aws.mode).toBe('AWS_PRODUCTION');
    expect(aws.isRealAwsCloud).toBe(true);
    expect(aws.storage.kind).toBe('dynamodb');
    expect(aws.eventBus.kind).toBe('eventbridge');
    expect(aws.queue.kind).toBe('sqs');
    expect(aws.notifier.kind).toBe('sns');
    expect(aws.metrics.kind).toBe('cloudwatch');

    expect(() => createAdaptersFromEnv({ RUNTIME_MODE: 'INVALID' })).toThrow(/Invalid execution mode/);
  });

  it('SqsQueueAdapter sends, receives with visibility timeout, deletes, and handles failures cleanly', async () => {
    const send = vi.fn();
    const sqs = new SqsQueueAdapter('http://localhost:4566/000000000000/q', { send } as any);

    send.mockResolvedValueOnce({ MessageId: 'sqs-1' });
    const sent = await sqs.sendMessage({ serviceId: '22436' });
    expect(sent).toEqual({ ok: true, messageId: 'sqs-1' });

    send.mockResolvedValueOnce({
      Messages: [{ MessageId: 'sqs-1', ReceiptHandle: 'rh-1', Body: '{"ok":true}', Attributes: { ApproximateReceiveCount: '2' } }],
    });
    const received = await sqs.receiveMessages(5, 45);
    expect(received).toHaveLength(1);
    expect(received[0]?.receiveCount).toBe(2);

    send.mockResolvedValueOnce({});
    await sqs.deleteMessage('rh-1');
    expect(send).toHaveBeenCalledTimes(3);

    send.mockRejectedValueOnce(new Error('QueueDoesNotExist'));
    const fail = await sqs.sendMessage({ bad: true });
    expect(fail.ok).toBe(false);
    expect(fail.error).toContain('QueueDoesNotExist');
  });

  it('DynamoDbStorageAdapter handles conditional putItemIfAbsent, monotonic version guard, and queries via mocked SDK', async () => {
    const send = vi.fn();
    const fakeDoc = { send } as any;
    const ddb = new DynamoDbStorageAdapter('FogModeSingleTable-test', fakeDoc);
    // Force instanceof bypass by setting private field cleanly via wrapper
    (ddb as any).doc = fakeDoc;

    // 1. putItemIfAbsent succeeds
    send.mockResolvedValueOnce({});
    const created = await ddb.putItemIfAbsent({
      PK: 'ALERTLEDGER#j1',
      SK: 'HASH#abc',
      EntityType: 'AlertLedger',
      data: { status: 'CLAIMED' },
    });
    expect(created).toBe(true);
    expect(send.mock.calls[0]?.[0]?.input?.ConditionExpression).toContain('attribute_not_exists(PK)');

    // 2. putItemIfAbsent returns false on ConditionalCheckFailedException
    send.mockRejectedValueOnce({ name: 'ConditionalCheckFailedException' });
    const dup = await ddb.putItemIfAbsent({
      PK: 'ALERTLEDGER#j1',
      SK: 'HASH#abc',
      EntityType: 'AlertLedger',
      data: { status: 'CLAIMED' },
    });
    expect(dup).toBe(false);

    // 3. putTrainStateIfNewer enforces monotonic version
    send.mockRejectedValueOnce({ name: 'ConditionalCheckFailedException' });
    const stale = await ddb.putTrainStateIfNewer(
      { PK: 'STATE#22436#2026-12-19', SK: 'LATEST', EntityType: 'TrainState', data: {} },
      1
    );
    expect(stale).toBe(false);
    expect(send.mock.calls[2]?.[0]?.input?.ConditionExpression).toContain(':incomingVersion >= version');

    // 4. queryIndex targets GSI1-StaleBucket
    send.mockResolvedValueOnce({ Items: [{ PK: 'STATE#1', SK: 'LATEST', EntityType: 'TrainState', data: {} }] });
    const indexed = await ddb.queryIndex('GSI1-StaleBucket', 'GSI1PK', 'STATE#ALL');
    expect(indexed.length).toBe(1);
    expect(send.mock.calls[3]?.[0]?.input?.IndexName).toBe('GSI1-StaleBucket');
  });

  it('EventBridgeBusAdapter handles PutEvents success and FailedEntryCount > 0', async () => {
    const send = vi.fn();
    const bus = new EventBridgeBusAdapter('fog-mode-events-test', { send } as any);

    send.mockResolvedValueOnce({ FailedEntryCount: 0, Entries: [{ EventId: 'eb-123' }] });
    const ok = await bus.publishEvent('TrainUpdated', { serviceId: '22436' });
    expect(ok).toEqual({ ok: true, eventId: 'eb-123' });

    send.mockResolvedValueOnce({
      FailedEntryCount: 1,
      Entries: [{ ErrorCode: 'InternalFailure', ErrorMessage: 'Throttled' }],
    });
    const fail = await bus.publishEvent('RiskChanged', { journeyId: 'j1' });
    expect(fail.ok).toBe(false);
    expect(fail.error).toContain('InternalFailure');
  });

  it('SnsNotifierAdapter distinguishes topic Publish acceptance from recipient delivery and handles failures', async () => {
    const send = vi.fn();
    const sns = new SnsNotifierAdapter('arn:aws:sns:ap-south-1:111:topic', { send } as any);

    send.mockResolvedValueOnce({ MessageId: 'sns-msg-1' });
    const ok = await sns.publishAlert({
      journeyId: 'j1',
      userId: 'meera',
      urgency: 'high',
      headline: 'Connection at risk',
      explanation: 'Test alert',
      stateHash: 'h1',
      channels: ['email'],
    });
    expect(ok.status).toBe('PUBLISHED_TO_TOPIC');
    expect(ok.messageId).toBe('sns-msg-1');
    expect(ok.deliveryConfirmed).toBe(false);

    send.mockRejectedValueOnce(new Error('TopicNotFound'));
    const fail = await sns.publishAlert({
      journeyId: 'j1',
      userId: 'meera',
      urgency: 'high',
      headline: 'Connection at risk',
      explanation: 'Test alert',
      stateHash: 'h2',
      channels: ['email'],
    });
    expect(fail.status).toBe('FAILED');
    expect(fail.deliveryConfirmed).toBe(false);
    expect(fail.error).toContain('TopicNotFound');
  });

  it('CloudWatchMetricsAdapter emits heartbeat_gap_sec in FogMode namespace', async () => {
    const send = vi.fn().mockResolvedValueOnce({});
    const cw = new CloudWatchMetricsAdapter('FogMode', { send } as any);
    await cw.emitHeartbeatGap(42);
    expect(send).toHaveBeenCalledTimes(1);
    const input = send.mock.calls[0]?.[0]?.input;
    expect(input.Namespace).toBe('FogMode');
    expect(input.MetricData[0].MetricName).toBe('heartbeat_gap_sec');
    expect(input.MetricData[0].Value).toBe(42);
  });

  it('EnterpriseStore persists Incidents, DemoRequests, Leads & OperatorAudit via single-table DdbKeys', async () => {
    const storage = new InMemoryStorageAdapter();
    const store = new EnterpriseStore(storage);
    await store.persistIncident(store.incidents[0]!);
    const persisted = await storage.queryPrefix(`TENANT#${store.incidents[0]!.tenantId}`, 'INCIDENT#');
    expect(persisted.length).toBe(1);
    expect(persisted[0]!.EntityType).toBe('Incident');

    await store.persistDemoRequest({
      id: 'demo-ddb-1',
      createdAt: new Date().toISOString(),
      organization: 'IR Test',
      name: 'Ops',
      workEmail: 'ops@ir.example',
      role: 'Sr. DOM',
      track: 'railway_executive',
      useCase: 'Persistence check',
      deploymentScale: '1 division',
      notificationStatus: 'queued_local_only',
    });
    const demos = await storage.queryPrefix('DEMO#ALL', 'REQ#');
    expect(demos.length).toBe(1);

    await store.persistLead(store.leads[0]!);
    const leads = await storage.queryPrefix('CRM#ALL', 'LEAD#');
    expect(leads.length).toBe(1);
  });

  it('Executes full real Lambda pipeline: ingest → evaluate (with SQS retry) → policy → recovery → sweeper → journey-api', async () => {
    const adapters = makeLocalAdapters();
    const ingest = buildIngestLambda(adapters);
    const evaluate = buildEvaluateLambda(adapters);
    const policy = buildPolicyLambda(adapters);
    const recovery = buildRecoveryLambda(adapters);
    const sweeper = buildSweeperLambda(adapters);

    // Seed a Delhi -> PRYJ -> CNB journey directly into StoragePort + WatchIndex
    const journey: JourneyRecord = {
      journeyId: 'j-lam-1',
      userId: 'meera',
      label: 'NDLS → PRYJ → CNB',
      corridor: 'delhi-ncr',
      legs: [
        { from: 'NDLS', to: 'PRYJ', depart: '2026-12-19T06:00:00.000Z', arrive: '2026-12-19T12:08:00.000Z', serviceRef: '22436', serviceDate: '2026-12-19', platform: 'P4', headwayMin: 60, isLastService: false },
        { from: 'PRYJ', to: 'CNB', depart: '2026-12-19T13:38:00.000Z', arrive: '2026-12-19T16:10:00.000Z', serviceRef: '12418', serviceDate: '2026-12-19', platform: 'P10', headwayMin: 60, isLastService: false },
      ],
      interchange: 'PRYJ',
      profile: { stepFree: false, luggage: 'light', pace: 'normal', unfamiliarStation: false, withChildren: false },
      notify: { channels: ['in_app', 'email'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
      status: 'Planned',
      boardedDifferentTrain: false,
      liftOutageOverride: false,
      pSurvive: 0.5,
      ci: { lower: 0.3, upper: 0.7, level: 0.9 },
      confidence: 'Unknown',
      tauPnrSec: 1200,
      dataAgeSec: 0,
      alternatives: [],
      history: [],
      hysteresisState: 'safe',
      recentAlertsCount: 0,
      createdAt: '2026-12-19T05:00:00.000Z',
      updatedAt: '2026-12-19T05:00:00.000Z',
    };
    await adapters.storage.putItem({ ...DdbKeys.journey('meera', 'j-lam-1'), EntityType: 'Journey', data: journey as any });
    await adapters.storage.putItem({
      ...DdbKeys.watchIndex('22436', '2026-12-19', 'j-lam-1'),
      EntityType: 'WatchIndex',
      data: { userId: 'meera', journeyId: 'j-lam-1', role: 'leg1' },
    });

    // 1. Ingest valid delayed event (+92m)
    const ev = {
      source: 'test-ntes-sim',
      eventId: 'ev-lam-1',
      serviceId: '22436',
      serviceDate: '2026-12-19',
      stopSeq: 2,
      stopCode: 'PRYJ',
      kind: 'estimate',
      time: '2026-12-19T13:40:00.000Z',
      delaySec: 5520,
      platform: 'P4',
      status: 'delayed',
      sourceTs: new Date(Date.now() - 60_000).toISOString(),
      version: 2,
      sourceQuality: 0.9,
    };
    const ingRes = await ingest(ev);
    expect(ingRes.accepted).toBe(true);

    // Duplicate blocked
    const dupRes = await ingest(ev);
    expect(dupRes.reason).toBe('duplicate_event_id');

    // Out-of-order older version blocked
    const staleRes = await ingest({ ...ev, eventId: 'ev-lam-old', version: 1, delaySec: 0 });
    expect(staleRes.reason).toBe('stale_version');

    // 2. Evaluate SQS batch: 1 valid EventBridge message + 1 poisoned message -> partial batch failure!
    const ebDetail = (adapters.eventBus as InMemoryEventBusAdapter).published[0]!.detail;
    const evalRes = await evaluate({
      Records: [
        { messageId: 'ok-msg', body: JSON.stringify({ detail: ebDetail }) },
        { messageId: 'bad-msg', body: 'not-json' },
      ],
    });
    expect(evalRes.batchItemFailures).toEqual([{ itemIdentifier: 'bad-msg' }]);

    // 3. Policy claims AlertLedger & publishes SNS; second call is DEDUPED
    const pol1 = await policy({ detail: { userId: 'meera', journeyId: 'j-lam-1' } });
    expect(['ALERT', 'ESCALATE', 'FINAL_CALL']).toContain(pol1.action);
    expect(pol1.publish?.deliveryConfirmed).toBe(false);

    const pol2 = await policy({ detail: { userId: 'meera', journeyId: 'j-lam-1' } });
    expect(['DEDUPED', 'SUPPRESS']).toContain(pol2.action);

    // 4. Recovery pre-warms alternatives
    const recRes = await recovery({ detail: { userId: 'meera', journeyId: 'j-lam-1' } });
    expect(recRes.statusCode).toBe(200);
    expect(recRes.optionsCount).toBeGreaterThan(0);

    // 5. Sweeper emits heartbeat_gap_sec
    const swRes = await sweeper();
    expect(swRes.statesScanned).toBe(1);
    expect((adapters.metrics as InMemoryMetricsAdapter).metrics.some((m) => m.name === 'heartbeat_gap_sec')).toBe(true);

    // 6. Journey API HTTP API v2 Lambda adapter maps Cognito JWT claims & serves /health
    const apiLambda = buildJourneyApiLambda(new FogModeApp(false));
    const health = await apiLambda({ rawPath: '/health', requestContext: { http: { method: 'GET', path: '/health' } } });
    expect(health.statusCode).toBe(200);
    expect(JSON.parse(health.body).ok).toBe(true);
  });
});
