# Fog Mode — API Documentation Summary

OpenAPI spec also lives at `docs/10-api/openapi.yaml`. Core REST routes on `:4000`:
- **Auth:** `POST /auth/demo-login`, `GET /auth/me`
- **Journeys & Evaluation:** `GET/POST /journeys`, `GET/PATCH/DELETE /journeys/:id`, `POST /journeys/:id/what-if`, `GET /journeys/:id/audit`
- **Pre-Departure & 68-Train Catalogue:** `GET /pre-departure/catalogue`, `GET /pre-departure/catalogue/:trainNumber`, `POST /pre-departure/evaluate`, `POST /pre-departure/compare`, `GET /pre-departure/evaluate-models`
- **Enterprise Ops (RBAC):** `GET /enterprise/overview`, `GET/POST /incidents`, `PATCH /incidents/:id`, `GET /enterprise/audit/export?format=json|csv`
- **Commercial / Sales:** `POST /demo-requests`, `GET /demo-requests` (admin), `GET/POST /crm/leads` (admin), `PATCH /crm/leads/:id` (admin)
- **Docs & Enablement:** `GET /docs/list`, `GET /docs/file?name=<FILE.md>`
- **Simulation & Observability:** `GET /telemetry`, `GET /dynamodb/items`, `POST /sim/scenarios/:id/run`, `GET /sim/benchmarks`
