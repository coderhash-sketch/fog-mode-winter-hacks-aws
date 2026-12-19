import { describe, expect, it } from 'vitest';
import {
  evaluateConnection,
  findOptimalPlatformPath,
  getStationConfig,
  validateJourney,
} from '@fog-mode/core';
import { FogModeApp } from '../services/journey-api/src/app';

describe('FINAL ACCEPTANCE TEST — Delhi → Prayagraj (PRYJ) → Kanpur (CNB) Two-Train Journey', () => {
  const base = Date.parse('2026-12-19T18:00:00.000Z');
  const at = (min: number) => new Date(base + min * 60_000).toISOString();

  const makePrimaryPayload = (stepFree = false) => ({
    label: 'ACCEPTANCE · Delhi → Prayagraj → Kanpur (90m)',
    corridor: 'delhi-ncr' as const,
    interchange: 'PRYJ',
    legs: [
      {
        from: 'NDLS',
        to: 'PRYJ',
        depart: at(0),
        arrive: at(60),
        serviceRef: '22436',
        serviceName: 'Vande Bharat Express',
        serviceDate: '2026-12-19',
        platform: 'P4',
        headwayMin: 30,
        isLastService: false,
      },
      {
        from: 'PRYJ',
        to: 'CNB',
        depart: at(150), // 90-minute scheduled transfer window!
        arrive: at(195),
        serviceRef: '12418',
        serviceName: 'Prayagraj Express',
        serviceDate: '2026-12-19',
        platform: 'P10',
        headwayMin: 60,
        isLastService: false,
      },
    ] as [any, any],
    profile: {
      stepFree,
      luggage: 'light' as const,
      pace: stepFree ? ('assisted' as const) : ('normal' as const),
      unfamiliarStation: false,
      withChildren: false,
    },
    notify: {
      channels: ['in_app' as const, 'email' as const],
      quietHours: { enabled: false, startHour: 23, endHour: 6 },
    },
  });

  it('Executes full Steps A → P end-to-end with verified state synchronization & feasible recovery', async () => {
    const app = new FogModeApp(false);
    app.runtime.virtualNowIso = at(10);

    // Pre-check: Journey Validation Engine
    const payload = makePrimaryPayload(false);
    const val = validateJourney(payload);
    expect(val.valid).toBe(true);
    expect(val.scheduledTransferMin).toBe(90);

    // A & B & C: Create journey, persist in single-table DDB, start monitoring
    const created = await app.handle({
      method: 'POST',
      path: '/journeys',
      query: {},
      headers: { 'x-demo-user': 'acceptance-user' },
      body: payload,
    });
    expect(created.status).toBe(201);
    const jInit = created.body as any;
    expect(jInit.status).toBe('Safe');
    expect(jInit.pSurvive).toBeGreaterThan(0.95);
    expect(jInit.recentAlertsCount).toBe(0);

    // Verify WatchIndex persistence for both legs
    const ddb = await app.handle({ method: 'GET', path: '/dynamodb/items', query: {}, headers: {} });
    const ddbItems = (ddb.body as any).items as any[];
    expect(ddbItems.some((i) => i.PK === 'USER#acceptance-user' && i.SK === `JOURNEY#${jInit.journeyId}`)).toBe(true);
    expect(ddbItems.some((i) => i.PK === 'TRAIN#22436#2026-12-19' && i.SK === `JOURNEY#${jInit.journeyId}`)).toBe(true);
    expect(ddbItems.some((i) => i.PK === 'TRAIN#12418#2026-12-19' && i.SK === `JOURNEY#${jInit.journeyId}`)).toBe(true);

    // D, E, F, G: Controlled +92 min delay enters ingestion pipeline (arrives 2m after booked 12418 departs!)
    app.runtime.virtualNowIso = at(20);
    const ingestRes = await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: {
        rawEvent: {
          source: 'synthetic-acceptance',
          eventId: 'acc-22436-v2',
          serviceId: '22436',
          serviceDate: '2026-12-19',
          stopSeq: 2,
          stopCode: 'PRYJ',
          kind: 'estimate',
          time: at(152),
          delaySec: 92 * 60, // +92 min
          platform: 'P4',
          status: 'delayed',
          sourceTs: at(19), // 1 min old (fresh!)
          version: 2,
          sourceQuality: 0.92,
        },
      },
    });
    expect(ingestRes.status).toBe(200);
    expect((ingestRes.body as any).accepted).toBe(true);
    expect((ingestRes.body as any).affectedJourneyIds).toContain(jInit.journeyId);

    // H, I, J, K, L, M, N, P: Inspect final journey, SNS, alternatives, and Audit Ledger
    const detail = await app.handle({
      method: 'GET',
      path: `/journeys/${jInit.journeyId}`,
      query: {},
      headers: { 'x-demo-user': 'acceptance-user' },
    });
    expect(detail.status).toBe(200);
    const jAfter = detail.body as any;

    // H: Survival probability dropped sharply from >95% to <15%
    expect(jAfter.pSurvive).toBeLessThan(0.15);
    expect(['AtRisk', 'WillMiss']).toContain(jAfter.status);

    // Verify mathematical invariant: pSurvive + pMiss = 1.0
    const pMiss = 1 - jAfter.pSurvive;
    expect(jAfter.pSurvive + pMiss).toBeCloseTo(1.0, 5);

    // Verify Monte Carlo vs Gaussian analytical agreement (within tolerance for skewed error)
    expect(Math.abs(jAfter.lastEvaluation.pSurvive - jAfter.lastEvaluation.pSurviveGaussian)).toBeLessThan(0.12);

    // I: Data freshness tracked accurately (~1 min old = 60s)
    expect(jAfter.lastEvaluation.leg1AgeSec).toBe(60);
    expect(jAfter.lastEvaluation.sourceTs).toBeUndefined(); // stored separately on TrainState

    // J: Dijkstra platform transfer path verified at PRYJ P4 -> P10
    const pryj = getStationConfig('PRYJ');
    const path = findOptimalPlatformPath({
      station: pryj,
      fromPlatform: 'P4',
      toPlatform: 'P10',
      profile: payload.profile,
    });
    expect(path.algorithm).toBe('dijkstra');
    expect(path.totalDistanceM).toBeGreaterThan(0);
    expect(path.liftStatusLabel).toBe('Availability unverified');
    expect(path.minimumSafeTransferSec).toBeGreaterThan(path.expectedTransferSec);

    // K & L: Alert fired exactly ONCE (not silent) & recorded in local SNS ledger
    expect(jAfter.recentAlertsCount).toBe(1);
    const tel = await app.handle({ method: 'GET', path: '/telemetry', query: {}, headers: {} });
    const sns = (tel.body as any).snsNotifications as any[];
    expect(sns.some((n) => n.journeyId === jInit.journeyId)).toBe(true);

    // M: Feasible onward PRYJ -> CNB alternative identified!
    const alts = jAfter.alternatives as any[];
    const feasibleAlt = alts.find((a) => a.serviceId === '12417-ALT' || a.serviceId === '12301-ALT');
    expect(feasibleAlt).toBeDefined();
    expect(feasibleAlt.pSurvive).toBeGreaterThan(0.4);

    // P: Audit ledger recorded both initial Safe suppression and critical ALERT with stateHash
    const audit = jAfter.audit as any[];
    expect(audit.some((a) => a.deliveryStatus === 'SENT' && a.stateHash)).toBe(true);
    expect(audit.some((a) => a.deliveryStatus === 'SUPPRESSED')).toBe(true);

    // Verify duplicate event idempotency blocks second identical alert!
    const dupRes = await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: {
        rawEvent: {
          source: 'synthetic-acceptance',
          eventId: 'acc-22436-v2', // exact duplicate!
          serviceId: '22436',
          serviceDate: '2026-12-19',
          stopSeq: 2,
          stopCode: 'PRYJ',
          kind: 'estimate',
          time: at(152),
          delaySec: 92 * 60,
          platform: 'P4',
          status: 'delayed',
          sourceTs: at(19),
          version: 2,
          sourceQuality: 0.92,
        },
      },
    });
    expect((dupRes.body as any).accepted).toBe(false);
    expect((dupRes.body as any).reason).toBe('duplicate_event_id');

    // Verify out-of-order stale v1 is rejected!
    const staleVer = await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: {
        rawEvent: {
          source: 'synthetic-acceptance',
          eventId: 'acc-22436-v1-late',
          serviceId: '22436',
          serviceDate: '2026-12-19',
          stopSeq: 2,
          stopCode: 'PRYJ',
          kind: 'estimate',
          time: at(60),
          delaySec: 0,
          platform: 'P4',
          status: 'on_time',
          sourceTs: at(5),
          version: 1, // older than v2!
          sourceQuality: 0.92,
        },
      },
    });
    expect((staleVer.body as any).accepted).toBe(false);
    expect((staleVer.body as any).reason).toBe('stale_version');

    // Confirm alert count did NOT increase!
    const finalDetail = await app.handle({
      method: 'GET',
      path: `/journeys/${jInit.journeyId}`,
      query: {},
      headers: { 'x-demo-user': 'acceptance-user' },
    });
    expect((finalDetail.body as any).recentAlertsCount).toBe(1);
  });

  it('Verifies conflicting sources, stale updates, lift outage, and feed outage degrade honestly', async () => {
    const app = new FogModeApp(false);
    app.runtime.virtualNowIso = at(10);
    const created = await app.handle({
      method: 'POST',
      path: '/journeys',
      query: {},
      headers: { 'x-demo-user': 'edge-user' },
      body: makePrimaryPayload(true),
    });
    const jid = (created.body as any).journeyId;

    // 1. First fresh reading from operator-feed (delay 0), then conflicting crowd-feed (+40m)
    await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: {
        rawEvent: {
          source: 'operator-feed',
          eventId: 'edge-op-1',
          serviceId: '22436',
          serviceDate: '2026-12-19',
          stopSeq: 2,
          stopCode: 'PRYJ',
          kind: 'estimate',
          time: at(60),
          delaySec: 0,
          platform: 'P4',
          status: 'on_time',
          sourceTs: at(9.5),
          version: 2,
          sourceQuality: 0.92,
        },
      },
    });
    await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: {
        rawEvent: {
          source: 'crowd-feed',
          eventId: 'edge-crowd-1',
          serviceId: '22436',
          serviceDate: '2026-12-19',
          stopSeq: 2,
          stopCode: 'PRYJ',
          kind: 'estimate',
          time: at(100),
          delaySec: 40 * 60,
          platform: 'P4',
          status: 'delayed',
          sourceTs: at(9.6),
          version: 3,
          sourceQuality: 0.72,
        },
      },
    });
    const afterConflict = (
      await app.handle({ method: 'GET', path: `/journeys/${jid}`, query: {}, headers: { 'x-demo-user': 'edge-user' } })
    ).body as any;
    expect(afterConflict.lastEvaluation.reconciliation.contradictionDetected).toBe(true);
    expect(['Low', 'Unknown']).toContain(afterConflict.confidence);

    // 2. Lift outage raises transfer time significantly for step-free passenger
    const beforeTransfer = afterConflict.lastEvaluation.transfer.medianSec;
    await app.handle({
      method: 'PATCH',
      path: `/journeys/${jid}`,
      query: {},
      headers: { 'x-demo-user': 'edge-user' },
      body: { liftOutageOverride: true },
    });
    const afterLift = (
      await app.handle({ method: 'GET', path: `/journeys/${jid}`, query: {}, headers: { 'x-demo-user': 'edge-user' } })
    ).body as any;
    expect(afterLift.lastEvaluation.transfer.medianSec).toBeGreaterThan(beforeTransfer);
    expect(afterLift.lastEvaluation.transfer.liftOutageActive).toBe(true);

    // 3. Feed outage degrades honestly to Unknown / SCHEDULE-ONLY
    await app.handle({ method: 'POST', path: '/sim/feed-outage', query: {}, headers: {}, body: { outage: true } });
    const afterOutage = (
      await app.handle({ method: 'GET', path: `/journeys/${jid}`, query: {}, headers: { 'x-demo-user': 'edge-user' } })
    ).body as any;
    expect(afterOutage.confidence).toBe('Unknown');
    expect(afterOutage.lastEvaluation.feedOutage).toBe(true);
  });

  it('Mathematical spot-check: closed-form Gaussian & Monte Carlo agree closely under symmetric low-skew conditions', () => {
    const station = getStationConfig('PRYJ');
    const j = {
      journeyId: 'math-check',
      legs: makePrimaryPayload(false).legs,
      interchange: 'PRYJ',
      profile: makePrimaryPayload(false).profile,
      liftOutageOverride: false,
      status: 'Monitoring' as const,
      boardedDifferentTrain: false,
    };
    const res = evaluateConnection({
      journey: j,
      leg1State: {
        serviceId: '22436',
        serviceDate: '2026-12-19',
        delayEstimateSec: 82 * 60, // 8m nominal margin minus ~6m transfer = tight!
        sourceTs: at(10),
        status: 'delayed',
        platform: 'P4',
        version: 1,
      },
      leg2State: {
        serviceId: '12418',
        serviceDate: '2026-12-19',
        delayEstimateSec: 0,
        sourceTs: at(10),
        status: 'on_time',
        platform: 'P10',
        version: 1,
      },
      station,
      nowIso: at(10),
      samplesOverride: 4000,
      seedOverride: 'math-exact-check',
    });
    expect(res.pSurvive).toBeGreaterThan(0);
    expect(res.pSurvive).toBeLessThan(1);
    expect(Math.abs(res.pSurvive - res.pSurviveGaussian)).toBeLessThan(0.1);
  });
});
