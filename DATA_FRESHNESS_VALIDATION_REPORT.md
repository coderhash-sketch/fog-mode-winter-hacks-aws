# FOG MODE — Data Freshness Validation Report

Verified behaviors in `packages/core/src/reconciliation.ts`, `packages/core/src/survival.ts`, and `services/shared/src/index.ts`:
- **UTC Provenance:** `sourceTs` (observation time) strictly separated from `ingestedAt` (arrival time).
- **Variance Inflation:** $\sigma(\tau, \text{age}) = \sqrt{(s_0 + s_1\sqrt{\max(\tau, 0)})^2 + (\kappa \cdot \text{age})^2}$ ($\kappa = 0.36$ s/s).
- **Missing Updates:** Feed outage degrades status to `SCHEDULE-ONLY / Unknown` — verified in `master-compliance.test.ts` (never falsely claims `Safe`).
- **Contradiction Detection:** Inverse-variance weighting detects disagreement ($|m_a - m_b| > 2.2\sqrt{v_a + v_b}$), inflates variance, and flags `contradictionDetected: true` — verified in `acceptance-e2e.test.ts` & Judge Mode.
- **UI Labels:** Standardized `DataStatusBadge` enforces `LIVE VERIFIED`, `HISTORICAL`, `SIMULATED`, `STALE`, `UNAVAILABLE`.
