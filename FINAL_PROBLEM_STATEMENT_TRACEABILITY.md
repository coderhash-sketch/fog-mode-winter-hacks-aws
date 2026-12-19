# FOG MODE — Final Problem Statement Traceability Matrix

**Authoritative Challenge:**
> *"You're taking two trains home and your first train is running late. Enter both legs of the trip and get a heads-up if your connection is at risk, with the next service you could take. The hard part: Deciding when to send an alert when train updates are patchy and the time it takes to change platforms varies. Suggested AWS services: EventBridge, Lambda, DynamoDB, SNS."*

| ID | Exact Requirement | Proposed / Actual Component | Backend / API | Test Evidence | Status | Limitation |
|---|---|---|---|---|---|---|
| **PS-01** | Enter both legs of a trip | `JourneysView.tsx`, `validation.ts` | `POST /journeys` | `acceptance-e2e.test.ts`, `master-compliance.test.ts` | **PASS** | Reference/simulated schedules |
| **PS-02** | Detect late first train & connection risk | `survival.ts` (Monte Carlo `N=2000` + Gaussian) | `FogModeRuntime.ingestEvent` | `acceptance-e2e.test.ts` (`>95% → <15%`) | **PASS** | Synthetic events only |
| **PS-03** | Heads-up alert when at risk | `policy.ts`, `NotificationCenter.tsx`, `/sw.js` | `SNS` emulation + Web Push API | `pipeline.test.ts` S3 (exactly 1 alert), browser test | **PARTIAL** | Browser push local; AWS SNS email/SMS not cloud-deployed |
| **PS-04** | Next service you could take | `recovery.ts`, `TIMETABLE_SERVICES` | `planRecovery()` | `acceptance-e2e.test.ts` (`12417-ALT`, `12301-ALT`) | **PASS** | Simulated onward timetable |
| **PS-05** | Decide alert timing with patchy updates | `reconciliation.ts`, staleness variance inflation, hysteresis, `stateHash` dedup | `Sweeper` + `AlertLedger` | S4, S10, S13, `master-compliance.test.ts` | **PASS** | Real-world feed noise characteristics pending pilot |
| **PS-06** | Variable platform transfer time | `pathfinding.ts` (Dijkstra), `transfer.ts`, `StationTopology3D.tsx` | `STATION_CONFIGS` | `core.test.ts`, S5, S11 lift outage | **PASS** | Illustrative geometry; `"Availability unverified"` lift honesty |
| **PS-07** | AWS EventBridge, Lambda, DynamoDB, SNS | `infra/lib/fog-mode-stack.ts`, `services/*` | `FogModeRuntime` local mirror | `infra` typecheck + runtime tests | **BLOCKED** | CDK stack valid but **not deployed** to live AWS (needs creds) |
| **PS-08** | Real-time Indian Railways feed | `packages/adapters/src/providers.ts` | `OfficialRailwayProvider` | `DATA_SOURCE_RESEARCH.md` | **BLOCKED** | No verified public official NTES API exists |
