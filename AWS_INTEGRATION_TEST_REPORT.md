# Fog Mode — AWS Integration Test Report

**Date:** 2026-12-20

## Local & Mocked AWS SDK v3 Tests (`npm test`)
- **Result:** **`9 / 9` test files, `64 / 64` tests PASSED** (`tests/aws-adapters.test.ts` + all prior suites).
- **Verified Behaviors:**
  - `RUNTIME_MODE=LOCAL` requires zero AWS credentials; `RUNTIME_MODE=AWS` throws explicit actionable error on missing env vars.
  - `DynamoDbStorageAdapter`: `putItemIfAbsent` (`ConditionalCheckFailedException` → `false`), monotonic `putTrainStateIfNewer`, `GSI1-StaleBucket` query.
  - `EventBridgeBusAdapter`: `PutEvents` success & `FailedEntryCount > 0` failure handling.
  - `SnsNotifierAdapter`: distinguishes `PUBLISHED_TO_TOPIC` (`deliveryConfirmed: false`) from confirmed recipient delivery; handles publish failure cleanly.
  - `CloudWatchMetricsAdapter`: emits `heartbeat_gap_sec` under namespace `FogMode`.
  - `EnterpriseStore`: single-table `DdbKeys` persistence for `Incident`, `DemoRequest`, `Lead`, and `OperatorAudit`.
  - Full 6-Lambda pipeline: `ingest → evaluate (SQS partial batch failure bad-msg) → policy (SNS + AlertLedger dedup) → recovery (4 options) → sweeper (heartbeat_gap_sec) → journey-api (/health 200)`.

## Live AWS Cloud Integration Tests
- **Status:** **BLOCKED** — AWS CLI is not installed and no AWS credentials are authenticated on this machine. Run after executing the setup & `cdk deploy` steps in `FOG_MODE_REAL_AWS_DEPLOYMENT_REPORT.md`.
