# Fog Mode — Data Provenance Policy

Every record and UI surface carries an explicit data status indicator:
- **LIVE VERIFIED:** Direct authorized real-time feed with valid `sourceTs`. *(Not yet connected in this deployment.)*
- **HISTORICAL:** Sourced historical arrival/departure observations.
- **SIMULATED:** Synthetic or replayed events clearly labeled for demonstration and algorithm testing.
- **STALE:** Feed age exceeded freshness threshold; uncertainty intervals widened automatically.
- **UNAVAILABLE:** Missing telemetry (e.g., lift status `"Availability unverified"`, live NTES status unavailable).
