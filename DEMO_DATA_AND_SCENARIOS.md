# FOG MODE — Demo Data & Reproducible Scenarios

All scenarios below are seeded deterministically and labeled `SIMULATED` — accessible both via API (`POST /sim/scenarios/:id/run`) and **Judge Mode** (`JudgeModeView.tsx`).

| Judge Scenario | Backend ID | Purpose |
|---|---|---|
| Normal On-Time Journey | `s1` | Fresh telemetry → `Safe`, 0 alerts |
| Moderate Delay (No Spam) | `s2` | Minor 4m delay → silent `Tight` watch |
| Critical Delay (`NDLS → PRYJ → CNB`) | `delhi-fog` | Primary 90m-window journey in dense fog → `WillMiss` + alternatives |
| Stale / Patchy Feed | `s4` | Aging updates → widened CI, downgraded confidence |
| Conflicting Multi-Source Updates | `s1` + dual `inject-event` | `+1m` vs `+13m` feeds → contradiction detected & variance inflated |
| Missed Connection Risk Alert | `s3` | Delayed Leg 1 → exactly 1 deduplicated alert |
| Alternative Service Recovery | `s7` | Cancelled Leg 2 → feasible onward options ranked |
| Platform Swap & Transfer Uncertainty | `s5` | Late far-platform swap → Dijkstra walk buffer increased |
