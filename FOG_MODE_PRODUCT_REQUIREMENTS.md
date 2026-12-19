# Fog Mode — Product Requirements Document

## Functional Requirements
- **FR-1 (Passenger):** Origin/destination/date journey builder, station autocomplete, 68-train Delhi-origin catalogue search/filter/compare, leave-home recommendation, survival probability with uncertainty intervals, ranked alternatives, alert preferences.
- **FR-2 (Enterprise Ops):** Executive KPI overview computed from live store, regional zone/division/station filters, pre-departure watchlist, connection-risk queue, incident CRUD workspace (`ack/assign/escalate/resolve` + notes + history), comms delivery monitor, separate product vs operational KPIs, exportable JSON/CSV governance audit trail.
- **FR-3 (AWS Partner):** 3-state Architecture Explorer (`Deployed`, `Implemented CDK`, `Proposed`), interactive workload calculator with illustrative disclaimer, honest APN/FTR/Marketplace readiness tracker, real downloadable enablement kit.
- **FR-4 (Indian Railways):** Buyer persona map, RailTech Policy 50:50 proposal builder, pilot configurator, baseline-vs-pilot metrics, 12 objection-handling responses.
- **FR-5 (Commercial & Sales):** Modular packaging, pricing configurator separating infra vs licensing vs implementation, PDF-printable ROI calculator, procurement evaluation pack, validated demo request workflow (4 tracks, consent, honeypot), RBAC-gated Founder CRM & 4 pitch narratives.

## Non-Functional Requirements
- Light-first WCAG AA enterprise UI (`#F7F9FC`, `#FFFFFF`, `#172B4D`, `#2563EB`) with full Dark Mode & permanent dark 3D viewports.
- Zero AWS imports inside `packages/core`.
- Honest data provenance badges (`LIVE VERIFIED`, `HISTORICAL`, `SIMULATED`, `STALE`, `UNAVAILABLE`).
- RBAC enforcement across 7 enterprise roles with tenant isolation.
