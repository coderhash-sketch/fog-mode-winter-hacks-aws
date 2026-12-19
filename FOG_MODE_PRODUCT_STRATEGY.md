# Fog Mode — Product Strategy

**Positioning:** *Predictive Journey Intelligence for Railways*

## Core Thesis
Fog Mode sits as a **read-only intelligence layer** over authorized railway timetable and running-status feeds. It does **not** replace signalling, interlocking, dispatch, train control, or NTES. Instead, it turns raw train delay signals into passenger-specific probability estimates, platform-transfer feasibility, noise-suppressed alerts, and ranked recovery options.

## Three Connected Pillars
1. **Pre-Departure Intelligence** — 4-layer model (historical 7–365d windows, incoming rake readiness, live operational status, probabilistic risk) so passengers know when to leave home.
2. **Connection Intelligence** — Monte Carlo connection survival probability (`M = D2 - A1 - Ttransfer - B`), staleness variance inflation, Dijkstra platform pathfinding, and `"Availability unverified"` lift honesty.
3. **Journey Recovery Intelligence** — Multi-objective ranking of feasible onward services and counterfactual What-If simulation.

## Go-To-Market Sequence
1. **Technical Validation (Complete locally):** Pure core engine, 68-train Delhi reference catalogue, AWS CDK IaC, Enterprise Ops Console, 45+ automated tests.
2. **RailTech Policy Pilot (Next):** Single-division bounded pilot with authorized read-only feed and pre-pilot baseline measurement.
3. **AWS Partner Path (Parallel):** APN registration → Software Path → Marketplace GA listing → automated FTR (WAFR) → ACE co-sell readiness.
4. **Commercial Scale-Up:** Modular SaaS licensing (Essential / Professional / Enterprise / Custom) only after field validation supports claims.
