# Fog Mode — Competitive Positioning

| Capability | Static Enquiry / NTES | Generic Maps / Apps | Fog Mode |
|---|---|---|---|
| Live train position | Official source of truth | Partial / aggregated | Consumes read-only feeds (never replaces) |
| Connection survival probability | No | Rarely | Yes — Monte Carlo + staleness variance |
| Platform transfer & lift unverified honesty | No | Static walk time | Yes — Dijkstra + `"Availability unverified"` |
| Incoming rake pre-departure risk | No | No | Yes — 4-layer model with link confidence |
| Alert hysteresis & `stateHash` dedup | Basic push | Frequent spam | Yes — state-transition & cooldown policy |
| Enterprise Ops & Audit Export | Internal tools | No | Yes — Incident workspace + RBAC + CSV/JSON |
