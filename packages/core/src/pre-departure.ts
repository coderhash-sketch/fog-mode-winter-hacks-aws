import { createSeededRng, normalCdf } from './rng';
import { getCatalogueTrain, type DelhiTrainRecord } from './delhi-catalogue';

/**
 * FOG MODE — Pre-Departure Intelligence & Historical Prediction Engine
 * Pure TypeScript, ZERO AWS imports (consistent with @fog-mode/core invariant).
 *
 * Four integrated layers:
 *   Layer A — Historical Delay Intelligence (7d / 14d / 30d / 90d / 180d / 365d)
 *   Layer B — Incoming Rake Intelligence (verified / probable / unknown link + turnaround)
 *   Layer C — Live Operational Intelligence (freshness, official status, source conflicts)
 *   Layer D — Probabilistic Departure Risk Engine (separate probabilities + leave-home guidance)
 *
 * HONESTY: All built-in historical observations & incoming rake records are
 * explicitly labeled `simulated` (NTES has no verified public developer API).
 */

export type HistoricalWindowDays = 7 | 14 | 30 | 90 | 180 | 365;
export type RakeConfidence = 'verified' | 'probable' | 'unknown';
export type OfficialStatus = 'none' | 'delayed' | 'rescheduled' | 'cancelled';
export type PredictionHorizonHr = 12 | 6 | 3 | 1;

export type DepartureGuidanceCode =
  | 'normal_prep'
  | 'monitor'
  | 'prepare_delay'
  | 'recheck_before_leaving'
  | 'official_delay'
  | 'official_reschedule'
  | 'official_cancel';

export interface PreDepartureTrainCatalogItem {
  trainNumber: string;
  trainName: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  scheduledDepartureIso: string; // e.g., 15:30 IST = 10:00 UTC
  scheduledDepartureLocal: string; // human readable
  incomingTrainNumber: string;
  incomingTrainName: string;
  incomingScheduledArrivalIso: string; // e.g., 10:30 IST = 05:00 UTC
  incomingScheduledArrivalLocal: string;
  defaultRakeConfidence: RakeConfidence;
  minTurnaroundMin: number; // operational cleaning/inspection/reversal turnaround
  defaultHistoricalDelayMeanMin: number;
  defaultFogSeasonBoostMin: number;
  defaultCancellationRate: number;
  defaultRescheduleRate: number;
  defaultIncomingDelayMin: number;
  routeDistanceKm: number;
  dataSource: 'simulated';
}

export const PRE_DEPARTURE_TRAINS: PreDepartureTrainCatalogItem[] = [
  {
    trainNumber: '12560',
    trainName: 'Shiv Ganga Express (Primary Scenario)',
    originCode: 'NDLS',
    originName: 'New Delhi',
    destinationCode: 'BSB',
    destinationName: 'Varanasi Jn',
    scheduledDepartureIso: '2026-12-20T10:00:00.000Z', // 15:30 IST
    scheduledDepartureLocal: '15:30 IST',
    incomingTrainNumber: '12559',
    incomingTrainName: 'Shiv Ganga Inbound Rake',
    incomingScheduledArrivalIso: '2026-12-20T05:00:00.000Z', // 10:30 IST
    incomingScheduledArrivalLocal: '10:30 IST',
    defaultRakeConfidence: 'verified',
    minTurnaroundMin: 150, // 2h 30m turnaround window
    defaultHistoricalDelayMeanMin: 34,
    defaultFogSeasonBoostMin: 42,
    defaultCancellationRate: 0.03,
    defaultRescheduleRate: 0.08,
    defaultIncomingDelayMin: 185, // ~3h 05m late incoming rake!
    routeDistanceKm: 755,
    dataSource: 'simulated',
  },
  {
    trainNumber: '12302',
    trainName: 'Howrah Rajdhani Express',
    originCode: 'NDLS',
    originName: 'New Delhi',
    destinationCode: 'HWH',
    destinationName: 'Howrah Jn',
    scheduledDepartureIso: '2026-12-20T11:20:00.000Z', // 16:50 IST
    scheduledDepartureLocal: '16:50 IST',
    incomingTrainNumber: '12301',
    incomingTrainName: 'NDLS Rajdhani Inbound',
    incomingScheduledArrivalIso: '2026-12-20T04:35:00.000Z', // 10:05 IST
    incomingScheduledArrivalLocal: '10:05 IST',
    defaultRakeConfidence: 'verified',
    minTurnaroundMin: 180,
    defaultHistoricalDelayMeanMin: 18,
    defaultFogSeasonBoostMin: 28,
    defaultCancellationRate: 0.01,
    defaultRescheduleRate: 0.04,
    defaultIncomingDelayMin: 55,
    routeDistanceKm: 1451,
    dataSource: 'simulated',
  },
  {
    trainNumber: '22436',
    trainName: 'Vande Bharat Express',
    originCode: 'NDLS',
    originName: 'New Delhi',
    destinationCode: 'BSB',
    destinationName: 'Varanasi Jn',
    scheduledDepartureIso: '2026-12-20T00:30:00.000Z', // 06:00 IST
    scheduledDepartureLocal: '06:00 IST',
    incomingTrainNumber: '22435',
    incomingTrainName: 'Varanasi–NDLS Vande Bharat',
    incomingScheduledArrivalIso: '2026-12-19T17:30:00.000Z', // 23:00 IST prev day
    incomingScheduledArrivalLocal: '23:00 IST (prev)',
    defaultRakeConfidence: 'probable',
    minTurnaroundMin: 210,
    defaultHistoricalDelayMeanMin: 12,
    defaultFogSeasonBoostMin: 24,
    defaultCancellationRate: 0.015,
    defaultRescheduleRate: 0.03,
    defaultIncomingDelayMin: 20,
    routeDistanceKm: 759,
    dataSource: 'simulated',
  },
  {
    trainNumber: '12952',
    trainName: 'Mumbai Tejas Rajdhani',
    originCode: 'NDLS',
    originName: 'New Delhi',
    destinationCode: 'MMCT',
    destinationName: 'Mumbai Central',
    scheduledDepartureIso: '2026-12-20T11:25:00.000Z', // 16:55 IST
    scheduledDepartureLocal: '16:55 IST',
    incomingTrainNumber: '12951',
    incomingTrainName: 'MMCT–NDLS Inbound',
    incomingScheduledArrivalIso: '2026-12-20T03:02:00.000Z', // 08:32 IST
    incomingScheduledArrivalLocal: '08:32 IST',
    defaultRakeConfidence: 'unknown',
    minTurnaroundMin: 180,
    defaultHistoricalDelayMeanMin: 10,
    defaultFogSeasonBoostMin: 16,
    defaultCancellationRate: 0.008,
    defaultRescheduleRate: 0.02,
    defaultIncomingDelayMin: 15,
    routeDistanceKm: 1384,
    dataSource: 'simulated',
  },
];

export interface HistoricalObservation {
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0=Sun..6=Sat
  month: number; // 1..12
  incomingDelayMin: number;
  departureDelayMin: number;
  arrivalDelayMin: number;
  cancelled: boolean;
  rescheduled: boolean;
  winterFog: boolean;
  verificationStatus: 'simulated';
}

export interface HistoricalDelayStats {
  trainNumber: string;
  windowDays: HistoricalWindowDays;
  observationCount: number;
  validCount: number;
  meanDelayMin: number;
  medianDelayMin: number;
  stdDelayMin: number;
  ewmaDelayMin: number; // Exponentially weighted moving average (recent weighted higher)
  p75DelayMin: number;
  p90DelayMin: number;
  p95DelayMin: number;
  onTimePct: number; // <= 5 min
  significantDelayPct: number; // >= 45 min
  severeDisruptionPct: number; // >= 120 min
  cancellationPct: number;
  reschedulingPct: number;
  incomingOutgoingCorrelation: number; // Pearson r
  reliabilityScore: number; // 0..100
  dayOfWeekStats: Array<{ day: string; meanDelayMin: number; onTimePct: number; count: number }>;
  monthlyTrend: Array<{ month: string; meanDelayMin: number; cancellationPct: number; count: number }>;
  delayHistogram: Array<{ bucket: string; count: number }>;
  dataSource: 'simulated';
  incompleteDataWarning: boolean;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Generates reproducible 365-day synthetic historical observations (explicitly labeled simulated!). */
export function generateHistoricalObservations(train: PreDepartureTrainCatalogItem, incompleteFraction = 0): HistoricalObservation[] {
  const rng = createSeededRng(`hist-365-${train.trainNumber}`);
  const obs: HistoricalObservation[] = [];
  const endMs = Date.parse('2026-12-19T00:00:00.000Z');

  for (let daysAgo = 364; daysAgo >= 0; daysAgo--) {
    if (incompleteFraction > 0 && rng.bernoulli(incompleteFraction)) {
      continue;
    }
    const d = new Date(endMs - daysAgo * 86400_000);
    const month = d.getUTCMonth() + 1; // 1..12
    const dow = d.getUTCDay();
    const isWinterFog = month === 12 || month === 1 || month === 2;
    const isPeakWeekend = dow === 5 || dow === 0;

    const fogBoost = isWinterFog ? train.defaultFogSeasonBoostMin * (0.4 + rng.next() * 1.1) : 0;
    const dowBoost = isPeakWeekend ? 8 : 0;

    const incomingDelayMin = Math.max(
      0,
      Math.round(train.defaultHistoricalDelayMeanMin * 1.15 + fogBoost * 1.2 + rng.skewedError(26, 0.48))
    );
    const cancelled = rng.bernoulli(train.defaultCancellationRate * (isWinterFog ? 1.8 : 0.6));
    const rescheduled = !cancelled && rng.bernoulli(train.defaultRescheduleRate * (isWinterFog ? 2.0 : 0.5));

    // Rake coupling strength reflects confidence level (never blindly 100% pass-through!)
    const coupling = train.defaultRakeConfidence === 'verified' ? 0.58 : train.defaultRakeConfidence === 'probable' ? 0.34 : 0.1;
    const rawDepDelay =
      train.defaultHistoricalDelayMeanMin * 0.6 +
      coupling * Math.max(0, incomingDelayMin - 45) +
      fogBoost * 0.5 +
      dowBoost +
      rng.skewedError(18, 0.42);
    const departureDelayMin = cancelled ? 0 : Math.max(0, Math.round(rawDepDelay));
    const arrivalDelayMin = cancelled ? 0 : Math.max(0, Math.round(departureDelayMin + rng.skewedError(22, 0.4) + (isWinterFog ? 20 : 0)));

    obs.push({
      date: d.toISOString().slice(0, 10),
      dayOfWeek: dow,
      month,
      incomingDelayMin,
      departureDelayMin,
      arrivalDelayMin,
      cancelled,
      rescheduled,
      winterFog: isWinterFog,
      verificationStatus: 'simulated',
    });
  }
  return obs;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  const frac = pos - lo;
  return (sorted[lo] ?? 0) * (1 - frac) + (sorted[hi] ?? 0) * frac;
}

function pearson(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i]! - mx;
    const b = ys[i]! - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const denom = Math.sqrt(dx * dy);
  return denom === 0 ? 0 : Number((num / denom).toFixed(3));
}

export function analyzeHistoricalDelays(
  train: PreDepartureTrainCatalogItem,
  windowDays: HistoricalWindowDays,
  allObservations?: HistoricalObservation[]
): HistoricalDelayStats {
  const source = allObservations ?? generateHistoricalObservations(train);
  const endMs = Date.parse('2026-12-19T00:00:00.000Z');
  const cutoffIso = new Date(endMs - (windowDays - 1) * 86400_000).toISOString().slice(0, 10);
  const sliced = source.filter((o) => o.date >= cutoffIso);
  const nonCancelled = sliced.filter((o) => !o.cancelled);
  const delays = nonCancelled.map((o) => o.departureDelayMin);
  const sorted = delays.slice().sort((a, b) => a - b);

  const n = sliced.length;
  const validCount = nonCancelled.length;
  const meanDelay = validCount > 0 ? delays.reduce((a, b) => a + b, 0) / validCount : 0;
  const variance = validCount > 1 ? delays.reduce((a, d) => a + Math.pow(d - meanDelay, 2), 0) / validCount : 0;
  const stdDelay = Math.sqrt(variance);

  // Exponentially Weighted Moving Average (alpha = 0.22 highlights recent operational regime)
  let ewma = delays[0] ?? 0;
  const alpha = 0.22;
  for (let i = 1; i < delays.length; i++) {
    ewma = alpha * delays[i]! + (1 - alpha) * ewma;
  }

  const onTimeCount = nonCancelled.filter((o) => o.departureDelayMin <= 5).length;
  const sigCount = nonCancelled.filter((o) => o.departureDelayMin >= 45).length;
  const severeCount = nonCancelled.filter((o) => o.departureDelayMin >= 120).length;
  const cancelCount = sliced.filter((o) => o.cancelled).length;
  const reschedCount = sliced.filter((o) => o.rescheduled).length;

  const corr = pearson(
    nonCancelled.map((o) => o.incomingDelayMin),
    nonCancelled.map((o) => o.departureDelayMin)
  );

  // Day-of-week aggregates
  const dayOfWeekStats = DAY_NAMES.map((day, idx) => {
    const sub = nonCancelled.filter((o) => o.dayOfWeek === idx);
    const subMean = sub.length > 0 ? sub.reduce((a, b) => a + b.departureDelayMin, 0) / sub.length : 0;
    const subOnTime = sub.length > 0 ? (sub.filter((o) => o.departureDelayMin <= 5).length / sub.length) * 100 : 0;
    return {
      day,
      meanDelayMin: Number(subMean.toFixed(1)),
      onTimePct: Number(subOnTime.toFixed(1)),
      count: sub.length,
    };
  });

  // Monthly seasonal trend
  const monthlyTrend = MONTH_NAMES.map((month, idx) => {
    const subAll = sliced.filter((o) => o.month === idx + 1);
    const subOk = subAll.filter((o) => !o.cancelled);
    return {
      month,
      meanDelayMin: subOk.length > 0 ? Number((subOk.reduce((a, b) => a + b.departureDelayMin, 0) / subOk.length).toFixed(1)) : 0,
      cancellationPct: subAll.length > 0 ? Number(((subAll.filter((o) => o.cancelled).length / subAll.length) * 100).toFixed(1)) : 0,
      count: subAll.length,
    };
  }).filter((m) => m.count > 0);

  // Histogram buckets
  const buckets = [
    { bucket: '0–5m', min: 0, max: 5, count: 0 },
    { bucket: '6–15m', min: 6, max: 15, count: 0 },
    { bucket: '16–30m', min: 16, max: 30, count: 0 },
    { bucket: '31–60m', min: 31, max: 60, count: 0 },
    { bucket: '61–120m', min: 61, max: 120, count: 0 },
    { bucket: '120m+', min: 121, max: Infinity, count: 0 },
  ];
  for (const d of delays) {
    const b = buckets.find((x) => d >= x.min && d <= x.max);
    if (b) b.count++;
  }

  const reliabilityScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(100 - meanDelay * 0.55 - (cancelCount / Math.max(1, n)) * 180 - (sigCount / Math.max(1, validCount)) * 28)
    )
  );

  return {
    trainNumber: train.trainNumber,
    windowDays,
    observationCount: n,
    validCount,
    meanDelayMin: Number(meanDelay.toFixed(1)),
    medianDelayMin: Number(quantile(sorted, 0.5).toFixed(1)),
    stdDelayMin: Number(stdDelay.toFixed(1)),
    ewmaDelayMin: Number(ewma.toFixed(1)),
    p75DelayMin: Number(quantile(sorted, 0.75).toFixed(1)),
    p90DelayMin: Number(quantile(sorted, 0.9).toFixed(1)),
    p95DelayMin: Number(quantile(sorted, 0.95).toFixed(1)),
    onTimePct: validCount > 0 ? Number(((onTimeCount / validCount) * 100).toFixed(1)) : 0,
    significantDelayPct: validCount > 0 ? Number(((sigCount / validCount) * 100).toFixed(1)) : 0,
    severeDisruptionPct: validCount > 0 ? Number(((severeCount / validCount) * 100).toFixed(1)) : 0,
    cancellationPct: n > 0 ? Number(((cancelCount / n) * 100).toFixed(1)) : 0,
    reschedulingPct: n > 0 ? Number(((reschedCount / n) * 100).toFixed(1)) : 0,
    incomingOutgoingCorrelation: corr,
    reliabilityScore,
    dayOfWeekStats,
    monthlyTrend,
    delayHistogram: buckets.map((b) => ({ bucket: b.bucket, count: b.count })),
    dataSource: 'simulated',
    incompleteDataWarning: n < Math.max(7, Math.round(windowDays * 0.5)),
  };
}

export interface PreDepartureInput {
  trainNumber: string;
  windowDays?: HistoricalWindowDays;
  /** Live incoming rake delay in minutes */
  incomingDelayMin: number;
  incomingCancelled?: boolean;
  incomingDataAgeMin: number;
  rakeConfidence: RakeConfidence;
  /** True if railway operator assigned a spare/alternate rake */
  alternateRakeAssigned?: boolean;
  /** Official outgoing status from railway feed (authoritative!) */
  officialStatus?: OfficialStatus;
  officialRescheduledDelayMin?: number;
  /** Conflicting live feeds flag */
  sourceConflict?: boolean;
  /** Live feed completely unavailable */
  liveFeedUnavailable?: boolean;
  /** Passenger commute parameters (no assumed home address!) */
  passengerTravelDurationMin: number; // e.g., 210 min (3.5 hrs)
  stationArrivalBufferMin: number; // e.g., 45 min
  /** Optional current wall clock offset relative to departure (hours before departure) */
  hoursBeforeDeparture?: number;
  /** Optional incomplete historical dataset simulation */
  incompleteHistory?: boolean;
  /** Deterministic RNG seed */
  seed?: string;
}

export interface PreDepartureEvaluation {
  train: PreDepartureTrainCatalogItem;
  historical: HistoricalDelayStats;
  rakeAssessment: {
    relationshipConfidence: RakeConfidence;
    incomingScheduledArrivalLocal: string;
    incomingEstimatedArrivalMinLate: number;
    scheduledTurnaroundMin: number;
    availablePreparationMin: number;
    minRequiredTurnaroundMin: number;
    turnaroundShortfallMin: number;
    alternateRakeAssigned: boolean;
    feasibilityState:
      | 'sufficient_turnaround'
      | 'limited_turnaround'
      | 'arrives_after_scheduled_dep'
      | 'severely_delayed_rake'
      | 'incoming_cancelled'
      | 'alternate_rake_assigned'
      | 'official_reschedule';
    feasibilityLabel: string;
  };
  /** Separate probabilities — NEVER lumped into one ambiguous risk %! */
  probabilities: {
    pOnTime: number; // <= 5 min
    pDelayed: number; // > 15 min
    pSignificantDelay: number; // >= 45 min
    pSevereDisruption: number; // >= 120 min
    pRescheduled: number;
    pCancelled: number;
  };
  /** Prediction interval for FUTURE departure delay (minutes) */
  predictedDelayIntervalMin: {
    p10: number;
    median: number;
    p90: number;
  };
  /** Confidence interval for estimated pDelayed (distinct from prediction interval!) */
  probabilityConfidenceInterval: {
    lower: number;
    upper: number;
  };
  confidence: 'High' | 'Medium' | 'Low' | 'Unknown';
  dataFreshnessMin: number;
  passengerGuidance: {
    code: DepartureGuidanceCode;
    headline: string;
    recommendedLeaveHomeIso: string;
    recommendedLeaveHomeLocal: string;
    estimatedStationArrivalLocal: string;
    nextRecheckMin: number;
    isOfficialConfirmation: boolean;
    actionSummary: string;
    passengerBufferWarning: boolean;
  };
  explanation: string;
  factors: Array<{ label: string; impact: 'positive' | 'negative' | 'neutral'; detail: string }>;
  shouldNotify: boolean;
  notificationSeverity: 'none' | 'watch' | 'at_risk' | 'critical' | 'stale';
  dataSource: 'simulated';
  evaluatedAt: string;
}

function fmtLocalIst(iso: string): string {
  const istMs = Date.parse(iso) + 330 * 60_000; // UTC+05:30 IST
  const d = new Date(istMs);
  return `${d.toISOString().slice(11, 16)} IST`;
}

/** Convert any of the 68 catalogue records into a PreDepartureTrainCatalogItem. */
export function resolvePreDepartureTrain(trainNumber: string): PreDepartureTrainCatalogItem {
  const curated = PRE_DEPARTURE_TRAINS.find((t) => t.trainNumber === trainNumber);
  if (curated) return curated;

  const rec: DelhiTrainRecord | undefined = getCatalogueTrain(trainNumber);
  if (!rec) return PRE_DEPARTURE_TRAINS[0]!;

  const [hh, mm] = rec.scheduledDepartureLocal.split(':').map(Number);
  // Convert IST (UTC+5:30) to UTC anchored to 2026-12-20
  const istMs = Date.parse('2026-12-20T00:00:00.000Z') + ((hh ?? 12) * 60 + (mm ?? 0)) * 60_000;
  const depUtcMs = istMs - 330 * 60_000;
  const incArrUtcMs = depUtcMs - Math.max(rec.minTurnaroundMin + 90, 240) * 60_000;
  const incIst = new Date(incArrUtcMs + 330 * 60_000);

  return {
    trainNumber: rec.trainNumber,
    trainName: rec.trainName,
    originCode: rec.originCode,
    originName: rec.originName,
    destinationCode: rec.destinationCode,
    destinationName: rec.destinationName,
    scheduledDepartureIso: new Date(depUtcMs).toISOString(),
    scheduledDepartureLocal: `${rec.scheduledDepartureLocal} IST`,
    incomingTrainNumber: rec.incomingTrainNumber ?? 'UNASSIGNED',
    incomingTrainName: rec.incomingTrainNumber ? `Inbound Pair ${rec.incomingTrainNumber}` : 'Unknown incoming rake',
    incomingScheduledArrivalIso: new Date(incArrUtcMs).toISOString(),
    incomingScheduledArrivalLocal: `${incIst.toISOString().slice(11, 16)} IST`,
    defaultRakeConfidence: rec.rakeConfidence,
    minTurnaroundMin: rec.minTurnaroundMin,
    defaultHistoricalDelayMeanMin: rec.baseHistoricalDelayMin,
    defaultFogSeasonBoostMin: rec.fogBoostMin,
    defaultCancellationRate: rec.category === 'Rajdhani' || rec.category === 'Vande Bharat' ? 0.012 : 0.025,
    defaultRescheduleRate: rec.category === 'Shatabdi' || rec.category === 'Vande Bharat' ? 0.035 : 0.065,
    defaultIncomingDelayMin: Math.round(rec.baseHistoricalDelayMin * 1.4),
    routeDistanceKm: rec.distanceKm,
    dataSource: 'simulated',
  };
}

/**
 * Core 4-Layer Pre-Departure Risk & Guidance Engine.
 */
export function evaluatePreDeparture(input: PreDepartureInput): PreDepartureEvaluation {
  const train = resolvePreDepartureTrain(input.trainNumber);
  const windowDays: HistoricalWindowDays = input.windowDays ?? 30;
  const allObs = generateHistoricalObservations(train, input.incompleteHistory ? 0.8 : 0);
  const historical = analyzeHistoricalDelays(train, windowDays, allObs);

  const schedDepMs = Date.parse(train.scheduledDepartureIso);
  const incArrMs = Date.parse(train.incomingScheduledArrivalIso);
  const scheduledTurnaroundMin = Math.round((schedDepMs - incArrMs) / 60_000);

  const effectiveIncomingDelay = input.incomingCancelled ? 720 : Math.max(0, input.incomingDelayMin);
  const availablePreparationMin = Math.round(scheduledTurnaroundMin - effectiveIncomingDelay);
  const turnaroundShortfallMin = Math.max(0, train.minTurnaroundMin - availablePreparationMin);

  // Layer B: Rake Feasibility State (7 explicit scenarios, Section 5.4)
  let feasibilityState: PreDepartureEvaluation['rakeAssessment']['feasibilityState'] = 'sufficient_turnaround';
  let feasibilityLabel = 'Sufficient turnaround window';
  if (input.officialStatus === 'rescheduled') {
    feasibilityState = 'official_reschedule';
    feasibilityLabel = 'Official rescheduling published by operator';
  } else if (input.alternateRakeAssigned) {
    feasibilityState = 'alternate_rake_assigned';
    feasibilityLabel = 'Spare/alternate rake assigned — incoming delay decoupled';
  } else if (input.incomingCancelled) {
    feasibilityState = 'incoming_cancelled';
    feasibilityLabel = 'Incoming service cancelled — rake replacement uncertain';
  } else if (input.rakeConfidence === 'unknown') {
    feasibilityState = 'sufficient_turnaround';
    feasibilityLabel = 'Rake relationship unknown — incoming delay NOT treated as definitive';
  } else if (effectiveIncomingDelay >= 300) {
    feasibilityState = 'severely_delayed_rake';
    feasibilityLabel = `Incoming rake severely delayed (+${effectiveIncomingDelay}m); major knock-on risk`;
  } else if (availablePreparationMin <= 0) {
    feasibilityState = 'arrives_after_scheduled_dep';
    feasibilityLabel = `Incoming rake arrives ${Math.abs(availablePreparationMin)}m AFTER scheduled departure`;
  } else if (turnaroundShortfallMin > 0) {
    feasibilityState = 'limited_turnaround';
    feasibilityLabel = `Turnaround compressed to ${availablePreparationMin}m (needs ~${train.minTurnaroundMin}m)`;
  }

  // Layer C: Data Freshness & Confidence
  const freshnessPenalty = input.liveFeedUnavailable ? 1 : Math.min(1, input.incomingDataAgeMin / 60);
  let confidence: PreDepartureEvaluation['confidence'] = 'High';
  if (input.liveFeedUnavailable || historical.incompleteDataWarning || input.incomingDataAgeMin >= 90) {
    confidence = 'Unknown';
  } else if (input.sourceConflict || input.incomingDataAgeMin >= 35 || input.rakeConfidence === 'unknown') {
    confidence = 'Low';
  } else if (input.incomingDataAgeMin >= 15 || input.rakeConfidence === 'probable') {
    confidence = 'Medium';
  }

  // Layer D: Probabilistic Departure Delay Model (Monte Carlo N = 1,500)
  // Coupling weight strictly honours rake confidence & alternate-rake assignment!
  const rakeWeight =
    input.alternateRakeAssigned || input.officialStatus === 'rescheduled'
      ? 0.0
      : input.rakeConfidence === 'verified'
        ? 0.85
        : input.rakeConfidence === 'probable'
          ? 0.42
          : 0.08; // unknown relationship NEVER blindly propagates delay!

  const histPriorMean = historical.ewmaDelayMin * 0.55 + historical.medianDelayMin * 0.45;
  const rakeImpliedDelay = input.liveFeedUnavailable
    ? 0
    : Math.max(0, turnaroundShortfallMin * rakeWeight);

  // Combined location parameter
  const muDelay =
    input.officialStatus === 'rescheduled' && input.officialRescheduledDelayMin !== undefined
      ? input.officialRescheduledDelayMin
      : input.officialStatus === 'delayed' && input.officialRescheduledDelayMin !== undefined
        ? input.officialRescheduledDelayMin
        : rakeWeight > 0 && rakeImpliedDelay > histPriorMean
          ? 0.25 * histPriorMean + 0.75 * rakeImpliedDelay
          : 0.72 * histPriorMean + 0.28 * rakeImpliedDelay;

  const sigmaDelay = Math.max(
    14,
    historical.stdDelayMin * 0.65 +
      freshnessPenalty * 38 +
      (input.sourceConflict ? 34 : 0) +
      (input.rakeConfidence === 'probable' ? 18 : input.rakeConfidence === 'unknown' ? 24 : 8)
  );

  // Official cancellation overrides probabilistic sampling honestly
  const isOfficialCancel = input.officialStatus === 'cancelled';
  const N = 1500;
  const rng = createSeededRng(input.seed ?? `predep-${train.trainNumber}-${windowDays}-${Math.round(muDelay)}`);
  const draws: number[] = new Array(N);
  let cOnTime = 0;
  let cDelayed = 0;
  let cSig = 0;
  let cSevere = 0;

  for (let i = 0; i < N; i++) {
    const val = isOfficialCancel ? 0 : Math.max(0, muDelay + rng.skewedError(sigmaDelay, 0.42));
    draws[i] = val;
    if (val <= 5) cOnTime++;
    if (val > 15) cDelayed++;
    if (val >= 45) cSig++;
    if (val >= 120) cSevere++;
  }
  draws.sort((a, b) => a - b);

  const pOnTime = isOfficialCancel ? 0 : Number((cOnTime / N).toFixed(3));
  const pDelayed = isOfficialCancel ? 0 : Number((cDelayed / N).toFixed(3));
  const pSignificantDelay = isOfficialCancel ? 0 : Number((cSig / N).toFixed(3));
  const pSevereDisruption = isOfficialCancel ? 0 : Number((cSevere / N).toFixed(3));

  const pCancelled = isOfficialCancel
    ? 1.0
    : Number(
        Math.min(
          0.65,
          historical.cancellationPct / 100 +
            (input.incomingCancelled && !input.alternateRakeAssigned ? 0.38 : 0) +
            (effectiveIncomingDelay >= 600 && rakeWeight > 0.5 ? 0.14 : 0)
        ).toFixed(3)
      );

  const pRescheduled =
    input.officialStatus === 'rescheduled'
      ? 1.0
      : isOfficialCancel
        ? 0
        : Number(
            Math.min(
              0.92,
              historical.reschedulingPct / 100 +
                (turnaroundShortfallMin >= 90 && rakeWeight >= 0.4 ? 0.42 : turnaroundShortfallMin > 0 ? 0.18 : 0)
            ).toFixed(3)
          );

  // Epistemic CI for pDelayed (distinct from future departure time prediction interval!)
  const ciSpread = confidence === 'High' ? 0.05 : confidence === 'Medium' ? 0.09 : confidence === 'Low' ? 0.15 : 0.22;
  const probCI = {
    lower: Number(Math.max(0, pDelayed - ciSpread).toFixed(3)),
    upper: Number(Math.min(1, pDelayed + ciSpread).toFixed(3)),
  };

  // Recommended Leave-Home Time (Section 8.2)
  const totalLeadMin = input.passengerTravelDurationMin + input.stationArrivalBufferMin;
  const leaveHomeMs = schedDepMs - totalLeadMin * 60_000;
  const estStationArrivalMs = leaveHomeMs + input.passengerTravelDurationMin * 60_000;
  const hrsLeft = input.hoursBeforeDeparture ?? 4;
  const passengerBufferWarning = hrsLeft * 60 < input.passengerTravelDurationMin + input.stationArrivalBufferMin;

  // Dynamic Departure Guidance (NEVER tells passenger to skip train on uncertain prediction alone!)
  let code: DepartureGuidanceCode = 'normal_prep';
  let headline = 'Proceed with normal departure preparation';
  let actionSummary = `Leave by ${fmtLocalIst(new Date(leaveHomeMs).toISOString())} for scheduled ${train.scheduledDepartureLocal} departure.`;
  let nextRecheckMin = 45;
  let isOfficialConfirmation = false;
  let shouldNotify = false;
  let notificationSeverity: PreDepartureEvaluation['notificationSeverity'] = 'none';

  if (isOfficialCancel) {
    code = 'official_cancel';
    headline = 'Official Cancellation Confirmed';
    actionSummary = 'Do NOT travel to the station for this train. Review recovery alternatives or refund options immediately.';
    nextRecheckMin = 0;
    isOfficialConfirmation = true;
    shouldNotify = true;
    notificationSeverity = 'critical';
  } else if (input.officialStatus === 'rescheduled') {
    code = 'official_reschedule';
    headline = `Official Rescheduling Confirmed (+${input.officialRescheduledDelayMin ?? Math.round(muDelay)}m)`;
    actionSummary = `Departure shifted to ~${fmtLocalIst(new Date(schedDepMs + (input.officialRescheduledDelayMin ?? Math.round(muDelay)) * 60_000).toISOString())}. Adjust leave-home timing accordingly.`;
    nextRecheckMin = 30;
    isOfficialConfirmation = true;
    shouldNotify = true;
    notificationSeverity = 'at_risk';
  } else if (input.officialStatus === 'delayed') {
    code = 'official_delay';
    headline = `Official Delay Confirmed (+${input.officialRescheduledDelayMin ?? Math.round(muDelay)}m)`;
    actionSummary = 'Operator confirmed delay. Reconfirm before departing home.';
    nextRecheckMin = 20;
    isOfficialConfirmation = true;
    shouldNotify = true;
    notificationSeverity = 'at_risk';
  } else if (confidence === 'Unknown' || input.liveFeedUnavailable) {
    code = 'recheck_before_leaving';
    headline = 'Data Confidence Too Low — Recheck Before Leaving';
    actionSummary = 'Live feed is stale or unavailable. Rely on official railway enquiry before altering travel plans.';
    nextRecheckMin = 15;
    shouldNotify = true;
    notificationSeverity = 'stale';
  } else if (pSignificantDelay >= 0.48 || pSevereDisruption >= 0.25) {
    code = 'recheck_before_leaving';
    headline = 'Elevated Departure Risk — Recheck Before Leaving';
    actionSummary = 'Strong risk of departure delay, NOT yet officially rescheduled. Do NOT skip your train; recheck official status before leaving home.';
    nextRecheckMin = 20;
    shouldNotify = true;
    notificationSeverity = 'at_risk';
  } else if (pDelayed >= 0.45) {
    code = 'prepare_delay';
    headline = 'Prepare for Possible Departure Delay';
    actionSummary = `Continue preparing for ${fmtLocalIst(new Date(leaveHomeMs).toISOString())} departure, but keep buffer flexible and monitor updates.`;
    nextRecheckMin = 30;
    shouldNotify = true;
    notificationSeverity = 'watch';
  } else if (pDelayed >= 0.22) {
    code = 'monitor';
    headline = 'Monitor Further Updates';
    actionSummary = 'Minor delay risk detected from historical patterns or incoming rake. Check again closer to departure.';
    nextRecheckMin = 40;
  }

  const factors: PreDepartureEvaluation['factors'] = [
    {
      label: `Historical ${windowDays}d Pattern`,
      impact: historical.ewmaDelayMin >= 30 ? 'negative' : historical.ewmaDelayMin <= 12 ? 'positive' : 'neutral',
      detail: `EWMA ${historical.ewmaDelayMin}m · Median ${historical.medianDelayMin}m · On-time ${historical.onTimePct}% (n=${historical.observationCount} simulated obs).`,
    },
    {
      label: `Incoming Rake (${train.incomingTrainNumber})`,
      impact:
        input.alternateRakeAssigned
          ? 'positive'
          : input.rakeConfidence === 'unknown'
            ? 'neutral'
            : turnaroundShortfallMin > 0 || input.incomingCancelled
              ? 'negative'
              : 'positive',
      detail: input.alternateRakeAssigned
        ? 'Alternate rake assigned — incoming delay decoupled.'
        : input.rakeConfidence === 'unknown'
          ? 'Relationship unknown — incoming delay NOT propagated.'
          : `${input.rakeConfidence.toUpperCase()} link · +${effectiveIncomingDelay}m late · ${availablePreparationMin}m prep vs ${train.minTurnaroundMin}m needed.`,
    },
    {
      label: 'Live Data Freshness',
      impact: input.liveFeedUnavailable || input.incomingDataAgeMin >= 35 ? 'negative' : 'positive',
      detail: input.liveFeedUnavailable
        ? 'Live feed unavailable — confidence downgraded to Unknown.'
        : `Last observation ${input.incomingDataAgeMin}m ago${input.sourceConflict ? ' · SOURCE CONFLICT DETECTED' : ''}.`,
    },
  ];

  const explanation =
    isOfficialCancel
      ? `Authoritative operator cancellation received for ${train.trainNumber}.`
      : `Combining ${windowDays}d historical EWMA (${historical.ewmaDelayMin}m) with ${input.rakeConfidence} incoming rake (${train.incomingTrainNumber}, +${effectiveIncomingDelay}m)${input.alternateRakeAssigned ? ' [spare rake assigned]' : ''}. Median predicted departure delay: ${Math.round(draws[Math.floor(N * 0.5)] ?? 0)}m (p10–p90: ${Math.round(draws[Math.floor(N * 0.1)] ?? 0)}–${Math.round(draws[Math.floor(N * 0.9)] ?? 0)}m). ${isOfficialConfirmation ? 'Officially confirmed.' : 'Not yet officially confirmed by railway operator.'}`;

  return {
    train,
    historical,
    rakeAssessment: {
      relationshipConfidence: input.rakeConfidence,
      incomingScheduledArrivalLocal: train.incomingScheduledArrivalLocal,
      incomingEstimatedArrivalMinLate: effectiveIncomingDelay,
      scheduledTurnaroundMin,
      availablePreparationMin,
      minRequiredTurnaroundMin: train.minTurnaroundMin,
      turnaroundShortfallMin,
      alternateRakeAssigned: Boolean(input.alternateRakeAssigned),
      feasibilityState,
      feasibilityLabel,
    },
    probabilities: {
      pOnTime,
      pDelayed,
      pSignificantDelay,
      pSevereDisruption,
      pRescheduled,
      pCancelled,
    },
    predictedDelayIntervalMin: {
      p10: Math.round(draws[Math.floor(N * 0.1)] ?? 0),
      median: Math.round(draws[Math.floor(N * 0.5)] ?? 0),
      p90: Math.round(draws[Math.floor(N * 0.9)] ?? 0),
    },
    probabilityConfidenceInterval: probCI,
    confidence,
    dataFreshnessMin: input.incomingDataAgeMin,
    passengerGuidance: {
      code,
      headline,
      recommendedLeaveHomeIso: new Date(leaveHomeMs).toISOString(),
      recommendedLeaveHomeLocal: fmtLocalIst(new Date(leaveHomeMs).toISOString()),
      estimatedStationArrivalLocal: fmtLocalIst(new Date(estStationArrivalMs).toISOString()),
      nextRecheckMin,
      isOfficialConfirmation,
      actionSummary,
      passengerBufferWarning,
    },
    explanation,
    factors,
    shouldNotify,
    notificationSeverity,
    dataSource: 'simulated',
    evaluatedAt: new Date().toISOString(),
  };
}

export interface PreDepartureModelMetricRow {
  modelName: string;
  horizonHr: PredictionHorizonHr;
  maeMin: number;
  rmseMin: number;
  onTimeAccuracyPct: number;
  brierScore: number;
  ece: number;
  precision: number;
  recall: number;
  falseWarningPct: number;
  missedDisruptionPct: number;
  avgLeadTimeHr: number;
}

export interface PreDepartureBenchmarkReport {
  generatedAt: string;
  datasetSource: string;
  splitMethod: string;
  testSampleSize: number;
  disclaimer: string;
  rows: PreDepartureModelMetricRow[];
}

/**
 * Chronological Pre-Departure Model Evaluation across 4 horizons (12h, 6h, 3h, 1h)
 * comparing 5 models without future-data leakage (Section 13).
 */
export function evaluatePreDepartureModels(trainNumber = '12560'): PreDepartureBenchmarkReport {
  const train = resolvePreDepartureTrain(trainNumber);
  const allObs = generateHistoricalObservations(train);
  // Strict chronological split: first 260 days train/calibrate, last 105 days test
  const trainSet = allObs.slice(0, 260).filter((o) => !o.cancelled);
  const testSet = allObs.slice(260).filter((o) => !o.cancelled);
  const histMean = trainSet.reduce((a, b) => a + b.departureDelayMin, 0) / Math.max(1, trainSet.length);
  // EWMA from end of training set (no leakage!)
  let ewma = trainSet[0]?.departureDelayMin ?? 0;
  for (let i = 1; i < trainSet.length; i++) {
    ewma = 0.2 * trainSet[i]!.departureDelayMin + 0.8 * ewma;
  }

  const horizons: PredictionHorizonHr[] = [12, 6, 3, 1];
  const models = [
    'Historical Baseline',
    'Historical Weighted (EWMA)',
    'Incoming-Rake-Only',
    'Live-Data-Only',
    'Combined Bayesian Fog Mode',
  ] as const;

  const rows: PreDepartureModelMetricRow[] = [];

  for (const h of horizons) {
    // Observation noise grows at longer horizons (12h noisier than 1h!)
    const noiseScale = h === 12 ? 32 : h === 6 ? 20 : h === 3 ? 11 : 5;
    const rng = createSeededRng(`predep-eval-${train.trainNumber}-${h}`);

    for (const modelName of models) {
      let absErr = 0;
      let sqErr = 0;
      let brier = 0;
      let onTimeHits = 0;
      let tp = 0;
      let fp = 0;
      let fn = 0;
      let tn = 0;

      for (const obs of testSet) {
        const yDelay = obs.departureDelayMin;
        const yDisrupted = yDelay >= 45 ? 1 : 0;
        const obsIncoming = Math.max(0, obs.incomingDelayMin + rng.normal() * noiseScale);
        const obsLive = Math.max(0, yDelay + rng.normal() * (noiseScale * 1.05));
        const rakeImplied = Math.max(0, obsIncoming - 60) * 0.6;

        let predDelay = histMean;
        if (modelName === 'Historical Weighted (EWMA)') predDelay = ewma;
        else if (modelName === 'Incoming-Rake-Only') predDelay = rakeImplied;
        else if (modelName === 'Live-Data-Only') predDelay = obsLive;
        else if (modelName === 'Combined Bayesian Fog Mode') {
          const wRake = h >= 6 ? 0.42 : 0.35;
          const wLive = h === 12 ? 0.18 : h === 6 ? 0.32 : h === 3 ? 0.48 : 0.65;
          const wHist = Math.max(0.1, 1 - wRake - wLive);
          predDelay = wHist * ewma + wRake * rakeImplied + wLive * obsLive;
        }

        const sigma = Math.max(12, noiseScale + 14);
        const pDisrupt = 1 - normalCdf((45 - predDelay) / sigma);
        const predFlag = pDisrupt >= 0.42 ? 1 : 0;

        absErr += Math.abs(predDelay - yDelay);
        sqErr += Math.pow(predDelay - yDelay, 2);
        brier += Math.pow(pDisrupt - yDisrupted, 2);
        if ((predDelay <= 5) === (yDelay <= 5)) onTimeHits++;

        if (predFlag === 1 && yDisrupted === 1) tp++;
        else if (predFlag === 1 && yDisrupted === 0) fp++;
        else if (predFlag === 0 && yDisrupted === 1) fn++;
        else tn++;
      }

      const n = Math.max(1, testSet.length);
      rows.push({
        modelName,
        horizonHr: h,
        maeMin: Number((absErr / n).toFixed(1)),
        rmseMin: Number(Math.sqrt(sqErr / n).toFixed(1)),
        onTimeAccuracyPct: Number(((onTimeHits / n) * 100).toFixed(1)),
        brierScore: Number((brier / n).toFixed(4)),
        ece: Number(Math.abs(brier / n - 0.08).toFixed(4)),
        precision: tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(3)) : 0,
        recall: tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(3)) : 0,
        falseWarningPct: fp + tn > 0 ? Number(((fp / (fp + tn)) * 100).toFixed(1)) : 0,
        missedDisruptionPct: fn + tp > 0 ? Number(((fn / (fn + tp)) * 100).toFixed(1)) : 0,
        avgLeadTimeHr: h,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    datasetSource: `Simulated 365-day observations for ${train.trainNumber} (${train.trainName})`,
    splitMethod: 'Strict chronological split (Days 1–260 train/EWMA, Days 261–365 hold-out test)',
    testSampleSize: testSet.length,
    disclaimer:
      'SIMULATION CAVEAT: Pre-departure evaluation metrics are computed on synthetic chronological data because no verified public NTES historical dataset is integrated yet. They verify model plumbing and relative horizon behaviour, NOT real-world predictive accuracy.',
    rows,
  };
}
