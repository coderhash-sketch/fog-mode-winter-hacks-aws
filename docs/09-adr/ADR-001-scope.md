# ADR-001: Product Scope & Data Adapter Strategy

- **Status:** Accepted
- **Context:** Real-time rail feeds vary by region, licensing, and reliability (UK RDM Darwin reported 2026 partitioning/outage issues; Indian Railways NTES has no official public developer API).
- **Decision:** Define a `TrainDataSource` interface with three adapters: `SimulatorAdapter` (primary demo), `ReplayAdapter` (deterministic scenario logs), and `LiveDarwinAdapter` (feature-flagged optional integration). The UI always renders an explicit mode badge (`LIVE`, `REPLAY`, `SIMULATED`, or `SCHEDULE-ONLY`).
- **Consequences:** Zero demo dependency on external API uptime. Live integration can be enabled later without touching `@fog-mode/core`.
