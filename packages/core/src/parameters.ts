/**
 * Documented, configurable model parameters for Fog Mode.
 * Every default is marked as an explicit assumption [A] or design choice [P]
 * per Blueprint Section 8.4, 8.7, and 14.1.
 */
export interface FogModeParameters {
  /** Number of Monte Carlo draws per evaluation [P] (Blueprint 8.3: N=2,000) */
  monteCarloSamples: number;
  /** Deterministic boarding buffer before departure, seconds [A] */
  boardingBufferSec: number;
  /** Base uncertainty floor s0 in sigma_base(tau) = s0 + s1*sqrt(max(tau, 0)), seconds [A] */
  delaySigmaBaseFloorSec: number;
  /** Horizon scaling s1 in sigma_base(tau), sec / sqrt(sec) [A] */
  delaySigmaHorizonCoeff: number;
  /** Staleness drift rate kappa, sec uncertainty per sec of data age [A] */
  stalenessKappa: number;
  /** Right-skew parameter for shifted log-normal forecast error [A] */
  delaySkewRatio: number;
  /** Default log-normal spread s_T for transfer time [A] */
  transferLogSigma: number;
  /** Extra log-normal spread added on late platform change [A] */
  latePlatformSigmaAdd: number;
  /** Extra seconds added for late platform re-routing [A] */
  latePlatformPenaltySec: number;
  /** Staleness threshold after which data is flagged "stale", seconds [A] */
  staleThresholdSec: number;
  /** Critical age threshold after which confidence becomes Unknown, seconds [A] */
  unknownAgeThresholdSec: number;
  /** Multi-source contradiction Z-score threshold [A] */
  contradictionZThreshold: number;
  /** Hold decision window: operator holds Leg 2 only if arrival+transfer is within this many seconds past D2 [A] */
  holdEligibilityWindowSec: number;

  // Expected-cost Alert Policy parameters (Blueprint Section 8.7)
  /** Base interruption cost C0 [A] */
  interruptCostBase: number;
  /** Fatigue multiplier phi in C_int(n) = C0 * (1 + phi * n_recent) [A] */
  interruptFatiguePhi: number;
  /** Base missed-connection benefit scaling (per minute of headway delay avoided) [A] */
  benefitPerHeadwayMin: number;
  /** Extra penalty weight for missing the last service of the day [A] */
  lastServiceBenefitBonus: number;
  /** Hysteresis upper entry threshold on p_miss for default 30-min headway [A] */
  thetaHiBase: number;
  /** Hysteresis lower exit threshold on p_miss [A] */
  thetaLoBase: number;
  /** Material probability change required to re-alert [A] */
  materialDeltaP: number;
  /** Cooldown between non-escalating alerts, seconds [A] */
  alertCooldownSec: number;
  /** Final-call guard: time to PNR threshold, seconds [A] */
  finalCallTauMinSec: number;
  /** Final-call guard: minimum p_miss floor to trigger regardless of cost [A] */
  finalCallPmissFloor: number;
  /** Time bucket for reproducible RNG seeding, seconds [P] */
  rngBucketSec: number;
}

export const DEFAULT_PARAMETERS: FogModeParameters = {
  monteCarloSamples: 2000,
  boardingBufferSec: 45,
  delaySigmaBaseFloorSec: 32,
  delaySigmaHorizonCoeff: 1.85,
  stalenessKappa: 0.36,
  delaySkewRatio: 0.38,
  transferLogSigma: 0.19,
  latePlatformSigmaAdd: 0.12,
  latePlatformPenaltySec: 75,
  staleThresholdSec: 360, // 6 min
  unknownAgeThresholdSec: 1200, // 20 min
  contradictionZThreshold: 2.2,
  holdEligibilityWindowSec: 300, // 5 min

  interruptCostBase: 16,
  interruptFatiguePhi: 0.55,
  benefitPerHeadwayMin: 1.85,
  lastServiceBenefitBonus: 95,
  thetaHiBase: 0.34,
  thetaLoBase: 0.18,
  materialDeltaP: 0.11,
  alertCooldownSec: 240, // 4 min
  finalCallTauMinSec: 300, // 5 min before PNR
  finalCallPmissFloor: 0.28,
  rngBucketSec: 30,
};
