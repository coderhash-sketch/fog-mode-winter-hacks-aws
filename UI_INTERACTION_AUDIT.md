# FOG MODE — UI Interaction Audit

| Surface | Mode / Location | Verified Controls | Status |
|---|---|---|---|
| Commercial Homepage & Guided Demo | `Passenger → Overview` (`HomeView.tsx`) | Explore, Request Demo, View AWS Architecture, Judge Mode, Live Scenario Execution (`delhi-fog`) | **PASS** |
| Pre-Departure 68-Train Explorer | `Passenger → Pre-Departure` (`PreDepartureView.tsx`) | Search, origin (`NDLS/NZM/ANVT/DEE/DLI`), region, category, compare, leave-home calc, 7–365d charts | **PASS** |
| Journey Builder & 3D Station Twin | `Passenger → Journeys` / `Detail` | Autocomplete, primary Delhi→PRYJ→CNB preset, Dijkstra path, What-If, lift outage | **PASS** |
| 3D India Network & Physical Station | `Passenger → 3D Network` (`TopologyView.tsx`) | Permanent dark WebGL, camera presets, live `@fog-mode/core` risk controls | **PASS (Standalone sliders)** |
| Enterprise Ops Console | `Enterprise → Operations` (`EnterpriseView.tsx`) | RBAC lock screen, 8 sub-tabs, zone/station filters, incident CRUD, CSV/JSON export | **PASS** |
| Engineering / Validation / Chaos / Audit / Cloud | `Enterprise → Engineering...Cloud & DDB` | All 5 original engineering views preserved & functional | **PASS** |
| AWS Partner Hub | `Partner → AWS Partner` (`PartnerView.tsx`) | 3-state Architecture Explorer, Workload Calculator, FTR tracker, real doc preview & download | **PASS** |
| Indian Railways / RailTech | `Partner → Indian Railways` (`RailwaysView.tsx`) | 9 personas, 50:50 proposal builder (.md export), pilot builder, 12 objections | **PASS** |
| Pricing & ROI | `Partner → Pricing & ROI` (`CommercialView.tsx`) | Packaging tiers, infra vs licensing split, PDF-printable ROI calculator, procurement pack | **PASS** |
| Hackathon Judge Mode | `Partner → Judge Mode` (`JudgeModeView.tsx`) | 8-slide narrative + 8 live reproducible scenarios + 3D jump | **PASS** |
| Request Demo & Founder CRM | `Request Demo` / `Founder CRM` | 4 tracks, consent, duplicate `409`, 12-stage CRM, 4 pitch decks | **PASS** |
| Theme Toggle & Notification Center | Persistent Header | Calm Light default, crisp Dark (`darkMode: 'class'`), permanent dark 3D, Web Push permission & ack | **PASS** |
