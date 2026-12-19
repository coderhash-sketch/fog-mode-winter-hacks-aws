# Fog Mode — Reliability & SLA (Proposed Pilot Targets)

> **Status:** Proposed operational targets for cloud-deployed SaaS — NOT active contractual guarantees.

- **Pipeline latency target:** `< 30 s` end-to-end from authorized feed receipt to passenger evaluation (measured `< 6 ms` in local in-memory emulation).
- **Resilience patterns implemented:** SQS Dead-Letter Queue for poison payloads, idempotent `eventId` dedup, monotonic version writes, `stateHash` alert dedup, staleness sweeper, honest `SCHEDULE-ONLY` degradation.
- **Availability target (post-deploy):** Multi-AZ managed AWS serverless services (DynamoDB, Lambda, EventBridge, SQS, SNS) with PITR backup & CloudWatch alarms.
- **Support model:** Business-hours pilot support; 24×7 escalation available under Custom Enterprise agreements.
