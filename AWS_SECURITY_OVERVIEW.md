# Fog Mode — AWS Security Overview (Updated)

- **Zero Secrets in Code / Frontend:** Frontend never holds AWS credentials; `web/` has zero `@aws-sdk/*` packages.
- **Fail-Fast Runtime Isolation:** `RUNTIME_MODE=AWS` rejects missing env vars with an explicit error and never silently falls back to local simulation.
- **Encryption:** Customer-managed rotating KMS key (`FogModeDataKey`) on DynamoDB, SQS, DLQ, and SNS; SSL enforced & Block Public Access on S3.
- **Least-Privilege IAM:** Per-function grants only; `cloudwatch:PutMetricData` scoped strictly with `"cloudwatch:namespace": "FogMode"`.
- **CORS & Auth:** Wildcard CORS `'*'` throws at CDK synth time; HTTP API Gateway protected by Cognito JWT Authorizer.
- **Data Protection:** `-c deployEnv=prod` enforces `RemovalPolicy.RETAIN`, `deletionProtection: true` on DynamoDB, S3 versioning, and 30-day log retention.
- **Governance Tags:** `Project=FogMode`, `Environment=Hackathon|Production`, `Owner=FogModeTeam`, `ManagedBy=AWS-CDK`.
