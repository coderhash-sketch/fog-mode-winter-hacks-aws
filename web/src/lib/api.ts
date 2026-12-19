import type {
  AuditEntry,
  BenchmarkReport,
  CreateJourneyRequest,
  JourneyRecord,
  ScenarioDefinition,
  StationConfig,
  TelemetrySnapshot,
  UpdateJourneyRequest,
} from '@fog-mode/api-types';
import type {
  DelhiOriginCode,
  DelhiTrainRecord,
  IndiaRegion,
  PreDepartureBenchmarkReport,
  PreDepartureEvaluation,
  PreDepartureInput,
  PreDepartureTrainCatalogItem,
  TrainCategory,
  WhatIfResult,
  WhatIfScenario,
} from '@fog-mode/core';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '') || '/api';

export interface AuthSession {
  userId: string;
  name: string;
  token: string;
  role: string;
  tenantId?: string;
  zone?: string;
  division?: string;
}

export interface IncidentRecord {
  incidentId: string;
  tenantId: string;
  title: string;
  zone: string;
  division: string;
  stationCode: string;
  affectedServices: string[];
  detectedAt: string;
  source: string;
  dataConfidence: 'High' | 'Medium' | 'Low' | 'Unknown';
  dataMode: string;
  impactedJourneysCount: number;
  recommendedCommunication: string;
  recoveryOptions: string[];
  status: 'open' | 'acknowledged' | 'assigned' | 'escalated' | 'resolved';
  assignedTo?: string;
  notes: string[];
  history: Array<{ ts: string; actorId: string; actorRole: string; action: string; note: string }>;
}

export interface LeadRecord {
  leadId: string;
  organization: string;
  contact: string;
  buyerRole: string;
  industry: string;
  source: string;
  problemIdentified: string;
  stage: string;
  nextAction: string;
  followUpDate: string;
  notes: string;
  objections: string;
  competitors: string;
  budgetSignal: string;
  updatedAt: string;
  isExample: boolean;
}

export interface DemoRequestPayload {
  organization: string;
  name: string;
  workEmail: string;
  role: string;
  track: 'aws_partner' | 'railway_executive' | 'railway_technical' | 'passenger_experience';
  useCase: string;
  deploymentScale: string;
  preferredDate?: string;
  additionalNotes?: string;
  consent: true;
  website?: string;
}

class ApiClient {
  private token: string | null = null;
  private demoUser = 'meera';

  setSession(session: AuthSession | null) {
    this.token = session?.token ?? null;
    this.demoUser = session?.userId ?? 'meera';
  }

  getDemoUser() {
    return this.demoUser;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Demo-User': this.demoUser,
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
    };
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...headers, ...(init?.headers as any) } });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = data?.detail ?? data?.title ?? `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data as T;
  }

  getHealth() {
    return this.request<{ ok: boolean; mode: string; executionMode: string; isRealAwsCloud: boolean; ts: string }>('/health');
  }

  injectEvent(rawEvent: unknown) {
    return this.request<{ accepted: boolean; reason: string }>('/sim/inject-event', {
      method: 'POST',
      body: JSON.stringify({ rawEvent }),
    });
  }

  demoLogin(userId: string, name?: string) {
    return this.request<AuthSession>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ userId, name }),
    });
  }

  listJourneys(scope: 'mine' | 'all' = 'all') {
    return this.request<{ userId: string; journeys: JourneyRecord[] }>(`/journeys?scope=${scope}`);
  }

  getJourney(id: string) {
    return this.request<JourneyRecord & { station: StationConfig; audit: AuditEntry[] }>(`/journeys/${id}`);
  }

  createJourney(payload: CreateJourneyRequest) {
    return this.request<JourneyRecord>('/journeys', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateJourney(id: string, payload: UpdateJourneyRequest) {
    return this.request<JourneyRecord>(`/journeys/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  deleteJourney(id: string) {
    return this.request<void>(`/journeys/${id}`, { method: 'DELETE' });
  }

  getAudit(scope: 'mine' | 'all' = 'all') {
    return this.request<{ entries: Array<AuditEntry & { journeyLabel: string }> }>(`/audit?scope=${scope}`);
  }

  getTelemetry() {
    return this.request<{
      telemetry: TelemetrySnapshot;
      pipelineTrace: Array<{
        id: string;
        ts: string;
        stage: string;
        eventType: string;
        summary: string;
        status: string;
      }>;
      snsNotifications: Array<{
        id: string;
        ts: string;
        journeyId: string;
        userId: string;
        urgency: string;
        channels: string[];
        headline: string;
        explanation: string;
        stateHash: string;
        alternatives: JourneyRecord['alternatives'];
      }>;
      dlq: Array<{ ts: string; reason: string; raw: unknown }>;
      trainStates: Array<Record<string, unknown>>;
    }>('/telemetry');
  }

  getDynamoItems() {
    return this.request<{
      tableName: string;
      count: number;
      items: Array<{
        PK: string;
        SK: string;
        EntityType: string;
        GSI1PK?: string;
        GSI1SK?: string;
        GSI2PK?: string;
        GSI2SK?: string;
        TTL?: number;
        data: Record<string, unknown>;
      }>;
    }>('/dynamodb/items');
  }

  listScenarios() {
    return this.request<{ scenarios: ScenarioDefinition[] }>('/sim/scenarios');
  }

  runScenario(
    id: string,
    opts?: {
      faults?: {
        dropRate?: number;
        duplicateRate?: number;
        reorderRate?: number;
        extraDelaySec?: number;
        killFeedAfterIdx?: number;
        seed?: string;
      };
      userId?: string;
    }
  ) {
    return this.request<{
      runId: string;
      scenario: ScenarioDefinition;
      journey: JourneyRecord;
      faults: { droppedCount: number; duplicatedCount: number; reorderedCount: number; feedKilled: boolean };
      audit: AuditEntry[];
    }>(`/sim/scenarios/${id}/run`, {
      method: 'POST',
      body: JSON.stringify(opts ?? {}),
    });
  }

  setFeedOutage(outage: boolean) {
    return this.request<{ feedHealthy: boolean; mode: string; telemetry: TelemetrySnapshot }>('/sim/feed-outage', {
      method: 'POST',
      body: JSON.stringify({ outage }),
    });
  }

  runSweep(advanceMinutes = 0) {
    return this.request<{ swept: number; nowIso: string; telemetry: TelemetrySnapshot }>('/sim/sweep', {
      method: 'POST',
      body: JSON.stringify({ advanceMinutes }),
    });
  }

  injectMalformedEvent() {
    return this.request<{ accepted: boolean; reason: string }>('/sim/inject-event', {
      method: 'POST',
      body: JSON.stringify({ rawEvent: { bad: true } }),
    });
  }

  getBenchmark(params?: { runs?: number; seed?: string; fog?: number; refresh?: boolean }) {
    const q = new URLSearchParams();
    if (params?.runs) q.set('runs', String(params.runs));
    if (params?.seed) q.set('seed', params.seed);
    if (params?.fog !== undefined) q.set('fog', String(params.fog));
    if (params?.refresh) q.set('refresh', '1');
    const qs = q.toString();
    return this.request<BenchmarkReport>(`/sim/benchmarks${qs ? `?${qs}` : ''}`);
  }

  runWhatIf(journeyId: string, override: WhatIfScenario) {
    return this.request<{ custom: WhatIfResult; comparisons: WhatIfResult[] }>(`/journeys/${journeyId}/what-if`, {
      method: 'POST',
      body: JSON.stringify(override),
    });
  }

  runPropagation(weatherCorrelation: number, delayMeanSec: number) {
    return this.request<{
      jointReliabilityScore: number;
      naiveMarginalProduct: number;
      legResults: Array<{
        legId: string;
        serviceId: string;
        pSurvive: number;
        expectedDownstreamDelaySec: number;
        p90DownstreamDelaySec: number;
      }>;
      weatherCorrelation: number;
      samples: number;
    }>('/propagation', {
      method: 'POST',
      body: JSON.stringify({ weatherCorrelation, delayMeanSec }),
    });
  }

  listPreDepartureTrains() {
    return this.request<{ trains: PreDepartureTrainCatalogItem[]; dataSource: 'simulated' }>('/pre-departure/trains');
  }

  evaluatePreDeparture(payload: PreDepartureInput) {
    return this.request<PreDepartureEvaluation>('/pre-departure/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  evaluatePreDepartureModels(trainNumber: string) {
    return this.request<PreDepartureBenchmarkReport>(`/pre-departure/evaluate-models?train=${encodeURIComponent(trainNumber)}`);
  }

  queryDelhiCatalogue(params: {
    q?: string;
    origin?: DelhiOriginCode | 'ALL';
    region?: IndiaRegion | 'ALL';
    category?: TrainCategory | 'ALL';
    sort?: 'dep' | 'duration' | 'distance' | 'name';
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.origin) qs.set('origin', params.origin);
    if (params.region) qs.set('region', params.region);
    if (params.category) qs.set('category', params.category);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return this.request<{
      items: DelhiTrainRecord[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      summary: {
        totalTrains: number;
        uniqueOrigins: number;
        uniqueDestinations: number;
        regionsCovered: number;
        liveDataSupported: number;
        historicalSimulatedOnly: number;
        unverifiedCount: number;
        byRegion: Record<string, number>;
        byOrigin: Record<string, number>;
      };
    }>(`/pre-departure/catalogue?${qs.toString()}`);
  }

  comparePreDepartureTrains(trainNumbers: string[], travelDurationMin = 180, stationBufferMin = 45) {
    return this.request<{
      comparisons: Array<{
        trainNumber: string;
        record?: DelhiTrainRecord;
        evaluation: PreDepartureEvaluation;
      }>;
    }>('/pre-departure/compare', {
      method: 'POST',
      body: JSON.stringify({ trainNumbers, travelDurationMin, stationBufferMin }),
    });
  }

  // ---------- Enterprise, Incidents, Demo Requests, Founder CRM & Docs ----------
  getEnterpriseOverview() {
    return this.request<{
      dataMode: string;
      isDemonstrationData: boolean;
      actor: { userId: string; name: string; role: string; tenantId: string; zone?: string; division?: string };
      kpis: {
        journeysMonitored: number;
        trainsMonitored: number;
        catalogueTrainsAvailable: number;
        elevatedRiskPassengers: number;
        atRiskConnections: number;
        highRiskDepartures: number;
        activeDisruptions: number;
        alertsDelivered: number;
        alertsSuppressed: number;
        alertsDeduped: number;
        operatorAcknowledged: number;
        dlqCount: number;
        avgDataFreshnessSec: number;
        feedHealthy: boolean;
        p95LatencyMs: number;
      };
      journeys: JourneyRecord[];
      incidents: IncidentRecord[];
      snsNotifications: Array<Record<string, any>>;
      operatorAudit: Array<{
        id: string;
        ts: string;
        actorId: string;
        actorRole: string;
        tenantId: string;
        category: string;
        resourceId: string;
        action: string;
        summary: string;
      }>;
    }>('/enterprise/overview');
  }

  listIncidents(params?: { zone?: string; status?: string }) {
    const q = new URLSearchParams();
    if (params?.zone) q.set('zone', params.zone);
    if (params?.status) q.set('status', params.status);
    const qs = q.toString();
    return this.request<{ items: IncidentRecord[]; total: number }>(`/incidents${qs ? `?${qs}` : ''}`);
  }

  createIncident(payload: {
    title: string;
    zone: string;
    division: string;
    stationCode: string;
    affectedServices: string[];
    recommendedCommunication: string;
    recoveryOptions?: string[];
    dataConfidence?: 'High' | 'Medium' | 'Low' | 'Unknown';
    note?: string;
  }) {
    return this.request<IncidentRecord>('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateIncident(id: string, payload: { action: 'acknowledge' | 'assign' | 'escalate' | 'resolve' | 'note'; assignedTo?: string; note?: string }) {
    return this.request<IncidentRecord>(`/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  submitDemoRequest(payload: DemoRequestPayload) {
    return this.request<{ id: string; createdAt: string; notificationStatus: string; honestyNote: string }>('/demo-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listDemoRequests() {
    return this.request<{ items: Array<DemoRequestPayload & { id: string; createdAt: string; notificationStatus: string }> }>('/demo-requests');
  }

  listLeads() {
    return this.request<{ items: LeadRecord[] }>('/crm/leads');
  }

  createLead(payload: Partial<LeadRecord> & { organization: string; contact: string; buyerRole: string; industry: string }) {
    return this.request<LeadRecord>('/crm/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateLead(id: string, payload: Partial<LeadRecord>) {
    return this.request<LeadRecord>(`/crm/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  listDocs() {
    return this.request<{ docs: Array<{ name: string; category: string; sizeBytes: number }> }>('/docs/list');
  }

  async fetchDocContent(name: string): Promise<string> {
    const res = await fetch(`${API_BASE}/docs/file?name=${encodeURIComponent(name)}`, {
      headers: { 'X-Demo-User': this.demoUser },
    });
    if (!res.ok) throw new Error(`Unable to fetch ${name}`);
    return res.text();
  }

  async downloadAuditExport(format: 'json' | 'csv' = 'json'): Promise<string> {
    const res = await fetch(`${API_BASE}/enterprise/audit/export?format=${format}`, {
      headers: { 'X-Demo-User': this.demoUser },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: Unable to export audit`);
    return res.text();
  }
}

export const api = new ApiClient();
