# Railway Data Source Research & Feasibility

**Checked Date:** 2026-12-19

| Source | Official Provider | Access Method | Auth / Licensing | Completeness & Reliability | Feasibility |
|---|---|---|---|---|---|
| **Indian Railways NTES** | CRIS (Ministry of Railways) | Public app/web only; **no official public developer API found** | Licence-gated / unofficial access prohibited for production | Covers live running, stations, delays; platform data varies | **Unavailable** for direct production API — use `SyntheticSimulationProvider` |
| **UK Darwin Push Port** | Rail Data Marketplace (RDM) | Kafka topic (JSON/Avro/XML, schema v18, 60s heartbeat) | Self-service sign-up; read current OGL/NRE terms | Community-reported 2026 outage & partitioning loss caveats | **Optional** (`LiveDarwinAdapter`, feature-flagged) |
| **GTFS + GTFS-Realtime** | Transit agencies worldwide | Open HTTP/Protobuf spec | Agency-specific | High where supported; arrival-prediction quality varies | **Future adapter** |
| **Synthetic Simulator** | Fog Mode internal | Deterministic virtual-time DSL (`packages/sim`) | Zero cost / zero external dependency | Full known ground truth for calibration & chaos tests | **Active primary demo source** |

> Never scrape restricted sites or invent endpoints/credentials. All simulated outputs in Fog Mode are explicitly badged `SIMULATED`.
