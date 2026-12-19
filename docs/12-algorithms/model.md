# Fog Mode — Algorithm & Mathematical Model

## 1. Survival Event
$$P_{\text{survive}} = P(\text{not cancelled}) \cdot P(A_1 + T + b \le D_2 + H \cdot \mathbf{1}[h] \mid \text{not cancelled})$$

- $A_1 = S_1 + m_1 + e_1$, right-skewed forecast error (shifted log-normal)
- $\sigma(\tau, \text{age}) = \sqrt{(s_0 + s_1\sqrt{\max(\tau, 0)})^2 + (\kappa \cdot \text{age})^2}$
- $\ln T \sim \mathcal{N}(\mu_T, s_T^2)$, personalized by walking pace, luggage, step-free route, crowding, late platform change, and lift outages
- Regional fog correlation $\rho \in [0, 0.95]$ links $e_1$ and $e_2$ via a shared Gaussian shock
- Evaluated via seeded Monte Carlo ($N = 2{,}000$), with closed-form Gaussian approximation $\Phi(\mu_M / \sigma_M)$ shown side-by-side

## 2. Multi-Source Reconciliation
Inverse-variance weighting:
$$m = \frac{\sum m_i / v_i}{\sum 1 / v_i}, \qquad v = \frac{1}{\sum 1 / v_i}$$
When $|m_a - m_b| > z \sqrt{v_a + v_b}$ ($z = 2.2$), Fog Mode **flags a contradiction** and widens variance instead of silently averaging.

## 3. Expected-Cost Alert Policy
Alert when $p_{\text{miss}} \cdot B(\tau_{\text{pnr}}, \text{headway}) \ge C_0 (1 + \phi n_{\text{recent}})$, subject to:
1. Hysteresis ($\theta_{\text{hi}}, \theta_{\text{lo}}$ modulated by headway & last-service flag)
2. Material-change gate ($|\Delta p| \ge 0.11$ or verdict changed)
3. Cooldown window (240s for non-escalating alerts)
4. Final-call guard ($\tau_{\text{pnr}} \le 300\text{s}$ and $p_{\text{miss}} \ge 0.28$)
5. Idempotent Alert Ledger conditional write on deterministic `stateHash`
6. Honest `Unknown` / `NOTICE_STALE` state during feed outage
