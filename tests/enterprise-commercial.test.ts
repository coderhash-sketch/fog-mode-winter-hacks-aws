import { describe, expect, it } from 'vitest';
import { FogModeApp } from '../services/journey-api/src/app';

describe('Enterprise RBAC, Tenant Isolation, Incidents, Demo Requests & CRM', () => {
  it('blocks passenger role from enterprise, incidents, audit export, CRM, and demo list', async () => {
    const app = new FogModeApp(true);
    const paths = [
      '/enterprise/overview',
      '/incidents',
      '/enterprise/audit/export',
      '/crm/leads',
      '/demo-requests',
    ];
    for (const path of paths) {
      const res = await app.handle({
        method: 'GET',
        path,
        query: {},
        headers: { 'x-demo-user': 'meera' },
      });
      expect(res.status, `Expected 403 for passenger on ${path}`).toBe(403);
    }
  });

  it('allows executive_readonly to read overview and export CSV audit, but denies incident mutation', async () => {
    const app = new FogModeApp(true);
    const ov = await app.handle({
      method: 'GET',
      path: '/enterprise/overview',
      query: {},
      headers: { 'x-demo-user': 'exec-ir' },
    });
    expect(ov.status).toBe(200);
    expect((ov.body as any).kpis.journeysMonitored).toBeGreaterThanOrEqual(4);

    const csv = await app.handle({
      method: 'GET',
      path: '/enterprise/audit/export',
      query: { format: 'csv' },
      headers: { 'x-demo-user': 'exec-ir' },
    });
    expect(csv.status).toBe(200);
    expect(csv.contentType).toBe('text/csv');
    expect(String(csv.body)).toContain('ts,source,actor');

    const mut = await app.handle({
      method: 'PATCH',
      path: '/incidents/INC-2026-0101',
      query: {},
      headers: { 'x-demo-user': 'exec-ir' },
      body: { action: 'resolve' },
    });
    expect(mut.status).toBe(403);
  });

  it('enforces cross-tenant incident isolation and logs operator audit on valid mutation', async () => {
    const app = new FogModeApp(true);
    // station-pryj belongs to tenant-ir-ncr; INC-2026-0101 belongs to tenant-ir-nr
    const denied = await app.handle({
      method: 'PATCH',
      path: '/incidents/INC-2026-0101',
      query: {},
      headers: { 'x-demo-user': 'station-pryj' },
      body: { action: 'acknowledge' },
    });
    expect(denied.status).toBe(403);

    // Allowed on own tenant incident INC-2026-0102
    const ok = await app.handle({
      method: 'PATCH',
      path: '/incidents/INC-2026-0102',
      query: {},
      headers: { 'x-demo-user': 'station-pryj' },
      body: { action: 'escalate', note: 'Verified lift inspection pending.' },
    });
    expect(ok.status).toBe(200);
    expect((ok.body as any).status).toBe('escalated');
    expect(app.enterprise.operatorAudit.some((a) => a.resourceId === 'INC-2026-0102' && a.actorId === 'station-pryj')).toBe(true);
  });

  it('validates demo requests, blocks honeypot spam, and restricts listing to founder/platform_admin', async () => {
    const app = new FogModeApp(true);

    // Missing consent -> 400
    const bad = await app.handle({
      method: 'POST',
      path: '/demo-requests',
      query: {},
      headers: {},
      body: { organization: 'Test Rail', name: 'A', workEmail: 'a@test.com', role: 'DRM', track: 'railway_executive', useCase: 'Pilot evaluation', deploymentScale: '1 division', consent: false },
    });
    expect(bad.status).toBe(400);

    // Honeypot filled -> 400
    const spam = await app.handle({
      method: 'POST',
      path: '/demo-requests',
      query: {},
      headers: {},
      body: { organization: 'Bot', name: 'Bot', workEmail: 'bot@test.com', role: 'Bot', track: 'aws_partner', useCase: 'Spam test message', deploymentScale: '1 division', consent: true, website: 'http://spam.example' },
    });
    expect(spam.status).toBe(400);

    // Valid submission -> 201
    const good = await app.handle({
      method: 'POST',
      path: '/demo-requests',
      query: {},
      headers: {},
      body: { organization: 'Northern Railway Pilot Desk', name: 'Test Evaluator', workEmail: 'eval@railway.example', role: 'Sr. DOM', track: 'railway_executive', useCase: 'Fog disruption connection pilot', deploymentScale: '1 railway division (pilot)', consent: true },
    });
    expect(good.status).toBe(201);
    expect((good.body as any).notificationStatus).toBe('queued_local_only');

    // Founder can inspect; DRM cannot
    expect((await app.handle({ method: 'GET', path: '/demo-requests', query: {}, headers: { 'x-demo-user': 'drm-nr' } })).status).toBe(403);
    const founderList = await app.handle({ method: 'GET', path: '/demo-requests', query: {}, headers: { 'x-demo-user': 'founder' } });
    expect(founderList.status).toBe(200);
    expect((founderList.body as any).items.length).toBe(1);
  });

  it('supports Founder CRM CRUD and guards docs download against path traversal', async () => {
    const app = new FogModeApp(true);
    const created = await app.handle({
      method: 'POST',
      path: '/crm/leads',
      query: {},
      headers: { 'x-demo-user': 'founder' },
      body: { organization: 'Example Metro Operator', contact: 'VP Ops', buyerRole: 'Executive Sponsor', industry: 'Transit', stage: 'Discovery meeting' },
    });
    expect(created.status).toBe(201);
    const id = (created.body as any).leadId;

    const updated = await app.handle({
      method: 'PATCH',
      path: `/crm/leads/${id}`,
      query: {},
      headers: { 'x-demo-user': 'founder' },
      body: { stage: 'Technical demonstration' },
    });
    expect(updated.status).toBe(200);
    expect((updated.body as any).stage).toBe('Technical demonstration');

    const docs = await app.handle({ method: 'GET', path: '/docs/list', query: {}, headers: {} });
    expect(docs.status).toBe(200);
    expect((docs.body as any).docs.some((d: any) => d.name === 'AWS_EXECUTIVE_BRIEF.md')).toBe(true);

    const traversal = await app.handle({ method: 'GET', path: '/docs/file', query: { name: '../../package.json' }, headers: {} });
    expect(traversal.status).toBe(404);
  });
});
