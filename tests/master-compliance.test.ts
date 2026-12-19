import { describe, expect, it } from 'vitest';
import { FogModeApp } from '../services/journey-api/src/app';
import { validateJourney } from '../packages/core/src/validation';

describe('Master Compliance Pass 1 & Pass 2 — Functional, Failure & Edge-Case Suite', () => {
  it('PASS 1: rejects duplicate demo requests with 409 Conflict', async () => {
    const app = new FogModeApp(true);
    const payload = {
      organization: 'North Central Railway',
      name: 'Priya Singh',
      workEmail: 'priya@ncr.example',
      role: 'ADRM',
      track: 'railway_executive',
      useCase: 'Evaluate winter fog connection risk alerts',
      deploymentScale: '1 railway division (pilot)',
      consent: true,
    };
    const first = await app.handle({ method: 'POST', path: '/demo-requests', query: {}, headers: {}, body: payload });
    expect(first.status).toBe(201);

    const dup = await app.handle({ method: 'POST', path: '/demo-requests', query: {}, headers: {}, body: payload });
    expect(dup.status).toBe(409);
    expect((dup.body as any).title).toBe('Duplicate Demo Request');
  });

  it('PASS 1: validates journey station mismatch and negative slack honestly', () => {
    const res = validateJourney({
      corridor: 'delhi-ncr',
      interchange: 'PRYJ',
      legs: [
        { from: 'NDLS', to: 'LKO', depart: '2026-12-19T06:00:00.000Z', arrive: '2026-12-19T12:00:00.000Z', serviceRef: '22436', headwayMin: 30, isLastService: false },
        { from: 'PRYJ', to: 'CNB', depart: '2026-12-19T11:30:00.000Z', arrive: '2026-12-19T14:00:00.000Z', serviceRef: '12418', headwayMin: 30, isLastService: false },
      ],
      profile: { stepFree: false, luggage: 'light', pace: 'normal', unfamiliarStation: false, withChildren: false },
      notify: { channels: ['in_app'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    });
    expect(res.valid).toBe(false);
    expect(res.issues.filter((i) => i.severity === 'error').length).toBeGreaterThanOrEqual(1);
  });

  it('PASS 1: returns 404 RFC 7807 ProblemDetails for missing train and unknown route', async () => {
    const app = new FogModeApp(true);
    const t = await app.handle({ method: 'GET', path: '/pre-departure/catalogue/99999', query: {}, headers: {} });
    expect(t.status).toBe(404);
    expect((t.body as any).title).toBe('Train Not Found');

    const r = await app.handle({ method: 'GET', path: '/nonexistent-endpoint', query: {}, headers: {} });
    expect(r.status).toBe(404);
  });

  it('PASS 2: handles malformed payload -> DLQ, invalid timestamps, and duplicate/out-of-order events', async () => {
    const app = new FogModeApp(true);
    const beforeDlq = app.runtime.dlq.length;

    const bad = await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: { 'x-demo-user': 'meera' },
      body: { rawEvent: { train: 'BROKEN', time: 'not-a-timestamp' } },
    });
    expect((bad.body as any).accepted).toBe(false);
    expect(app.runtime.dlq.length).toBe(beforeDlq + 1);

    // Duplicate eventId ignored idempotently
    const ev = {
      source: 'test-feed',
      eventId: 'pass2-dup-1',
      serviceId: '22436',
      serviceDate: '2026-12-19',
      stopSeq: 2,
      stopCode: 'PRYJ',
      kind: 'estimate',
      time: '2026-12-19T12:08:00.000Z',
      delaySec: 300,
      platform: 'P4',
      status: 'delayed',
      sourceTs: '2026-12-19T18:12:00.000Z',
      version: 5,
      sourceQuality: 0.9,
    };
    const r1 = await app.handle({ method: 'POST', path: '/sim/inject-event', query: {}, headers: {}, body: { rawEvent: ev } });
    const r2 = await app.handle({ method: 'POST', path: '/sim/inject-event', query: {}, headers: {}, body: { rawEvent: ev } });
    expect((r1.body as any).accepted).toBe(true);
    expect((r2.body as any).accepted).toBe(false);

    // Out-of-order older version ignored
    const staleVer = await app.handle({
      method: 'POST',
      path: '/sim/inject-event',
      query: {},
      headers: {},
      body: { rawEvent: { ...ev, eventId: 'pass2-old-1', version: 2, delaySec: 0 } },
    });
    expect((staleVer.body as any).accepted).toBe(false);
  });

  it('PASS 2: degrades gracefully during feed outage without falsely claiming Safe', async () => {
    const app = new FogModeApp(true);
    const out = await app.handle({ method: 'POST', path: '/sim/feed-outage', query: {}, headers: {}, body: { outage: true } });
    expect((out.body as any).feedHealthy).toBe(false);
    expect((out.body as any).mode).toBe('SCHEDULE-ONLY');

    const journeys = app.runtime.listAllJourneys();
    for (const j of journeys) {
      expect(['Unknown', 'AtRisk', 'WillMiss', 'Tight']).toContain(j.status);
    }
  });

  it('PASS 2: handles concurrent rapid-fire updates cleanly without state corruption', async () => {
    const app = new FogModeApp(true);
    const versions = [20, 21, 22, 23, 24];
    const results = await Promise.all(
      versions.map((v) =>
        app.handle({
          method: 'POST',
          path: '/sim/inject-event',
          query: {},
          headers: {},
          body: {
            rawEvent: {
              source: 'burst-feed',
              eventId: `burst-${v}`,
              serviceId: '22436',
              serviceDate: '2026-12-19',
              stopSeq: 2,
              stopCode: 'PRYJ',
              kind: 'estimate',
              time: '2026-12-19T12:15:00.000Z',
              delaySec: v * 10,
              platform: 'P4',
              status: 'delayed',
              sourceTs: '2026-12-19T18:13:00.000Z',
              version: v,
              sourceQuality: 0.9,
            },
          },
        })
      )
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    const state = app.runtime.trainStates.get('22436#2026-12-19');
    expect(state?.version).toBe(24);
  });

  it('PASS 3 REGRESSION: replaying S1 after S3 yields deterministic Safe verdict without stale state bleed', async () => {
    const app = new FogModeApp(true); // seeds s3 (GW101 v3 +550s) and s1
    const res = await app.handle({
      method: 'POST',
      path: '/sim/scenarios/s1/run',
      query: {},
      headers: { 'x-demo-user': 'meera' },
      body: {},
    });
    expect(res.status).toBe(201);
    expect((res.body as any).journey.status).toBe('Safe');
    expect((res.body as any).journey.pSurvive).toBeGreaterThan(0.8);
  });
});
