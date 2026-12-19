# STRIDE Threat Model — Fog Mode

| Threat | Surface | Mitigation |
|---|---|---|
| **Spoofing** | HTTP API requests | Cognito User Pool JWT authorizer; demo tokens scoped to local dev only |
| **Tampering** | Train event feed | Zod schema validation, monotonic `version > current` conditional writes, malformed payloads routed to DLQ |
| **Repudiation** | Alert decisions | Immutable Audit Log records inputs, outputs, `stateHash`, and delivery status |
| **Information Disclosure** | Cross-user journeys | DynamoDB `PK = USER#<uid>` isolation enforced in API handlers (403 on cross-user access); KMS encryption at rest; TTL on personal data |
| **Denial of Service** | Chatty feed / API | SQS buffering + DLQ, Lambda concurrency guard, API Gateway rate limits, $15/mo AWS Budget alarm |
| **Elevation of Privilege** | Lambda IAM | Least-privilege per-function CDK IAM grants; zero secrets in git (SSM Parameter Store) |
