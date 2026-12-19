import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';

const BUYER_PERSONAS = [
  { role: 'Railway Board Stakeholders', authority: 'Policy & Strategic Approval', pain: 'Systemic fog-season passenger dissatisfaction & media visibility.', proof: 'Verified pilot metrics & non-interference with safety systems.' },
  { role: 'Innovation / Research Directorates (RDSO)', authority: 'Technical Evaluation', pain: 'Validating AI/probabilistic claims against ground truth.', proof: 'Calibration, Brier score, failure-mode handling, IP clarity.' },
  { role: 'Zonal Railway Management (GM / COM)', authority: 'Pilot Sponsorship', pain: 'Cross-division disruptions propagating across hubs.', proof: 'Zone-level risk view & clear passenger comms workflow.' },
  { role: 'Divisional Management (DRM / ADRM / Sr. DOM)', authority: 'Operational Champion', pain: 'High-impact stations (NDLS, PRYJ, CNB) during winter fog.', proof: 'Low-friction pilot on 1 division with zero signalling changes.' },
  { role: 'Station Directors', authority: 'Field Feedback & Usability', pain: 'Crowded concourses & platform-change confusion.', proof: 'Clear transfer buffer & unverified-lift honesty.' },
  { role: 'CRIS (Centre for Railway Information Systems)', authority: 'Data & Integration Gatekeeper', pain: 'API security, load, and data governance.', proof: 'Read-only event ingestion, caching, rate limits, zero scraping.' },
  { role: 'IRCTC (where relevant)', authority: 'Passenger Channel Partner', pain: 'Post-booking disruption support & enquiry load.', proof: 'Non-intrusive journey protection alerts & alternative clarity.' },
  { role: 'Railway IT & Cyber Teams', authority: 'Security Approval', pain: 'PII protection, cloud residency, IAM.', proof: 'AWS ap-south-1 residency option, KMS, RBAC, audit trails.' },
  { role: 'Procurement & Finance', authority: 'Contracting & Budget', pain: 'Unclear ROI & multi-stage vendor risk.', proof: 'Transparent RailTech 50:50 pilot & modular SaaS pricing.' },
];

const OBJECTIONS = [
  { q: 'We already have train tracking systems (e.g., NTES).', a: 'NTES answers "Where is the train now?" Fog Mode sits as a read-only intelligence layer on top to answer: "Will this specific passenger make their connecting train given platform transfer time, uncertainty, and data freshness — and what is the best next service?"' },
  { q: 'Why do we need another platform?', a: 'Fog Mode integrates via API/events without replacing NTES, COA, or signalling. It focuses purely on personalized pre-departure risk, connection survival probabilities, and passenger recovery communication.' },
  { q: 'Where does your train data come from?', a: 'Today, our prototype explicitly uses verified reference train schedules (68 Delhi-origin services) with SIMULATED live status. Production requires authorized official/licensed feeds (e.g., CRIS/NTES partnership). We never scrape restricted systems.' },
  { q: 'How accurate are the predictions?', a: 'We have verified synthetic benchmark performance (Brier 0.1272, ROC AUC 0.9319 on N=120 runs) to prove mathematical soundness. We do NOT claim real-world accuracy until a controlled division pilot measures baseline vs pilot outcomes.' },
  { q: 'How do you protect passenger data?', a: 'Minimal data collection, tenant/user PK isolation, KMS encryption at rest (CDK defined), TLS in transit, role-based access control, and explicit consent before notifications. Passenger PII is never exposed to unauthorized roles.' },
  { q: 'What happens if your system fails?', a: 'It fails cleanly without affecting any railway operation. If live feeds fail, the UI explicitly degrades to "STALE · SCHEDULE-ONLY / Unknown" instead of showing false certainty.' },
  { q: 'Can it integrate with our existing systems?', a: 'Yes — through a normalized RailwayDataProvider adapter feeding EventBridge/REST. Existing systems remain the single source of truth; Fog Mode consumes read-only updates.' },
  { q: 'Who owns the prediction models?', a: 'Under standard RailTech Policy terms, innovators generally retain background/core IP rights while granting agreed operational usage terms negotiated in the formal agreement.' },
  { q: 'How much will it cost?', a: 'Costs separate cloud infrastructure, software licensing, and implementation. Under Indian Railways RailTech Policy, approved innovative pilots may be eligible for up to 50:50 non-dilutive co-funding subject to official evaluation.' },
  { q: 'How do we evaluate the pilot?', a: 'Run a defined baseline period followed by a controlled pilot measuring alert lead time, false/missed warning rates, calibration (Brier/ECE), operator usability, and passenger feedback.' },
  { q: 'What happens if the data source is unavailable?', a: 'Our Data Freshness Engine flags stale updates, widens uncertainty intervals, suppresses misleading alerts, and displays clear unavailability notices.' },
  { q: 'Why should we trust a new startup?', a: 'Don’t rely on claims — inspect the open engineering audit, 45+ passing automated tests, honest simulation disclosures, and start with a bounded, low-risk single-division RailTech pilot.' },
];

export function RailwaysView() {
  const [sub, setSub] = useState<'personas' | 'railtech' | 'pilot' | 'metrics' | 'objections'>('personas');
  const [openObj, setOpenObj] = useState<number>(0);

  // RailTech & Pilot Configurator state
  const [division, setDivision] = useState('Northern Railway — Delhi Division (Proposed)');
  const [stations, setStations] = useState('NDLS, CNB, PRYJ');
  const [trainsCount, setTrainsCount] = useState(25);
  const [baselineWeeks, setBaselineWeeks] = useState(4);
  const [pilotWeeks, setPilotWeeks] = useState(12);
  const [dataSourcePlan, setDataSourcePlan] = useState('Authorized read-only CRIS/NTES feed (subject to approval)');
  const [problemStmt, setProblemStmt] = useState(
    'During peak fog and disruption periods, passengers face uncertainty regarding delayed departures and missed connections because live location alone does not quantify platform-transfer feasibility or update reliability.'
  );

  const exportProposalMarkdown = () => {
    const md = `# Fog Mode — RailTech Policy Self-Initiated Pilot Proposal (Draft)

> **Status:** Draft Proposal (NOT submitted or approved by Indian Railways)

## 1. Problem Statement
${problemStmt}

## 2. Proposed Solution & Novelty
Fog Mode adds a read-only probabilistic journey intelligence layer over authorized timetable and running-status feeds. It does not touch signalling, interlocking, or train control.

## 3. Pilot Configuration
- **Target Geography:** ${division}
- **Stations:** ${stations}
- **Monitored Services:** ${trainsCount} selected train services
- **Baseline Measurement Period:** ${baselineWeeks} weeks
- **Controlled Pilot Period:** ${pilotWeeks} weeks
- **Data Requirement:** ${dataSourcePlan}

## 4. RailTech Policy Alignment Notes
- Rolling, single-stage online proposal submission model.
- Potential 50:50 non-dilutive cost-sharing subject to official feasibility screening.
- Core IP retained by innovator per applicable policy terms.
- Transition to scale-up procurement only after independent field trial acceptance.

## 5. Success Metrics (Baseline vs Pilot)
Alert lead time, Brier calibration score, ECE, false warning rate, missed warning rate, data freshness uptime, passenger acknowledgement rate, and operator usability.

## 6. Known Limitations & Risks
Current prototype uses clearly labeled simulated data; live authorized railway API integration and field validation data are required prior to production claims.
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'FOG_MODE_RAILTECH_PROPOSAL_DRAFT.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="enterprise-surface p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="hud-label">Fog Mode for Indian Railways · Commercialization Strategy</div>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
              Structured for RailTech Policy & controlled pilot adoption
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              A realistic public-sector go-to-market approach respecting government procurement, formal data
              permissions, CRIS/IT security review, and independent pilot validation — without assuming any direct
              approval or pre-existing contract.
            </p>
          </div>
          <button onClick={exportProposalMarkdown} className="btn-primary keep-white">
            <Download className="h-4 w-4" /> Export Draft Proposal (.md)
          </button>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            { title: 'Pre-Departure Intelligence', desc: 'Identify potentially disrupted departures earlier to improve passenger preparation where data supports it.' },
            { title: 'Connection Intelligence', desc: 'Estimate transfer feasibility & improve timing and relevance of connecting-journey alerts.' },
            { title: 'Journey Recovery Intelligence', desc: 'Surface feasible onward alternatives to make disruption communication actionable.' },
          ].map((v) => (
            <div key={v.title} className="enterprise-muted p-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{v.title}</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{v.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-700">
        {[
          { id: 'personas', label: 'Buyer Persona Map', icon: Users },
          { id: 'railtech', label: 'RailTech Policy Workspace', icon: FileText },
          { id: 'pilot', label: 'Pilot Proposal Builder', icon: MapPin },
          { id: 'metrics', label: 'Pilot Success Metrics', icon: CheckCircle2 },
          { id: 'objections', label: 'Objection Handling (12)', icon: HelpCircle },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSub(t.id as any)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              sub === t.id
                ? 'bg-blue-600 text-white keep-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {sub === 'personas' && (
        <div className="grid gap-4 md:grid-cols-3">
          {BUYER_PERSONAS.map((p) => (
            <div key={p.role} className="enterprise-surface space-y-2 p-5">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <Building2 className="h-4 w-4" />
                <span className="font-mono text-[10px] font-bold uppercase">{p.authority}</span>
              </div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{p.role}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300"><strong>Pain:</strong> {p.pain}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400"><strong>Required proof:</strong> {p.proof}</p>
            </div>
          ))}
        </div>
      )}

      {sub === 'railtech' && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-xs text-slate-700 dark:text-slate-200">
            <strong>Official RailTech Policy Context (2026 Research):</strong> Rolling submissions with no rigid deadline,
            simplified single-stage online workflow, two-way problem statement generation, up to 50:50 non-dilutive
            cost-sharing for approved prototypes/pilots, innovator IP retention, and scale-up procurement contingent on
            passing field trials. Always verify current caps and portal forms on the official Indian Railways innovation portal.
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Problem Statement</span>
            <textarea
              value={problemStmt}
              onChange={(e) => setProblemStmt(e.target.value)}
              rows={3}
              className="theme-input w-full"
            />
          </label>
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="enterprise-muted p-4"><strong>Novelty:</strong> Uncertainty-aware survival modeling + dynamic transfer time + noise-suppressed alert policy.</div>
            <div className="enterprise-muted p-4"><strong>Non-Safety Boundary:</strong> Read-only passenger intelligence; zero access to signalling, dispatch, or train control.</div>
            <div className="enterprise-muted p-4"><strong>Data Requirement:</strong> {dataSourcePlan}</div>
            <div className="enterprise-muted p-4"><strong>IP & Risks:</strong> Core model IP retained by innovator; primary risk is feed availability & cold-start historical depth.</div>
          </div>
          <button onClick={exportProposalMarkdown} className="btn-cyber">
            <Download className="h-3.5 w-3.5" /> Download Proposal Package (.md)
          </button>
        </div>
      )}

      {sub === 'pilot' && (
        <div className="enterprise-surface space-y-5 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Proposed Pilot Geography</span>
              <input value={division} onChange={(e) => setDivision(e.target.value)} className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Target Stations</span>
              <input value={stations} onChange={(e) => setStations(e.target.value)} className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Services Monitored ({trainsCount})</span>
              <input type="range" min={10} max={100} value={trainsCount} onChange={(e) => setTrainsCount(Number(e.target.value))} className="w-full accent-blue-600" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Baseline / Pilot Duration ({baselineWeeks}w / {pilotWeeks}w)</span>
              <div className="flex gap-2">
                <input type="number" min={2} max={12} value={baselineWeeks} onChange={(e) => setBaselineWeeks(Number(e.target.value))} className="theme-input w-1/2" />
                <input type="number" min={4} max={26} value={pilotWeeks} onChange={(e) => setPilotWeeks(Number(e.target.value))} className="theme-input w-1/2" />
              </div>
            </label>
            <label className="block space-y-1 text-xs md:col-span-2">
              <span className="font-semibold">Authorized Data Integration Plan</span>
              <input value={dataSourcePlan} onChange={(e) => setDataSourcePlan(e.target.value)} className="theme-input w-full" />
            </label>
          </div>
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
            Example configuration only — not approved by any railway authority. Deliverables: (1) Data connector integration test,
            (2) Baseline report, (3) Controlled pilot monitoring & audit export, (4) Post-pilot evaluation report.
          </div>
        </div>
      )}

      {sub === 'metrics' && (
        <div className="enterprise-surface p-6">
          <p className="mb-4 text-xs text-slate-600 dark:text-slate-300">
            Do not claim reductions in missed connections until a controlled baseline vs pilot evaluation establishes them.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2 pr-4">Metric</th>
                  <th className="py-2 pr-4">Baseline Measurement</th>
                  <th className="py-2 pr-4">Pilot Evaluation</th>
                  <th className="py-2 pr-4">Current Status</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Prediction quality (Brier / ECE)', 'Naive schedule baseline', 'Fog Mode probabilistic model', 'Synthetic only'],
                  ['Data freshness uptime', 'Feed polling gap distribution', 'p50/p95 age & stale flags', 'Pending live feed'],
                  ['Alert lead time', 'Manual / reactive enquiry', 'Minutes before departure / miss', 'Pending pilot'],
                  ['False / missed warning rate', 'Static threshold baseline', 'Hysteresis + freshness policy', 'Synthetic only'],
                  ['Passenger acknowledgement', 'N/A', 'In-app / push ack ratio', 'Pending pilot'],
                  ['Alternative feasibility', 'Manual timetable lookup', 'Verified onward survival check', 'Simulated timetable'],
                  ['Operator & passenger usability', 'Current workflow survey', 'SUS / structured interviews', 'Pending pilot'],
                ].map((r) => (
                  <tr key={r[0]} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">{r[0]}</td>
                    <td className="py-2.5 pr-4">{r[1]}</td>
                    <td className="py-2.5 pr-4">{r[2]}</td>
                    <td className="py-2.5 pr-4 font-mono text-[10px] text-amber-700 dark:text-amber-300">{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'objections' && (
        <div className="space-y-2.5">
          {OBJECTIONS.map((obj, idx) => (
            <div key={obj.q} className="enterprise-surface overflow-hidden">
              <button
                onClick={() => setOpenObj(openObj === idx ? -1 : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-white">“{obj.q}”</span>
                <ShieldCheck className={`h-4 w-4 shrink-0 ${openObj === idx ? 'text-blue-600' : 'text-slate-400'}`} />
              </button>
              {openObj === idx && (
                <div className="border-t border-slate-100 bg-slate-50 px-5 py-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                  {obj.a}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
