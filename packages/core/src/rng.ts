/**
 * Deterministic seeded PRNG (Mulberry32) and probability sampling helpers.
 * Pure TypeScript, zero external or AWS dependencies.
 */
export interface SeededRng {
  /** Uniform [0, 1) */
  next(): number;
  /** Standard normal N(0, 1) via Box-Muller */
  normal(): number;
  /** Log-normal given underlying normal parameters (mu, sigma) */
  logNormal(mu: number, sigma: number): number;
  /** Shifted right-skewed delay error centered near 0 with given std */
  skewedError(sigmaSec: number, skewRatio?: number): number;
  /** Bernoulli(p) */
  bernoulli(p: number): boolean;
}

/** FNV-1a 32-bit string hash for deterministic seeds and state hashes. */
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function hashToUint32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createSeededRng(seed: string | number): SeededRng {
  let state = typeof seed === 'number' ? seed >>> 0 : hashToUint32(seed);
  let spareNormal: number | null = null;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const normal = (): number => {
    if (spareNormal !== null) {
      const val = spareNormal;
      spareNormal = null;
      return val;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    while (v === 0) v = next();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    spareNormal = mag * Math.sin(2.0 * Math.PI * v);
    return mag * Math.cos(2.0 * Math.PI * v);
  };

  const logNormal = (mu: number, sigma: number): number => {
    return Math.exp(mu + sigma * normal());
  };

  /**
   * Shifted log-normal delay forecast error (Blueprint Section 8.4).
   * Right-skewed to reflect that train delay forecasts are often revised upward.
   * Approximately mean 0 with tunable upward tail via skewRatio.
   */
  const skewedError = (sigmaSec: number, skewRatio = 0.42): number => {
    if (sigmaSec <= 0) return 0;
    const s = Math.max(0.15, Math.min(0.85, skewRatio));
    const scale = sigmaSec / Math.sqrt(Math.exp(s * s) * (Math.exp(s * s) - 1));
    const meanShift = scale * Math.exp((s * s) / 2);
    const z = normal();
    return scale * Math.exp(s * z) - meanShift;
  };

  const bernoulli = (p: number): boolean => {
    if (p <= 0) return false;
    if (p >= 1) return true;
    return next() < p;
  };

  return { next, normal, logNormal, skewedError, bernoulli };
}

/** Standard normal CDF approximation (Abramowitz & Stegun 26.2.17, error < 7.5e-8). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const prob =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - prob : prob;
}

/** Deterministic state hash for Alert Ledger idempotency (Blueprint Section 7.5). */
export function computeStateHash(parts: {
  journeyId: string;
  verdict: string;
  pSurviveBucket: number;
  confidence: string;
  topAltId: string;
  reasonCode: string;
}): string {
  const canonical = [
    parts.journeyId,
    parts.verdict,
    parts.pSurviveBucket.toFixed(2),
    parts.confidence,
    parts.topAltId,
    parts.reasonCode,
  ].join('|');
  return hashString(canonical);
}
