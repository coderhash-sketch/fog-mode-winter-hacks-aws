# FOG MODE — Pre-Departure Intelligence Architecture

Fog Mode now protects passengers across three unified intelligence pillars sharing one data, prediction, notification, and audit architecture:
1. **Pre-Departure Intelligence (`packages/core/src/pre-departure.ts`)** — Before leaving home.
2. **Connection Intelligence (`survival.ts`, `pathfinding.ts`, `policy.ts`)** — During the journey.
3. **Journey Recovery Intelligence (`recovery.ts`, `whatif.ts`, `propagation.ts`)** — When disrupted.

## Four Layers of Pre-Departure Intelligence
- **Layer A — Historical Delay Intelligence:** 7d / 14d / 30d / 90d / 180d / 365d rolling windows, mean/median/std/EWMA, percentiles (p75/p90/p95), day-of-week & seasonal monthly trends, incoming-outgoing Pearson `r`.
- **Layer B — Incoming Rake Intelligence:** Tracks link confidence (`verified | probable | unknown`), turnaround requirement vs prep window left, spare/alternate rake override, and 7-state feasibility assessment. **Never propagates incoming delay automatically when link is `unknown` or a spare rake is assigned.**
- **Layer C — Live Operational Intelligence:** Separates authoritative operator notices (`officialStatus`: delayed / rescheduled / cancelled) from estimated live updates, data freshness age, and conflicting-source flags.
- **Layer D — Probabilistic Departure Risk Engine:** Seeded Monte Carlo (`N = 1,500`) outputting **6 separate probabilities** (`pOnTime`, `pDelayed`, `pSignificantDelay`, `pSevereDisruption`, `pRescheduled`, `pCancelled`), a **prediction interval** (`p10–p90` min for departure delay) distinct from the **confidence interval** for `pDelayed`, recommended leave-home time (`scheduledDep - stationBuffer - travelTime`), and 7-tier dynamic guidance.

## Honest Data Caveat
No verified public NTES historical or incoming-rake API exists. All bundled observations are explicitly labeled `SIMULATED`, and benchmark metrics in `evaluatePreDepartureModels()` reflect strict chronological synthetic hold-out evaluation — **not real-world predictive accuracy**.
