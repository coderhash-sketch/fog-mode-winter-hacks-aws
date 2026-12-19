# Data Freshness, Confidence & Uncertainty Model

- **Source vs Ingestion Timestamps:** Every `NormalizedRailwayRecord` stores UTC `sourceTs` (observation time) separately from `ingestedAt` (arrival at Fog Mode).
- **Variance Inflation:** $\sigma(\tau, \text{age}) = \sqrt{(s_0 + s_1\sqrt{\max(\tau, 0)})^2 + (\kappa \cdot \text{age})^2}$, default $\kappa = 0.36$ s/s.
- **Confidence Tiers:** `High` (fresh, tight sigma, agreeing sources), `Medium`, `Low` (stale ≥ 6 min, high sigma, or multi-source contradiction), `Unknown` (feed outage or age ≥ 20 min).
- **Contradiction Detection:** Inverse-variance weighting across sources; if $|m_a - m_b| > 2.2\sqrt{v_a + v_b}$, variance is inflated rather than silently averaged and an audit event is recorded.
- **Missing Data Rule:** Missing updates never imply "on time." During feed outage, status degrades to `Unknown / SCHEDULE-ONLY`.
