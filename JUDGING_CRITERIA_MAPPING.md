# FOG MODE — Judging Criteria Mapping

| Typical Judging Criterion | Fog Mode Evidence |
|---|---|
| **Problem Alignment** | Directly solves patchy updates, variable platform transfers, alert timing & next-service recovery (`FINAL_PROBLEM_STATEMENT_TRACEABILITY.md`). |
| **Technical Depth & Architecture** | Pure TS core (0 AWS imports), seeded Monte Carlo + Gaussian cross-check, Dijkstra pathfinding, single-table DDB emulation, CDK IaC. |
| **AWS-Native Design** | EventBridge → SQS+DLQ → Lambda → DynamoDB → SNS → Cognito/API GW + KMS + CloudWatch + `$15/mo` budget alarm. |
| **Innovation & UX** | 3-mode SaaS (Passenger / Enterprise / Partner), 68-train Pre-Departure Engine, permanent dark 3D India & physical station twins, dedicated **Judge Mode**. |
| **Reliability & Testing** | **56 / 56 automated tests** across 8 suites including chaos, DLQ, concurrency, contradictions, RBAC, tenant isolation, and duplicate-form `409`. |
| **Honesty & Commercial Readiness** | Zero fake live data, zero fake logos/AWS badges, separate synthetic vs real-world metrics, RailTech 50:50 pilot builder & ROI calculator. |
