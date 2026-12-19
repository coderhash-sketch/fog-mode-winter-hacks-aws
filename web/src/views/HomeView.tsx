import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Clock,
  Layers,
  Play,
  Route,
  ShieldCheck,
  TrainFront,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { JourneyRecord } from '@fog-mode/api-types';
import { DataStatusBadge } from '../components/ModeBadge';

interface HomeViewProps {
  onNavigate: (tab: string) => void;
  onOpenDetail: (journeyId: string) => void;
  onSwitchMode: (mode: 'passenger' | 'enterprise' | 'partner') => void;
  onRefresh: () => Promise<void>;
}

const DEMO_STEPS = [
  { id: 1, title: 'Operational update ingestion', desc: 'A +92 min delay update arrives for Train 22436 into Prayagraj (PRYJ) with source timestamp & version.' },
  { id: 2, title: 'Data freshness evaluation', desc: 'Engine validates source reliability, checks for duplicate/out-of-order versions, and computes update age.' },
  { id: 3, title: 'Prediction recalculation', desc: 'Seeded Monte Carlo (N=2,000) blends arrival uncertainty, transfer time, and connecting service delay.' },
  { id: 4, title: 'Connection survival probability', desc: 'Distinguishes P(survive) from P(miss) alongside a 90% credible interval and explicit risk category.' },
  { id: 5, title: 'Alert policy decision', desc: 'Hysteresis, cooldown, and stateHash deduplication verify whether notifying now helps the passenger.' },
  { id: 6, title: 'Alternative journey recommendation', desc: 'Ranks feasible onward services (e.g. 12417-ALT / 12301-ALT) on survival probability & extra delay.' },
  { id: 7, title: 'Passenger notification', desc: 'Dispatches actionable guidance via in-app / Browser Push (AWS SNS email/SMS ready after deploy).' },
  { id: 8, title: 'Enterprise dashboard update', desc: 'Operations console updates regional risk KPIs and tracks the disruption for division personnel.' },
  { id: 9, title: 'Decision audit trail', desc: 'Immutable record logs inputs, model version, probability, stateHash, and alert suppression/send proof.' },
];

export function HomeView({ onNavigate, onOpenDetail, onSwitchMode, onRefresh }: HomeViewProps) {
  const [demoMode, setDemoMode] = useState<'guided' | 'live'>('guided');
  const [activeStep, setActiveStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [demoJourney, setDemoJourney] = useState<JourneyRecord | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  const runLiveBackendDemo = async () => {
    setRunning(true);
    setDemoError(null);
    try {
      const res = await api.runScenario('delhi-fog', { userId: 'meera' });
      setDemoJourney(res.journey);
      setActiveStep(1);
      await onRefresh();
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Could not run demonstration against local API');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-12 pb-10">
      {/* Hero */}
      <section className="enterprise-surface overflow-hidden p-8 sm:p-12">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-blue-600/25 bg-blue-500/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                Predictive Journey Intelligence for Railways
              </span>
              <DataStatusBadge status="SIMULATED" detail="Prototype Demonstration" />
            </div>

            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Know the disruption before it disrupts the journey.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Fog Mode helps railway operators anticipate passenger journey disruption, predict connection risks, and
              deliver actionable passenger guidance before disruption becomes a missed journey.
            </p>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              An intelligence layer connecting historical patterns, operational updates, probabilistic predictions, and
              recovery recommendations. <strong>Not a replacement</strong> for signalling, dispatch, interlocking, or
              official railway control systems.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <button onClick={() => onNavigate('journeys')} className="btn-primary keep-white px-5 py-2.5 text-sm">
                Explore the platform <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={() => onNavigate('demo')} className="btn-cyber px-5 py-2.5 text-sm">
                Request a demo
              </button>
              <button onClick={() => onSwitchMode('partner')} className="btn-ghost px-5 py-2.5 text-sm">
                View AWS architecture
              </button>
              <button onClick={() => onNavigate('judge')} className="btn-ghost px-5 py-2.5 text-sm">
                Judge Mode
              </button>
            </div>
          </div>

          {/* Outcome summary card (honest, non-fabricated) */}
          <div className="enterprise-muted space-y-4 p-6">
            <div className="hud-label">Five Core Outcomes</div>
            {[
              { title: 'Earlier disruption awareness', sub: 'Pre-departure & incoming rake monitoring before passengers leave home.' },
              { title: 'Clearer passenger information', sub: 'Probabilistic guidance that explicitly shows data freshness & uncertainty.' },
              { title: 'Safer connection decisions', sub: 'Accounts for walking time, platform swaps, lifts, and safety buffers.' },
              { title: 'Actionable recovery options', sub: 'Ranks feasible onward services with survival estimates and extra delay.' },
              { title: 'Measurable communication KPIs', sub: 'Deduplicated alerts, lead-time tracking, and auditable policy decisions.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{item.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three Connected Product Experiences */}
      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="hud-label">One Platform · Three Connected Experiences</div>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Built for passengers, operators, and cloud partners
            </h2>
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: TrainFront,
              label: 'Fog Mode Passenger',
              desc: 'Simple departure intelligence, connection survival estimates, transfer walking guidance, and ranked alternatives.',
              cta: 'Open Passenger View',
              action: () => onSwitchMode('passenger'),
              accent: 'text-blue-600 bg-blue-500/10 border-blue-500/20',
            },
            {
              icon: Building2,
              label: 'Fog Mode Enterprise',
              desc: 'Railway Operations Console with executive KPIs, regional risk filters, incident workflows, passenger comms, and audit export.',
              cta: 'Open Operations Console',
              action: () => onSwitchMode('enterprise'),
              accent: 'text-cyan-700 bg-cyan-500/10 border-cyan-500/20',
            },
            {
              icon: Cloud,
              label: 'Fog Mode Partner',
              desc: 'AWS Architecture Explorer (honest 3-state status), workload calculator, FTR/Marketplace tracker, and sales enablement kit.',
              cta: 'Open AWS Partner Hub',
              action: () => onSwitchMode('partner'),
              accent: 'text-violet-700 bg-violet-500/10 border-violet-500/20',
            },
          ].map((c) => (
            <div key={c.label} className="enterprise-surface flex flex-col justify-between p-6">
              <div>
                <div className={`inline-flex rounded-xl border p-2.5 ${c.accent}`}>
                  <c.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">{c.label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{c.desc}</p>
              </div>
              <button onClick={c.action} className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">
                {c.cta} <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Capability Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Clock, title: 'Pre-Departure Intelligence', desc: '68 verified Delhi-origin reference trains, 7–365d delay profiles, incoming rake readiness, and leave-home guidance.', tab: 'predeparture' },
          { icon: Route, title: 'Connection Intelligence', desc: 'Seeded Monte Carlo survival probability, staleness variance inflation, and Dijkstra platform transfers.', tab: 'journeys' },
          { icon: Layers, title: 'Journey Recovery', desc: 'Multi-objective ranking of feasible onward services with survival scores and counterfactual What-If comparisons.', tab: 'journeys' },
          { icon: ShieldCheck, title: 'Security & Governance', desc: '7-role RBAC, tenant isolation, KMS-defined CDK infrastructure, and exportable operator/decision audit trails.', tab: 'enterprise' },
          { icon: Activity, title: 'AWS Architecture', desc: 'EventBridge → SQS/DLQ → Lambda → DynamoDB → SNS with honest deployed vs proposed labeling.', tab: 'partner' },
          { icon: TrainFront, title: '3D Digital Twins', desc: 'Interactive India railway topology & physical station scene rendered in permanent dark cinematic viewports.', tab: 'topology' },
          { icon: Building2, title: 'RailTech Pilot Program', desc: 'Structured pilot builder aligned with Indian Railways rolling 50:50 RailTech Policy workflow.', tab: 'railways' },
          { icon: Bell, title: 'Commercial & ROI', desc: 'Modular packaging, transparent pricing assumptions, and printable PDF ROI calculator.', tab: 'commercial' },
        ].map((item) => (
          <button
            key={item.title}
            onClick={() => onNavigate(item.tab)}
            className="glass-card p-5 text-left"
          >
            <item.icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{item.title}</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.desc}</p>
          </button>
        ))}
      </section>

      {/* Guided Interactive Demo */}
      <section className="enterprise-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="hud-label">Interactive Product Demonstration</span>
              <DataStatusBadge status={demoMode === 'guided' ? 'SIMULATED' : 'UNAVAILABLE'} />
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Delhi (NDLS) → Prayagraj (PRYJ) → Kanpur (CNB)
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Runs on the <strong>exact same backend prediction engine</strong> as the live platform. Walk step by step
              through how a delayed first train triggers alert policy, recovery ranking, and audit logging.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
              <button
                onClick={() => setDemoMode('guided')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${demoMode === 'guided' ? 'bg-blue-600 text-white keep-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Guided Demo
              </button>
              <button
                onClick={() => setDemoMode('live')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${demoMode === 'live' ? 'bg-blue-600 text-white keep-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Live Connected Data
              </button>
            </div>
            {demoMode === 'guided' && (
              <button onClick={runLiveBackendDemo} disabled={running} className="btn-primary keep-white">
                <Play className="h-3.5 w-3.5" /> {running ? 'Running Engine...' : 'Execute Live Scenario'}
              </button>
            )}
          </div>
        </div>

        {demoMode === 'live' ? (
          <div className="mt-6 rounded-xl border border-amber-500/35 bg-amber-500/10 p-5 text-sm text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" /> Authorized live Indian Railways feed not connected
            </div>
            <p className="mt-1 text-xs leading-relaxed">
              Fog Mode never scrapes restricted websites or fabricates live train updates. Once authorized NTES/CRIS or
              licensed partner API credentials are configured in <code>OfficialRailwayProvider</code>, live connected
              telemetry activates here automatically. Switch to <strong>Guided Demo</strong> to run the exact prediction
              and policy pipeline with clearly labeled synthetic data.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="grid gap-2 sm:grid-cols-3">
              {DEMO_STEPS.map((s) => {
                const selected = activeStep === s.id;
                const completed = demoJourney && s.id <= activeStep;
                return (
                  <button
                    key={s.id}
                    onClick={() => setActiveStep(s.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                        : completed
                          ? 'border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold text-slate-500">STEP {s.id}</span>
                      {completed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">{s.title}</div>
                  </button>
                );
              })}
            </div>

            <div className="enterprise-muted flex flex-col justify-between p-5">
              <div>
                <div className="hud-label">
                  {activeStep > 0 ? `Step ${activeStep} of 9 · ${DEMO_STEPS[activeStep - 1]?.title}` : 'Ready to execute'}
                </div>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                  {activeStep > 0
                    ? DEMO_STEPS[activeStep - 1]?.desc
                    : 'Click "Execute Live Scenario" to ingest the Delhi fog scenario through FogModeRuntime and inspect the real computed output.'}
                </p>

                {demoError && (
                  <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700">
                    {demoError}
                  </div>
                )}

                {demoJourney && (
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <div>
                      <div className="hud-label">Journey Status</div>
                      <div className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                        {demoJourney.status}
                      </div>
                    </div>
                    <div>
                      <div className="hud-label">P(Survive)</div>
                      <div className="mt-1 font-mono text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
                        {(demoJourney.pSurvive * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="hud-label">Data Freshness</div>
                      <div className="mt-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {demoJourney.dataAgeSec}s age · {demoJourney.confidence}
                      </div>
                    </div>
                    <div>
                      <div className="hud-label">Alternatives Ranked</div>
                      <div className="mt-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {demoJourney.alternatives.length} options
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {activeStep > 0 && activeStep < 9 && (
                  <button onClick={() => setActiveStep((v) => Math.min(9, v + 1))} className="btn-cyber">
                    Next step <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {demoJourney && (
                  <button onClick={() => onOpenDetail(demoJourney.journeyId)} className="btn-ghost">
                    Inspect in Journey & 3D Twin
                  </button>
                )}
                <button onClick={() => onSwitchMode('enterprise')} className="btn-ghost">
                  Open Operations Console
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Honest trust footer band (zero fake logos/testimonials) */}
      <section className="rounded-2xl border border-slate-200 bg-white px-6 py-5 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div>
            <strong className="text-slate-900 dark:text-white">Transparency Commitment:</strong> No fabricated customer logos,
            no unachieved AWS Partner/Validated badges, and no fake live railway feeds. All evaluation metrics on this
            deployment are clearly labeled <code>SIMULATED</code>.
          </div>
          <button onClick={() => onNavigate('commercial')} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
            Review Procurement Readiness Pack →
          </button>
        </div>
      </section>
    </div>
  );
}
