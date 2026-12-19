import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { DdbKeys } from '@fog-mode/api-types';
import type { StoragePort } from '@fog-mode/shared';

export type EnterpriseRole =
  | 'platform_admin'
  | 'railway_org_admin'
  | 'division_admin'
  | 'station_operator'
  | 'analyst'
  | 'executive_readonly'
  | 'passenger';

export interface AuthContext {
  userId: string;
  name: string;
  role: EnterpriseRole;
  tenantId: string;
  zone?: string;
  division?: string;
}

export const DEMO_USERS: Record<string, Omit<AuthContext, 'userId'>> = {
  meera: { name: 'Meera Sharma', role: 'passenger', tenantId: 'tenant-ir-nr' },
  asha: { name: 'Asha Patel', role: 'passenger', tenantId: 'tenant-ir-nr' },
  rohan: { name: 'Rohan Verma', role: 'passenger', tenantId: 'tenant-ir-nr' },
  'station-pryj': {
    name: 'Prayagraj Station Ops',
    role: 'station_operator',
    tenantId: 'tenant-ir-ncr',
    zone: 'North Central Railway',
    division: 'Prayagraj',
  },
  'drm-nr': {
    name: 'Delhi Division DRM Office',
    role: 'division_admin',
    tenantId: 'tenant-ir-nr',
    zone: 'Northern Railway',
    division: 'Delhi',
  },
  'analyst-ir': {
    name: 'Railway Analytics Lead',
    role: 'analyst',
    tenantId: 'tenant-ir-nr',
    zone: 'Northern Railway',
  },
  'exec-ir': {
    name: 'Zonal Executive (Read-Only)',
    role: 'executive_readonly',
    tenantId: 'tenant-ir-nr',
    zone: 'Northern Railway',
  },
  admin: {
    name: 'Platform Admin / Founder',
    role: 'platform_admin',
    tenantId: 'tenant-platform',
    zone: 'All Zones',
    division: 'All Divisions',
  },
  founder: {
    name: 'Fog Mode Founder',
    role: 'platform_admin',
    tenantId: 'tenant-platform',
    zone: 'All Zones',
    division: 'All Divisions',
  },
};

export function resolveAuthContext(userId: string, headerRole?: string, headerTenant?: string): AuthContext {
  const cleanId = userId.toLowerCase();
  const preset = DEMO_USERS[cleanId];
  if (preset) {
    return {
      userId: cleanId,
      ...preset,
      // Allow explicit header narrowing only in tests if needed; never elevate passenger via header
      ...(headerTenant && preset.role === 'platform_admin' ? { tenantId: headerTenant } : {}),
    };
  }
  return {
    userId: cleanId,
    name: userId,
    role: (headerRole as EnterpriseRole) === 'platform_admin' ? 'passenger' : 'passenger',
    tenantId: headerTenant ?? 'tenant-ir-nr',
  };
}

export function canAccessEnterprise(role: EnterpriseRole): boolean {
  return role !== 'passenger';
}

export function canMutateIncidents(role: EnterpriseRole): boolean {
  return ['platform_admin', 'railway_org_admin', 'division_admin', 'station_operator'].includes(role);
}

export function canAccessFounderCrm(role: EnterpriseRole): boolean {
  return role === 'platform_admin';
}

// ---------- Incident Workspace ----------
export type IncidentStatus = 'open' | 'acknowledged' | 'assigned' | 'escalated' | 'resolved';

export interface IncidentHistoryItem {
  ts: string;
  actorId: string;
  actorRole: EnterpriseRole;
  action: string;
  note: string;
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
  dataMode: 'SIMULATED' | 'HISTORICAL' | 'LIVE VERIFIED' | 'STALE' | 'UNAVAILABLE';
  impactedJourneysCount: number;
  recommendedCommunication: string;
  recoveryOptions: string[];
  status: IncidentStatus;
  assignedTo?: string;
  notes: string[];
  history: IncidentHistoryItem[];
}

export const CreateIncidentSchema = z.object({
  title: z.string().min(4).max(160),
  zone: z.string().min(2).max(80),
  division: z.string().min(2).max(80),
  stationCode: z.string().min(2).max(10),
  affectedServices: z.array(z.string()).min(1).max(12),
  recommendedCommunication: z.string().min(5).max(500),
  recoveryOptions: z.array(z.string()).default([]),
  dataConfidence: z.enum(['High', 'Medium', 'Low', 'Unknown']).default('Medium'),
  note: z.string().max(500).optional(),
});

export const UpdateIncidentSchema = z.object({
  action: z.enum(['acknowledge', 'assign', 'escalate', 'resolve', 'note']),
  assignedTo: z.string().max(100).optional(),
  note: z.string().max(500).optional(),
});

// ---------- Demo Requests ----------
export const DemoRequestSchema = z.object({
  organization: z.string().min(2).max(140),
  name: z.string().min(2).max(100),
  workEmail: z.string().email().max(160),
  role: z.string().min(2).max(100),
  track: z.enum([
    'aws_partner',
    'railway_executive',
    'railway_technical',
    'passenger_experience',
  ]),
  useCase: z.string().min(5).max(600),
  deploymentScale: z.string().min(2).max(120),
  preferredDate: z.string().max(40).optional(),
  additionalNotes: z.string().max(1000).optional(),
  consent: z.literal(true),
  website: z.string().max(0).optional(), // honeypot spam protection
});

export interface DemoRequestRecord {
  id: string;
  createdAt: string;
  organization: string;
  name: string;
  workEmail: string;
  role: string;
  track: string;
  useCase: string;
  deploymentScale: string;
  preferredDate?: string;
  additionalNotes?: string;
  notificationStatus: 'queued_local_only';
}

// ---------- Founder CRM Leads ----------
export const LEAD_STAGES = [
  'Research',
  'Prospect identified',
  'Initial outreach',
  'Discovery meeting',
  'Technical demonstration',
  'Pilot discussion',
  'Proposal submitted',
  'Technical evaluation',
  'Commercial evaluation',
  'Negotiation',
  'Won',
  'Lost',
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

export interface LeadRecord {
  leadId: string;
  organization: string;
  contact: string;
  buyerRole: string;
  industry: string;
  source: string;
  problemIdentified: string;
  stage: LeadStage;
  nextAction: string;
  followUpDate: string;
  notes: string;
  objections: string;
  competitors: string;
  budgetSignal: string;
  updatedAt: string;
  isExample: boolean;
}

export const CreateLeadSchema = z.object({
  organization: z.string().min(2).max(140),
  contact: z.string().min(2).max(100),
  buyerRole: z.string().min(2).max(100),
  industry: z.string().min(2).max(80),
  source: z.string().max(100).default('Direct Research'),
  problemIdentified: z.string().max(400).default(''),
  stage: z.enum(LEAD_STAGES).default('Research'),
  nextAction: z.string().max(300).default('Complete discovery brief'),
  followUpDate: z.string().max(30).default('2027-01-10'),
  notes: z.string().max(1000).default(''),
  objections: z.string().max(500).default(''),
  competitors: z.string().max(300).default('In-house NTES / manual comms'),
  budgetSignal: z.string().max(200).default('Unqualified'),
});

export const UpdateLeadSchema = CreateLeadSchema.partial();

// ---------- Enterprise Operator Audit Entry ----------
export interface OperatorAuditRecord {
  id: string;
  ts: string;
  actorId: string;
  actorRole: EnterpriseRole;
  tenantId: string;
  category: 'incident' | 'demo_request' | 'crm' | 'rbac' | 'config';
  resourceId: string;
  action: string;
  summary: string;
}

export class EnterpriseStore {
  readonly incidents: IncidentRecord[] = [];
  readonly demoRequests: DemoRequestRecord[] = [];
  readonly leads: LeadRecord[] = [];
  readonly operatorAudit: OperatorAuditRecord[] = [];
  private readonly storage?: StoragePort;
  private seq = 0;

  constructor(storage?: StoragePort) {
    this.storage = storage;
    this.seedDefaults();
  }

  /** Persist an incident record using the shared single-table DdbKeys schema. */
  async persistIncident(inc: IncidentRecord): Promise<void> {
    if (!this.storage) return;
    await this.storage.putItem({
      ...DdbKeys.incident(inc.tenantId, inc.incidentId),
      EntityType: 'Incident',
      data: inc as unknown as Record<string, unknown>,
    });
  }

  /** Persist a demo request using single-table DdbKeys schema (conditional idempotent put). */
  async persistDemoRequest(rec: DemoRequestRecord): Promise<boolean> {
    if (!this.storage) return true;
    return this.storage.putItemIfAbsent({
      ...DdbKeys.demoRequest(rec.id),
      EntityType: 'DemoRequest',
      data: rec as unknown as Record<string, unknown>,
    });
  }

  /** Persist a CRM lead using single-table DdbKeys schema. */
  async persistLead(lead: LeadRecord): Promise<void> {
    if (!this.storage) return;
    await this.storage.putItem({
      ...DdbKeys.lead(lead.leadId),
      EntityType: 'Lead',
      data: lead as unknown as Record<string, unknown>,
    });
  }

  /** Persist an operator audit entry using single-table DdbKeys schema. */
  async persistOperatorAudit(rec: OperatorAuditRecord): Promise<void> {
    if (!this.storage) return;
    await this.storage.putItem({
      ...DdbKeys.operatorAudit(rec.tenantId, rec.ts, rec.id),
      EntityType: 'OperatorAudit',
      TTL: Math.floor(Date.now() / 1000) + 180 * 86400,
      data: rec as unknown as Record<string, unknown>,
    });
  }

  /** Hydrate incidents, demo requests, and leads from single-table StoragePort (used in AWS mode). */
  async loadFromStorage(tenantIds: string[] = ['tenant-ir-nr', 'tenant-ir-ncr', 'tenant-platform']): Promise<void> {
    if (!this.storage) return;
    const loadedIncidents: IncidentRecord[] = [];
    for (const tid of tenantIds) {
      const items = await this.storage.queryPrefix(`TENANT#${tid}`, 'INCIDENT#');
      for (const it of items) loadedIncidents.push(it.data as unknown as IncidentRecord);
    }
    if (loadedIncidents.length > 0) {
      this.incidents.length = 0;
      this.incidents.push(...loadedIncidents);
    }
    const demos = await this.storage.queryPrefix('DEMO#ALL', 'REQ#');
    if (demos.length > 0) {
      this.demoRequests.length = 0;
      this.demoRequests.push(...demos.map((d) => d.data as unknown as DemoRequestRecord));
    }
    const crm = await this.storage.queryPrefix('CRM#ALL', 'LEAD#');
    if (crm.length > 0) {
      this.leads.length = 0;
      this.leads.push(...crm.map((l) => l.data as unknown as LeadRecord));
    }
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.seq}`;
  }

  recordAudit(rec: Omit<OperatorAuditRecord, 'id' | 'ts'>): void {
    const entry: OperatorAuditRecord = {
      id: this.nextId('op'),
      ts: new Date().toISOString(),
      ...rec,
    };
    this.operatorAudit.unshift(entry);
    if (this.operatorAudit.length > 300) this.operatorAudit.length = 300;
    void this.persistOperatorAudit(entry);
  }

  private seedDefaults(): void {
    const now = '2026-12-19T18:10:00.000Z';
    this.incidents.push(
      {
        incidentId: 'INC-2026-0101',
        tenantId: 'tenant-ir-nr',
        title: 'Dense Fog Corridor Slowdown — Delhi → Prayagraj → Kanpur',
        zone: 'Northern Railway',
        division: 'Delhi',
        stationCode: 'NDLS',
        affectedServices: ['22436', '12418', '12302'],
        detectedAt: '2026-12-19T17:42:00.000Z',
        source: 'synthetic_simulation_provider',
        dataConfidence: 'Medium',
        dataMode: 'SIMULATED',
        impactedJourneysCount: 4,
        recommendedCommunication:
          'Demo advisory: Inform connecting passengers at PRYJ of elevated transfer risk and present verified onward options once official status confirms.',
        recoveryOptions: ['12417-ALT', '12301-ALT', '12801-ALT'],
        status: 'open',
        notes: ['Demo incident seeded for Enterprise Operations Console evaluation.'],
        history: [
          {
            ts: '2026-12-19T17:42:00.000Z',
            actorId: 'system-policy',
            actorRole: 'platform_admin',
            action: 'detected',
            note: 'Auto-created from fog correlation spike in simulated replay.',
          },
        ],
      },
      {
        incidentId: 'INC-2026-0102',
        tenantId: 'tenant-ir-ncr',
        title: 'Unverified Step-Free Lift Status — Prayagraj Junction FOB',
        zone: 'North Central Railway',
        division: 'Prayagraj',
        stationCode: 'PRYJ',
        affectedServices: ['22436', '12418'],
        detectedAt: '2026-12-19T17:55:00.000Z',
        source: 'station_accessibility_monitor',
        dataConfidence: 'Low',
        dataMode: 'SIMULATED',
        impactedJourneysCount: 1,
        recommendedCommunication:
          'Display "Availability unverified" for Lift B2 and advise step-free passengers to allow extra transfer buffer.',
        recoveryOptions: ['Ramp detour (+5 min)'],
        status: 'acknowledged',
        assignedTo: 'station-pryj',
        notes: ['Illustrative incident showing how missing lift telemetry propagates to transfer buffers.'],
        history: [
          {
            ts: '2026-12-19T17:55:00.000Z',
            actorId: 'station-pryj',
            actorRole: 'station_operator',
            action: 'acknowledge',
            note: 'Assigned inspection request (demo record).',
          },
        ],
      },
      {
        incidentId: 'INC-2026-0103',
        tenantId: 'tenant-ir-nr',
        title: 'Incoming Rake Turnaround Watch — 12560 Shiv Ganga Express',
        zone: 'Northern Railway',
        division: 'Delhi',
        stationCode: 'NDLS',
        affectedServices: ['12560', '12559'],
        detectedAt: now,
        source: 'pre_departure_engine',
        dataConfidence: 'Medium',
        dataMode: 'SIMULATED',
        impactedJourneysCount: 2,
        recommendedCommunication:
          'Issue "Recheck before leaving" watch notice only; do not advise skipping the train without official rescheduling.',
        recoveryOptions: ['22436', '12562'],
        status: 'open',
        notes: ['Probabilistic pre-departure demonstration alert.'],
        history: [
          {
            ts: now,
            actorId: 'system-policy',
            actorRole: 'platform_admin',
            action: 'detected',
            note: 'Incoming rake turnaround margin compressed below threshold in synthetic scenario.',
          },
        ],
      }
    );

    this.leads.push(
      {
        leadId: 'LEAD-EX-01',
        organization: 'Northern Railway — Delhi Division (Example Target)',
        contact: 'To be identified via RailTech portal',
        buyerRole: 'Sr. DOM / ADRM',
        industry: 'Indian Railways (Public Sector)',
        source: 'RailTech Policy Research',
        problemIdentified: 'Winter fog disruptions impacting passenger connection communication at NDLS/PRYJ/CNB.',
        stage: 'Research',
        nextAction: 'Prepare single-stage RailTech Policy 50:50 pilot brief.',
        followUpDate: '2027-01-15',
        notes: 'Illustrative sample lead — no active engagement or contract implied.',
        objections: 'Already have NTES; requires official CRIS data authorization.',
        competitors: 'Existing internal enquiry tools',
        budgetSignal: 'RailTech co-funding candidate (50:50)',
        updatedAt: now,
        isExample: true,
      },
      {
        leadId: 'LEAD-EX-02',
        organization: 'AWS Public Sector India (Example Partner Target)',
        contact: 'To be identified via APN registration',
        buyerRole: 'Partner Solutions Architect / Account Exec',
        industry: 'Cloud Infrastructure / Partner',
        source: 'AWS Software Path Strategy',
        problemIdentified: 'Showcasing event-driven serverless architecture for real-time transport intelligence.',
        stage: 'Prospect identified',
        nextAction: 'Complete APN Software Path enrollment and WAFR self-assessment.',
        followUpDate: '2027-01-20',
        notes: 'Illustrative partner tracking record — Fog Mode is NOT yet an AWS Validated Partner.',
        objections: 'Requires Marketplace listing before FTR & live customer references for ISV Accelerate.',
        competitors: 'In-house SI builds',
        budgetSignal: 'Partner discovery only',
        updatedAt: now,
        isExample: true,
      }
    );
  }

  // Documentation allow-list loader for real Sales Enablement & Procurement downloads
  listRepoDocs(): Array<{ name: string; category: string; sizeBytes: number }> {
    const root = this.findRepoRoot();
    if (!root) return [];
    const files = fs
      .readdirSync(root)
      .filter((f) => f.endsWith('.md') && /^[A-Z0-9_-]+\.md$/.test(f))
      .sort();
    return files.map((name) => {
      const stat = fs.statSync(path.join(root, name));
      const category = name.startsWith('AWS_')
        ? 'AWS'
        : name.startsWith('RAIL')
          ? 'Railway'
          : ['SALES_PLAYBOOK.md', 'AWS_OUTREACH_STRATEGY.md', 'RAILWAY_OUTREACH_STRATEGY.md', 'DISCOVERY_QUESTION_BANK.md', 'OBJECTION_HANDLING.md', 'DEMO_SCRIPT.md', 'FOLLOW_UP_TEMPLATES.md'].includes(name)
            ? 'Sales'
            : ['ENTERPRISE_ARCHITECTURE.md', 'MULTI_TENANT_DESIGN.md', 'SECURITY_MODEL.md', 'DEPLOYMENT_GUIDE.md', 'API_DOCUMENTATION.md', 'DATA_PROVENANCE.md', 'RELIABILITY_AND_SLA.md', 'KNOWN_LIMITATIONS.md'].includes(name)
              ? 'Technical'
              : 'Product & Strategy';
      return { name, category, sizeBytes: stat.size };
    });
  }

  readRepoDoc(name: string): string | null {
    if (!/^[A-Z0-9_-]+\.md$/.test(name)) return null;
    const root = this.findRepoRoot();
    if (!root) return null;
    const full = path.join(root, name);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf8');
  }

  private findRepoRoot(): string | null {
    let dir = process.cwd();
    for (let i = 0; i < 4; i += 1) {
      if (fs.existsSync(path.join(dir, 'PRODUCT_AUDIT.md')) || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
        return dir;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    return null;
  }
}
