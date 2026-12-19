# FOG MODE — AWS Security Audit

| Control | Implementation Status | Details |
|---|---|---|
| Encryption at Rest | **CDK Defined** | Customer-managed KMS key on DynamoDB, SQS/DLQ, SNS; S3 managed encryption |
| Encryption in Transit | **CDK Defined** | HTTPS API Gateway, `enforceSSL: true` on S3 |
| Secrets Hygiene | **PASS** | Zero AWS keys or railway API secrets in repo or frontend |
| Identity & Auth | **CDK Defined / Local Emulated** | Cognito JWT authorizer in CDK; local demo JWT/header emulation in `dev:api` |
| Edge Protection (WAF) | **Proposed** | Recommended before public government/enterprise launch |
| Cost Guardrail | **CDK Defined** | `$15/mo` AWS Budget alarm in `fog-mode-stack.ts` |
| Data Destruction Policy | **Note (Dev Only)** | `RemovalPolicy.DESTROY` on dev table/bucket/key — change to `RETAIN` for production! |
