# FOG MODE — Product Audit (Enterprise Commercialization Baseline)

**Audit Date:** 2026-12-20  
**Positioning Target:** *Fog Mode — Predictive Journey Intelligence for Railways*  
**Auditor:** Principal Product Architect & Enterprise SaaS Readiness Lead  
**Repository:** `C:\Users\Anshika garg\.gemini\antigravity\scratch\fog-mode`

---

## Classification Key
1. **Fully implemented & tested** — Works end-to-end with automated test evidence.
2. **Implemented, needs improvement** — Functional, but needs UX, RBAC, or commercial depth.
3. **Partially implemented** — Core exists, missing cloud/integration/workflow piece.
4. **UI-only or simulated** — Demonstrates concept using synthetic data or local emulation.
5. **Missing** — Not yet present in the repository.
6. **Blocked** — Requires external credentials, contracts, or authorized railway APIs.

---

## Module-by-Module Classification

| Module | Current Path | Classification | Honest Notes |
|---|---|---|---|
| Pure Probabilistic Core | `packages/core/src/*` | **1. Fully implemented & tested** | Zero AWS imports; Monte Carlo, staleness variance, hysteresis, recovery, Dijkstra transfer pathfinding, journey validation. |
| Pre-Departure 4-Layer Engine | `packages/core/src/pre-departure.ts` | **1. Fully implemented & tested** | 7–365d calendar windows, EWMA, Pearson r, incoming rake confidence, 6 separate probabilities, 5-model × 4-horizon eval. |
| 68-Train Delhi Catalogue | `packages/core/src/delhi-catalogue.ts` | **2. Implemented, needs improvement** | 68 verified reference train identities across 5 Delhi terminals & 46 destinations; live feed `unavailable`, history `simulated_only`. |
| Event-Driven Runtime Emulation | `services/shared/src/index.ts` | **1. Fully implemented & tested** | Single-table DDB emulation, WatchIndex fan-out, monotonic versions, `stateHash` dedup, contradiction detection, DLQ. |
| Journey REST API | `services/journey-api/src/app.ts` | **2. Implemented, needs improvement** | Needs Enterprise Overview, Incident Management, RBAC/Tenant isolation, Demo Requests, Founder CRM endpoints. |
| AWS CDK Stack | `infra/lib/fog-mode-stack.ts` | **3. Partially implemented** | Valid TypeScript IaC (EventBridge, SQS+DLQ, KMS DDB, Cognito, HTTP API, SNS, CloudWatch); **not deployed to live AWS**. |
| Live Indian Railways (NTES) | `packages/adapters/src/providers.ts` | **6. Blocked** | No official public NTES developer API verified; honest `SIMULATED` mode active. |
| Live UK Darwin Push Port | `packages/adapters/src/index.ts` | **6. Blocked** | Adapter scaffolded and feature-flagged; requires RDM credentials & Fargate consumer. |
| Browser Push & Alerts | `web/public/sw.js`, `NotificationCenter.tsx` | **3. Partially implemented** | Web Notification API works locally; external AWS SNS email/SMS requires cloud deployment. |
| 3D India Railway Network | `web/src/components/three/IndiaTopology3D.tsx` | **2. Implemented, needs improvement** | Visually strong permanent dark 3D; standalone overview sliders should optionally sync with active persisted journey. |
| 3D Physical Indian Station | `web/src/components/three/IndianStation3D.tsx` | **1. Fully implemented & tested** | Vande Bharat, MEMU, Rajdhani, canopies, OHE, lifts, tactile strips, camera presets; permanently dark. |
| Station Transfer Digital Twin | `web/src/components/three/StationTopology3D.tsx` | **1. Fully implemented & tested** | Synced with persisted journey state, Dijkstra transfer path, lift outage detour, `"Availability unverified"`. |
| Simulation & Chaos Lab | `web/src/views/SimulatorView.tsx`, `packages/sim` | **1. Fully implemented & tested** | S1–S15 scenarios, fault injector, DLQ poison event, staleness sweep, feed outage toggle. |
| Calibration & Benchmarks | `web/src/views/BenchmarksView.tsx` | **1. Fully implemented & tested** | B0–B3 comparison, Brier, ROC AUC, PR AUC, ECE, SVG export — explicitly synthetic only. |
| Decision Audit Trail | `web/src/views/AuditView.tsx` | **2. Implemented, needs improvement** | Tracks evaluation/alert decisions; needs operator incident actions, exportable CSV/JSON governance report. |
| Light / Dark Design System | `web/src/index.css`, `ThemeContext.tsx` | **2. Implemented, needs improvement** | Currently defaults to **dark**; enterprise SaaS repositioning requires calm **light default** (`#F7F9FC`, `#2563EB`) + dark retained + permanent dark 3D. |
| Public Commercial Website | — | **5. Missing** | No buyer-facing commercial homepage, guided 9-step Delhi→PRYJ→CNB interactive demo, or demo request flow. |
| Enterprise Ops Console | — | **5. Missing** | Current `Command` tab is engineering-focused, not a Railway Operations Console (Exec Overview, Regional Risk, Incident Workspace, Comms, KPIs, Governance). |
| AWS Partner & Architecture Explorer | — | **5. Missing** | No dedicated AWS Partner experience with 3-state architecture explorer, workload calculator, FTR/Marketplace readiness, downloadable sales kit. |
| Indian Railways & RailTech Workspace | — | **5. Missing** | No RailTech Policy 50:50 proposal builder, buyer persona map, pilot configurator, or objection-handling workspace. |
| Commercial Packaging & ROI Calculator | — | **5. Missing** | No Essential/Pro/Enterprise/Custom configurator, transparent pricing assumptions, or interactive PDF-exportable ROI calculator. |
| Procurement Readiness & Founder CRM | — | **5. Missing** | No procurement evaluation pack, private founder lead pipeline, or 4 tailored pitch narratives. |
| Multi-Tenant RBAC | `services/journey-api/src/app.ts` | **3. Partially implemented** | Has `userId` isolation (`403` cross-user), lacks enterprise `tenantId` & 7-role RBAC matrix. |

---

## Key Strategic Finding
Fog Mode already possesses a **genuinely strong technical moat** (45/45 passing tests, pure probabilistic core, 68 verified Delhi-origin reference trains, honest simulation labeling, CDK IaC, and distinctive 3D visualizations). What prevents it from being *sold, piloted, and bought* today is **commercial packaging, enterprise operational workflows, buyer trust infrastructure, and a calm light-first SaaS UX**.
