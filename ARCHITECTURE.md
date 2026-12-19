# System Architecture, Security & Deployment Summary

- **Architecture:** Monorepo ports-and-adapters (`@fog-mode/api-types`, pure `@fog-mode/core` with **zero AWS imports**, `@fog-mode/adapters`, `@fog-mode/sim`, thin Lambda handlers in `services/*`, CDK IaC in `infra/`, React + Vite + R3F frontend in `web/`).
- **Single-Table DynamoDB:** `USER#<uid>/JOURNEY#<jid>`, `TRAIN#<svc>#<date>/JOURNEY#<jid>` (watch-index fan-out), `STATE#<svc>#<date>/LATEST` (monotonic version conditional write), `JOURNEY#<jid>/ALERT#<ts>#<stateHash>` (idempotent alert ledger), `JOURNEY#<jid>/AUDIT#<ts>`, `STATION#<code>/PLATFORMS`, plus `GSI1-StaleBucket`, `GSI2-UserStatus`, KMS encryption, and TTL.
- **Security:** Cognito User Pool JWT authorizer, `PK = USER#<uid>` isolation (`403` tested), Zod input validation, RFC 7807 Problem Details, least-privilege IAM, zero secrets in git, `$15/mo` AWS Budget alarm.
- **Deployment:** Run `npm run synth --workspace=@fog-mode/infra` then `cdk deploy` with configured AWS credentials and real email in Budgets notification.
- **Local Dev:** `npm run dev` starts both API (`:4000`) and 3D Web App (`:5173`).
