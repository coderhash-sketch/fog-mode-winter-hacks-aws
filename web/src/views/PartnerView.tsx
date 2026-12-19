import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Server,
  Shield,
  Sliders,
} from 'lucide-react';
import { api } from '../lib/api';

type ArchState = 'deployed' | 'implemented' | 'proposed';

interface ArchNode {
  id: string;
  name: string;
  group: string;
  state: ArchState;
  purpose: string;
  whyNeeded: string;
  dataFlow: string;
  failureHandling: string;
  security: string;
  owner: string;
}

const ARCH_NODES: ArchNode[] = [
  {
    id: 'providers',
    name: 'Railway Data Providers',
    group: 'Ingestion',
    state: 'implemented',
    purpose: 'Normalized adapter layer (OfficialRailwayProvider, Authorized3P, Historical, Synthetic).',
    whyNeeded: 'Decouples probabilistic engine from vendor-specific APIs and enforces strict UTC provenance.',
    dataFlow: 'In: external rail feeds / synthetic events · Out: canonical TrainStateEvent',
    failureHandling: 'Degrades honestly to SCHEDULE-ONLY / Unknown; never assumes missing data means on-time.',
    security: 'API keys stored outside code; zero unauthorized scraping.',
    owner: 'Customer / Licensed Data Partner',
  },
  {
    id: 'eb',
    name: 'Amazon EventBridge',
    group: 'Event Bus',
    state: 'implemented',
    purpose: 'Central event router decoupling ingestion, risk evaluation, and notification policy.',
    whyNeeded: 'Enables replayable event schemas and easy addition of future consumers (BI, CRM, ops).',
    dataFlow: 'In: TrainUpdated / RiskChanged / AlertDecided · Out: SQS queues & targets',
    failureHandling: 'Archive/replay capable; rule-level dead-letter targets configured in CDK.',
    security: 'IAM least-privilege put/consume policies; TLS in transit.',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'sqs',
    name: 'Amazon SQS + DLQ',
    group: 'Buffering',
    state: 'implemented',
    purpose: 'Backpressure buffering and poison-message isolation.',
    whyNeeded: 'Absorbs winter fog disruption bursts without overwhelming Lambda or DynamoDB.',
    dataFlow: 'In: EventBridge batches · Out: Lambda workers (failures → DLQ)',
    failureHandling: 'Exponential retries + redrive policy to DLQ (verified in local pipeline test).',
    security: 'Queue encryption; VPC/IAM scoped access.',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'lambda',
    name: 'AWS Lambda Services',
    group: 'Compute',
    state: 'implemented',
    purpose: 'Stateless handlers: ingest, evaluate, policy, recovery, sweeper, journey-api.',
    whyNeeded: 'Scale-to-zero cost profile with automatic concurrency scaling during fog events.',
    dataFlow: 'In: SQS / HTTP API · Out: DynamoDB writes + domain events',
    failureHandling: 'Idempotent handlers, canary weighted aliases defined in CDK.',
    security: 'Scoped execution role per function; zero AWS keys in frontend.',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'ddb',
    name: 'Amazon DynamoDB (Single-Table)',
    group: 'Persistence',
    state: 'implemented',
    purpose: 'Stores journeys, WatchIndex fan-out, TrainState, AlertLedger, Audit, TTL.',
    whyNeeded: 'Predictable single-digit ms reads and conditional writes for monotonic versioning.',
    dataFlow: 'In: conditional puts · Out: GSI1 stale bucket & GSI2 user-status queries',
    failureHandling: 'Point-in-time recovery (PITR) & monotonic version conditional expressions.',
    security: 'KMS encryption at rest; tenant PK prefix isolation.',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'sns',
    name: 'Amazon SNS',
    group: 'Notifications',
    state: 'implemented',
    purpose: 'Fan-out alert delivery to email, SMS (where authorized), and downstream webhooks.',
    whyNeeded: 'Managed retry/delivery semantics decoupled from evaluation latency.',
    dataFlow: 'In: AlertDecided (deduped) · Out: passenger / ops subscriptions',
    failureHandling: 'Delivery failure logging; retry policies; browser Web Push works locally.',
    security: 'Topic policies & encrypted topics; consent tracked before subscribing.',
    owner: 'Fog Mode Platform (local ledger active; AWS deploy pending)',
  },
  {
    id: 'apigw',
    name: 'API Gateway + Cognito',
    group: 'Edge & Auth',
    state: 'implemented',
    purpose: 'HTTP API Gateway with Cognito JWT authorizer.',
    whyNeeded: 'Authenticates passenger, operator, executive, and admin sessions safely.',
    dataFlow: 'In: HTTPS client requests · Out: Lambda proxy integrations',
    failureHandling: 'Stage throttling & structured RFC 7807 Problem Details errors.',
    security: 'JWT validation, RBAC claims, CORS allow-list (local dev emulates JWT).',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'obs',
    name: 'CloudWatch + X-Ray + S3',
    group: 'Observability',
    state: 'implemented',
    purpose: 'Structured JSON logs, alarms, traces, benchmark & audit archives.',
    whyNeeded: 'Auditable SLAs, freshness alarms, and historical dataset storage.',
    dataFlow: 'In: Lambda logs/metrics · Out: dashboards & budget alerts ($15/mo CDK)',
    failureHandling: 'Alarms trigger on DLQ > 0 and heartbeat staleness.',
    security: 'S3 Block Public Access + lifecycle policies.',
    owner: 'Fog Mode Platform (CDK defined, not yet deployed)',
  },
  {
    id: 'waf',
    name: 'AWS WAF & Secrets Manager',
    group: 'Enterprise Hardening',
    state: 'proposed',
    purpose: 'Edge bot/DDoS protection and automated rotation for licensed railway API keys.',
    whyNeeded: 'Mandatory for public government/enterprise production deployments.',
    dataFlow: 'In: edge traffic / secret fetches · Out: filtered requests / runtime secrets',
    failureHandling: 'Managed rule groups & cached secret failover.',
    security: 'Zero static secrets, automated rotation, IP rate limiting.',
    owner: 'Proposed for Production Hardening',
  },
  {
    id: 'ecs',
    name: 'ECS Fargate (Stream Consumer)',
    group: 'Streaming',
    state: 'proposed',
    purpose: 'Long-lived Kafka/ActiveMQ consumer for push feeds such as UK Darwin RDM.',
    whyNeeded: 'Lambda is unsuitable for persistent stateful broker TCP sessions.',
    dataFlow: 'In: push broker stream · Out: canonical events → EventBridge',
    failureHandling: 'Auto-restart tasks, consumer group offsets, CloudWatch health checks.',
    security: 'Private subnet, task IAM role, encrypted broker TLS.',
    owner: 'Proposed when licensed live push feed is onboarded',
  },
];

const STATE_BADGE: Record<ArchState, { label: string; cls: string }> = {
  deployed: { label: 'Deployed & verified', cls: 'border-emerald-600/30 bg-emerald-500/10 text-emerald-700' },
  implemented: { label: 'Implemented (CDK, not deployed)', cls: 'border-blue-600/30 bg-blue-500/10 text-blue-700' },
  proposed: { label: 'Proposed', cls: 'border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

export function PartnerView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [selectedNode, setSelectedNode] = useState<ArchNode>(ARCH_NODES[1]!);
  const [docs, setDocs] = useState<Array<{ name: string; category: string; sizeBytes: number }>>([]);
  const [docPreview, setDocPreview] = useState<{ name: string; content: string } | null>(null);

  // Interactive AWS Workload Calculator inputs
  const [trains, setTrains] = useState(500);
  const [updatesPerTrainDay, setUpdatesPerTrainDay] = useState(120);
  const [dailyJourneys, setDailyJourneys] = useState(25000);
  const [eventsPerJourney, setEventsPerJourney] = useState(10);
  const [divisions, setDivisions] = useState(5);
  const [retentionDays, setRetentionDays] = useState(90);
  const [notifRatio, setNotifRatio] = useState(0.18);

  useEffect(() => {
    api.listDocs().then((res) => setDocs(res.docs)).catch(() => {});
  }, []);

  // Transparent illustrative workload math (NOT an official AWS price quote)
  const monthlyIngestEvents = trains * updatesPerTrainDay * 30;
  const monthlyJourneyEvents = dailyJourneys * eventsPerJourney * 30;
  const totalMonthlyEvents = monthlyIngestEvents + monthlyJourneyEvents;
  const monthlyNotifs = Math.round(dailyJourneys * notifRatio * 30);
  const storageGb = Number((((monthlyIngestEvents * 1.1 + monthlyJourneyEvents * 1.8) * (retentionDays / 30)) / (1024 * 1024)).toFixed(2));
  const estLowUsd = Math.round(totalMonthlyEvents / 1_000_000 * 3.8 + monthlyNotifs / 100_000 * 1.2 + storageGb * 0.25 + divisions * 12 + 25);
  const estHighUsd = Math.round(estLowUsd * 2.1 + 80);

  const downloadDoc = async (name: string) => {
    const content = await api.fetchDocContent(name);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewDoc = async (name: string) => {
    const content = await api.fetchDocContent(name);
    setDocPreview({ name, content });
  };

  const awsDocs = docs.filter((d) => d.category === 'AWS' || d.category === 'Technical');

  return (
    <div className="space-y-8">
      {/* Solution Overview */}
      <section className="enterprise-surface p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hud-label">Fog Mode Partner · AWS & Enterprise Solution Showcase</span>
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Not yet APN Validated · Partner Discovery Stage
              </span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
              Serverless, event-driven railway journey intelligence built for AWS
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              AWS is Fog Mode’s preferred cloud infrastructure and potential go-to-market partner — not a customer that
              has already purchased the product. Every component below honestly distinguishes <strong>deployed</strong>,{' '}
              <strong>implemented in CDK (not yet deployed)</strong>, and <strong>proposed</strong> capabilities.
            </p>
          </div>
          <button onClick={() => onNavigate('demo')} className="btn-primary keep-white">
            Book AWS Partner Discovery
          </button>
        </div>
      </section>

      {/* Interactive 3-State Architecture Explorer */}
      <section className="enterprise-surface space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="hud-label">Interactive AWS Architecture Explorer</div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
              Click any component to inspect data flow, resilience & deployment status
            </h2>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] font-mono font-semibold">
            <span className={`rounded-full border px-2.5 py-0.5 ${STATE_BADGE.deployed.cls}`}>0 Deployed</span>
            <span className={`rounded-full border px-2.5 py-0.5 ${STATE_BADGE.implemented.cls}`}>8 Implemented (CDK)</span>
            <span className={`rounded-full border px-2.5 py-0.5 ${STATE_BADGE.proposed.cls}`}>2 Proposed</span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            {ARCH_NODES.map((node) => {
              const active = selectedNode.id === node.id;
              return (
                <button
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 bg-slate-50/70 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">{node.group}</span>
                    <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold ${STATE_BADGE[node.state].cls}`}>
                      {STATE_BADGE[node.state].label}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    {node.group === 'Compute' ? <Cpu className="h-4 w-4 text-blue-600" /> :
                     node.group === 'Persistence' ? <Server className="h-4 w-4 text-cyan-600" /> :
                     node.group === 'Edge & Auth' || node.group === 'Enterprise Hardening' ? <Shield className="h-4 w-4 text-emerald-600" /> :
                     <Cloud className="h-4 w-4 text-blue-600" />}
                    {node.name}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="enterprise-muted space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{selectedNode.name}</h3>
              <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold ${STATE_BADGE[selectedNode.state].cls}`}>
                {STATE_BADGE[selectedNode.state].label}
              </span>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <div><strong>What it does:</strong> {selectedNode.purpose}</div>
              <div><strong>Why it is needed:</strong> {selectedNode.whyNeeded}</div>
              <div><strong>Data flow:</strong> {selectedNode.dataFlow}</div>
              <div><strong>Failure handling:</strong> {selectedNode.failureHandling}</div>
              <div><strong>Security controls:</strong> {selectedNode.security}</div>
              <div><strong>Operational responsibility:</strong> {selectedNode.owner}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive AWS Workload Calculator */}
      <section className="enterprise-surface space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="hud-label flex items-center gap-1.5"><Sliders className="h-3.5 w-3.5" /> AWS Business Value & Workload Sizing</div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
              Interactive Workload Calculator (Illustrative Estimates Only)
            </h2>
          </div>
          <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
            NOT an official AWS price quote
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: 'Monitored Trains', val: trains, set: setTrains, min: 50, max: 5000, step: 50 },
              { label: 'Updates / Train / Day', val: updatesPerTrainDay, set: setUpdatesPerTrainDay, min: 20, max: 500, step: 10 },
              { label: 'Daily Passenger Journeys', val: dailyJourneys, set: setDailyJourneys, min: 1000, max: 500000, step: 1000 },
              { label: 'Events / Journey', val: eventsPerJourney, set: setEventsPerJourney, min: 2, max: 40, step: 1 },
              { label: 'Railway Divisions', val: divisions, set: setDivisions, min: 1, max: 70, step: 1 },
              { label: 'Retention (Days)', val: retentionDays, set: setRetentionDays, min: 7, max: 365, step: 7 },
            ].map((f) => (
              <label key={f.label} className="block space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{f.label}</span>
                  <span className="font-mono font-bold text-blue-600">{f.val.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={f.val}
                  onChange={(e) => f.set(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            ))}
            <label className="block space-y-1 text-xs sm:col-span-2">
              <div className="flex justify-between">
                <span className="font-medium text-slate-700 dark:text-slate-300">Notification Trigger Rate (% of journeys)</span>
                <span className="font-mono font-bold text-blue-600">{Math.round(notifRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.8}
                step={0.01}
                value={notifRatio}
                onChange={(e) => setNotifRatio(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="enterprise-muted p-4">
              <div className="hud-label">Est. Event Volume / Mo</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums">{(totalMonthlyEvents / 1_000_000).toFixed(2)}M</div>
            </div>
            <div className="enterprise-muted p-4">
              <div className="hud-label">Est. Storage (Hot + Archive)</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums">{storageGb} GB</div>
            </div>
            <div className="enterprise-muted p-4">
              <div className="hud-label">Est. Lambda Invocations</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums">{(totalMonthlyEvents * 1.4 / 1_000_000).toFixed(2)}M</div>
            </div>
            <div className="enterprise-muted p-4">
              <div className="hud-label">Est. Notifications / Mo</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums">{monthlyNotifs.toLocaleString()}</div>
            </div>
            <div className="col-span-2 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
              <div className="hud-label text-blue-700 dark:text-blue-300">Illustrative AWS Infrastructure Range / Month</div>
              <div className="mt-1 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                ${estLowUsd.toLocaleString()} – ${estHighUsd.toLocaleString()} / mo
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                Assumes on-demand EventBridge + SQS + Lambda + DynamoDB + SNS in one region. Excludes SMS carrier fees,
                data licensing, WAF/ECS additions, and support plans. Verify with AWS Pricing Calculator before budgeting.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* AWS Partnership Readiness Tracker */}
      <section className="enterprise-surface space-y-4 p-6">
        <div>
          <div className="hud-label">AWS Partnership Readiness Tracker (Honest Status)</div>
          <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
            Progression: APN → Marketplace GA → Automated FTR → ISV Accelerate
          </h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            { item: 'AWS Partner Network (APN) Registration', status: 'Not Started', note: 'Register company entity first.' },
            { item: 'AWS Partner Central Account', status: 'Not Started', note: 'Required for Software Path & ACE.' },
            { item: 'Software Path Enrollment', status: 'Planned', note: 'Fits SaaS architecture cleanly.' },
            { item: 'AWS Marketplace SaaS Listing (GA)', status: 'Planned', note: 'Prerequisite for running automated FTR.' },
            { item: 'Foundational Technical Review (FTR)', status: 'Docs Ready', note: 'Automated WAFR / SOC 2 Type II submission (valid 1 yr).' },
            { item: 'Security & Architecture Docs', status: 'Complete', note: 'Available in Enablement Kit below.' },
            { item: 'Public Customer References', status: 'Pending Pilot', note: 'Do not fabricate references.' },
            { item: 'ACE Opportunity Readiness', status: 'Not Started', note: 'Requires active APN participation.' },
            { item: 'ISV Accelerate Eligibility', status: 'Future Milestone', note: 'Requires Validated status, FTR, Marketplace GA, & ACE traction.' },
          ].map((r) => (
            <div key={r.item} className="enterprise-muted p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">{r.item}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ${
                  r.status === 'Complete' ? 'bg-emerald-500/15 text-emerald-700' :
                  r.status === 'Docs Ready' ? 'bg-blue-500/15 text-blue-700' :
                  'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}>{r.status}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{r.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Downloadable AWS Sales Enablement Kit */}
      <section className="enterprise-surface space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="hud-label flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" /> AWS Sales Enablement & Technical Kit</div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
              Real downloadable documentation from the repository
            </h2>
          </div>
          <span className="text-xs text-slate-500">{awsDocs.length} AWS & Technical docs available</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {awsDocs.map((d) => (
            <div key={d.name} className="enterprise-muted flex flex-col justify-between gap-3 p-4">
              <div>
                <div className="font-mono text-[10px] text-slate-500">{d.category} · {(d.sizeBytes / 1024).toFixed(1)} KB</div>
                <div className="mt-1 break-all font-mono text-xs font-semibold text-slate-900 dark:text-white">{d.name}</div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => previewDoc(d.name)} className="btn-ghost flex-1 py-1.5">
                  <ExternalLink className="h-3 w-3" /> Preview
                </button>
                <button onClick={() => downloadDoc(d.name)} className="btn-cyber flex-1 py-1.5">
                  <Download className="h-3 w-3" /> Download
                </button>
              </div>
            </div>
          ))}
        </div>

        {docPreview && (
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-xs font-bold">{docPreview.name}</span>
              <button onClick={() => setDocPreview(null)} className="btn-ghost py-1">Close</button>
            </div>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
              {docPreview.content}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
