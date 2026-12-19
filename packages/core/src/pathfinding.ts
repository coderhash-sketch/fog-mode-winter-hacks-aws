import type { PassengerProfile, StationConfig } from '@fog-mode/api-types';

/**
 * Graph-based platform-to-platform navigation using Dijkstra's algorithm
 * (Transformation Part 7.2 & 7.3).
 *
 * Models distinct traversal costs for walking, stairs, lifts, escalators,
 * crowding, and step-free constraints — and explicitly surfaces
 * "Availability unverified" whenever lift/escalator status has no live source.
 */

export type LiftStatus = 'operational' | 'out_of_order' | 'unverified';

export interface PlatformPathResult {
  fromPlatform: string;
  toPlatform: string;
  pathNodes: string[]; // Ordered sequence of platform/concourse nodes
  totalDistanceM: number;
  expectedTransferSec: number;
  safetyBufferSec: number;
  minimumSafeTransferSec: number; // Expected Transfer + Safety Buffer
  usesStairs: boolean;
  usesLift: boolean;
  liftStatus: LiftStatus;
  liftStatusLabel: string;
  accessible: boolean;
  algorithm: 'dijkstra';
  explanation: string;
}

const PACE_MPS: Record<PassengerProfile['pace'], number> = {
  fast: 1.55,
  normal: 1.18,
  slow: 0.85,
  assisted: 0.62,
};

const LUGGAGE_MULT: Record<PassengerProfile['luggage'], number> = {
  none: 1.0,
  light: 1.12,
  heavy: 1.38,
};

/**
 * Finds the minimum-cost platform-to-platform transfer path via Dijkstra's algorithm.
 */
export function findOptimalPlatformPath(opts: {
  station: StationConfig;
  fromPlatform: string;
  toPlatform: string;
  profile: PassengerProfile;
  liftStatus?: LiftStatus;
  arrivalUncertaintySec?: number;
  platformChangedLate?: boolean;
}): PlatformPathResult {
  const { station, fromPlatform, toPlatform, profile } = opts;
  const liftStatus: LiftStatus =
    opts.liftStatus ?? (station.liftOutOfOrder ? 'out_of_order' : 'unverified');
  const stepFree = profile.stepFree || profile.pace === 'assisted';

  const liftStatusLabel =
    liftStatus === 'out_of_order'
      ? 'Lift out of order'
      : liftStatus === 'operational'
        ? 'Lift confirmed operational'
        : 'Availability unverified';

  if (fromPlatform === toPlatform) {
    const base = 45;
    const buffer = 90;
    return {
      fromPlatform,
      toPlatform,
      pathNodes: [fromPlatform],
      totalDistanceM: 25,
      expectedTransferSec: base,
      safetyBufferSec: buffer,
      minimumSafeTransferSec: base + buffer,
      usesStairs: false,
      usesLift: false,
      liftStatus,
      liftStatusLabel,
      accessible: true,
      algorithm: 'dijkstra',
      explanation: `Same platform (${fromPlatform}) — minimal movement with ${Math.round(buffer / 60)}m safety buffer.`,
    };
  }

  // Build undirected adjacency list from station platform graph
  interface AdjEdge {
    to: string;
    costSec: number;
    distanceM: number;
    stairs: number;
    requiresLift: boolean;
  }

  const speed = PACE_MPS[profile.pace] / (profile.paceMultiplier ?? 1.0);
  const luggageMult = LUGGAGE_MULT[profile.luggage];
  const childrenMult = profile.withChildren ? 1.2 : 1.0;

  const adj = new Map<string, AdjEdge[]>();
  const addEdge = (a: string, b: string, dist: number, stairs: number, reqLift: boolean, findSec: number, crowd: number) => {
    const isStairBlocked = stepFree && stairs > 0 && !reqLift;
    const detourFactor = stepFree && liftStatus === 'out_of_order' ? 2.15 : 1.0;
    const walkSec = ((dist * detourFactor) / speed) * luggageMult * childrenMult * crowd;
    const stairCost = stepFree ? (isStairBlocked ? 9999 : 0) : stairs * (profile.luggage === 'heavy' ? 42 : 24) * childrenMult;
    const liftCost = stepFree
      ? liftStatus === 'out_of_order'
        ? 260 * crowd
        : liftStatus === 'unverified'
          ? 110 * crowd // conservative penalty when availability is unverified
          : 65 * crowd
      : profile.luggage === 'heavy' && stairs >= 2 && liftStatus !== 'out_of_order'
        ? 45 * crowd
        : 0;

    const totalCost = walkSec + stairCost + liftCost + findSec + (profile.unfamiliarStation ? 45 : 0);

    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push({ to: b, costSec: totalCost, distanceM: Math.round(dist * detourFactor), stairs, requiresLift: reqLift });
  };

  for (const e of station.edges) {
    addEdge(e.from, e.to, e.distanceM, e.stairs, e.requiresLift, e.baseFindSec, e.crowdingFactor);
    addEdge(e.to, e.from, e.distanceM, e.stairs, e.requiresLift, e.baseFindSec, e.crowdingFactor);
  }

  // Dijkstra's shortest path
  const distMap = new Map<string, number>();
  const prevMap = new Map<string, string | null>();
  const metaMap = new Map<string, { distM: number; stairs: number; lift: boolean }>();
  const unvisited = new Set<string>();

  for (const p of station.platforms) {
    distMap.set(p.id, Infinity);
    prevMap.set(p.id, null);
    unvisited.add(p.id);
  }
  if (!distMap.has(fromPlatform)) {
    distMap.set(fromPlatform, Infinity);
    unvisited.add(fromPlatform);
  }
  if (!distMap.has(toPlatform)) {
    distMap.set(toPlatform, Infinity);
    unvisited.add(toPlatform);
  }
  distMap.set(fromPlatform, 0);
  metaMap.set(fromPlatform, { distM: 0, stairs: 0, lift: false });

  while (unvisited.size > 0) {
    let bestNode: string | null = null;
    let bestDist = Infinity;
    for (const node of unvisited) {
      const d = distMap.get(node) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestNode = node;
      }
    }
    if (!bestNode || bestDist === Infinity) break;
    if (bestNode === toPlatform) break;
    unvisited.delete(bestNode);

    const neighbors = adj.get(bestNode) ?? [];
    const curMeta = metaMap.get(bestNode) ?? { distM: 0, stairs: 0, lift: false };
    for (const edge of neighbors) {
      if (!unvisited.has(edge.to)) continue;
      const alt = bestDist + edge.costSec;
      if (alt < (distMap.get(edge.to) ?? Infinity)) {
        distMap.set(edge.to, alt);
        prevMap.set(edge.to, bestNode);
        metaMap.set(edge.to, {
          distM: curMeta.distM + edge.distanceM,
          stairs: curMeta.stairs + edge.stairs,
          lift: curMeta.lift || edge.requiresLift,
        });
      }
    }
  }

  // Reconstruct path (or conservative fallback prior if disconnected)
  let foundCost = distMap.get(toPlatform) ?? Infinity;
  const pathNodes: string[] = [];
  if (foundCost < Infinity) {
    let cur: string | null = toPlatform;
    while (cur) {
      pathNodes.unshift(cur);
      cur = prevMap.get(cur) ?? null;
    }
  } else {
    foundCost = station.minPublishedTransferSec * (stepFree ? 1.55 : 1.15);
    pathNodes.push(fromPlatform, 'CONCOURSE', toPlatform);
  }

  const finalMeta = metaMap.get(toPlatform) ?? { distM: 280, stairs: 2, lift: stepFree };
  const expectedTransferSec = Math.max(60, Math.round(foundCost + (opts.platformChangedLate ? 75 : 0)));

  // Minimum Safe Transfer Buffer = f(arrival uncertainty, walking variance, late platform change, accessibility, unfamiliarity)
  const arrUncBuffer = Math.min(240, Math.round((opts.arrivalUncertaintySec ?? 60) * 0.6));
  const walkVarBuffer = Math.round(expectedTransferSec * (stepFree ? 0.28 : 0.18));
  const complexityBuffer =
    (opts.platformChangedLate ? 90 : 0) +
    (profile.unfamiliarStation ? 60 : 0) +
    (stepFree && liftStatus === 'unverified' ? 75 : 0) +
    (stepFree && liftStatus === 'out_of_order' ? 120 : 0);

  const safetyBufferSec = Math.max(90, arrUncBuffer + walkVarBuffer + complexityBuffer);
  const minimumSafeTransferSec = expectedTransferSec + safetyBufferSec;

  const explanationParts = [
    `Dijkstra path ${pathNodes.join(' → ')} (${finalMeta.distM}m, ~${(expectedTransferSec / 60).toFixed(1)}m transfer).`,
    `Safety buffer ${(safetyBufferSec / 60).toFixed(1)}m yields Minimum Safe Transfer ${(minimumSafeTransferSec / 60).toFixed(1)}m.`,
  ];
  if (stepFree) {
    explanationParts.push(`Step-free routing: ${liftStatusLabel}.`);
  }

  return {
    fromPlatform,
    toPlatform,
    pathNodes,
    totalDistanceM: finalMeta.distM,
    expectedTransferSec,
    safetyBufferSec,
    minimumSafeTransferSec,
    usesStairs: !stepFree && finalMeta.stairs > 0,
    usesLift: stepFree || (finalMeta.lift && profile.luggage === 'heavy'),
    liftStatus,
    liftStatusLabel,
    accessible: !(stepFree && liftStatus === 'out_of_order' && finalMeta.stairs > 0),
    algorithm: 'dijkstra',
    explanation: explanationParts.join(' '),
  };
}
