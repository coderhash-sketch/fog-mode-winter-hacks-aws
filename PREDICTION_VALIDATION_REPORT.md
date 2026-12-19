# FOG MODE — Prediction Validation Report

**Source File:** `docs/17-benchmarks/latest-report.json` (generated `2026-12-19`, seed `fog-mode-bench-2026`, `N=120`, fog fraction `0.28`, dataset `synthetic-fog-v1.0`, model `mc-survival-2.0-dijkstra`).

> **Mandatory Caveat:** `realWorldValidated: false`. Metrics below validate mathematical inference and alert policy under the **synthetic generative simulator**, NOT real-world railway accuracy.

| Policy | Brier Score | Log Loss | ECE | ROC AUC | PR AUC | Precision | Recall | Missed Rate | False Rate | Alerts / Journey | Mean Lead Time |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Fog Mode (Probabilistic + Cost)** | **0.1272** | **0.4470** | 0.1351 | **0.9319** | **0.9524** | **0.720** | **1.000** | **0.0%** | **37.9%** | **1.29** | **27.8 min** |
| **B0: 5-min Delay Threshold** | 0.2052 | 0.6020 | 0.0458 | 0.6736 | — | — | — | — | — | 2.92 | — |

- **Probability Integrity:** Verified `P(survive) + P(miss) === 1.0`, Monte Carlo vs closed-form Gaussian delta `< 0.12`, reproducible seeded RNG, and separate prediction interval (`p10–p90` delay) vs confidence interval (`pDelayed` CI) in Pre-Departure Engine.
- **Chronological Evaluation:** Pre-Departure 5-model × 4-horizon (`12h/6h/3h/1h`) evaluator enforces chronological split with zero future leakage.
