# Fog Mode — Enterprise Architecture

Monorepo layering enforcing strict separation of domain math, adapters, runtime orchestration, IaC, and 3 UI experiences:
- `packages/core` — Pure deterministic/probabilistic TypeScript engine (**0 AWS imports**).
- `packages/api-types` — Zod domain contracts, RFC 7807 errors, DynamoDB single-table key builders.
- `packages/adapters` — `RailwayDataProvider` abstraction (`Official`, `Authorized3P`, `Historical`, `Synthetic`).
- `services/shared` — Event-driven single-table runtime (WatchIndex fan-out, monotonic versioning, `stateHash` dedup, DLQ).
- `services/journey-api` — REST API + Enterprise RBAC/Tenant isolation + Incidents + Demo Requests + Founder CRM + Docs serving.
- `infra/` — AWS CDK TypeScript stack (EventBridge, SQS+DLQ, Lambda, KMS DynamoDB, Cognito, HTTP API, SNS, CloudWatch).
- `web/` — React 18 + Vite + Tailwind + R3F/Three.js (Light enterprise default + Dark mode + permanent dark 3D).
