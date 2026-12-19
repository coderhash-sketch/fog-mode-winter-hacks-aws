# FOG MODE — Reliability & Failure-Mode Test Report

Verified in `tests/master-compliance.test.ts`, `tests/scenarios-s1-s15.test.ts`, `tests/pipeline.test.ts`, and `tests/acceptance-e2e.test.ts`:

| Failure Scenario | Expected Behavior | Verified Result |
|---|---|---|
| Provider unavailable / feed outage | Degrade honestly to `SCHEDULE-ONLY / Unknown`; never claim `Safe` | **PASS** |
| Malformed payload / invalid timestamp | Reject event (`accepted: false`) & route to SQS DLQ | **PASS** |
| Duplicate `eventId` | Ignore idempotently; zero state drift or duplicate alerts | **PASS** |
| Out-of-order older `version` | Monotonic version guard ignores stale overwrite | **PASS** |
| Conflicting multi-source readings | Inverse-variance reconciliation flags contradiction & inflates variance | **PASS** |
| Stale update age ≥ 6m / ≥ 20m | Widens credible interval & downgrades confidence (`Low` / `Unknown`) | **PASS** |
| Concurrent burst updates (`v20–v24`) | Clean convergence at highest version (`v24`), zero corruption | **PASS** |
| Step-free lift outage (`S11`) | Detours route & increases minimum safe transfer buffer | **PASS** |
| Connecting train cancelled (`S7`) | Surfaces feasible onward alternatives without recommending departed train | **PASS** |
| Missing train / unknown route | Returns structured RFC 7807 `404 ProblemDetails` | **PASS** |
| Duplicate demo submission | Returns RFC 7807 `409 Conflict` | **PASS** |
| Unauthorized / cross-tenant mutation | Returns `403 Forbidden` with zero state change | **PASS** |
