# FOG MODE — AWS Deployment Verification

**Honest Verdict:** **CDK Defined & Typechecked — NOT Deployed to Live AWS.**

All resources in `infra/lib/fog-mode-stack.ts`:
- `FogModeDataKey` (KMS, auto-rotation enabled)
- `FogModeSingleTable` (DynamoDB PAY_PER_REQUEST, KMS encrypted, TTL, PITR, `GSI1-StaleBucket`, `GSI2-UserStatus`)
- `FogModeArtifacts` (S3, SSL enforced, Block Public Access)
- `FogModeEventBus` (EventBridge custom bus)
- `EvaluatorQueue` + `EvaluatorDlq` (SQS KMS encrypted, maxReceiveCount 3, 14d DLQ retention)
- `FogModeAlertsTopic` (SNS KMS encrypted)
- `FogModeUsers` (Cognito User Pool + password policy)
- HTTP API Gateway + JWT Authorizer + CloudWatch Dashboard & Alarms + `$15/mo` AWS Budget guardrail

**Proposed Additions (Not Yet in CDK):** AWS WAF, Secrets Manager rotation, ECS Fargate Kafka consumer for push-stream brokers.
**Required to Verify Live Cloud Deployment:** AWS account credentials, `cdk bootstrap`, `cdk synth`, and `cdk deploy`.
