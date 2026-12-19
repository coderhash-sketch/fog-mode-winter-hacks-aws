# FOG MODE — Data Source & Authorization Report

- **Active Demo Source:** `SyntheticSimulationProvider` (deterministic seeded replay, zero external licensing required, clearly badged `SIMULATED`).
- **68-Train Delhi Catalogue:** Reference train numbers, names, originating terminals (`NDLS`, `NZM`, `ANVT`, `DEE`, `DLI`), destinations (46), and regions (5) verified via public reference lookup; live running status `unavailable`, historical series `simulated_only`.
- **Prohibited Practices:** Zero web scraping of restricted NTES/IRCTC endpoints, zero invented API keys, zero presentation of simulated updates as live data.
- **Required for Production:** Formal read-only API licensing agreement with CRIS/Indian Railways (or authorized partner like UK RDM for UK deployments).
