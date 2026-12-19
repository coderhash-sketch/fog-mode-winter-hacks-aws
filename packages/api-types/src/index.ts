import { z } from 'zod';

/**
 * Data source modes displayed prominently in the UI (Blueprint Section 9.8).
 */
export const DataModeSchema = z.enum(['LIVE', 'REPLAY', 'SIMULATED', 'SCHEDULE-ONLY']);
export type DataMode = z.infer<typeof DataModeSchema>;

/**
 * Journey status state machine (Blueprint Section 7.4).
 */
export const JourneyStatusSchema = z.enum([
  'Planned',
  'Monitoring',
  'Safe',
  'Tight',
  'AtRisk',
  'WillMiss',
  'Unknown',
  'Recovering',
  'Completed',
  'Cancelled',
]);
export type JourneyStatus = z.infer<typeof JourneyStatusSchema>;

/**
 * Confidence levels (Blueprint Section 8.5).
 */
export const ConfidenceLevelSchema = z.enum(['High', 'Medium', 'Low', 'Unknown']);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

/**
 * Corridor packs (Blueprint Section 14.1: UK-style + Delhi-region synthetic packs).
 */
export const CorridorIdSchema = z.enum(['uk-thames', 'delhi-ncr']);
export type CorridorId = z.infer<typeof CorridorIdSchema>;

/**
 * Canonical train event kind (Blueprint Section 9.2).
 */
export const EventKindSchema = z.enum([
  'actual',
  'estimate',
  'schedule',
  'cancel',
  'platform',
  'terminate_early',
  'divert',
  'hold',
]);
export type EventKind = z.infer<typeof EventKindSchema>;

/**
 * Canonical TrainStateEvent (Blueprint Section 9.2).
 */
export const TrainStateEventSchema = z.object({
  source: z.string().min(1),
  eventId: z.string().min(1),
  serviceId: z.string().min(1),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  stopSeq: z.number().int().nonnegative(),
  stopCode: z.string().min(1),
  kind: EventKindSchema,
  time: z.string().datetime(),
  delaySec: z.number(),
  platform: z.string().optional(),
  status: z.enum(['on_time', 'delayed', 'cancelled', 'terminated', 'diverted', 'held']).default('on_time'),
  sourceTs: z.string().datetime(),
  ingestedAt: z.string().datetime().optional(),
  version: z.number().int().positive(),
  /** Optional reliability weight [0, 1] for multi-source reconciliation */
  sourceQuality: z.number().min(0).max(1).default(0.9),
  /** Optional hold duration (sec) when kind === 'hold' */
  holdDurationSec: z.number().nonnegative().optional(),
  /** Optional hold probability override */
  holdProbability: z.number().min(0).max(1).optional(),
  /** Optional disruption correlation factor (e.g. fog) [0, 1] */
  weatherCorrelation: z.number().min(0).max(1).optional(),
  /** Optional alternate terminal station when terminated early */
  terminatedAtStop: z.string().optional(),
});
export type TrainStateEvent = z.infer<typeof TrainStateEventSchema>;

/**
 * EventBridge domain events (Blueprint Section 7.7).
 */
export const TrainUpdatedEventSchema = z.object({
  eventId: z.string(),
  source: z.string(),
  sourceTs: z.string().datetime(),
  ingestedAt: z.string().datetime(),
  serviceId: z.string(),
  serviceDate: z.string(),
  stop: z.string(),
  delayEstimateSec: z.number(),
  estimateKind: EventKindSchema,
  platform: z.string().optional(),
  status: z.enum(['on_time', 'delayed', 'cancelled', 'terminated', 'diverted', 'held']),
  version: z.number().int().positive(),
  weatherCorrelation: z.number().min(0).max(1).optional(),
  holdProbability: z.number().min(0).max(1).optional(),
  holdDurationSec: z.number().nonnegative().optional(),
  terminatedAtStop: z.string().optional(),
});
export type TrainUpdatedEvent = z.infer<typeof TrainUpdatedEventSchema>;

export const CredibleIntervalSchema = z.object({
  lower: z.number().min(0).max(1),
  upper: z.number().min(0).max(1),
  level: z.number().min(0.5).max(0.99).default(0.9),
});
export type CredibleInterval = z.infer<typeof CredibleIntervalSchema>;

export const FactorContributionSchema = z.object({
  id: z.string(),
  label: z.string(),
  impactSec: z.number(),
  direction: z.enum(['positive', 'negative', 'neutral']),
  detail: z.string(),
});
export type FactorContribution = z.infer<typeof FactorContributionSchema>;

export const TransferBreakdownSchema = z.object({
  fromPlatform: z.string(),
  toPlatform: z.string(),
  medianSec: z.number(),
  p90Sec: z.number(),
  distanceM: z.number(),
  walkSec: z.number(),
  stairsPenaltySec: z.number(),
  liftWaitSec: z.number(),
  findPlatformSec: z.number(),
  crowdMultiplier: z.number(),
  platformChangePenaltySec: z.number(),
  stepFreeRouteUsed: z.boolean(),
  liftOutageActive: z.boolean(),
  routeNotes: z.string(),
});
export type TransferBreakdown = z.infer<typeof TransferBreakdownSchema>;

export const RecoveryOptionSchema = z.object({
  optionId: z.string(),
  type: z.enum(['stay', 'switch_earlier', 'take_next', 'reroute_interchange', 'wait_for_hold', 'no_viable_service']),
  serviceId: z.string(),
  serviceName: z.string(),
  interchange: z.string(),
  platform: z.string().optional(),
  departTime: z.string().datetime().optional(),
  arriveDestTime: z.string().datetime().optional(),
  expectedExtraDelayMin: z.number(),
  pSurvive: z.number().min(0).max(1),
  confidence: ConfidenceLevelSchema,
  changes: z.number().int().nonnegative(),
  costDelta: z.number().default(0),
  headwayMin: z.number().nonnegative().optional(),
  sharedFateWarning: z.boolean().default(false),
  label: z.string(),
  reason: z.string(),
});
export type RecoveryOption = z.infer<typeof RecoveryOptionSchema>;

export const SourceReconciliationSchema = z.object({
  sourcesCount: z.number().int().nonnegative(),
  mergedDelaySec: z.number(),
  mergedVarianceSec2: z.number(),
  contradictionDetected: z.boolean(),
  zScore: z.number().nonnegative(),
  readings: z.array(
    z.object({
      source: z.string(),
      delaySec: z.number(),
      ageSec: z.number(),
      varianceSec2: z.number(),
      weight: z.number(),
    })
  ),
});
export type SourceReconciliation = z.infer<typeof SourceReconciliationSchema>;

export const RiskEvaluationSchema = z.object({
  journeyId: z.string(),
  evaluatedAt: z.string().datetime(),
  pSurvive: z.number().min(0).max(1),
  pSurviveGaussian: z.number().min(0).max(1),
  ci: CredibleIntervalSchema,
  confidence: ConfidenceLevelSchema,
  verdict: JourneyStatusSchema,
  dataAgeSec: z.number().nonnegative(),
  leg1AgeSec: z.number().nonnegative(),
  leg2AgeSec: z.number().nonnegative(),
  isStale: z.boolean(),
  feedOutage: z.boolean(),
  slackSec: z.number(),
  expectedMarginSec: z.number(),
  marginStdSec: z.number(),
  tauPnrSec: z.number(),
  holdBoostProb: z.number().min(0).max(1),
  holdAppliedProbability: z.number().min(0).max(1),
  weatherCorrelation: z.number().min(0).max(1),
  effectiveSigma1Sec: z.number().nonnegative(),
  effectiveSigma2Sec: z.number().nonnegative(),
  transfer: TransferBreakdownSchema,
  reconciliation: SourceReconciliationSchema.optional(),
  factors: z.array(FactorContributionSchema),
  explanation: z.string(),
  headline: z.string(),
  /** Histogram bins of M = D2' - A1 - T - b (seconds) for visualization */
  marginHistogram: z.array(
    z.object({
      binStartSec: z.number(),
      binEndSec: z.number(),
      count: z.number().int().nonnegative(),
      survived: z.boolean(),
    })
  ),
  monteCarloSamples: z.number().int().positive(),
  seed: z.string(),
});
export type RiskEvaluation = z.infer<typeof RiskEvaluationSchema>;

export const RiskChangedEventSchema = z.object({
  journeyId: z.string(),
  pSurvive: z.number().min(0).max(1),
  ci: CredibleIntervalSchema,
  confidence: ConfidenceLevelSchema,
  verdict: JourneyStatusSchema,
  dataAgeSec: z.number().nonnegative(),
  reasons: z.array(z.string()),
  evaluatedAt: z.string().datetime(),
  tauPnrSec: z.number(),
});
export type RiskChangedEvent = z.infer<typeof RiskChangedEventSchema>;

export const AlertActionSchema = z.enum(['ALERT', 'ESCALATE', 'NOTICE_STALE', 'SUPPRESS']);
export type AlertAction = z.infer<typeof AlertActionSchema>;

export const AlertUrgencySchema = z.enum(['critical', 'high', 'medium', 'low', 'none']);
export type AlertUrgency = z.infer<typeof AlertUrgencySchema>;

export const AlertDecisionSchema = z.object({
  journeyId: z.string(),
  action: AlertActionSchema,
  urgency: AlertUrgencySchema,
  stateHash: z.string(),
  expectedGain: z.number(),
  interruptCost: z.number(),
  pMiss: z.number().min(0).max(1),
  thetaHi: z.number().min(0).max(1),
  thetaLo: z.number().min(0).max(1),
  finalCallTriggered: z.boolean(),
  materialChange: z.boolean(),
  cooldownOk: z.boolean(),
  quietHoursActive: z.boolean(),
  hysteresisState: z.enum(['safe', 'alerted']),
  reasons: z.array(z.string()),
  alternatives: z.array(RecoveryOptionSchema),
  explanation: z.string(),
  decidedAt: z.string().datetime(),
});
export type AlertDecision = z.infer<typeof AlertDecisionSchema>;

export const AlertDecidedEventSchema = z.object({
  journeyId: z.string(),
  action: AlertActionSchema,
  urgency: AlertUrgencySchema,
  stateHash: z.string(),
  alternatives: z.array(RecoveryOptionSchema),
  explanation: z.string(),
});
export type AlertDecidedEvent = z.infer<typeof AlertDecidedEventSchema>;

/**
 * Journey domain model & API contracts (Blueprint Section 7.6).
 */
export const JourneyLegSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  depart: z.string().datetime(),
  arrive: z.string().datetime(),
  serviceRef: z.string().min(1),
  serviceName: z.string().optional(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  platform: z.string().optional(),
  headwayMin: z.number().positive().default(30),
  isLastService: z.boolean().default(false),
  operator: z.string().optional(),
});
export type JourneyLeg = z.infer<typeof JourneyLegSchema>;

export const PassengerProfileSchema = z.object({
  stepFree: z.boolean().default(false),
  luggage: z.enum(['none', 'light', 'heavy']).default('light'),
  pace: z.enum(['fast', 'normal', 'slow', 'assisted']).default('normal'),
  unfamiliarStation: z.boolean().default(false),
  withChildren: z.boolean().default(false),
  /** Optional personalized multiplier override */
  paceMultiplier: z.number().min(0.6).max(3.0).optional(),
});
export type PassengerProfile = z.infer<typeof PassengerProfileSchema>;

export const NotifyPreferencesSchema = z.object({
  channels: z.array(z.enum(['push', 'email', 'sms', 'in_app'])).default(['in_app', 'email']),
  quietHours: z
    .object({
      enabled: z.boolean().default(false),
      startHour: z.number().int().min(0).max(23).default(23),
      endHour: z.number().int().min(0).max(23).default(6),
    })
    .default({ enabled: false, startHour: 23, endHour: 6 }),
});
export type NotifyPreferences = z.infer<typeof NotifyPreferencesSchema>;

export const CreateJourneyRequestSchema = z.object({
  label: z.string().min(1).max(120).optional(),
  corridor: CorridorIdSchema.default('uk-thames'),
  legs: z.tuple([JourneyLegSchema, JourneyLegSchema]),
  interchange: z.string().min(1),
  profile: PassengerProfileSchema.default({}),
  notify: NotifyPreferencesSchema.default({}),
});
export type CreateJourneyRequest = z.infer<typeof CreateJourneyRequestSchema>;

export const UpdateJourneyRequestSchema = z.object({
  profile: PassengerProfileSchema.partial().optional(),
  notify: NotifyPreferencesSchema.partial().optional(),
  interchange: z.string().optional(),
  status: JourneyStatusSchema.optional(),
  boardedDifferentTrain: z.boolean().optional(),
  liftOutageOverride: z.boolean().optional(),
  platformOverride: z
    .object({
      leg: z.union([z.literal(1), z.literal(2)]),
      platform: z.string(),
      lateAnnouncement: z.boolean().optional(),
    })
    .optional(),
  selectedAlternativeId: z.string().optional(),
});
export type UpdateJourneyRequest = z.infer<typeof UpdateJourneyRequestSchema>;

export const JourneyRecordSchema = z.object({
  journeyId: z.string(),
  userId: z.string(),
  label: z.string(),
  corridor: CorridorIdSchema,
  legs: z.tuple([JourneyLegSchema, JourneyLegSchema]),
  interchange: z.string(),
  profile: PassengerProfileSchema,
  notify: NotifyPreferencesSchema,
  status: JourneyStatusSchema,
  boardedDifferentTrain: z.boolean().default(false),
  liftOutageOverride: z.boolean().default(false),
  selectedAlternativeId: z.string().optional(),
  pSurvive: z.number().min(0).max(1),
  ci: CredibleIntervalSchema,
  confidence: ConfidenceLevelSchema,
  tauPnrSec: z.number(),
  dataAgeSec: z.number().nonnegative(),
  lastEvaluation: RiskEvaluationSchema.optional(),
  alternatives: z.array(RecoveryOptionSchema).default([]),
  history: z
    .array(
      z.object({
        ts: z.string().datetime(),
        pSurvive: z.number().min(0).max(1),
        ciLower: z.number().min(0).max(1),
        ciUpper: z.number().min(0).max(1),
        verdict: JourneyStatusSchema,
        confidence: ConfidenceLevelSchema,
        leg1DelaySec: z.number(),
        leg2DelaySec: z.number(),
        dataAgeSec: z.number(),
      })
    )
    .default([]),
  hysteresisState: z.enum(['safe', 'alerted']).default('safe'),
  lastAlertAt: z.string().datetime().optional(),
  lastAlertPSurvive: z.number().optional(),
  lastAlertVerdict: JourneyStatusSchema.optional(),
  lastAlertStateHash: z.string().optional(),
  recentAlertsCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  ttl: z.number().int().optional(),
});
export type JourneyRecord = z.infer<typeof JourneyRecordSchema>;

export const AuditEntrySchema = z.object({
  auditId: z.string(),
  journeyId: z.string(),
  ts: z.string().datetime(),
  type: z.enum(['evaluation', 'alert_sent', 'alert_suppressed', 'alert_deduped', 'reconciliation', 'state_change', 'fault', 'user_action']),
  verdict: JourneyStatusSchema.optional(),
  pSurvive: z.number().min(0).max(1).optional(),
  confidence: ConfidenceLevelSchema.optional(),
  action: AlertActionSchema.optional(),
  stateHash: z.string().optional(),
  channel: z.string().optional(),
  deliveryStatus: z.enum(['SENT', 'SUPPRESSED', 'DEDUPED', 'FAILED', 'SKIPPED']).optional(),
  headline: z.string(),
  explanation: z.string(),
  inputs: z.record(z.unknown()).default({}),
  outputs: z.record(z.unknown()).default({}),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

/**
 * Station topology & transfer graph (Blueprint Section 7.5 & 8.4).
 */
export interface PlatformNode {
  id: string;
  label: string;
  level: number; // 0 = ground, 1 = bridge/concourse, -1 = underground
  x: number;
  z: number;
  length: number;
  corridor: CorridorId;
  hasLift: boolean;
  hasEscalator: boolean;
}

export interface PlatformEdge {
  from: string;
  to: string;
  distanceM: number;
  stairs: number; // count of flights
  requiresLift: boolean;
  baseFindSec: number;
  crowdingFactor: number; // 1.0 = normal
}

export interface StationConfig {
  code: string;
  name: string;
  corridor: CorridorId;
  lat: number;
  lon: number;
  defaultCrowdFactor: number;
  defaultHoldProbability: number;
  defaultHoldMaxSec: number;
  liftOutOfOrder: boolean;
  platforms: PlatformNode[];
  edges: PlatformEdge[];
  minPublishedTransferSec: number;
}

/**
 * RFC 7807 Problem Details (Blueprint Section 7.6).
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ field: string; message: string }>;
}

export function createProblemDetails(
  status: number,
  title: string,
  detail: string,
  type = 'https://fog-mode.dev/problems/generic',
  errors?: Array<{ field: string; message: string }>
): ProblemDetails {
  return { type, title, status, detail, ...(errors ? { errors } : {}) };
}

/**
 * DynamoDB Single-Table Key Builders (Blueprint Section 7.5).
 */
export const DdbKeys = {
  journey: (userId: string, journeyId: string) => ({
    PK: `USER#${userId}`,
    SK: `JOURNEY#${journeyId}`,
  }),
  userJourneysPrefix: (userId: string) => ({
    PK: `USER#${userId}`,
    SKPrefix: 'JOURNEY#',
  }),
  watchIndex: (serviceId: string, serviceDate: string, journeyId: string) => ({
    PK: `TRAIN#${serviceId}#${serviceDate}`,
    SK: `JOURNEY#${journeyId}`,
  }),
  watchIndexPrefix: (serviceId: string, serviceDate: string) => ({
    PK: `TRAIN#${serviceId}#${serviceDate}`,
    SKPrefix: 'JOURNEY#',
  }),
  trainState: (serviceId: string, serviceDate: string) => ({
    PK: `STATE#${serviceId}#${serviceDate}`,
    SK: 'LATEST',
  }),
  trainEvent: (serviceId: string, serviceDate: string, sourceTs: string, eventId: string) => ({
    PK: `EVT#${serviceId}#${serviceDate}`,
    SK: `${sourceTs}#${eventId}`,
  }),
  alertLedger: (journeyId: string, ts: string, stateHash: string) => ({
    PK: `JOURNEY#${journeyId}`,
    SK: `ALERT#${ts}#${stateHash}`,
  }),
  audit: (journeyId: string, ts: string, suffix?: string) => ({
    PK: `JOURNEY#${journeyId}`,
    SK: suffix ? `AUDIT#${ts}#${suffix}` : `AUDIT#${ts}`,
  }),
  stationConfig: (code: string) => ({
    PK: `STATION#${code}`,
    SK: 'PLATFORMS',
  }),
  /** GSI1 bucket for staleness sweep: 1-minute ISO bucket */
  gsi1StaleBucket: (isoTs: string) => ({
    GSI1PK: 'STATE#ALL',
    GSI1SK: isoTs.slice(0, 16),
  }),
  gsi2UserStatus: (userId: string, status: JourneyStatus, journeyId: string) => ({
    GSI2PK: `USER#${userId}`,
    GSI2SK: `STATUS#${status}#${journeyId}`,
  }),
  incident: (tenantId: string, incidentId: string) => ({
    PK: `TENANT#${tenantId}`,
    SK: `INCIDENT#${incidentId}`,
  }),
  demoRequest: (id: string) => ({
    PK: 'DEMO#ALL',
    SK: `REQ#${id}`,
  }),
  lead: (leadId: string) => ({
    PK: 'CRM#ALL',
    SK: `LEAD#${leadId}`,
  }),
  operatorAudit: (tenantId: string, ts: string, auditId: string) => ({
    PK: `OPAUDIT#${tenantId}`,
    SK: `${ts}#${auditId}`,
  }),
} as const;

/**
 * Scenario DSL types (Blueprint Section 9.7).
 */
export const ScenarioEventStepSchema = z.object({
  offsetSec: z.number().nonnegative(),
  event: TrainStateEventSchema.partial({ ingestedAt: true, sourceQuality: true }).required({
    source: true,
    eventId: true,
    serviceId: true,
    serviceDate: true,
    stopSeq: true,
    stopCode: true,
    kind: true,
    time: true,
    delaySec: true,
    sourceTs: true,
    version: true,
  }),
  /** Optional fault/condition triggered at this offset */
  triggerLiftOutage: z.boolean().optional(),
  triggerFeedOutage: z.boolean().optional(),
  restoreFeed: z.boolean().optional(),
  boardedDifferentTrain: z.boolean().optional(),
});
export type ScenarioEventStep = z.infer<typeof ScenarioEventStepSchema>;

export const ScenarioDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortCode: z.string(),
  description: z.string(),
  category: z.enum(['core', 'staleness', 'transfer', 'disruption', 'resilience', 'fog']),
  corridor: CorridorIdSchema.default('uk-thames'),
  seed: z.string(),
  baseTime: z.string().datetime(),
  expectedBehaviour: z.string(),
  expectedFinalVerdict: JourneyStatusSchema,
  expectedAlertCount: z.number().int().nonnegative().optional(),
  journey: CreateJourneyRequestSchema,
  events: z.array(ScenarioEventStepSchema),
  groundTruth: z
    .object({
      leg1ActualDelaySec: z.number(),
      leg2ActualDelaySec: z.number(),
      actualTransferSec: z.number(),
      leg2Cancelled: z.boolean().default(false),
      leg2HeldSec: z.number().default(0),
      connectionMade: z.boolean(),
    })
    .optional(),
});
export type ScenarioDefinition = z.infer<typeof ScenarioDefinitionSchema>;

/**
 * Benchmark metrics contracts (Blueprint Section 8.10 & 11).
 */
export interface PolicyBenchmarkMetrics {
  policyName: string;
  runs: number;
  brierScore: number;
  logLoss: number;
  ece: number;
  auc: number;
  prAuc: number;
  precision: number;
  recall: number;
  missedAlertRate: number;
  falseAlertRate: number;
  alertsPerJourneyMean: number;
  alertsPerJourneyP95: number;
  leadTimeMeanMin: number;
  flapCountMean: number;
  recoveryOptimalShare: number;
  reliabilityBins: Array<{
    binCenter: number;
    predictedMean: number;
    observedFreq: number;
    count: number;
  }>;
}

export interface BenchmarkReport {
  generatedAt: string;
  datasetVersion: string;
  datasetSource: string;
  modelVersion: string;
  realWorldValidated: boolean;
  seed: string;
  numRuns: number;
  fogFraction: number;
  disclaimer: string;
  policies: PolicyBenchmarkMetrics[];
  sensitivity: Array<{
    param: string;
    value: string;
    missedAlertRate: number;
    falseAlertRate: number;
    alertsPerJourney: number;
    brierScore: number;
  }>;
}

/**
 * Telemetry snapshot contract (Blueprint Section 9.4).
 */
export interface TelemetrySnapshot {
  mode: DataMode;
  feedHealthy: boolean;
  heartbeatGapSec: number;
  dataAgeP50Sec: number;
  dataAgeP95Sec: number;
  eventsPerMin: number;
  dlqDepth: number;
  staleJourneysCount: number;
  totalEvaluations: number;
  totalAlertsSent: number;
  totalAlertsSuppressed: number;
  totalAlertsDeduped: number;
  contradictionsDetected: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  activeJourneys: number;
  updatedAt: string;
}
