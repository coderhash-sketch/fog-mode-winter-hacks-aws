import { describe, expect, it } from 'vitest';
import { FogModeApp } from '../services/journey-api/src/app';
import { runBenchmark } from '@fog-mode/sim';

describe('Fog Mode End-to-End Pipeline & Auth Isolation Tests', () => {
  it('S1 stays silent Safe, S2 stays silent Tight, S3 emits exactly 1 push alert', async () => {
    const app = new FogModeApp(false);

    const s1 = await app.handle({ method: 'POST', path: '/sim/scenarios/s1/run', query: {}, headers: { 'x-demo-user': 'meera' } });
    expect(s1.status).toBe(201);
    const j1 = (s1.body as any).journey;
    expect(j1.status).toBe('Safe');
    expect(j1.recentAlertsCount).toBe(0);

    const s2 = await app.handle({ method: 'POST', path: '/sim/scenarios/s2/run', query: {}, headers: { 'x-demo-user': 'meera' } });
    const j2 = (s2.body as any).journey;
    expect(j2.status).toBe('Tight');
    expect(j2.recentAlertsCount).toBe(0);

    const s3 = await app.handle({ method: 'POST', path: '/sim/scenarios/s3/run', query: {}, headers: { 'x-demo-user': 'meera' } });
    const j3 = (s3.body as any).journey;
    expect(['AtRisk', 'WillMiss']).toContain(j3.status);
    expect(j3.recentAlertsCount).toBe(1);
    expect(j3.alternatives.length).toBeGreaterThan(0);
  });

  it('S13 blocks duplicate and out-of-order events with zero duplicate alerts', async () => {
    const app = new FogModeApp(false);
    const res = await app.handle({ method: 'POST', path: '/sim/scenarios/s13/run', query: {}, headers: { 'x-demo-user': 'meera' } });
    const j = (res.body as any).journey;
    expect(j.recentAlertsCount).toBeLessThanOrEqual(1);
    const tel = await app.handle({ method: 'GET', path: '/telemetry', query: {}, headers: {} });
    expect((tel.body as any).telemetry.totalAlertsDeduped).toBeGreaterThanOrEqual(1);
  });

  it('S10 degrades gracefully to Unknown / SCHEDULE-ONLY on feed outage', async () => {
    const app = new FogModeApp(false);
    const res = await app.handle({ method: 'POST', path: '/sim/scenarios/s10/run', query: {}, headers: { 'x-demo-user': 'meera' } });
    const j = (res.body as any).journey;
    expect(j.status).toBe('Unknown');
    expect(j.confidence).toBe('Unknown');
  });

  it('enforces multi-user Cognito PK isolation (user A cannot read user B journey)', async () => {
    const app = new FogModeApp(false);
    const created = await app.handle({
      method: 'POST',
      path: '/sim/scenarios/s1/run',
      query: {},
      headers: { 'x-demo-user': 'alice' },
    });
    const jid = (created.body as any).journey.journeyId;

    const aliceRead = await app.handle({
      method: 'GET',
      path: `/journeys/${jid}`,
      query: {},
      headers: { 'x-demo-user': 'alice' },
    });
    expect(aliceRead.status).toBe(200);

    const bobRead = await app.handle({
      method: 'GET',
      path: `/journeys/${jid}`,
      query: {},
      headers: { 'x-demo-user': 'bob' },
    });
    expect(bobRead.status).toBe(403);
  });

  it('produces reproducible benchmark metrics with disclaimer', () => {
    const b1 = runBenchmark({ numRuns: 40, seed: 'ci-seed-1' });
    const b2 = runBenchmark({ numRuns: 40, seed: 'ci-seed-1' });
    expect(b1.policies[0]!.brierScore).toBe(b2.policies[0]!.brierScore);
    expect(b1.disclaimer).toContain('SIMULATION CAVEAT');
    expect(b1.policies.length).toBe(5);
  });
});
