# Train Catalogue Test Report

**Executed:** 2026-12-19  
**Command:** `npm test` (Vitest)

## Executed Results
- **Test Files:** `5 passed (5)`
- **Total Tests:** **`42 passed (42)`**
  - `tests/catalogue.test.ts` — 7 / 7 passed
  - `tests/pre-departure.test.ts` — 10 / 10 passed
  - `tests/scenarios-s1-s15.test.ts` — 7 / 7 passed
  - `tests/pipeline.test.ts` — 5 / 5 passed
  - `packages/core/src/core.test.ts` — 13 / 13 passed

## Exact Catalogue Summary (`TRAIN_CATALOGUE_DATA.json`)
- **Total Unique Trains:** `68`
- **Unique Originating Delhi Terminals:** `5` (`NDLS`: 44, `NZM`: 14, `ANVT`: 5, `DEE`: 4, `DLI`: 1)
- **Unique Destinations:** `46`
- **Regions Covered:** `5` (`North`: 13, `UP & Central`: 16, `West`: 12, `East`: 15, `South`: 12)
- **Live Data Support:** `0` (NTES public developer API unavailable)
- **Historical Data Support:** `68` simulated-only
- **Unverified / Misattributed Origin Checks:** `0` duplicates; verified non-NDLS origins (`22457→ANVT`, `22425→ANVT`, `22470→NZM`, `12434→NZM`, `22692→NZM`, `12954→NZM`, `12916→DLI`, `12986→DEE`, `20473→DEE`)
