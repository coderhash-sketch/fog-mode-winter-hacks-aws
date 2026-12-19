import type { ScenarioDefinition } from '@fog-mode/api-types';

const BASE = '2026-12-19T18:00:00.000Z';
const at = (min: number) => new Date(Date.parse(BASE) + min * 60_000).toISOString();

function makeBaseUkJourney(overrides?: {
  slackMin?: number;
  label?: string;
  stepFree?: boolean;
  luggage?: 'none' | 'light' | 'heavy';
  pace?: 'fast' | 'normal' | 'slow' | 'assisted';
  headwayMin?: number;
  isLastService?: boolean;
  leg2Platform?: string;
  leg1Service?: string;
  leg2Service?: string;
}) {
  const slack = overrides?.slackMin ?? 12;
  return {
    label: overrides?.label ?? 'Paddington → Reading → Oxford',
    corridor: 'uk-thames' as const,
    interchange: 'RDG',
    legs: [
      {
        from: 'PAD',
        to: 'RDG',
        depart: at(0),
        arrive: at(30),
        serviceRef: overrides?.leg1Service ?? 'GW101',
        serviceName: 'GWR Intercity 18:00',
        serviceDate: '2026-12-19',
        platform: 'P7',
        headwayMin: 15,
        isLastService: false,
        operator: 'GWR',
      },
      {
        from: 'RDG',
        to: 'OXF',
        depart: at(30 + slack),
        arrive: at(30 + slack + 26),
        serviceRef: overrides?.leg2Service ?? 'GW201',
        serviceName: 'GWR Regional',
        serviceDate: '2026-12-19',
        platform: overrides?.leg2Platform ?? 'P12',
        headwayMin: overrides?.headwayMin ?? 60,
        isLastService: overrides?.isLastService ?? false,
        operator: 'GWR',
      },
    ] as [any, any],
    profile: {
      stepFree: overrides?.stepFree ?? false,
      luggage: overrides?.luggage ?? 'light',
      pace: overrides?.pace ?? 'normal',
      unfamiliarStation: false,
      withChildren: false,
    },
    notify: {
      channels: ['in_app' as const, 'email' as const],
      quietHours: { enabled: false, startHour: 23, endHour: 6 },
    },
  };
}

/**
 * All 14 named blueprint scenarios (S1–S14) plus FOG-DAY and DELHI-FOG.
 * Strictly grounded in Blueprint Section 1.8 & 9.7.
 */
export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 's1',
    shortCode: 'S1',
    name: 'Nominal On-Time Connection',
    description: 'Leg 1 runs on time with a generous 12-minute scheduled transfer at Reading.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s1-v1',
    baseTime: BASE,
    expectedBehaviour: 'Silent. Journey status stays "Safe". Zero push notifications.',
    expectedFinalVerdict: 'Safe',
    expectedAlertCount: 0,
    journey: makeBaseUkJourney({ slackMin: 12, label: 'S1 · Meera: On-Time Commute' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's1-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's1-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(42), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(2), version: 1 },
      },
      {
        offsetSec: 590,
        event: { source: 'simulator', eventId: 's1-2b', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(42), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(9.8), version: 2 },
      },
      {
        offsetSec: 600,
        event: { source: 'simulator', eventId: 's1-3', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 20, platform: 'P7', status: 'on_time', sourceTs: at(10), version: 2 },
      },
    ],
    groundTruth: { leg1ActualDelaySec: 15, leg2ActualDelaySec: 0, actualTransferSec: 280, leg2Cancelled: false, leg2HeldSec: 0, connectionMade: true },
  },
  {
    id: 's2',
    shortCode: 'S2',
    name: 'Minor Delay — Stay Silent',
    description: 'Leg 1 is +4 min late, transfer needs ~5–6 min (P7→P12), slack is 11 min. Tight but still makeable.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s2-v1',
    baseTime: BASE,
    expectedBehaviour: 'Low-priority "Tight" status; NO push alert sent (prevents alert fatigue).',
    expectedFinalVerdict: 'Tight',
    expectedAlertCount: 0,
    journey: makeBaseUkJourney({ slackMin: 11, headwayMin: 30, leg2Platform: 'P12', label: 'S2 · Minor Delay (Silent)' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's2-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(34), delaySec: 240, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's2-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(41), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(2), version: 1 },
      },
    ],
    groundTruth: { leg1ActualDelaySec: 230, leg2ActualDelaySec: 20, actualTransferSec: 140, leg2Cancelled: false, leg2HeldSec: 0, connectionMade: true },
  },
  {
    id: 's3',
    shortCode: 'S3',
    name: 'Connection At Risk — Single Alert',
    description: 'Leg 1 slips to +9 min late on an 8-min slack before an hourly Leg 2 service.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s3-v1',
    baseTime: BASE,
    expectedBehaviour: 'Exactly ONE push alert: "At risk" with P(survive), CI, next service, and plain-language reason.',
    expectedFinalVerdict: 'AtRisk',
    expectedAlertCount: 1,
    journey: makeBaseUkJourney({ slackMin: 8, headwayMin: 60, isLastService: false, label: 'S3 · Rohan: Hourly Leg 2 At Risk' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's3-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's3-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(38), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(2), version: 1 },
      },
      {
        offsetSec: 360,
        event: { source: 'simulator', eventId: 's3-3', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(39), delaySec: 540, platform: 'P7', status: 'delayed', sourceTs: at(6), version: 2 },
      },
      {
        offsetSec: 420,
        event: { source: 'simulator', eventId: 's3-4', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(39), delaySec: 550, platform: 'P7', status: 'delayed', sourceTs: at(7), version: 3 },
      },
    ],
    groundTruth: { leg1ActualDelaySec: 560, leg2ActualDelaySec: 0, actualTransferSec: 340, leg2Cancelled: false, leg2HeldSec: 0, connectionMade: false },
  },
  {
    id: 's4',
    shortCode: 'S4',
    name: 'Stale Feed — Uncertainty Widens',
    description: 'Leg 1 delay estimate stops updating for 12 minutes while approaching Reading.',
    category: 'staleness',
    corridor: 'uk-thames',
    seed: 'seed-s4-v1',
    baseTime: BASE,
    expectedBehaviour: 'Confidence drops to Low; distribution & credible interval widen; UI displays "stale".',
    expectedFinalVerdict: 'Tight',
    journey: makeBaseUkJourney({ slackMin: 10, label: 'S4 · Patchy Updates (12 min stale)' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's4-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(32), delaySec: 120, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's4-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(40), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(13), version: 1 },
      },
      {
        // Current clock advances to +13 min while leg 1 sourceTs stays at +1 min (12 min stale!)
        offsetSec: 780,
        event: { source: 'simulator', eventId: 's4-3', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(40), delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: at(13), version: 2 },
      },
    ],
  },
  {
    id: 's5',
    shortCode: 'S5',
    name: 'Late Far-Platform Reassignment',
    description: 'Leg 2 is abruptly reassigned to far Platform 15 just minutes before arrival.',
    category: 'transfer',
    corridor: 'uk-thames',
    seed: 'seed-s5-v1',
    baseTime: BASE,
    expectedBehaviour: 'Transfer model re-routes P7 → P15 with late penalty; flips Tight → At Risk.',
    expectedFinalVerdict: 'AtRisk',
    journey: makeBaseUkJourney({ slackMin: 11, leg2Platform: 'P8', label: 'S5 · Late Platform Change to P15' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's5-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(33), delaySec: 180, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's5-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(41), delaySec: 0, platform: 'P8', status: 'on_time', sourceTs: at(2), version: 1 },
      },
      {
        offsetSec: 900,
        event: { source: 'simulator', eventId: 's5-3', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'platform', time: at(41), delaySec: 0, platform: 'P15', status: 'on_time', sourceTs: at(15), version: 2 },
      },
    ],
  },
  {
    id: 's6',
    shortCode: 'S6',
    name: 'Operator Hold Protection',
    description: 'Leg 1 runs +8 min late, but operator applies a 3-min connection hold on Leg 2.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s6-v1',
    baseTime: BASE,
    expectedBehaviour: 'Hold probability raises P(survive); UI shows hold contribution explicitly without promising it.',
    expectedFinalVerdict: 'Tight',
    journey: makeBaseUkJourney({ slackMin: 9, label: 'S6 · Held Connection Prior' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's6-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(37), delaySec: 420, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 180,
        event: { source: 'simulator', eventId: 's6-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'hold', time: at(39), delaySec: 60, platform: 'P12', status: 'held', sourceTs: at(3), version: 1, holdProbability: 0.78, holdDurationSec: 240 },
      },
    ],
  },
  {
    id: 's7',
    shortCode: 'S7',
    name: 'Leg 2 Cancelled',
    description: 'The booked connecting train GW201 is suddenly cancelled.',
    category: 'disruption',
    corridor: 'uk-thames',
    seed: 'seed-s7-v1',
    baseTime: BASE,
    expectedBehaviour: 'Immediate critical "WillMiss" alert with ranked next viable alternative.',
    expectedFinalVerdict: 'WillMiss',
    expectedAlertCount: 1,
    journey: makeBaseUkJourney({ slackMin: 12, label: 'S7 · Onward Train Cancelled' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's7-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 240,
        event: { source: 'simulator', eventId: 's7-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'cancel', time: at(42), delaySec: 0, platform: 'P12', status: 'cancelled', sourceTs: at(4), version: 1 },
      },
    ],
    groundTruth: { leg1ActualDelaySec: 0, leg2ActualDelaySec: 0, actualTransferSec: 300, leg2Cancelled: true, leg2HeldSec: 0, connectionMade: false },
  },
  {
    id: 's8',
    shortCode: 'S8',
    name: 'Leg 1 Terminates Early',
    description: 'Leg 1 is terminated short at Slough due to signalling fault ahead.',
    category: 'disruption',
    corridor: 'uk-thames',
    seed: 'seed-s8-v1',
    baseTime: BASE,
    expectedBehaviour: 'Re-plan from actual alighting station (Slough) and send critical alert.',
    expectedFinalVerdict: 'WillMiss',
    expectedAlertCount: 1,
    journey: makeBaseUkJourney({ slackMin: 12, label: 'S8 · Early Termination at Slough' }),
    events: [
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's8-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'SLO', kind: 'terminate_early', time: at(18), delaySec: 300, platform: 'P3', status: 'terminated', sourceTs: at(2), version: 1, terminatedAtStop: 'SLO' },
      },
    ],
  },
  {
    id: 's9',
    shortCode: 'S9',
    name: 'Regional Fog — Shared-Fate Delays',
    description: 'Dense winter fog slows all trains across Thames Valley simultaneously (ρ=0.78).',
    category: 'fog',
    corridor: 'uk-thames',
    seed: 'seed-s9-v1',
    baseTime: BASE,
    expectedBehaviour: 'Correlated uncertainty & shared-fate warnings on backup trains; never calls delayed backup "safe".',
    expectedFinalVerdict: 'AtRisk',
    journey: makeBaseUkJourney({ slackMin: 10, headwayMin: 60, isLastService: true, label: 'S9 · Fog Shared-Fate Last Train' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's9-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(38), delaySec: 480, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1, weatherCorrelation: 0.78 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's9-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(43), delaySec: 180, platform: 'P12', status: 'delayed', sourceTs: at(2), version: 1, weatherCorrelation: 0.78 },
      },
    ],
  },
  {
    id: 's10',
    shortCode: 'S10',
    name: 'Complete Feed Outage',
    description: 'Live railway feed stops responding completely during the journey.',
    category: 'resilience',
    corridor: 'uk-thames',
    seed: 'seed-s10-v1',
    baseTime: BASE,
    expectedBehaviour: 'Graceful degradation to SCHEDULE-ONLY / Unknown; banner shown; never false Safe.',
    expectedFinalVerdict: 'Unknown',
    journey: makeBaseUkJourney({ slackMin: 14, label: 'S10 · Kill Feed Graceful Degradation' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's10-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 240,
        triggerFeedOutage: true,
        event: { source: 'simulator', eventId: 's10-outage', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'schedule', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(1), version: 2 },
      },
    ],
  },
  {
    id: 's11',
    shortCode: 'S11',
    name: 'Step-Free Passenger — Lift Out of Order',
    description: 'Asha requires step-free access at Reading, and the primary concourse lift fails.',
    category: 'transfer',
    corridor: 'uk-thames',
    seed: 'seed-s11-v1',
    baseTime: BASE,
    expectedBehaviour: 'Transfer model reroutes to extended step-free ramp; transfer time jumps; verdict degrades.',
    expectedFinalVerdict: 'AtRisk',
    journey: makeBaseUkJourney({ slackMin: 12, stepFree: true, pace: 'assisted', luggage: 'heavy', leg2Platform: 'P15', label: 'S11 · Asha: Step-Free Lift Outage' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's11-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(32), delaySec: 120, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 180,
        triggerLiftOutage: true,
        event: { source: 'simulator', eventId: 's11-2', serviceId: 'GW201', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: at(42), delaySec: 0, platform: 'P15', status: 'on_time', sourceTs: at(3), version: 1 },
      },
    ],
  },
  {
    id: 's12',
    shortCode: 'S12',
    name: 'Cross-Midnight Service Day',
    description: 'Late-night journey crossing 00:00 UTC preserves consistent serviceDate identity.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s12-v1',
    baseTime: '2026-12-19T23:45:00.000Z',
    expectedBehaviour: 'Correct serviceDate identity across midnight boundary; no watch-index mismatch.',
    expectedFinalVerdict: 'Safe',
    journey: {
      label: 'S12 · Cross-Midnight Service Day',
      corridor: 'uk-thames',
      interchange: 'RDG',
      legs: [
        { from: 'PAD', to: 'RDG', depart: '2026-12-19T23:40:00.000Z', arrive: '2026-12-20T00:08:00.000Z', serviceRef: 'GW999', serviceDate: '2026-12-19', platform: 'P7', headwayMin: 60, isLastService: true },
        { from: 'RDG', to: 'OXF', depart: '2026-12-20T00:22:00.000Z', arrive: '2026-12-20T00:48:00.000Z', serviceRef: 'GW211', serviceDate: '2026-12-20', platform: 'P12', headwayMin: 60, isLastService: true },
      ],
      profile: { stepFree: false, luggage: 'light', pace: 'normal', unfamiliarStation: false, withChildren: false },
      notify: { channels: ['in_app'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    },
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's12-1', serviceId: 'GW999', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: '2026-12-20T00:09:00.000Z', delaySec: 60, platform: 'P7', status: 'on_time', sourceTs: '2026-12-19T23:46:00.000Z', version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's12-2', serviceId: 'GW211', serviceDate: '2026-12-20', stopSeq: 1, stopCode: 'RDG', kind: 'estimate', time: '2026-12-20T00:22:00.000Z', delaySec: 0, platform: 'P12', status: 'on_time', sourceTs: '2026-12-19T23:47:00.000Z', version: 1 },
      },
    ],
  },
  {
    id: 's13',
    shortCode: 'S13',
    name: 'Duplicate & Out-of-Order Events',
    description: 'Stale v1 and duplicate v3 messages arrive after v3 has already been ingested.',
    category: 'resilience',
    corridor: 'uk-thames',
    seed: 'seed-s13-v1',
    baseTime: BASE,
    expectedBehaviour: 'Conditional write ignores lower versions; alert ledger stateHash guarantees ZERO duplicate alerts.',
    expectedFinalVerdict: 'AtRisk',
    expectedAlertCount: 1,
    journey: makeBaseUkJourney({ slackMin: 8, headwayMin: 60, label: 'S13 · Idempotency & Ordering Test' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's13-v3', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(39), delaySec: 540, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 3 },
      },
      {
        offsetSec: 90,
        event: { source: 'simulator', eventId: 's13-v1-stale', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(30), delaySec: 0, platform: 'P7', status: 'on_time', sourceTs: at(0.5), version: 1 },
      },
      {
        offsetSec: 120,
        event: { source: 'simulator', eventId: 's13-v3', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(39), delaySec: 540, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 3 },
      },
    ],
  },
  {
    id: 's14',
    shortCode: 'S14',
    name: 'Boarded Different Train',
    description: 'Passenger taps "I\'m on a different train" after an initial delay warning.',
    category: 'core',
    corridor: 'uk-thames',
    seed: 'seed-s14-v1',
    baseTime: BASE,
    expectedBehaviour: 'All further alerts silenced immediately; zero follow-up noise.',
    expectedFinalVerdict: 'AtRisk',
    journey: makeBaseUkJourney({ slackMin: 8, label: 'S14 · Manual Plan Override' }),
    events: [
      {
        offsetSec: 60,
        event: { source: 'simulator', eventId: 's14-1', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(39), delaySec: 540, platform: 'P7', status: 'delayed', sourceTs: at(1), version: 1 },
      },
      {
        offsetSec: 180,
        boardedDifferentTrain: true,
        event: { source: 'simulator', eventId: 's14-2', serviceId: 'GW101', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'RDG', kind: 'estimate', time: at(44), delaySec: 840, platform: 'P7', status: 'delayed', sourceTs: at(3), version: 2 },
      },
    ],
  },
  {
    id: 'delhi-fog',
    shortCode: 'FOG-IN',
    name: 'Delhi NCR Winter Fog Wave',
    description: 'Thick northern India winter fog delays Gurugram → New Delhi → Ghaziabad with contradictory sources.',
    category: 'fog',
    corridor: 'delhi-ncr',
    seed: 'seed-delhi-fog-v1',
    baseTime: BASE,
    expectedBehaviour: 'Multi-source contradiction detected (operator vs crowd feed); shared-fate fog warning active.',
    expectedFinalVerdict: 'AtRisk',
    journey: {
      label: 'FOG-IN · Gurugram → New Delhi → Ghaziabad',
      corridor: 'delhi-ncr',
      interchange: 'NDLS',
      legs: [
        { from: 'GGN', to: 'NDLS', depart: at(0), arrive: at(35), serviceRef: 'NR108', serviceName: 'Rewari Express', serviceDate: '2026-12-19', platform: 'P4', headwayMin: 25, isLastService: false, operator: 'NR' },
        { from: 'NDLS', to: 'GZB', depart: at(49), arrive: at(82), serviceRef: 'NR241', serviceName: 'NCR Rapid 18:49', serviceDate: '2026-12-19', platform: 'P12', headwayMin: 45, isLastService: true, operator: 'NR' },
      ],
      profile: { stepFree: false, luggage: 'heavy', pace: 'normal', unfamiliarStation: true, withChildren: false },
      notify: { channels: ['in_app', 'email'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    },
    events: [
      {
        offsetSec: 60,
        event: { source: 'operator-feed', eventId: 'in-1', serviceId: 'NR108', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'NDLS', kind: 'estimate', time: at(40), delaySec: 300, platform: 'P4', status: 'delayed', sourceTs: at(1), version: 1, sourceQuality: 0.85, weatherCorrelation: 0.82 },
      },
      {
        offsetSec: 120,
        event: { source: 'crowd-report', eventId: 'in-2', serviceId: 'NR108', serviceDate: '2026-12-19', stopSeq: 2, stopCode: 'NDLS', kind: 'estimate', time: at(47), delaySec: 720, platform: 'P4', status: 'delayed', sourceTs: at(2), version: 2, sourceQuality: 0.65, weatherCorrelation: 0.82 },
      },
      {
        offsetSec: 180,
        event: { source: 'operator-feed', eventId: 'in-3', serviceId: 'NR241', serviceDate: '2026-12-19', stopSeq: 1, stopCode: 'NDLS', kind: 'estimate', time: at(52), delaySec: 180, platform: 'P16', status: 'delayed', sourceTs: at(3), version: 1, weatherCorrelation: 0.82 },
      },
    ],
  },
];

export function getScenarioById(id: string): ScenarioDefinition | undefined {
  return SCENARIOS.find((s) => s.id.toLowerCase() === id.toLowerCase() || s.shortCode.toLowerCase() === id.toLowerCase());
}
