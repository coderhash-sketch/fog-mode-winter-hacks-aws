# FOG MODE — Form & API Test Report

**Automated Suite:** `8 / 8` test files, **`56 / 56` tests PASSED** (`vitest run`).

| Form / API | Verified Behavior | Result |
|---|---|---|
| `POST /journeys` (`JourneysView.tsx`) | Validates station match, chronology, cross-midnight, returns `400` on invalid payload | **PASS** |
| `GET /pre-departure/catalogue` | 68 unique trains, filters by origin/region/category/query, `404` RFC 7807 on unknown train | **PASS** |
| `POST /pre-departure/evaluate` & `/compare` | Evaluates all 68 trains individually; side-by-side comparison | **PASS** |
| `POST /demo-requests` (`DemoRequestView.tsx`) | Required fields, email validation, consent enforced (`400`), honeypot spam guard (`400`), **duplicate `(email, org, track)` returns `409 Conflict`**, stored locally, restricted `GET` to `platform_admin` | **PASS (Local)** |
| `GET/POST/PATCH /incidents` (`EnterpriseView.tsx`) | RBAC + tenant isolation (`403`), ack/assign/escalate/resolve, immutable operator audit | **PASS** |
| `GET /enterprise/audit/export?format=json\|csv` | Exports combined operator + decision audit trail; blocked for `passenger` | **PASS** |
| `GET/POST/PATCH /crm/leads` (`FounderView.tsx`) | `platform_admin`-only CRUD + 12-stage pipeline | **PASS** |
| `GET /docs/list` & `GET /docs/file` | Real allow-listed `.md` downloads; path traversal returns `404` | **PASS** |
| `POST /sim/scenarios/:id/run` & `/sim/inject-event` | Executes real backend runtime; DLQ handles malformed payloads | **PASS** |
