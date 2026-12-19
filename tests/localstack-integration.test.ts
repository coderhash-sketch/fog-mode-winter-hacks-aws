import { describe, expect, it } from 'vitest';
import { createAdaptersFromEnv } from '../services/shared/src/aws-adapters';

const runLocalStack = process.env.RUN_LOCALSTACK_TESTS === '1';

describe.skipIf(!runLocalStack)('LocalStack Integration (RUNTIME_MODE=LOCAL_AWS)', () => {
  it('persists DynamoDB item across adapter recreation, publishes EventBridge, SQS, and SNS', async () => {
    const env = {
      RUNTIME_MODE: 'LOCAL_AWS',
      AWS_ENDPOINT_URL: process.env.AWS_ENDPOINT_URL ?? 'http://localhost:4566',
      AWS_REGION: process.env.AWS_REGION ?? 'ap-south-1',
      TABLE_NAME: 'FogModeSingleTable-local',
      EVENT_BUS_NAME: 'fog-mode-events-local',
      QUEUE_URL: process.env.QUEUE_URL ?? 'http://localhost:4566/000000000000/fog-mode-eval-local',
      ALERT_TOPIC_ARN: process.env.ALERT_TOPIC_ARN ?? 'arn:aws:sns:ap-south-1:000000000000:fog-mode-alerts-local',
    };

    const a1 = createAdaptersFromEnv(env);
    await a1.storage.putItem({ PK: 'TEST#LS', SK: 'ITEM#1', EntityType: 'Audit', data: { ok: true } });

    const a2 = createAdaptersFromEnv(env);
    const readBack = await a2.storage.getItem('TEST#LS', 'ITEM#1');
    expect(readBack?.data.ok).toBe(true);

    const ebRes = await a2.eventBus.publishEvent('TrainUpdated', { serviceId: '22436', test: true });
    expect(ebRes.ok).toBe(true);

    const sqsRes = await a2.queue.sendMessage({ hello: 'localstack' });
    expect(sqsRes.ok).toBe(true);

    const snsRes = await a2.notifier.publishAlert({
      journeyId: 'j-ls-1',
      userId: 'meera',
      urgency: 'high',
      headline: 'LocalStack test alert',
      explanation: 'End-to-end LocalStack check',
      stateHash: 'ls-hash-1',
      channels: ['email'],
    });
    expect(snsRes.status).toBe('PUBLISHED_TO_TOPIC');
    expect(snsRes.deliveryConfirmed).toBe(false);
  });
});
