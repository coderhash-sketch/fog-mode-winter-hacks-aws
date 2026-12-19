// Provisions Fog Mode resources against LocalStack (RUNTIME_MODE=LOCAL_AWS).
// Usage: node scripts/localstack-init.mjs
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { CreateEventBusCommand, EventBridgeClient, PutRuleCommand, PutTargetsCommand } from '@aws-sdk/client-eventbridge';
import { CreateQueueCommand, GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';
import { CreateTopicCommand, SNSClient } from '@aws-sdk/client-sns';

const endpoint = process.env.AWS_ENDPOINT_URL ?? 'http://localhost:4566';
const region = process.env.AWS_REGION ?? 'ap-south-1';
const cfg = { region, endpoint, credentials: { accessKeyId: 'test', secretAccessKey: 'test' } };

const ddb = new DynamoDBClient(cfg);
const eb = new EventBridgeClient(cfg);
const sqs = new SQSClient(cfg);
const sns = new SNSClient(cfg);

async function run() {
  // 1. DynamoDB Single Table
  try {
    await ddb.send(
      new CreateTableCommand({
        TableName: 'FogModeSingleTable-local',
        BillingMode: 'PAY_PER_REQUEST',
        AttributeDefinitions: [
          { AttributeName: 'PK', AttributeType: 'S' },
          { AttributeName: 'SK', AttributeType: 'S' },
          { AttributeName: 'GSI1PK', AttributeType: 'S' },
          { AttributeName: 'GSI1SK', AttributeType: 'S' },
          { AttributeName: 'GSI2PK', AttributeType: 'S' },
          { AttributeName: 'GSI2SK', AttributeType: 'S' },
        ],
        KeySchema: [
          { AttributeName: 'PK', KeyType: 'HASH' },
          { AttributeName: 'SK', KeyType: 'RANGE' },
        ],
        GlobalSecondaryIndexes: [
          { IndexName: 'GSI1-StaleBucket', KeySchema: [{ AttributeName: 'GSI1PK', KeyType: 'HASH' }, { AttributeName: 'GSI1SK', KeyType: 'RANGE' }], Projection: { ProjectionType: 'ALL' } },
          { IndexName: 'GSI2-UserStatus', KeySchema: [{ AttributeName: 'GSI2PK', KeyType: 'HASH' }, { AttributeName: 'GSI2SK', KeyType: 'RANGE' }], Projection: { ProjectionType: 'ALL' } },
        ],
      })
    );
    console.log('Created DynamoDB table: FogModeSingleTable-local');
  } catch (err) {
    if (err.name !== 'ResourceInUseException') throw err;
  }

  // 2. SQS DLQ + Main Queue
  const dlq = await sqs.send(new CreateQueueCommand({ QueueName: 'fog-mode-eval-dlq-local' }));
  const dlqAttrs = await sqs.send(new GetQueueAttributesCommand({ QueueUrl: dlq.QueueUrl, AttributeNames: ['QueueArn'] }));
  const mainQ = await sqs.send(
    new CreateQueueCommand({
      QueueName: 'fog-mode-eval-local',
      Attributes: {
        VisibilityTimeout: '60',
        RedrivePolicy: JSON.stringify({ deadLetterTargetArn: dlqAttrs.Attributes.QueueArn, maxReceiveCount: '3' }),
      },
    })
  );
  const qAttrs = await sqs.send(new GetQueueAttributesCommand({ QueueUrl: mainQ.QueueUrl, AttributeNames: ['QueueArn'] }));
  console.log('Created SQS Queue:', mainQ.QueueUrl);

  // 3. EventBridge Bus & Rule -> SQS
  try {
    await eb.send(new CreateEventBusCommand({ Name: 'fog-mode-events-local' }));
  } catch (err) {
    if (err.name !== 'ResourceAlreadyExistsException') throw err;
  }
  await eb.send(
    new PutRuleCommand({
      Name: 'TrainUpdatedToSqs-local',
      EventBusName: 'fog-mode-events-local',
      EventPattern: JSON.stringify({ 'detail-type': ['TrainUpdated'] }),
      State: 'ENABLED',
    })
  );
  await eb.send(
    new PutTargetsCommand({
      Rule: 'TrainUpdatedToSqs-local',
      EventBusName: 'fog-mode-events-local',
      Targets: [{ Id: 'eval-sqs', Arn: qAttrs.Attributes.QueueArn }],
    })
  );
  console.log('Created EventBridge bus & rule: fog-mode-events-local');

  // 4. SNS Topic
  const topic = await sns.send(new CreateTopicCommand({ Name: 'fog-mode-alerts-local' }));
  console.log('Created SNS Topic:', topic.TopicArn);
}

run().catch((err) => {
  console.error('LocalStack init failed:', err);
  process.exit(1);
});
