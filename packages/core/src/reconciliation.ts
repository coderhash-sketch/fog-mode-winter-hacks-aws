import type { SourceReconciliation } from '@fog-mode/api-types';
import { DEFAULT_PARAMETERS, type FogModeParameters } from './parameters';

export interface SourceReading {
  source: string;
  delaySec: number;
  ageSec: number;
  /** Reliability score in (0, 1], e.g. 0.92 for operator feed, 0.65 for crowd feed */
  quality: number;
}

/**
 * Multi-source reconciliation via inverse-variance weighting (Blueprint Section 8.6).
 *
 * When |m_a - m_b| > z * sqrt(v_a + v_b), flags a contradiction instead of silently
 * averaging, inflates effective variance, and records full details for audit logging.
 */
export function reconcileSources(
  readings: SourceReading[],
  baseSigmaSec = 45,
  params: FogModeParameters = DEFAULT_PARAMETERS
): SourceReconciliation | undefined {
  if (readings.length === 0) return undefined;

  const weighted = readings.map((r) => {
    const q = Math.max(0.25, Math.min(1, r.quality));
    const sigma = Math.sqrt(Math.pow(baseSigmaSec / q, 2) + Math.pow(params.stalenessKappa * Math.max(0, r.ageSec), 2));
    const varianceSec2 = Math.max(100, sigma * sigma);
    return {
      source: r.source,
      delaySec: r.delaySec,
      ageSec: r.ageSec,
      varianceSec2,
      invVar: 1 / varianceSec2,
    };
  });

  const sumInvVar = weighted.reduce((acc, w) => acc + w.invVar, 0);
  const mergedDelaySec = weighted.reduce((acc, w) => acc + w.delaySec * w.invVar, 0) / sumInvVar;
  let mergedVarianceSec2 = 1 / sumInvVar;

  // Pairwise contradiction detection
  let maxZ = 0;
  let contradictionDetected = false;
  for (let i = 0; i < weighted.length; i++) {
    for (let j = i + 1; j < weighted.length; j++) {
      const a = weighted[i]!;
      const b = weighted[j]!;
      const z = Math.abs(a.delaySec - b.delaySec) / Math.sqrt(a.varianceSec2 + b.varianceSec2);
      if (z > maxZ) maxZ = z;
      if (z > params.contradictionZThreshold) {
        contradictionDetected = true;
      }
    }
  }

  // On contradiction, DO NOT silently average into false precision — inflate variance.
  if (contradictionDetected) {
    const spread = Math.max(...weighted.map((w) => w.delaySec)) - Math.min(...weighted.map((w) => w.delaySec));
    mergedVarianceSec2 = Math.max(mergedVarianceSec2 * 2.8, Math.pow(spread * 0.65, 2));
  }

  return {
    sourcesCount: weighted.length,
    mergedDelaySec: Math.round(mergedDelaySec),
    mergedVarianceSec2: Math.round(mergedVarianceSec2),
    contradictionDetected,
    zScore: Number(maxZ.toFixed(2)),
    readings: weighted.map((w) => ({
      source: w.source,
      delaySec: Math.round(w.delaySec),
      ageSec: Math.round(w.ageSec),
      varianceSec2: Math.round(w.varianceSec2),
      weight: Number((w.invVar / sumInvVar).toFixed(3)),
    })),
  };
}
