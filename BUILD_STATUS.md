# FOG MODE — Build Status Ledger

**Last Updated:** 2026-12-19

## Completed & Verified
- Monorepo architecture (`packages/*`, `services/*`, `infra/`, `web/`, `tests/`) preserved and upgraded.
- **Core Intelligence Engine (`@fog-mode/core`):** Zero AWS imports. Seeded Monte Carlo (`N = 2,000`), closed-form Gaussian comparison, staleness inflation, multi-source contradiction detection, **Dijkstra platform pathfinding (`pathfinding.ts`)**, **Minimum Safe Transfer Buffer**, **Journey Validation Engine (`validation.ts`)**, expected-cost alert policy with hysteresis & `stateHash` deduplication, recovery planner, counterfactual what-if, disruption propagation DAG.
- **Data Providers (`@fog-mode/adapters`):** `RailwayDataProvider` interface (`OfficialRailwayProvider`, `AuthorizedThirdPartyProvider`, `HistoricalDataProvider`, `SyntheticSimulationProvider`) with UTC `sourceTs`/`ingestedAt` separation.
- **Signature 3D Experiences (Permanently Dark):**
  - **Interactive 3D India Railway Network** (`IndiaTopology3D.tsx`) with Cyan/Amber/Red/Violet risk states, disruption shockwaves, animated trains, fog clouds, interactive stations.
  - **Full Physical 3D Indian Railway Station** (`IndianStation3D.tsx`) with Vande Bharat Express (`22436`), Yellow/Blue MEMU shuttle, crimson Rajdhani Express, blue corrugated canopies, OHE catenary, yellow tactile strips, passengers, FOB lift towers, camera presets.
- **Real Browser Notifications:** Service Worker (`web/public/sw.js`), Web Notification API permission flow (`GRANTED` verified in browser), `NotificationCenter.tsx` drawer with `Ack`/`Dismiss` & honest delivery lifecycle.
- **WCAG AA Light & Dark Design System:** Semantic CSS variables, Dark default, instant persistent toggle, theme-adaptive Recharts, **permanent dark 3D viewports**.
- **Intelligent Journey Builder:** Station autocomplete, `Primary: Delhi → PRYJ → Kanpur` (90-min window) preset, live validation banner (`Min Safe Transfer: 10.7m`).
- **Passenger vs Command Center Mode Toggle:** Clean role-aware nav switching.
- **Upgraded Benchmarks:** Added `PR AUC`, `Precision`, `Recall`, Track 1 & Track 2 validation banners, `datasetVersion`/`modelVersion` metadata, and JSON report export.
- **Honest AWS Verification Dashboard:** Explicitly separates `LOCAL EMULATION`, `CDK DEFINED`, and `LOCAL DEV SERVER` (zero fake cloud `ACTIVE` badges) + Monthly AWS Cost Estimator (`~$0.78/mo` demo-scale vs `$15/mo` Budget cap).

## Executed Tests (Verified 2026-12-19)
- `npm test`: **25 / 25 passed** across 3 files (`core.test.ts`, `pipeline.test.ts`, `scenarios-s1-s15.test.ts`).
- `npm run bench`: Seed `fog-mode-bench-2026`, `N=120` synthetic runs (Brier `0.1272`, AUC `0.9319`, Missed `0.0%`, Alerts/J `1.29` vs B0 `2.92`).
- `npm run build --workspace=web`: Zero TypeScript or Vite errors.
- Live Browser Verification (`http://localhost:5173`): Zero console errors, zero failed network requests (`50` requests, `0` errors). All 4 Light Mode contrast & default-theme items fixed and rebuilt.

## Honestly Blocked / Pending External Credentials
- Live Indian Railways NTES feed (no official public developer API found).
- Live AWS cloud deployment (`cdk deploy` requires user AWS credentials & budget email).
- Real-world historical railway ground-truth validation dataset (Track 2).
- Authorized SMS delivery provider (Pinpoint / End User Messaging / Twilio).
