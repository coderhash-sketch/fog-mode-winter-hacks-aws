# Train Data Source Report

| Capability | Status | Provenance |
|---|---|---|
| Train Numbers, Names, Delhi Origins & Destinations | **68 reference-verified** | Web-verified Indian Railways public timetable references (2026-12-19) |
| Live Running Status / Official Rescheduling / Platform | **0 live API connected (`unavailable`)** | Indian Railways NTES has no verified official public developer API |
| Historical Delay Profiles (7d–365d) | **68 `simulated_only`** | Reproducible seeded generator (`packages/core/src/pre-departure.ts`) |
| Incoming Rake Links | **Explicitly tagged** (`verified` / `probable` / `unknown`) | Never blindly propagates delay when `unknown` or spare rake assigned |
