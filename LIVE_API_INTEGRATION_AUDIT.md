# FOG MODE — Live API Integration Audit

**Audit Date:** 2026-12-20

| Integration | Status | Endpoint / Config | Auth / Credentials | Honest Verification Result |
|---|---|---|---|---|
| Internal Fog Mode REST API | **OPERATIONAL (Local)** | `http://localhost:4000` | Demo JWT / `X-Demo-User` | Tested end-to-end across all routes; 50+ automated tests + live browser |
| Indian Railways NTES | **BLOCKED** | No public official API | Not available | Zero scraping; `SIMULATED` / `UNAVAILABLE` badges active |
| UK Darwin RDM Push Port v18 | **BLOCKED (Scaffolded)** | Kafka consumer required | Not configured | Adapter feature-flagged in `packages/adapters/src/index.ts` |
| Browser Web Push API | **OPERATIONAL (Local)** | `/sw.js` + `Notification` | User permission | Permission & test push verified locally |
| Amazon SNS Email / SMS | **NOT DEPLOYED** | CDK `FogModeAlertsTopic` | AWS credentials needed | Local ledger tracks queued/sent/suppressed/deduped honestly |
| Demo Request Email Webhook | **LOCAL ONLY** | `POST /demo-requests` | Not configured | Validated, deduped (`409`), stored in backend; no fake email claim |
