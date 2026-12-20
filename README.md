# Fog Mode — Predictive Railway Journey Intelligence & Connection Protection

**Fog Mode's vision:** Don't just tell passengers where their train is. Help them understand whether their entire journey will work.

> **No traveller should discover a missed connection by watching it leave.**
>
> Fog Mode is an AWS-native, event-driven connection-risk decision engine for two-leg train journeys. Instead of pushing noisy raw delay minutes, it computes a calibrated survival probability $P(\text{connection survives})$, tracks data staleness & source contradictions honestly, runs an expected-cost alert policy with hysteresis and idempotency, pre-warms ranked recovery alternatives, and delivers an interactive 2050 3D command-centre experience.

---

## 1. Problem Statement

Railway passengers frequently experience delays, uncertain arrival times, and missed connecting trains. Existing journey-tracking solutions primarily focus on displaying train locations and delays, but passengers also need to know whether their entire journey is still achievable.

A particularly overlooked problem is **pre-departure uncertainty**. A passenger may be preparing to leave home for a connecting journey without knowing that the first train is likely to be delayed. By the time the disruption becomes obvious, it may be too late to make alternative arrangements.

Fog Mode addresses this gap by focusing on journey reliability rather than simply train tracking.

## 2. Our Solution

Fog Mode is a predictive railway journey intelligence platform designed to help passengers anticipate disruptions, protect train connections, and make better travel decisions.

It analyzes delay patterns, expected arrival times, transfer duration, and safety buffers to estimate the probability of successfully making a connecting train. It also aims to identify potential risks before passengers leave their homes and provide alternative journey options when a connection becomes unsafe.

Our objective is to move railway travel assistance from reactive tracking to proactive decision-making.

## 3. Key Features

- **Pre-Departure Intelligence:** Evaluates potential delay risks before passengers begin their journey, helping them make informed departure decisions.
- **Connection Survival Prediction:** Estimates the probability of successfully catching a connecting train.
- **Transfer Buffer Intelligence:** Accounts for station transfer time and minimum safe connection buffers.
- **Journey Recovery:** Identifies alternative travel options when the original connection becomes risky.
- **Interactive 3D Railway Network:** Visualizes railway connectivity and journey relationships through an interactive interface.
- **Simulation and Scenario Testing:** Allows different delay and disruption scenarios to be explored.
- **Enterprise Operations Intelligence:** Provides an operational view of incidents, journey risks, and system activity.

## 4. Technical Architecture and Technology Stack

**Frontend**
- React
- TypeScript
- Vite
- Three.js
- React Three Fiber
- Recharts
- Framer Motion

**Backend and Simulation**
- Node.js
- TypeScript
- Custom Journey API
- Probabilistic journey-risk calculations
- Simulation and scenario-testing modules

**Deployment**
- Frontend deployed using Vercel.
- Local demonstration environment supported through the project's local API server.

**Proposed Production AWS Architecture**

Fog Mode is designed with an AWS-oriented architecture that can support a scalable event-driven system:

- **Amazon EventBridge:** Schedule and coordinate train-update and disruption-processing events.
- **AWS Lambda:** Process incoming updates, calculate connection risks, and trigger recovery workflows.
- **Amazon DynamoDB:** Store journey states, train information, risk assessments, and operational records.
- **Amazon SNS:** Deliver passenger alerts and notifications.
- **Amazon CloudWatch:** Monitor service health, processing activity, and operational errors.

The current hackathon demonstration runs using simulated data in `LOCAL_DEMO` mode. The AWS architecture describes the intended production deployment; these services should not be interpreted as already deployed and operating live.

## 5. AWS Usage and Future Integration

Our architecture explores how AWS managed services can support a scalable, event-driven railway intelligence platform.

In a production implementation, train updates would enter the event-processing pipeline, Lambda functions would evaluate journey risks, DynamoDB would maintain journey state, and SNS would support passenger notifications.

This architecture would help Fog Mode process frequent updates and support a growing number of passenger journeys without requiring a continuously running monolithic backend.

## 6. Business Model and Commercial Opportunity

Fog Mode has the potential to become a B2B railway intelligence and passenger-protection platform.

**Potential customers:**
- Railway journey-tracking applications.
- Travel technology companies.
- Railway operators and mobility platforms.
- Corporate travel and passenger assistance providers.

**Proposed business models:**

1. **B2B SaaS / API Licensing:** Offer connection-risk prediction and journey recovery capabilities to existing railway applications through APIs.
2. **White-label Integration:** Allow established platforms to offer Fog Mode capabilities under their own brand.
3. **Enterprise Subscription:** Provide railway operators and travel companies with operational dashboards, analytics, and disruption intelligence.
4. **Usage-based Pricing:** Charge technology partners according to the number of journeys or API requests processed.

### Potential Integration with Where Is My Train

One promising partnership opportunity is integration with **Where Is My Train**.

Rather than competing with an established train-tracking platform, Fog Mode could complement its existing passenger experience by adding predictive connection protection.

For example, Where Is My Train could continue providing train tracking and journey information, while Fog Mode supplies:
- Pre-departure delay-risk intelligence.
- Connecting-train survival probability.
- Transfer-time and safety-buffer analysis.
- Alternative journey recommendations.

This could be offered as an additional API-powered feature or a white-label technology partnership.

This is a proposed business opportunity, not an existing partnership or confirmed integration.

## 7. Impact and Future Scope

Fog Mode aims to reduce uncertainty in railway travel and help passengers make informed decisions before disruptions become missed journeys.

Future development could include:
- Integration with reliable live train-status and timetable data providers.
- Station-level walking-time and platform-transfer intelligence.
- Machine-learning-based delay forecasting.
- Personalized passenger notifications.
- Production deployment on AWS.
- Integration with established railway and mobility applications.
- Wider railway corridor coverage and enterprise analytics.

Our long-term vision is to make railway journeys more predictable, connected, and resilient.

## 8. AI Tools Used During Development

AI-assisted development tools were used to support implementation, debugging, architecture exploration, and development productivity. The final system design, integration decisions, testing, and project validation remain part of the development team's responsibility.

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
