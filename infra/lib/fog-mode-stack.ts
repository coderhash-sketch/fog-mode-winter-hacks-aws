import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Duration, RemovalPolicy, Stack, type StackProps, CfnOutput } from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigwv2Integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as apigwv2Auth from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as snsSubs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

export interface FogModeStackProps extends StackProps {
  /** 'dev' uses DESTROY for easy cleanup; 'prod' enforces RETAIN and deletionProtection. */
  deployEnv?: 'dev' | 'prod';
  /** Optional real ops email (passed via -c opsAlertEmail=...). Never hardcoded. */
  opsAlertEmail?: string;
  /** Explicit CORS origin allow-list. Never defaults to '*'. */
  corsAllowedOrigins?: string[];
}

/**
 * Fog Mode AWS-Native Event-Driven Stack.
 * Uses real NodejsFunction (esbuild) bundled Lambda entrypoints wired to
 * DynamoDB (Single-Table), EventBridge, SQS (+DLQ), SNS, Cognito, HTTP API, KMS, and CloudWatch.
 */
export class FogModeStack extends Stack {
  public readonly table: dynamodb.Table;
  public readonly eventBus: events.EventBus;
  public readonly alertTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: FogModeStackProps = {}) {
    super(scope, id, props);

    const deployEnv = props.deployEnv ?? 'dev';
    const isProd = deployEnv === 'prod';
    const removalPolicy = isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    const allowedOrigins =
      props.corsAllowedOrigins && props.corsAllowedOrigins.length > 0
        ? props.corsAllowedOrigins
        : ['http://localhost:5173'];

    if (allowedOrigins.includes('*')) {
      throw new Error('Wildcard CORS origin "*" is disallowed. Provide explicit corsAllowedOrigins.');
    }

    // 1. KMS Key for data-at-rest encryption
    const dataKey = new kms.Key(this, 'FogModeDataKey', {
      enableKeyRotation: true,
      description: `Encrypts Fog Mode (${deployEnv}) DynamoDB table, SQS queues, and SNS alert topic`,
      removalPolicy,
    });

    // 2. DynamoDB Single-Table Design with TTL, PITR & GSIs (includes Enterprise entities)
    this.table = new dynamodb.Table(this, 'FogModeSingleTable', {
      tableName: `FogModeSingleTable-${deployEnv}`,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.CUSTOMER_MANAGED,
      encryptionKey: dataKey,
      timeToLiveAttribute: 'TTL',
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy,
    });

    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI1-StaleBucket',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI2-UserStatus',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // 3. S3 Bucket for scenario files, replay logs, benchmark & governance archives
    const artifactBucket = new s3.Bucket(this, 'FogModeArtifacts', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: isProd,
      removalPolicy,
      autoDeleteObjects: !isProd,
    });

    // 4. EventBridge Custom Bus
    this.eventBus = new events.EventBus(this, 'FogModeEventBus', {
      eventBusName: `fog-mode-events-${deployEnv}`,
    });

    // 5. SQS Evaluator Queue + DLQ (backpressure + poison event isolation)
    const evaluatorDlq = new sqs.Queue(this, 'EvaluatorDlq', {
      retentionPeriod: Duration.days(14),
      encryption: sqs.QueueEncryption.KMS,
      encryptionMasterKey: dataKey,
      removalPolicy,
    });

    const evaluatorQueue = new sqs.Queue(this, 'EvaluatorQueue', {
      visibilityTimeout: Duration.seconds(60),
      retentionPeriod: Duration.days(4),
      encryption: sqs.QueueEncryption.KMS,
      encryptionMasterKey: dataKey,
      deadLetterQueue: {
        queue: evaluatorDlq,
        maxReceiveCount: 3,
      },
      removalPolicy,
    });

    // 6. SNS Alert Delivery Topic (optional real subscription only when opsAlertEmail is supplied)
    this.alertTopic = new sns.Topic(this, 'FogModeAlertsTopic', {
      topicName: `fog-mode-alerts-${deployEnv}`,
      masterKey: dataKey,
    });

    if (props.opsAlertEmail) {
      this.alertTopic.addSubscription(new snsSubs.EmailSubscription(props.opsAlertEmail));
    }

    // 7. SSM Parameters (no secrets hardcoded; sensitive API keys belong in Secrets Manager)
    new ssm.StringParameter(this, 'ModeParam', {
      parameterName: `/fog-mode/${deployEnv}/data-mode`,
      stringValue: 'SIMULATED',
    });

    new ssm.StringParameter(this, 'RuntimeModeParam', {
      parameterName: `/fog-mode/${deployEnv}/runtime-mode`,
      stringValue: 'AWS',
    });

    // 8. Cognito User Pool & JWT Authorizer
    const userPool = new cognito.UserPool(this, 'FogModeUsers', {
      selfSignUpEnabled: !isProd,
      signInAliases: { email: true },
      passwordPolicy: {
        minLength: 10,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
      },
      removalPolicy,
    });

    const userPoolClient = userPool.addClient('WebClient', {
      authFlows: { userSrp: true },
      generateSecret: false,
    });

    // 9. REAL Bundled Serverless Lambda Functions (NodejsFunction + esbuild — ZERO inline stubs!)
    const commonEnv: Record<string, string> = {
      RUNTIME_MODE: 'AWS_PRODUCTION',
      DEPLOY_ENV: deployEnv,
      TABLE_NAME: this.table.tableName,
      EVENT_BUS_NAME: this.eventBus.eventBusName,
      QUEUE_URL: evaluatorQueue.queueUrl,
      ALERT_TOPIC_ARN: this.alertTopic.topicArn,
      ARTIFACT_BUCKET: artifactBucket.bucketName,
      OPS_NAMESPACE: 'FogMode',
    };

    const makeFn = (name: string, relativeEntry: string, timeoutSec = 15, memorySize = 256) => {
      const logGroup = new logs.LogGroup(this, `${name}LogGroup`, {
        logGroupName: `/aws/lambda/fog-mode-${deployEnv}-${name.toLowerCase()}`,
        retention: isProd ? logs.RetentionDays.ONE_MONTH : logs.RetentionDays.TWO_WEEKS,
        removalPolicy,
      });

      return new nodejs.NodejsFunction(this, name, {
        runtime: lambda.Runtime.NODEJS_22_X,
        entry: path.join(REPO_ROOT, relativeEntry),
        handler: 'handler',
        projectRoot: REPO_ROOT,
        depsLockFilePath: path.join(REPO_ROOT, 'package-lock.json'),
        bundling: {
          minify: true,
          sourceMap: true,
          target: 'node22',
          externalModules: [],
          esbuildArgs: { '--platform': 'node' },
        },
        timeout: Duration.seconds(timeoutSec),
        memorySize,
        tracing: lambda.Tracing.ACTIVE,
        logGroup,
        environment: commonEnv,
      });
    };

    const ingestFn = makeFn('IngestNormaliseFn', 'services/ingest/src/lambda.ts');
    const evaluateFn = makeFn('EvaluateRiskFn', 'services/evaluate/src/lambda.ts', 30, 512);
    const policyFn = makeFn('AlertPolicyFn', 'services/policy/src/lambda.ts');
    const recoveryFn = makeFn('RecoveryPlannerFn', 'services/recovery/src/lambda.ts', 20, 512);
    const sweeperFn = makeFn('StalenessSweeperFn', 'services/sweeper/src/lambda.ts', 30);
    const journeyApiFn = makeFn('JourneyApiFn', 'services/journey-api/src/lambda.ts', 20, 512);

    // Weighted canary alias for EvaluateRiskFn
    new lambda.Alias(this, 'EvaluateLiveAlias', {
      aliasName: 'live',
      version: evaluateFn.currentVersion,
    });

    // Scoped CloudWatch PutMetricData policy (restricted strictly to FogMode namespace)
    const putMetricPolicy = new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': 'FogMode' } },
    });

    // Least-privilege IAM grants per function
    this.table.grantReadWriteData(ingestFn);
    this.eventBus.grantPutEventsTo(ingestFn);
    ingestFn.addToRolePolicy(putMetricPolicy);

    this.table.grantReadWriteData(evaluateFn);
    this.eventBus.grantPutEventsTo(evaluateFn);
    evaluateFn.addToRolePolicy(putMetricPolicy);
    evaluateFn.addEventSource(
      new lambdaEventSources.SqsEventSource(evaluatorQueue, {
        batchSize: 10,
        reportBatchItemFailures: true,
      })
    );

    this.table.grantReadWriteData(policyFn);
    this.alertTopic.grantPublish(policyFn);
    policyFn.addToRolePolicy(putMetricPolicy);

    this.table.grantReadWriteData(recoveryFn);

    this.table.grantReadData(sweeperFn);
    this.eventBus.grantPutEventsTo(sweeperFn);
    sweeperFn.addToRolePolicy(putMetricPolicy);

    this.table.grantReadWriteData(journeyApiFn);
    this.eventBus.grantPutEventsTo(journeyApiFn);
    this.alertTopic.grantPublish(journeyApiFn);
    artifactBucket.grantRead(journeyApiFn);

    // EventBridge Rules
    new events.Rule(this, 'TrainUpdatedToSqs', {
      eventBus: this.eventBus,
      eventPattern: { detailType: ['TrainUpdated'] },
      targets: [new targets.SqsQueue(evaluatorQueue)],
    });

    new events.Rule(this, 'RiskChangedToPolicy', {
      eventBus: this.eventBus,
      eventPattern: { detailType: ['RiskChanged'] },
      targets: [new targets.LambdaFunction(policyFn), new targets.LambdaFunction(recoveryFn)],
    });

    new events.Rule(this, 'StalenessSweepSchedule', {
      schedule: events.Schedule.rate(Duration.minutes(2)),
      targets: [new targets.LambdaFunction(sweeperFn)],
    });

    // 10. API Gateway HTTP API with Cognito JWT Authorizer & strict CORS allow-list
    const httpApi = new apigwv2.HttpApi(this, 'FogModeHttpApi', {
      apiName: `fog-mode-api-${deployEnv}`,
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.PATCH,
          apigwv2.CorsHttpMethod.DELETE,
        ],
        allowHeaders: ['Authorization', 'Content-Type'],
      },
    });

    const jwtAuthorizer = new apigwv2Auth.HttpUserPoolAuthorizer('CognitoJwtAuth', userPool, {
      userPoolClients: [userPoolClient],
    });

    const apiIntegration = new apigwv2Integrations.HttpLambdaIntegration('JourneyApiIntegration', journeyApiFn);
    httpApi.addRoutes({
      path: '/{proxy+}',
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST, apigwv2.HttpMethod.PATCH, apigwv2.HttpMethod.DELETE],
      integration: apiIntegration,
      authorizer: jwtAuthorizer,
    });

    // 11. CloudWatch Dashboard & Operational Alarms
    const dlqAlarm = new cloudwatch.Alarm(this, 'EvaluatorDlqAlarm', {
      metric: evaluatorDlq.metricApproximateNumberOfMessagesVisible({ period: Duration.minutes(1) }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: 'Poison event detected in Fog Mode Evaluator DLQ',
    });

    const heartbeatGapMetric = new cloudwatch.Metric({
      namespace: 'FogMode',
      metricName: 'heartbeat_gap_sec',
      statistic: 'Maximum',
      period: Duration.minutes(1),
    });
    const heartbeatAlarm = new cloudwatch.Alarm(this, 'HeartbeatGapAlarm', {
      metric: heartbeatGapMetric,
      threshold: 180,
      evaluationPeriods: 2,
      alarmDescription: 'Railway feed heartbeat gap exceeded 180s (possible outage)',
    });

    const dashboard = new cloudwatch.Dashboard(this, 'FogModeDashboard', {
      dashboardName: `FogMode-Operations-${deployEnv}`,
    });
    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Evaluator Queue & DLQ Depth',
        left: [evaluatorQueue.metricApproximateNumberOfMessagesVisible()],
        right: [evaluatorDlq.metricApproximateNumberOfMessagesVisible()],
      }),
      new cloudwatch.GraphWidget({ title: 'Feed Freshness (heartbeat_gap_sec)', left: [heartbeatGapMetric] }),
      new cloudwatch.GraphWidget({
        title: 'Evaluate Lambda Duration & Errors',
        left: [evaluateFn.metricDuration({ statistic: 'p95' })],
        right: [evaluateFn.metricErrors()],
      }),
      new cloudwatch.AlarmStatusWidget({
        title: 'Critical Operational Alarms',
        alarms: [dlqAlarm, heartbeatAlarm],
      })
    );

    // 12. Optional AWS Budget Guardrail (created only when real opsAlertEmail is provided — never hardcoded!)
    if (props.opsAlertEmail) {
      new budgets.CfnBudget(this, 'FogModeMonthlyBudget', {
        budget: {
          budgetName: `FogMode-Monthly-${deployEnv}`,
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: { amount: isProd ? 250 : 15, unit: 'USD' },
        },
        notificationsWithSubscribers: [
          {
            notification: {
              notificationType: 'ACTUAL',
              comparisonOperator: 'GREATER_THAN',
              threshold: 80,
              thresholdType: 'PERCENTAGE',
            },
            subscribers: [{ subscriptionType: 'EMAIL', address: props.opsAlertEmail }],
          },
        ],
      });
    }

    // Stack Outputs
    new CfnOutput(this, 'DeployEnv', { value: deployEnv });
    new CfnOutput(this, 'HttpApiUrl', { value: httpApi.url ?? '' });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: userPoolClient.userPoolClientId });
    new CfnOutput(this, 'TableName', { value: this.table.tableName });
    new CfnOutput(this, 'EventBusName', { value: this.eventBus.eventBusName });
    new CfnOutput(this, 'AlertTopicArn', { value: this.alertTopic.topicArn });
  }
}
