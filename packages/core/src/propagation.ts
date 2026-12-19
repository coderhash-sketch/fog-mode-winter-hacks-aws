import { createSeededRng } from './rng';

export interface MultiLegNode {
  legId: string;
  serviceId: string;
  from: string;
  to: string;
  scheduledBufferSec: number;
  transferMedianSec: number;
  delayMeanSec: number;
  delaySigmaSec: number;
  nextHeadwaySec: number;
}

export interface PropagationResult {
  jointReliabilityScore: number; // R = P(all connections survive), estimated jointly
  naiveMarginalProduct: number; // Product of marginals (for comparison showing correlation error!)
  legResults: Array<{
    legId: string;
    serviceId: string;
    pSurvive: number;
    expectedDownstreamDelaySec: number;
    p90DownstreamDelaySec: number;
  }>;
  weatherCorrelation: number;
  samples: number;
}

/**
 * Disruption Propagation DAG & Joint Journey Reliability Score (Blueprint Section 8.9).
 *
 * Models downstream delay d_{k+1} = max(0, d_k - buffer_k) when connected,
 * or wait for next service when missed. Computes R = P(all connections survive)
 * jointly under correlated weather shocks — never by multiplying marginals.
 */
export function propagateDisruption(
  legs: MultiLegNode[],
  weatherCorrelation = 0.45,
  samples = 1500,
  seed = 'propagation-dag'
): PropagationResult {
  if (legs.length === 0) {
    return {
      jointReliabilityScore: 1,
      naiveMarginalProduct: 1,
      legResults: [],
      weatherCorrelation,
      samples,
    };
  }

  const rng = createSeededRng(seed);
  const rho = Math.max(0, Math.min(0.95, weatherCorrelation));
  const sqrtOneMinusRhoSq = Math.sqrt(Math.max(0, 1 - rho * rho));

  let allSurvived = 0;
  const legHits = new Array(legs.length).fill(0);
  const legDelays: number[][] = legs.map(() => []);

  for (let i = 0; i < samples; i++) {
    const zShared = rng.normal();
    let upstreamDelay = 0;
    let chainIntact = true;

    for (let k = 0; k < legs.length; k++) {
      const leg = legs[k]!;
      const localShock = rng.skewedError(leg.delaySigmaSec, 0.35);
      const legDelay = Math.max(
        -60,
        leg.delayMeanSec + rho * zShared * leg.delaySigmaSec + sqrtOneMinusRhoSq * localShock
      );
      const combinedDelay = Math.max(upstreamDelay, legDelay);
      const transfer = rng.logNormal(Math.log(Math.max(60, leg.transferMedianSec)), 0.18);

      const survived = combinedDelay + transfer <= leg.scheduledBufferSec;
      if (survived) {
        legHits[k]++;
        upstreamDelay = Math.max(0, combinedDelay + transfer - leg.scheduledBufferSec);
      } else {
        chainIntact = false;
        upstreamDelay = Math.max(0, combinedDelay - leg.scheduledBufferSec) + leg.nextHeadwaySec;
      }
      legDelays[k]!.push(upstreamDelay);
    }

    if (chainIntact) allSurvived++;
  }

  let naiveProduct = 1;
  const legResults = legs.map((leg, k) => {
    const pSurv = legHits[k]! / samples;
    naiveProduct *= pSurv;
    const sorted = legDelays[k]!.slice().sort((a, b) => a - b);
    const mean = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
    const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
    return {
      legId: leg.legId,
      serviceId: leg.serviceId,
      pSurvive: Number(pSurv.toFixed(3)),
      expectedDownstreamDelaySec: Math.round(mean),
      p90DownstreamDelaySec: Math.round(p90),
    };
  });

  return {
    jointReliabilityScore: Number((allSurvived / samples).toFixed(4)),
    naiveMarginalProduct: Number(naiveProduct.toFixed(4)),
    legResults,
    weatherCorrelation: rho,
    samples,
  };
}
