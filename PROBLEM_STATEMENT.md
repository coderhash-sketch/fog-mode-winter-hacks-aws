# Problem Statement & Traceability Matrix

## Original Statement
> "You're taking two trains home and your first train is running late. Enter both legs of the trip and get a heads-up if your connection is at risk, with the next service you could take. The hard part: Deciding when to send an alert when train updates are patchy and the time it takes to change platforms varies. Suggested AWS services: EventBridge, Lambda, DynamoDB, SNS."

## Problem-to-Solution Traceability Matrix

| Requirement | Component | Test / Verification | Measurable Outcome |
|---|---|---|---|
| Enter both legs & validate connection | `JourneysView.tsx`, `packages/core/src/validation.ts` | `tests/scenarios-s1-s15.test.ts` (Delhi→PRYJ→CNB) | Rejects invalid interchanges & negative slack |
| Connection survival probability | `packages/core/src/survival.ts` | `packages/core/src/core.test.ts` | Brier, ECE, ROC AUC, PR AUC (`npm run bench`) |
| Variable platform transfer time | `packages/core/src/pathfinding.ts` (Dijkstra), `transfer.ts` | `core.test.ts` + `scenarios-s1-s15.test.ts` | Min Safe Transfer Time = Expected + Safety Buffer |
| Patchy/stale updates & uncertainty | `computeDelaySigma`, `reconciliation.ts`, `Sweeper` | S4, S6, S9, S10 tests | Widens CI & downgrades confidence to Low/Unknown |
| Alert timing under uncertainty | `packages/core/src/policy.ts` | S1/S2/S3/S13 tests + benchmark | Alerts/journey vs B0/B3; zero duplicate `stateHash` |
| Next viable alternative service | `packages/core/src/recovery.ts` | S3, S7, S9 tests | Ranked feasible options + shared-fate fog warnings |
| Working notification delivery | `NotificationCenter.tsx`, `public/sw.js`, SNS emulation | Live browser Web Push permission + ack lifecycle | Tracked status: `CREATED/SENT/FAILED/ACKNOWLEDGED` |
| AWS EventBridge/Lambda/DDB/SNS | `infra/lib/fog-mode-stack.ts`, `services/*` | `infra` typecheck + local runtime tests | Honest `LOCAL EMULATION` vs `CDK DEFINED` dashboard |
