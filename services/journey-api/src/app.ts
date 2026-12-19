import {
  CreateJourneyRequestSchema,
  createProblemDetails,
  UpdateJourneyRequestSchema,
  type BenchmarkReport,
  type JourneyRecord,
} from '@fog-mode/api-types';
import {
  CORRIDOR_EDGES,
  CORRIDOR_NODES,
  DELHI_TRAIN_CATALOGUE,
  evaluatePreDeparture,
  evaluatePreDepartureModels,
  getCatalogueSummary,
  getCatalogueTrain,
  getStationConfig,
  hashString,
  PRE_DEPARTURE_TRAINS,
  propagateDisruption,
  queryDelhiCatalogue,
  resolvePreDepartureTrain,
  runWhatIf,
  STATION_CONFIGS,
  type DelhiOriginCode,
  type IndiaRegion,
  type PreDepartureInput,
  type TrainCategory,
  type WhatIfScenario,
} from '@fog-mode/core';
import { getScenarioById, injectFaults, renderReliabilityDiagramSvg, runBenchmark, SCENARIOS, type FaultConfig } from '@fog-mode/sim';
import { FogModeRuntime } from '@fog-mode/shared';
import {
  canAccessEnterprise,
  canAccessFounderCrm,
  canMutateIncidents,
  CreateIncidentSchema,
  CreateLeadSchema,
  DemoRequestSchema,
  EnterpriseStore,
  resolveAuthContext,
  UpdateIncidentSchema,
  UpdateLeadSchema,
} from './enterprise';

export interface ApiResponse {
  status: number;
  body: unknown;
  contentType?: string;
}

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string | undefined>;
  body?: unknown;
}

/** Simple base64url JWT demo decoder (in AWS API Gateway, Cognito JWT authorizer verifies signature). */
export function extractUserId(headers: Record<string, string | undefined>): string {
  const explicit = headers['x-demo-user'];
  if (explicit && explicit.trim()) return explicit.trim();

  const auth = headers['authorization'] ?? headers['Authorization'];
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    const parts = token.split('.');
    if (parts.length === 3 && parts[1]) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        if (typeof payload.sub === 'string' && payload.sub.length > 0) return payload.sub;
      } catch {
        // Fall through to demo-user-meera
      }
    }
  }
  return 'meera';
}

export function createDemoToken(userId: string, name: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      name,
      iss: 'https://cognito-idp.eu-west-2.amazonaws.com/eu-west-2_FogModeDemo',
      exp: Math.floor(Date.now() / 1000) + 86400,
    })
  ).toString('base64url');
  const sig = hashString(`${header}.${payload}`);
  return `${header}.${payload}.${sig}`;
}

export class FogModeApp {
  readonly runtime: FogModeRuntime;
  readonly enterprise: EnterpriseStore;
  private cachedBenchmark: BenchmarkReport | null = null;
  private seeded = false;

  constructor(autoSeed = true, runtime?: FogModeRuntime) {
    this.runtime = runtime ?? new FogModeRuntime();
    this.enterprise = new EnterpriseStore(this.runtime.adapters.storage);
    if (autoSeed) this.seedInitialDemoData();
  }

  seedInitialDemoData(): void {
    if (this.seeded) return;
    this.seeded = true;

    // Seed 4 rich demo journeys representing real personas across UK Thames + Delhi NCR
    const seedScenarios = ['s3', 's1', 's11', 'delhi-fog'];
    for (const sid of seedScenarios) {
      const scenario = getScenarioById(sid);
      if (!scenario) continue;
      const userId = sid === 's11' ? 'asha' : sid === 's3' ? 'meera' : 'meera';
      this.createAndReplayScenarioInternal(scenario.id, userId, true);
    }

    // Also add one journey owned by 'rohan' to demonstrate multi-user isolation
    const rohanScenario = getScenarioById('s9');
    if (rohanScenario) {
      this.createAndReplayScenarioInternal(rohanScenario.id, 'rohan', true);
    }

    // Reset virtual clock to current scenario anchor (18:10 UTC) for realistic ages
    this.runtime.virtualNowIso = '2026-12-19T18:12:00.000Z';
  }

  private createAndReplayScenarioInternal(scenarioId: string, userId: string, quiet = false, faults?: FaultConfig) {
    const scenario = getScenarioById(scenarioId);
    if (!scenario) return null;

    this.runtime.feedHealthy = true;
    this.runtime.mode = 'REPLAY';
    this.runtime.virtualNowIso = scenario.baseTime;

    // Ensure deterministic scenario replay by resetting prior replay state for this scenario's own train keys/eventIds
    // (live monotonic version guards remain strictly enforced on POST /sim/inject-event).
    for (const step of scenario.events) {
      const stateKey = `${step.event.serviceId}#${step.event.serviceDate}`;
      this.runtime.trainStates.delete(stateKey);
      this.runtime.dedupEventIds.delete(`${step.event.source}:${step.event.eventId}`);
    }

    const journeyId = `j-${scenario.id}-${hashString(`${userId}-${scenario.id}-${quiet ? 'seed' : Date.now()}`).slice(0, 6)}`;
    const baseMs = Date.parse(scenario.baseTime);

    const journey: JourneyRecord = {
      journeyId,
      userId,
      label: scenario.journey.label ?? scenario.name,
      corridor: scenario.journey.corridor,
      legs: scenario.journey.legs,
      interchange: scenario.journey.interchange,
      profile: scenario.journey.profile,
      notify: scenario.journey.notify,
      status: 'Planned',
      boardedDifferentTrain: false,
      liftOutageOverride: false,
      pSurvive: 0.5,
      ci: { lower: 0.35, upper: 0.65, level: 0.9 },
      confidence: 'Unknown',
      tauPnrSec: 1200,
      dataAgeSec: 0,
      alternatives: [],
      history: [],
      hysteresisState: 'safe',
      recentAlertsCount: 0,
      createdAt: scenario.baseTime,
      updatedAt: scenario.baseTime,
    };

    this.runtime.putJourney(journey);

    // Prepare events with optional fault injection
    const rawEvents = scenario.events.map((step) => ({
      ...step.event,
      sourceQuality: step.event.sourceQuality ?? 0.9,
      ingestedAt: new Date(baseMs + step.offsetSec * 1000).toISOString(),
    }));

    const faultResult = faults ? injectFaults(rawEvents, faults) : { events: rawEvents, droppedCount: 0, duplicatedCount: 0, reorderedCount: 0, feedKilled: false };

    let stepIdx = 0;
    for (const step of scenario.events) {
      this.runtime.virtualNowIso = new Date(baseMs + step.offsetSec * 1000).toISOString();

      if (step.triggerLiftOutage) {
        const cur = this.runtime.getJourney(userId, journeyId);
        if (cur) {
          cur.liftOutageOverride = true;
          this.runtime.putJourney(cur);
        }
      }
      if (step.boardedDifferentTrain) {
        const cur = this.runtime.getJourney(userId, journeyId);
        if (cur) {
          cur.boardedDifferentTrain = true;
          this.runtime.putJourney(cur);
        }
      }
      if (step.triggerFeedOutage) {
        this.runtime.setFeedHealthy(false);
        break;
      }

      const ev = faultResult.events[stepIdx];
      stepIdx++;
      if (ev) {
        this.runtime.ingestEvent(ev);
      }
    }

    // Ingest any remaining duplicated events from fault injector
    while (stepIdx < faultResult.events.length) {
      const ev = faultResult.events[stepIdx++];
      if (ev) this.runtime.ingestEvent(ev);
    }

    if (faultResult.feedKilled) {
      this.runtime.setFeedHealthy(false);
    }

    // Ensure at least one evaluation ran
    const finalJourney = this.runtime.getJourney(userId, journeyId);
    if (finalJourney && !finalJourney.lastEvaluation) {
      this.runtime.evaluateAndDecide(finalJourney);
    }

    return {
      scenario,
      journey: this.runtime.getJourney(userId, journeyId)!,
      faults: faultResult,
    };
  }

  async handle(req: ApiRequest): Promise<ApiResponse> {
    const method = req.method.toUpperCase();
    const path = req.path.replace(/\/+$/, '') || '/';
    const userId = extractUserId(req.headers);

    // Health check
    if (method === 'GET' && path === '/health') {
      return {
        status: 200,
        body: {
          ok: true,
          mode: this.runtime.mode,
          executionMode: this.runtime.adapters.mode,
          isRealAwsCloud: this.runtime.adapters.isRealAwsCloud,
          ts: this.runtime.nowIso(),
        },
      };
    }

    // Demo Auth token issuance (simulates Cognito Hosted UI)
    if (method === 'POST' && path === '/auth/demo-login') {
      const body = (req.body ?? {}) as { userId?: string; name?: string };
      const uid = (body.userId ?? 'meera').toLowerCase().replace(/[^a-z0-9-_]/g, '');
      const ctx = resolveAuthContext(uid);
      const name = body.name ?? ctx.name;
      return {
        status: 200,
        body: {
          userId: uid,
          name,
          token: createDemoToken(uid, name),
          role: ctx.role,
          tenantId: ctx.tenantId,
          zone: ctx.zone,
          division: ctx.division,
        },
      };
    }

    // ---------- Enterprise Operations, Incidents, Demo Requests, Founder CRM & Docs ----------
    const authCtx = resolveAuthContext(
      userId,
      req.headers['x-demo-role'],
      req.headers['x-tenant-id']
    );

    if (method === 'GET' && path === '/auth/me') {
      return { status: 200, body: { ...authCtx, authMode: 'demo_local_emulation' } };
    }

    // Public Request-a-Demo intake (no login required, validated, honeypot, consent required)
    if (method === 'POST' && path === '/demo-requests') {
      const parsed = DemoRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return {
          status: 400,
          body: createProblemDetails(
            400,
            'Invalid Demo Request',
            'Please complete all required fields and provide consent.',
            'https://fog-mode.dev/problems/validation',
            parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
          ),
        };
      }
      const d = parsed.data;
      if (d.website && d.website.length > 0) {
        return { status: 400, body: createProblemDetails(400, 'Spam Rejected', 'Submission rejected.') };
      }
      // Duplicate submission protection keyed by (workEmail, organization, track)
      const dup = this.enterprise.demoRequests.find(
        (existing) =>
          existing.workEmail.toLowerCase() === d.workEmail.toLowerCase() &&
          existing.organization.toLowerCase() === d.organization.toLowerCase() &&
          existing.track === d.track
      );
      if (dup) {
        return {
          status: 409,
          body: createProblemDetails(
            409,
            'Duplicate Demo Request',
            `A demo request for '${d.organization}' (${d.track}) with email '${d.workEmail}' is already recorded (ref: ${dup.id}).`,
            'https://fog-mode.dev/problems/duplicate'
          ),
        };
      }
      const rec = {
        id: `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        organization: d.organization,
        name: d.name,
        workEmail: d.workEmail,
        role: d.role,
        track: d.track,
        useCase: d.useCase,
        deploymentScale: d.deploymentScale,
        preferredDate: d.preferredDate,
        additionalNotes: d.additionalNotes,
        notificationStatus: 'queued_local_only' as const,
      };
      this.enterprise.demoRequests.unshift(rec);
      await this.enterprise.persistDemoRequest(rec);
      this.enterprise.recordAudit({
        actorId: authCtx.userId,
        actorRole: authCtx.role,
        tenantId: authCtx.tenantId,
        category: 'demo_request',
        resourceId: rec.id,
        action: 'submitted',
        summary: `Demo request received from ${rec.organization} (${rec.track}) — stored locally; external email not configured.`,
      });
      return {
        status: 201,
        body: {
          ...rec,
          honestyNote: 'Stored in local backend persistence. External email/CRM webhook is not connected in local mode.',
        },
      };
    }

    if (method === 'GET' && path === '/demo-requests') {
      if (!canAccessFounderCrm(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', 'Only platform_admin / founder can view submitted demo requests.'),
        };
      }
      return { status: 200, body: { items: this.enterprise.demoRequests } };
    }

    // Enterprise Executive Overview (derived from real runtime state)
    if (method === 'GET' && path === '/enterprise/overview') {
      if (!canAccessEnterprise(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', `Role '${authCtx.role}' cannot access Enterprise Operations Console.`),
        };
      }
      const allJourneys = this.runtime.listAllJourneys();
      const tel = this.runtime.getTelemetry();
      const elevated = allJourneys.filter((j) => ['Tight', 'AtRisk', 'WillMiss'].includes(j.status));
      const atRiskConnections = allJourneys.filter((j) => ['AtRisk', 'WillMiss'].includes(j.status));
      const incidents = this.enterprise.incidents.filter(
        (inc) => authCtx.role === 'platform_admin' || authCtx.tenantId === inc.tenantId || authCtx.role === 'executive_readonly'
      );
      const openIncidents = incidents.filter((i) => i.status !== 'resolved');
      const avgAgeSec =
        allJourneys.length > 0
          ? Math.round(allJourneys.reduce((acc, j) => acc + (j.dataAgeSec ?? 0), 0) / allJourneys.length)
          : 0;
      const acknowledgedAlerts = this.enterprise.operatorAudit.filter((a) => a.action === 'acknowledge').length;

      return {
        status: 200,
        body: {
          dataMode: this.runtime.mode,
          isDemonstrationData: true,
          actor: authCtx,
          kpis: {
            journeysMonitored: allJourneys.length,
            trainsMonitored: this.runtime.trainStates.size,
            catalogueTrainsAvailable: DELHI_TRAIN_CATALOGUE.length,
            elevatedRiskPassengers: elevated.length,
            atRiskConnections: atRiskConnections.length,
            highRiskDepartures: 2, // Pre-departure demo watch items (labeled illustrative)
            activeDisruptions: openIncidents.length,
            alertsDelivered: tel.totalAlertsSent,
            alertsSuppressed: tel.totalAlertsSuppressed,
            alertsDeduped: tel.totalAlertsDeduped,
            operatorAcknowledged: acknowledgedAlerts,
            dlqCount: tel.dlqDepth,
            avgDataFreshnessSec: avgAgeSec,
            feedHealthy: tel.feedHealthy,
            p95LatencyMs: tel.latencyP95Ms,
          },
          journeys: allJourneys,
          incidents,
          snsNotifications: this.runtime.snsNotifications.slice(0, 20),
          operatorAudit: this.enterprise.operatorAudit.slice(0, 40),
        },
      };
    }

    // Incident CRUD (RBAC & Tenant Isolated)
    if (method === 'GET' && path === '/incidents') {
      if (!canAccessEnterprise(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', 'Enterprise role required to inspect incidents.'),
        };
      }
      const zoneFilter = req.query.zone?.toLowerCase();
      const statusFilter = req.query.status?.toLowerCase();
      const items = this.enterprise.incidents.filter((inc) => {
        const tenantOk = authCtx.role === 'platform_admin' || authCtx.role === 'executive_readonly' || inc.tenantId === authCtx.tenantId;
        const zoneOk = !zoneFilter || zoneFilter === 'all' || inc.zone.toLowerCase().includes(zoneFilter);
        const statusOk = !statusFilter || statusFilter === 'all' || inc.status.toLowerCase() === statusFilter;
        return tenantOk && zoneOk && statusOk;
      });
      return { status: 200, body: { items, total: items.length, actor: authCtx } };
    }

    if (method === 'POST' && path === '/incidents') {
      if (!canMutateIncidents(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', `Role '${authCtx.role}' is read-only for incidents.`),
        };
      }
      const parsed = CreateIncidentSchema.safeParse(req.body);
      if (!parsed.success) {
        return {
          status: 400,
          body: createProblemDetails(400, 'Validation Failed', parsed.error.message),
        };
      }
      const d = parsed.data;
      const inc = {
        incidentId: `INC-${new Date().getFullYear()}-${String(this.enterprise.incidents.length + 101)}`,
        tenantId: authCtx.tenantId,
        title: d.title,
        zone: d.zone,
        division: d.division,
        stationCode: d.stationCode.toUpperCase(),
        affectedServices: d.affectedServices,
        detectedAt: new Date().toISOString(),
        source: 'operator_manual_entry',
        dataConfidence: d.dataConfidence,
        dataMode: 'SIMULATED' as const,
        impactedJourneysCount: 0,
        recommendedCommunication: d.recommendedCommunication,
        recoveryOptions: d.recoveryOptions,
        status: 'open' as const,
        notes: d.note ? [d.note] : [],
        history: [
          {
            ts: new Date().toISOString(),
            actorId: authCtx.userId,
            actorRole: authCtx.role,
            action: 'created',
            note: d.note ?? 'Incident logged via Enterprise Operations Console.',
          },
        ],
      };
      this.enterprise.incidents.unshift(inc);
      await this.enterprise.persistIncident(inc);
      this.enterprise.recordAudit({
        actorId: authCtx.userId,
        actorRole: authCtx.role,
        tenantId: authCtx.tenantId,
        category: 'incident',
        resourceId: inc.incidentId,
        action: 'created',
        summary: `Created incident ${inc.incidentId}: ${inc.title}`,
      });
      return { status: 201, body: inc };
    }

    const incMatch = path.match(/^\/incidents\/([^/]+)$/);
    if (method === 'PATCH' && incMatch?.[1]) {
      if (!canMutateIncidents(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', `Role '${authCtx.role}' cannot modify incidents.`),
        };
      }
      const inc = this.enterprise.incidents.find((i) => i.incidentId === incMatch[1]);
      if (!inc) {
        return { status: 404, body: createProblemDetails(404, 'Not Found', `Incident '${incMatch[1]}' not found.`) };
      }
      if (authCtx.role !== 'platform_admin' && inc.tenantId !== authCtx.tenantId) {
        return { status: 403, body: createProblemDetails(403, 'Tenant Isolation Violation', 'Cannot mutate another tenant incident.') };
      }
      const parsed = UpdateIncidentSchema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: createProblemDetails(400, 'Invalid Action', parsed.error.message) };
      }
      const { action, assignedTo, note } = parsed.data;
      const now = new Date().toISOString();
      if (action === 'acknowledge') inc.status = 'acknowledged';
      if (action === 'assign') {
        inc.status = 'assigned';
        inc.assignedTo = assignedTo ?? authCtx.userId;
      }
      if (action === 'escalate') inc.status = 'escalated';
      if (action === 'resolve') inc.status = 'resolved';
      if (note && note.trim()) inc.notes.push(note.trim());
      inc.history.unshift({
        ts: now,
        actorId: authCtx.userId,
        actorRole: authCtx.role,
        action,
        note: note?.trim() || (assignedTo ? `Assigned to ${assignedTo}` : `Status updated via ${action}.`),
      });
      await this.enterprise.persistIncident(inc);
      this.enterprise.recordAudit({
        actorId: authCtx.userId,
        actorRole: authCtx.role,
        tenantId: authCtx.tenantId,
        category: 'incident',
        resourceId: inc.incidentId,
        action,
        summary: `${authCtx.userId} performed '${action}' on ${inc.incidentId}`,
      });
      return { status: 200, body: inc };
    }

    // Exportable Governance Audit Report (JSON or CSV)
    if (method === 'GET' && path === '/enterprise/audit/export') {
      if (!canAccessEnterprise(authCtx.role)) {
        return { status: 403, body: createProblemDetails(403, 'Forbidden', 'Enterprise role required to export audit logs.') };
      }
      const format = req.query.format ?? 'json';
      const decisionAudit = this.runtime
        .listAllJourneys()
        .flatMap((j) => this.runtime.getAuditTrail(j.journeyId).map((a) => ({ ...a, journeyLabel: j.label })))
        .sort((a, b) => b.ts.localeCompare(a.ts));
      const payload = {
        exportedAt: new Date().toISOString(),
        exportedBy: authCtx,
        mode: this.runtime.mode,
        operatorAudit: this.enterprise.operatorAudit,
        decisionAudit,
      };
      if (format === 'csv') {
        const rows = [
          'ts,source,actor,category,resourceId,action,summary',
          ...this.enterprise.operatorAudit.map(
            (r) => `"${r.ts}","operator","${r.actorId}","${r.category}","${r.resourceId}","${r.action}","${r.summary.replace(/"/g, '""')}"`
          ),
          ...decisionAudit.slice(0, 100).map(
            (d) => `"${d.ts}","decision_engine","policy","alert_decision","${d.journeyId}","${d.action ?? d.type}","${(d.explanation ?? '').replace(/"/g, '""')}"`
          ),
        ];
        return { status: 200, contentType: 'text/csv', body: rows.join('\n') };
      }
      return { status: 200, body: payload };
    }

    // Founder CRM Pipeline (strictly platform_admin / founder only)
    if (method === 'GET' && path === '/crm/leads') {
      if (!canAccessFounderCrm(authCtx.role)) {
        return {
          status: 403,
          body: createProblemDetails(403, 'Forbidden', 'Founder CRM is restricted to platform_admin role.'),
        };
      }
      return { status: 200, body: { items: this.enterprise.leads } };
    }

    if (method === 'POST' && path === '/crm/leads') {
      if (!canAccessFounderCrm(authCtx.role)) {
        return { status: 403, body: createProblemDetails(403, 'Forbidden', 'Founder CRM is restricted to platform_admin role.') };
      }
      const parsed = CreateLeadSchema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: createProblemDetails(400, 'Validation Failed', parsed.error.message) };
      }
      const lead = {
        leadId: `LEAD-${Date.now().toString(36).toUpperCase()}`,
        ...parsed.data,
        updatedAt: new Date().toISOString(),
        isExample: false,
      };
      this.enterprise.leads.unshift(lead);
      await this.enterprise.persistLead(lead);
      this.enterprise.recordAudit({
        actorId: authCtx.userId,
        actorRole: authCtx.role,
        tenantId: authCtx.tenantId,
        category: 'crm',
        resourceId: lead.leadId,
        action: 'created',
        summary: `Added CRM lead ${lead.organization} (${lead.stage})`,
      });
      return { status: 201, body: lead };
    }

    const leadMatch = path.match(/^\/crm\/leads\/([^/]+)$/);
    if (method === 'PATCH' && leadMatch?.[1]) {
      if (!canAccessFounderCrm(authCtx.role)) {
        return { status: 403, body: createProblemDetails(403, 'Forbidden', 'Founder CRM is restricted to platform_admin role.') };
      }
      const lead = this.enterprise.leads.find((l) => l.leadId === leadMatch[1]);
      if (!lead) {
        return { status: 404, body: createProblemDetails(404, 'Not Found', `Lead '${leadMatch[1]}' not found.`) };
      }
      const parsed = UpdateLeadSchema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: createProblemDetails(400, 'Invalid Lead Update', parsed.error.message) };
      }
      Object.assign(lead, parsed.data, { updatedAt: new Date().toISOString() });
      await this.enterprise.persistLead(lead);
      return { status: 200, body: lead };
    }

    // Downloadable Docs / Sales Enablement Kit endpoints (allow-listed root .md files)
    if (method === 'GET' && path === '/docs/list') {
      return { status: 200, body: { docs: this.enterprise.listRepoDocs() } };
    }

    if (method === 'GET' && path === '/docs/file') {
      const name = req.query.name ?? '';
      const content = this.enterprise.readRepoDoc(name);
      if (!content) {
        return { status: 404, body: createProblemDetails(404, 'Document Not Found', `Document '${name}' not found.`) };
      }
      return { status: 200, contentType: 'text/markdown; charset=utf-8', body: content };
    }

    // Corridor topology & station configs
    if (method === 'GET' && path === '/corridors') {
      return {
        status: 200,
        body: {
          nodes: CORRIDOR_NODES,
          edges: CORRIDOR_EDGES,
          stations: Object.values(STATION_CONFIGS),
        },
      };
    }

    // Pre-Departure Intelligence API (4-layer Historical + Incoming Rake + Live + Risk Engine)
    if (method === 'GET' && path === '/pre-departure/trains') {
      return {
        status: 200,
        body: { trains: PRE_DEPARTURE_TRAINS, summary: getCatalogueSummary(), dataSource: 'simulated' },
      };
    }

    // Scalable 68-train Delhi-origin catalogue search/filter/paginate
    if (method === 'GET' && path === '/pre-departure/catalogue') {
      const result = queryDelhiCatalogue({
        q: req.query.q,
        origin: (req.query.origin as DelhiOriginCode | 'ALL') || 'ALL',
        region: (req.query.region as IndiaRegion | 'ALL') || 'ALL',
        category: (req.query.category as TrainCategory | 'ALL') || 'ALL',
        sort: (req.query.sort as 'dep' | 'duration' | 'distance' | 'name') || 'dep',
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 12,
      });
      return {
        status: 200,
        body: { ...result, summary: getCatalogueSummary(), dataSource: 'reference_verified_timetable_simulated_live' },
      };
    }

    const catTrainMatch = path.match(/^\/pre-departure\/catalogue\/([^/]+)$/);
    if (method === 'GET' && catTrainMatch?.[1]) {
      const rec = getCatalogueTrain(catTrainMatch[1]);
      if (!rec) {
        return {
          status: 404,
          body: createProblemDetails(404, 'Train Not Found', `Train '${catTrainMatch[1]}' not in Delhi catalogue.`),
        };
      }
      return { status: 200, body: { train: rec, preDepartureItem: resolvePreDepartureTrain(rec.trainNumber) } };
    }

    // Multi-train corridor comparison
    if (method === 'POST' && path === '/pre-departure/compare') {
      const body = (req.body ?? {}) as { trainNumbers?: string[]; travelDurationMin?: number; stationBufferMin?: number; windowDays?: number };
      const nums = (body.trainNumbers ?? []).slice(0, 5);
      const travelMin = body.travelDurationMin ?? 120;
      const bufferMin = body.stationBufferMin ?? 45;
      const comparisons = nums.map((num) => {
        const rec = getCatalogueTrain(num);
        const item = resolvePreDepartureTrain(num);
        const evalRes = evaluatePreDeparture({
          trainNumber: num,
          windowDays: (body.windowDays as any) ?? 30,
          incomingDelayMin: item.defaultIncomingDelayMin,
          incomingDataAgeMin: 8,
          rakeConfidence: item.defaultRakeConfidence,
          passengerTravelDurationMin: travelMin,
          stationArrivalBufferMin: bufferMin,
        });
        return {
          trainNumber: num,
          record: rec,
          evaluation: evalRes,
        };
      });
      return { status: 200, body: { comparisons, count: comparisons.length, totalCatalogue: DELHI_TRAIN_CATALOGUE.length } };
    }

    if (method === 'POST' && path === '/pre-departure/evaluate') {
      const payload = (req.body ?? {}) as Partial<PreDepartureInput>;
      const trainNum = payload.trainNumber ?? '12560';
      const train = resolvePreDepartureTrain(trainNum);
      const result = evaluatePreDeparture({
        trainNumber: train.trainNumber,
        windowDays: payload.windowDays ?? 30,
        incomingDelayMin: payload.incomingDelayMin ?? train.defaultIncomingDelayMin,
        incomingCancelled: Boolean(payload.incomingCancelled),
        incomingDataAgeMin: payload.incomingDataAgeMin ?? 6,
        rakeConfidence: payload.rakeConfidence ?? train.defaultRakeConfidence,
        alternateRakeAssigned: Boolean(payload.alternateRakeAssigned),
        officialStatus: payload.officialStatus ?? 'none',
        officialRescheduledDelayMin: payload.officialRescheduledDelayMin,
        sourceConflict: Boolean(payload.sourceConflict),
        liveFeedUnavailable: Boolean(payload.liveFeedUnavailable),
        passengerTravelDurationMin: payload.passengerTravelDurationMin ?? 210,
        stationArrivalBufferMin: payload.stationArrivalBufferMin ?? 45,
        hoursBeforeDeparture: payload.hoursBeforeDeparture ?? 5,
        incompleteHistory: Boolean(payload.incompleteHistory),
      });
      return { status: 200, body: result };
    }

    if (method === 'GET' && path === '/pre-departure/evaluate-models') {
      const train = req.query.train ?? '12560';
      return { status: 200, body: evaluatePreDepartureModels(train) };
    }

    // Telemetry & AWS Pipeline view
    if (method === 'GET' && path === '/telemetry') {
      return {
        status: 200,
        body: {
          telemetry: this.runtime.getTelemetry(),
          pipelineTrace: this.runtime.pipelineTrace.slice(0, 60),
          snsNotifications: this.runtime.snsNotifications.slice(0, 30),
          dlq: this.runtime.dlq.slice(0, 20),
          trainStates: Array.from(this.runtime.trainStates.values()),
        },
      };
    }

    // Single-table DynamoDB inspector
    if (method === 'GET' && path === '/dynamodb/items') {
      return {
        status: 200,
        body: {
          tableName: 'FogModeSingleTable',
          count: this.runtime.items.size,
          items: this.runtime.getDynamoTableSnapshot(80),
        },
      };
    }

    // Fault controls (kill feed / restore / staleness sweep / inject event)
    if (method === 'POST' && path === '/sim/feed-outage') {
      const body = (req.body ?? {}) as { outage?: boolean };
      this.runtime.setFeedHealthy(!(body.outage ?? true));
      return {
        status: 200,
        body: { feedHealthy: this.runtime.feedHealthy, mode: this.runtime.mode, telemetry: this.runtime.getTelemetry() },
      };
    }

    if (method === 'POST' && path === '/sim/sweep') {
      const body = (req.body ?? {}) as { advanceMinutes?: number };
      if (body.advanceMinutes) {
        const curMs = Date.parse(this.runtime.nowIso());
        this.runtime.virtualNowIso = new Date(curMs + body.advanceMinutes * 60_000).toISOString();
      }
      const swept = this.runtime.runStalenessSweep();
      return { status: 200, body: { swept, nowIso: this.runtime.nowIso(), telemetry: this.runtime.getTelemetry() } };
    }

    if (method === 'POST' && path === '/sim/inject-event') {
      const body = (req.body ?? {}) as { rawEvent?: any };
      const res = this.runtime.ingestEvent(body.rawEvent);
      return { status: 200, body: res };
    }

    // List all scenarios
    if (method === 'GET' && path === '/sim/scenarios') {
      return { status: 200, body: { scenarios: SCENARIOS } };
    }

    // Run a named scenario deterministically: POST /sim/scenarios/{name}/run (Blueprint 7.6)
    const scenarioMatch = path.match(/^\/sim\/scenarios\/([^/]+)\/run$/);
    if (method === 'POST' && scenarioMatch?.[1]) {
      const body = (req.body ?? {}) as { faults?: FaultConfig; userId?: string };
      const targetUser = body.userId ?? userId;
      const result = this.createAndReplayScenarioInternal(scenarioMatch[1], targetUser, false, body.faults);
      if (!result) {
        return {
          status: 404,
          body: createProblemDetails(404, 'Scenario Not Found', `No scenario matches '${scenarioMatch[1]}'.`),
        };
      }
      return {
        status: 201,
        body: {
          runId: `run-${Date.now().toString(36)}`,
          scenario: result.scenario,
          journey: result.journey,
          faults: result.faults,
          audit: this.runtime.getAuditTrail(result.journey.journeyId),
        },
      };
    }

    // Benchmarks: GET /sim/benchmarks or GET /sim/runs/{id}/metrics
    if (method === 'GET' && (path === '/sim/benchmarks' || /^\/sim\/runs\/[^/]+\/metrics$/.test(path))) {
      const numRuns = req.query.runs ? Number(req.query.runs) : 120;
      const seed = req.query.seed ?? 'fog-mode-bench-2026';
      const fogFraction = req.query.fog ? Number(req.query.fog) : 0.28;
      if (!this.cachedBenchmark || req.query.refresh === '1' || req.query.seed || req.query.runs) {
        this.cachedBenchmark = runBenchmark({ numRuns, seed, fogFraction });
      }
      return { status: 200, body: this.cachedBenchmark };
    }

    if (method === 'GET' && path === '/sim/benchmarks/svg') {
      if (!this.cachedBenchmark) this.cachedBenchmark = runBenchmark({ numRuns: 120 });
      return {
        status: 200,
        contentType: 'image/svg+xml',
        body: renderReliabilityDiagramSvg(this.cachedBenchmark),
      };
    }

    // Global Audit trail across active user's journeys
    if (method === 'GET' && path === '/audit') {
      const all = req.query.scope === 'all'
        ? this.runtime.listAllJourneys()
        : this.runtime.listJourneys(userId);
      const entries = all
        .flatMap((j) =>
          this.runtime.getAuditTrail(j.journeyId).map((a) => ({ ...a, journeyLabel: j.label }))
        )
        .sort((a, b) => b.ts.localeCompare(a.ts))
        .slice(0, 120);
      return { status: 200, body: { entries } };
    }

    // Multi-leg disruption propagation DAG demo (Blueprint Section 8.9)
    if (method === 'POST' && path === '/propagation') {
      const body = (req.body ?? {}) as { weatherCorrelation?: number; delayMeanSec?: number };
      const rho = body.weatherCorrelation ?? 0.55;
      const baseDelay = body.delayMeanSec ?? 320;
      const res = propagateDisruption(
        [
          { legId: 'L1', serviceId: 'GW101', from: 'PAD', to: 'RDG', scheduledBufferSec: 600, transferMedianSec: 320, delayMeanSec: baseDelay, delaySigmaSec: 150, nextHeadwaySec: 1800 },
          { legId: 'L2', serviceId: 'GW201', from: 'RDG', to: 'DID', scheduledBufferSec: 540, transferMedianSec: 260, delayMeanSec: baseDelay * 0.65, delaySigmaSec: 120, nextHeadwaySec: 1800 },
          { legId: 'L3', serviceId: 'XC408', from: 'DID', to: 'OXF', scheduledBufferSec: 660, transferMedianSec: 220, delayMeanSec: baseDelay * 0.45, delaySigmaSec: 100, nextHeadwaySec: 3600 },
        ],
        rho,
        1500
      );
      return { status: 200, body: res };
    }

    // Journey CRUD (Blueprint Section 7.6)
    if (method === 'POST' && path === '/journeys') {
      const parsed = CreateJourneyRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return {
          status: 400,
          body: createProblemDetails(
            400,
            'Validation Failed',
            'Invalid two-leg journey payload.',
            'https://fog-mode.dev/problems/validation',
            parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
          ),
        };
      }

      const data = parsed.data;
      const now = this.runtime.nowIso();
      const journeyId = `j-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const journey: JourneyRecord = {
        journeyId,
        userId,
        label: data.label ?? `${data.legs[0].from} → ${data.interchange} → ${data.legs[1].to}`,
        corridor: data.corridor,
        legs: data.legs,
        interchange: data.interchange,
        profile: data.profile,
        notify: data.notify,
        status: 'Planned',
        boardedDifferentTrain: false,
        liftOutageOverride: false,
        pSurvive: 0.5,
        ci: { lower: 0.35, upper: 0.65, level: 0.9 },
        confidence: 'Unknown',
        tauPnrSec: 1200,
        dataAgeSec: 0,
        alternatives: [],
        history: [],
        hysteresisState: 'safe',
        recentAlertsCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      this.runtime.putJourney(journey);

      // Seed initial train estimates so the user immediately gets a verdict
      this.runtime.ingestEvent({
        source: 'simulator',
        eventId: `init-${journeyId}-1`,
        serviceId: data.legs[0].serviceRef,
        serviceDate: data.legs[0].serviceDate ?? data.legs[0].depart.slice(0, 10),
        stopSeq: 2,
        stopCode: data.interchange,
        kind: 'estimate',
        time: data.legs[0].arrive,
        delaySec: 0,
        platform: data.legs[0].platform ?? 'P7',
        status: 'on_time',
        sourceTs: now,
        version: 1,
        sourceQuality: 0.9,
      });
      this.runtime.ingestEvent({
        source: 'simulator',
        eventId: `init-${journeyId}-2`,
        serviceId: data.legs[1].serviceRef,
        serviceDate: data.legs[1].serviceDate ?? data.legs[1].depart.slice(0, 10),
        stopSeq: 1,
        stopCode: data.interchange,
        kind: 'estimate',
        time: data.legs[1].depart,
        delaySec: 0,
        platform: data.legs[1].platform ?? 'P12',
        status: 'on_time',
        sourceTs: now,
        version: 1,
        sourceQuality: 0.9,
      });

      const evaluated = this.runtime.getJourney(userId, journeyId)!;
      return { status: 201, body: evaluated };
    }

    if (method === 'GET' && path === '/journeys') {
      const showAll = req.query.scope === 'all';
      const journeys = showAll ? this.runtime.listAllJourneys() : this.runtime.listJourneys(userId);
      return { status: 200, body: { userId, journeys } };
    }

    // Journey audit trail: GET /journeys/{id}/audit
    const auditMatch = path.match(/^\/journeys\/([^/]+)\/audit$/);
    if (method === 'GET' && auditMatch?.[1]) {
      const j = this.runtime.getJourney(userId, auditMatch[1]);
      if (!j) {
        return {
          status: 404,
          body: createProblemDetails(404, 'Journey Not Found', `Journey '${auditMatch[1]}' was not found for user '${userId}'.`),
        };
      }
      return { status: 200, body: { journeyId: j.journeyId, entries: this.runtime.getAuditTrail(j.journeyId) } };
    }

    // Counterfactual What-If: POST /journeys/{id}/what-if
    const whatIfMatch = path.match(/^\/journeys\/([^/]+)\/what-if$/);
    if (method === 'POST' && whatIfMatch?.[1]) {
      const j = this.runtime.getJourney(userId, whatIfMatch[1]) ?? this.runtime.getJourneyByIdAnyUser(whatIfMatch[1]);
      if (!j) {
        return {
          status: 404,
          body: createProblemDetails(404, 'Journey Not Found', `Journey '${whatIfMatch[1]}' not found.`),
        };
      }
      const override = req.body as WhatIfScenario;
      const station = getStationConfig(j.interchange);
      const custom = runWhatIf({ journey: j, station, nowIso: this.runtime.nowIso(), override });
      const baseline = runWhatIf({
        journey: j,
        station,
        nowIso: this.runtime.nowIso(),
        override: {
          ...override,
          label: 'Baseline (current)',
          leg1DelaySec: j.history[j.history.length - 1]?.leg1DelaySec ?? 0,
          leg2DelaySec: j.history[j.history.length - 1]?.leg2DelaySec ?? 0,
          liftOutage: j.liftOutageOverride,
          stepFree: j.profile.stepFree,
        },
      });
      const holdCase = runWhatIf({
        journey: j,
        station,
        nowIso: this.runtime.nowIso(),
        override: { ...override, label: 'If Operator Holds Leg 2', holdProbability: 0.8 },
      });
      return { status: 200, body: { custom, comparisons: [baseline, custom, holdCase] } };
    }

    // Single Journey GET / PATCH / DELETE
    const journeyMatch = path.match(/^\/journeys\/([^/]+)$/);
    if (journeyMatch?.[1]) {
      const jid = journeyMatch[1];

      if (method === 'GET') {
        const j = this.runtime.getJourney(userId, jid);
        if (!j) {
          // Strict multi-user isolation (Blueprint Phase 4 AC)
          const existsOther = this.runtime.getJourneyByIdAnyUser(jid);
          if (existsOther) {
            return {
              status: 403,
              body: createProblemDetails(403, 'Forbidden', `User '${userId}' cannot access another user's journey.`),
            };
          }
          return {
            status: 404,
            body: createProblemDetails(404, 'Journey Not Found', `Journey '${jid}' does not exist.`),
          };
        }
        return {
          status: 200,
          body: {
            ...j,
            station: getStationConfig(j.interchange),
            audit: this.runtime.getAuditTrail(jid).slice(0, 30),
          },
        };
      }

      if (method === 'PATCH') {
        const j = this.runtime.getJourney(userId, jid);
        if (!j) {
          return {
            status: 404,
            body: createProblemDetails(404, 'Journey Not Found', `Journey '${jid}' not found for user '${userId}'.`),
          };
        }
        const parsed = UpdateJourneyRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          return {
            status: 400,
            body: createProblemDetails(400, 'Invalid Update', parsed.error.message),
          };
        }
        const u = parsed.data;
        if (u.profile) j.profile = { ...j.profile, ...u.profile };
        if (u.notify) j.notify = { ...j.notify, ...u.notify };
        if (u.interchange) j.interchange = u.interchange;
        if (u.boardedDifferentTrain !== undefined) j.boardedDifferentTrain = u.boardedDifferentTrain;
        if (u.liftOutageOverride !== undefined) j.liftOutageOverride = u.liftOutageOverride;
        if (u.selectedAlternativeId !== undefined) j.selectedAlternativeId = u.selectedAlternativeId;
        if (u.status) j.status = u.status;

        if (u.platformOverride) {
          const leg = u.platformOverride.leg === 1 ? j.legs[0] : j.legs[1];
          leg.platform = u.platformOverride.platform;
          this.runtime.ingestEvent({
            source: 'simulator',
            eventId: `plat-${jid}-${Date.now()}`,
            serviceId: leg.serviceRef,
            serviceDate: leg.serviceDate ?? leg.depart.slice(0, 10),
            stopSeq: u.platformOverride.leg === 1 ? 2 : 1,
            stopCode: j.interchange,
            kind: 'platform',
            time: u.platformOverride.leg === 1 ? leg.arrive : leg.depart,
            delaySec: j.history[j.history.length - 1]?.leg1DelaySec ?? 0,
            platform: u.platformOverride.platform,
            status: 'delayed',
            sourceTs: this.runtime.nowIso(),
            version: 99,
            sourceQuality: 0.9,
          });
        }

        const { journey: evaluated } = this.runtime.evaluateAndDecide(j);
        return { status: 200, body: evaluated };
      }

      if (method === 'DELETE') {
        const deleted = this.runtime.deleteJourney(userId, jid);
        if (!deleted) {
          return {
            status: 404,
            body: createProblemDetails(404, 'Journey Not Found', `Journey '${jid}' not found.`),
          };
        }
        return { status: 204, body: null };
      }
    }

    return {
      status: 404,
      body: createProblemDetails(404, 'Route Not Found', `No handler for ${method} ${path}.`),
    };
  }
}
