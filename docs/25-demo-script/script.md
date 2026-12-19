# Live Hackathon Demo Script (3 Minutes)

1. **0:00 — The Hook (3D Command Centre):** Show UK Thames corridor with live trains gliding between Paddington, Reading, and Oxford. Point out the explicit `SIMULATED` mode badge — zero fake live claims.
2. **0:30 — Silent vs Signal (S2 → S3):** Click **S2** (minor +4m delay) — status turns *Tight*, **zero push alerts**. Click **S3** (+9m delay, hourly Leg 2) — **exactly ONE alert** fires with `P(survive)`, 90% CI, Point-of-No-Return clock, plain-language reason, and ranked next train.
3. **1:10 — 3D Station Topology & Accessibility (S11):** Open the journey deep-dive, toggle **Lift Outage (S11)** on Reading interchange — watch the 3D transfer arc detour crimson around the failed lift and watch `P(survive)` drop in real time.
4. **1:45 — Kill the Feed Live (S10):** Press **Kill Feed (S10)**. Show the banner: *"NO LIVE DATA — degraded to SCHEDULE-ONLY / Unknown"* instead of lying and showing *Safe*.
5. **2:15 — Evidence (Benchmarks Tab):** Show the reproducible Reliability Diagram and side-by-side table comparing Fog Mode vs B0 (5-min threshold), B1 (fixed slack), B2 (oracle), and B3 (alert on every change) — repeat the honest simulator caveat.
6. **2:45 — Distributed-Systems Rigor (AWS & DDB Tab):** Show the live single-table DynamoDB inspector (`PK/SK/GSI1/GSI2/TTL`), `stateHash` duplicate-alert blocks, and SQS DLQ isolation.
