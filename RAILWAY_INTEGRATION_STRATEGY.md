# Fog Mode — Railway Integration Strategy

1. **Adapter Isolation:** All external APIs sit behind `RailwayDataProvider` (`packages/adapters/src/providers.ts`).
2. **Non-Intrusive Read-Only:** Consumes cached/approved API or event feeds without querying production signalling databases.
3. **Deduplication & Ordering:** Monotonic version checks prevent out-of-order or duplicate updates from corrupting passenger state.
4. **Graceful Degradation:** When upstream feeds stall, Fog Mode degrades visibly to `STALE · SCHEDULE-ONLY / Unknown`.
5. **No Scraping:** Zero unauthorized scraping of NTES or restricted railway portals.
