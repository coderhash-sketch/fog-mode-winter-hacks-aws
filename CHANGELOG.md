# Changelog

## 1.0.0 — 2026-12-19
- Implemented complete Fog Mode platform strictly following the 44-page Master Project Blueprint v0.1.
- Added `@fog-mode/api-types`, `@fog-mode/core` (pure TS, zero AWS imports), `@fog-mode/adapters`, `@fog-mode/sim` (S1–S14 + FOG-IN + B0–B3 benchmark harness).
- Added 6 thin Lambda services + full-fidelity in-memory single-table DynamoDB/EventBridge/SQS/SNS runtime + local HTTP API server.
- Added AWS CDK TypeScript stack (`infra/`) with EventBridge, SQS+DLQ, DynamoDB single-table + KMS + TTL + 2 GSIs, Cognito, HTTP API, SNS, CloudWatch Dashboard & Alarms, canary alias, and $15/mo Budget cap.
- Built 2050 3D Command-Centre UI (`web/`) with React Three Fiber corridor terrain, 3D station platform topology, animated transfer arcs, volumetric fog particles, Recharts visualizations, counterfactual What-If lab, and live DynamoDB inspector.
- Added unit, property-based (`fast-check`), pipeline integration, and multi-user auth isolation tests.
