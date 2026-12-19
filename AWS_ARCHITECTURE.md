# Fog Mode — AWS Architecture (Updated Post-SDK Integration)

**Stack Name:** `FogModeWinterHacksStack` · **Default Region:** `ap-south-1`  
**Status:** Real AWS SDK v3 adapters & `NodejsFunction` (`esbuild`) Lambdas implemented and CDK-synthesized; **awaiting AWS CLI installation & account authentication for live deployment**.

## Event-Driven Pipeline (`RUNTIME_MODE=AWS`)
`Railway Data Provider → JourneyApiFn / IngestNormaliseFn → EventBridge (fog-mode-events-dev) → SQS (EvaluatorQueue + KMS DLQ) → EvaluateRiskFn → DynamoDB (FogModeSingleTable-dev + WatchIndex + GSI1/GSI2) → EventBridge (RiskChanged) → AlertPolicyFn (AlertLedger conditional put) + RecoveryPlannerFn → SNS (fog-mode-alerts-dev) → Email Subscription`

`StalenessSweeperFn` runs every 2 minutes via EventBridge Scheduler, querying `GSI1-StaleBucket` and emitting `heartbeat_gap_sec`.

## CloudWatch Observability
Explicit log groups (`/aws/lambda/fog-mode-<env>-<fn>`, 14d dev / 30d prod), dashboard (`FogMode-Operations-<env>`), 2 alarms (`EvaluatorDlqAlarm`, `HeartbeatGapAlarm`), and custom namespace `FogMode` metrics: `events_received`, `events_processed`, `events_failed`, `ingest_malformed_events`, `ingest_duplicate_events`, `prediction_recalculations`, `alerts_generated`, `sns_publish_failures`, `heartbeat_gap_sec`.
