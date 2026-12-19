# Fog Mode — Railway Pilot Acceptance Criteria

A pilot is ready for scale-up review only when verified baseline-vs-pilot data demonstrates:
1. Authorized read-only data feed stability and measured `p50/p95` freshness.
2. Probabilistic calibration (Brier Score & ECE) outperforming a naive schedule baseline on chronological holdout data.
3. Measurable alert lead time without excessive alert fatigue (alerts/journey tracked).
4. Zero cross-tenant or RBAC access violations under security testing.
5. Complete operator auditability and honest failure degradation during simulated feed outages.
6. Positive structured usability evaluations from both station/division personnel and participating passengers.
