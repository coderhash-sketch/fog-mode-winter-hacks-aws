# FOG MODE — Probabilistic Rail Connection-Risk Engine

> **No traveller should discover a missed connection by watching it leave.**
>
> Fog Mode is an AWS-native, event-driven connection-risk decision engine for two-leg train journeys. Instead of pushing noisy raw delay minutes, it computes a calibrated survival probability $P(\text{connection survives})$, tracks data staleness & source contradictions honestly, runs an expected-cost alert policy with hysteresis and idempotency, pre-warms ranked recovery alternatives, and delivers an interactive 2050 3D command-centre experience.

---

## Key Capabilities

1. **Probabilistic Connection Survival Engine (`packages/core`)** — Zero AWS imports. Seeded Monte Carlo (`N = 2,000`) over right-skewed arrival/departure delay forecasts, correlated fog shocks, personalized log-normal transfer times, cancellations, and operator hold windows, paired with a closed-form Gaussian comparison and 90% credible interval.
2. **Staleness, Confidence & Multi-Source Reconciliation** — Variance inflation $\sigma(\tau,\text{age}) = \sqrt{\sigma_{\text{base}}(\tau)^2 + (\kappa \cdot \text{age})^2}$, explicit `High / Medium / Low / Unknown` confidence, inverse-variance weighting with Z-score contradiction detection, and honest `SCHEDULE-ONLY` degradation on feed outage.
3. **Expected-Cost Alert Policy with Hysteresis & Deduplication** — Alerts only when $p_{\text{miss}} \cdot B(\tau_{\text{pnr}}, \text{headway}) \ge C_{\text{int}}(n)$, modulated by headway/last-service, hysteresis bands, cooldown windows, quiet hours, final-call guard, and an idempotent `stateHash` Alert Ledger.
4. **Adaptive Transfer-Time & 3D Station Topology** — Personalized by walking pace, luggage, step-free access, unfamiliar station, crowding, late platform reassignment, and lift outages (Scenario S11).
5. **Deterministic Replay & Benchmark Harness (`packages/sim`)** — All 14 named blueprint scenarios (`S1–S14`) + `FOG-IN` Delhi NCR winter fog pack, fault injector (`drop`, `duplicate`, `reorder`, `delay`, `kill feed`), baselines `B0–B3`, Brier score, ECE, AUC, reliability diagram SVG, and sensitivity analysis.
6. **AWS-Native Serverless Architecture (`infra/` & `services/`)** — EventBridge, SQS+DLQ, Lambda (6 thin functions with X-Ray & canary alias), DynamoDB single-table (`PK/SK/GSI1/GSI2/TTL` + conditional writes), SNS, API Gateway HTTP API + Cognito JWT, S3, CloudWatch Dashboard & Alarms, and AWS Budgets ($15/month cap).
7. **2050 3D Command-Centre UI (`web/`)** — React + Vite + Three.js / React Three Fiber + Framer Motion + Recharts. Holographic corridor terrain with animated trains, fog particles, disruption shockwaves, interactive 3D station transfer arcs, What-If counterfactual sliders, calibration charts, and live DynamoDB single-table inspector.

---

## Quick Start

```bash
# 1. Install workspace dependencies
npm install

# 2. Run unit, property-based (fast-check), and pipeline integration tests
npm test

# 3. Run the reproducible calibration & baseline benchmark
npm run bench

# 4. Launch both API server (:4000) and 3D Command Centre (:5173)
npm run dev
```

Or run them separately:
```bash
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:5173
```

---

## Monorepo Layout

```text
fog-mode/
├── packages/
│   ├── api-types/     # Zod schemas, event contracts, DDB key builders, RFC 7807 errors
│   ├── core/          # PURE TypeScript engine (ZERO AWS imports)
│   ├── adapters/      # TrainDataSource: Simulator, Replay, Live Darwin-RDM (feature-flagged)
│   └── sim/           # Scenarios S1–S14 + FOG-IN, fault injector, B0–B3 benchmark & SVG plot
├── services/
│   ├── shared/        # Single-table DynamoDB/EventBridge/SNS runtime + structured logger
│   ├── ingest/        # Ingest & Normalise Lambda
│   ├── evaluate/      # Evaluate Lambda (SQS consumer)
│   ├── policy/        # Alert Policy Lambda (idempotent Alert Ledger -> SNS)
│   ├── recovery/      # Recovery Planner Lambda
│   ├── sweeper/       # Staleness Sweeper Lambda (EventBridge Scheduler)
│   └── journey-api/   # HTTP API Lambda + local dev server
├── infra/             # AWS CDK TypeScript stack (single-region serverless MVP)
├── web/               # React + Vite + R3F 3D Command-Centre frontend
├── tests/             # End-to-end pipeline, idempotency, and auth-isolation tests
├── docs/              # Full documentation package, ADRs, OpenAPI, math model, STRIDE, demo script
└── scripts/           # Dev launcher
```

---

## Honest Simulation Caveat

Live railway APIs carry licensing, region, and reliability constraints (see `docs/02-research-feasibility/`). Fog Mode ships **fully demonstrable with zero live feeds**:
- Active data mode is always visibly badged (`LIVE`, `REPLAY`, `SIMULATED`, or `SCHEDULE-ONLY`).
- All benchmark numbers are measured against a synthetic generative simulator with published seeds (`npm run bench`). **Simulator-based results do not equal real-world railway accuracy.**
- No ML is used on the MVP path (see `docs/09-adr/ADR-004-no-ml-mvp.md`).
