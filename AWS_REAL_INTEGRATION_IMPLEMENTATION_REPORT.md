# FOG MODE — Real AWS SDK v3 Integration & CDK Hardening Report

**Date:** 2026-12-20  
**Scope:** Priorities 1–4 approved from AWS technology-stack compliance audit  
**Cloud Deployment Status:** **NOT DEPLOYED** *(zero billable AWS resources created; local verification & CDK synthesis only)*

---

## 1. Summary of Completed Work

Fog Mode now uses clean **Ports & Adapters dependency injection** so the exact same domain logic and Lambda handlers operate in either:
- **`RUNTIME_MODE=LOCAL` (default):** Zero AWS credentials required, deterministic in-memory adapters, all existing demos & tests preserved.
- **`RUNTIME_MODE=AWS`:** Real **AWS SDK v3** adapters (`DynamoDBDocumentClient`, `EventBridgeClient`, `SNSClient`, `CloudWatchClient`). **Fails fast with an actionable configuration error** if any required env var (`TABLE_NAME`, `EVENT_BUS_NAME`, `ALERT_TOPIC_ARN`, `AWS_REGION`) is missing — never silently falls back to simulated mode.

---

## 2. Packages Installed

- `@fog-mode/shared`:
  - `@aws-sdk/client-dynamodb` (`^3.1194.0`)
  - `@aws-sdk/lib-dynamodb` (`^3.1194.0`)
  - `@aws-sdk/client-eventbridge` (`^3.1194.0`)
  - `@aws-sdk/client-sns` (`^3.1194.0`)
  - `@aws-sdk/client-cloudwatch` (`^3.1194.0`)
- `@fog-mode/infra` (devDependency):
  - `esbuild` (used by `aws-cdk-lib/aws-lambda-nodejs` `NodejsFunction` bundler)

Zero AWS credentials or SDK packages were added to `web/` (frontend never talks directly to AWS).

---

## 3. Files Created & Modified

### Created
- [`services/shared/src/aws-adapters.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/shared/src/aws-adapters.ts) — `StoragePort`, `EventBusPort`, `NotifierPort`, `MetricsPort`, in-memory implementations, real AWS SDK v3 implementations, and strict `createAdaptersFromEnv()`.
- [`services/ingest/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/ingest/src/lambda.ts) — Real standalone Ingest & Normalise Lambda (`TrainStateEventSchema` validation, conditional idempotent `TrainEvent` + monotonic `TrainState` puts, `heartbeat_gap_sec` metric, EventBridge `TrainUpdated`).
- [`services/evaluate/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/evaluate/src/lambda.ts) — Real SQS consumer Lambda with `batchItemFailures` partial-batch retry, `WatchIndex` query, `toTrainStateInput` normalization, `@fog-mode/core` evaluation, EventBridge `RiskChanged`.
- [`services/policy/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/policy/src/lambda.ts) — Real EventBridge `RiskChanged` consumer with conditional idempotent `AlertLedger` Put + SNS `PublishCommand` (explicitly stores `deliveryConfirmed: false` until receipt callback).
- [`services/recovery/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/recovery/src/lambda.ts) — Real EventBridge `RiskChanged` consumer computing and persisting ranked alternatives back to DynamoDB.
- [`services/sweeper/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/sweeper/src/lambda.ts) — Real EventBridge Scheduler consumer querying `GSI1-StaleBucket`, emitting `heartbeat_gap_sec` to CloudWatch, and triggering re-evaluation for stale trains.
- [`services/journey-api/src/lambda.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/journey-api/src/lambda.ts) — Real HTTP API Gateway v2 proxy Lambda mapping Cognito JWT `claims.sub` and invoking `FogModeApp.handle()`.
- [`tests/aws-adapters.test.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/tests/aws-adapters.test.ts) — 7 unit/integration tests covering mocked AWS SDK v3 adapters, strict env validation, `EnterpriseStore` single-table keys, and full 6-Lambda pipeline.

### Modified
- [`packages/api-types/src/index.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/packages/api-types/src/index.ts) — Added single-table `DdbKeys` builders for `incident`, `demoRequest`, `lead`, and `operatorAudit`.
- [`services/shared/src/index.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/shared/src/index.ts) — Exported adapters, added `FogModeRuntime.fromEnv()` and optional DI constructor.
- [`services/journey-api/src/enterprise.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/journey-api/src/enterprise.ts) — Persisted `Incident`, `DemoRequest`, `Lead`, and `OperatorAudit` via `StoragePort` + single-table `DdbKeys` (zero extra tables).
- [`services/journey-api/src/app.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/services/journey-api/src/app.ts) — Injected `runtime.adapters.storage` into `EnterpriseStore` and awaited `persist*` on mutations.
- [`infra/bin/fog-mode.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/infra/bin/fog-mode.ts) — Default region **`ap-south-1`** (overridable via `-c region=...` or `CDK_DEFAULT_REGION`), `deployEnv`, `opsAlertEmail`, and `corsAllowedOrigins` context options.
- [`infra/lib/fog-mode-stack.ts`](file:///C:/Users/Anshika%20garg/.gemini/antigravity/scratch/fog-mode/infra/lib/fog-mode-stack.ts) — Replaced **all 6 inline stubs** with real `NodejsFunction` (`esbuild`) bundles; enforced non-wildcard CORS; switched `prod` resources to `RemovalPolicy.RETAIN` + `deletionProtection: true`; removed hardcoded `ops@fog-mode.dev`; added optional SNS email subscription & Budget only when `opsAlertEmail` is supplied; scoped `cloudwatch:PutMetricData` strictly to namespace `FogMode`.

---

## 4. Defect Caught & Fixed During Testing

During unit testing of the new Lambda pipeline (`tests/aws-adapters.test.ts`), `buildEvaluateLambda` originally passed raw `TrainState.data` (`delaySec`) directly into `evaluateConnection()`, which expects `delayEstimateSec` — silently reading `delay = 0` and returning `100%` survival on a `+92m` delayed train! Fixed immediately with an explicit `toTrainStateInput` mapper and re-verified (`lambda.policy` triggered `ALERT`, `deliveryConfirmed: false`, and `lambda.recovery` returned 4 ranked options).

---

## 5. Verification Evidence

### Automated Tests (`npm test`)
- **`Test Files: 9 passed (9)`**
- **`Tests: 64 passed (64)`** *(all 57 existing tests + 7 new AWS adapter & real Lambda tests)*
- Covered: `LOCAL` vs `AWS` strict mode selection, `ConditionalCheckFailedException` duplicate/stale guards, `GSI1-StaleBucket` query, EventBridge `FailedEntryCount > 0`, SNS `PUBLISHED_TO_TOPIC` vs `deliveryConfirmed: false` & publish error handling, CloudWatch `heartbeat_gap_sec`, `EnterpriseStore` single-table keys, full 6-Lambda pipeline with SQS partial batch failure (`bad-msg`), duplicate & stale version blocking.

### Typechecks
- `@fog-mode/shared`: **exit `0`**
- `@fog-mode/service-journey-api`: **exit `0`**
- `@fog-mode/infra`: **exit `0`**

### CDK Synthesis & IAM Review (Local Only — No Deploy)
- **Dev synth (`npm run synth`)**: **exit `0`**, all 6 real Lambdas bundled via `esbuild`:
  - `IngestNormaliseFn`: `788.5kb`
  - `EvaluateRiskFn`: `808.7kb`
  - `AlertPolicyFn`: `794.9kb`
  - `RecoveryPlannerFn`: `804.4kb`
  - `StalenessSweeperFn`: `786.5kb`
  - `JourneyApiFn`: `919.6kb`
- **Prod synth (`-c deployEnv=prod -c region=ap-south-1 -c corsAllowedOrigins=https://app.fog-mode.example -c opsAlertEmail=alerts@fog-mode.example --output cdk.out.prod`)**: **exit `0`**
  - Verified **0 inline `ZipFile` stubs**.
  - Verified **6 `DeletionPolicy: "Retain"`** entries (KMS, DynamoDB, S3, SQS, DLQ, Cognito UserPool).
  - Verified **`DeletionProtectionEnabled: true`** on `FogModeSingleTable-prod`.
  - Verified **`AWS::SNS::Subscription`** and **`AWS::Budgets::Budget`** created only when `opsAlertEmail` is explicitly supplied.
  - Verified **3 scoped IAM conditions**: `"cloudwatch:namespace": "FogMode"` (`ingest`, `policy`, `sweeper`).
  - Verified **strict `AllowOrigins`** (wildcard `'*'` throws at synth time).

---

## 6. Remaining AWS Account Requirements & Exact Deployment Commands

*Not executed — requires your explicit approval and AWS credentials:*

1. Authenticate AWS CLI locally (never paste secrets in chat): `aws configure` or SSO (`aws sso login`).
2. Bootstrap CDK in target region (`ap-south-1` recommended for India residency):
   ```powershell
   cd infra
   npx cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1
   ```
3. Synthesize & review exact CloudFormation diff:
   ```powershell
   npx cdk diff -c deployEnv=prod -c region=ap-south-1 -c corsAllowedOrigins=https://your-domain.com -c opsAlertEmail=your-real-email@domain.com
   ```
4. Deploy (creates billable AWS resources — confirm before running):
   ```powershell
   npx cdk deploy -c deployEnv=prod -c region=ap-south-1 -c corsAllowedOrigins=https://your-domain.com -c opsAlertEmail=your-real-email@domain.com
   ```
5. Confirm the SNS email subscription link sent to `opsAlertEmail`, then run one live end-to-end test event through `IngestNormaliseFn` and verify DynamoDB items, CloudWatch `heartbeat_gap_sec`, and email receipt.
