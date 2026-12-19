import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Lock, Plus, Presentation, Mail } from 'lucide-react';
import { api, type LeadRecord } from '../lib/api';

const STAGES = [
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
];

const PITCHES = [
  {
    id: 'aws',
    title: 'A. AWS Executive Pitch',
    focus: 'Cloud workload, event-driven architecture & partner GTM',
    points: [
      'Why railway journey intelligence is a high-value event-driven AWS workload (winter burstiness → Lambda/SQS scale-to-zero).',
      'Clean separation of core math from AWS CDK IaC (EventBridge → SQS/DLQ → Lambda → DynamoDB → SNS → Cognito/API GW).',
      'Clear honesty: CDK stack ready; next step is APN Software Path → Marketplace GA → automated FTR (WAFR).',
      'Ask: A technical and partner discovery discussion — not an unsupported acquisition claim.',
    ],
  },
  {
    id: 'rw-exec',
    title: 'B. Railway Executive Pitch',
    focus: 'Passenger experience, early awareness & RailTech pilot',
    points: [
      'Passengers struggle most during winter fog when train position alone doesn’t answer whether their connection is safe.',
      'Fog Mode layers read-only predictive intelligence over existing feeds — zero signalling or control system changes.',
      'Provides pre-departure readiness, connection survival probability, and ranked onward recovery alternatives.',
      'Ask: Evaluate via a bounded single-division RailTech Policy pilot with baseline vs pilot metrics.',
    ],
  },
  {
    id: 'rw-tech',
    title: 'C. Railway Technical Pitch',
    focus: 'Architecture, calibration, resilience & security',
    points: [
      'Normalized RailwayDataProvider interface with strict UTC provenance, monotonic versions, and stale-data honesty.',
      'Seeded Monte Carlo cross-checked against closed-form Gaussian; Dijkstra transfer pathfinding; stateHash alert dedup.',
      'Zero unverified scraping; 7-role RBAC + tenant PK isolation + KMS/TLS defined in CDK.',
      'Ask: Review open API contract, security overview, and sandbox data-connector criteria.',
    ],
  },
  {
    id: 'passenger',
    title: 'D. Passenger Pitch',
    focus: 'Peace of mind, timing & clear alternatives',
    points: [
      'Know before you leave home whether your train faces incoming-rake or historical delay risk.',
      'See clearly if you can catch your connecting train — accounting for real walking time and lift status.',
      'No noisy alarm spam: only timely, honest alerts when risk materially changes.',
      'Always know your next feasible train option if a connection becomes unsafe.',
    ],
  },
];

export function FounderView({
  activeRole,
  onSwitchUser,
}: {
  activeRole: string;
  onSwitchUser: (uid: string) => Promise<void>;
}) {
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [demos, setDemos] = useState<Array<any>>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'pipeline' | 'demos' | 'pitches' | 'templates'>('pipeline');
  const [pitchIdx, setPitchIdx] = useState(0);
  const [newOrg, setNewOrg] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newIndustry, setNewIndustry] = useState('Indian Railways');

  const load = useCallback(async () => {
    try {
      const [lRes, dRes] = await Promise.all([api.listLeads(), api.listDemoRequests()]);
      setLeads(lRes.items);
      setDemos(dRes.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Founder access required');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, activeRole]);

  if (error) {
    return (
      <div className="enterprise-surface mx-auto max-w-xl p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-amber-600" />
        <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
          Private Founder Workspace (platform_admin only)
        </h2>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          {error}. Strictly gated by backend RBAC.
        </p>
        <button onClick={() => onSwitchUser('founder')} className="btn-primary keep-white mt-5">
          Sign in as Founder (demo local auth)
        </button>
      </div>
    );
  }

  const addLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrg.trim()) return;
    await api.createLead({
      organization: newOrg.trim(),
      contact: newContact.trim() || 'TBD',
      buyerRole: newRole.trim() || 'TBD',
      industry: newIndustry,
      stage: 'Prospect identified',
    });
    setNewOrg('');
    setNewContact('');
    setNewRole('');
    await load();
  };

  const changeStage = async (id: string, stage: string) => {
    await api.updateLead(id, { stage });
    await load();
  };

  return (
    <div className="space-y-6">
      <section className="enterprise-surface p-6">
        <div className="hud-label">Private Founder Sales Workspace · platform_admin</div>
        <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Pipeline, Demo Intake & Role-Based Sales Narratives
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Sample leads are clearly tagged as illustrative targets. No messages are ever sent automatically.
        </p>
      </section>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-700">
        {[
          { id: 'pipeline', label: `CRM Pipeline (${leads.length})`, icon: Briefcase },
          { id: 'demos', label: `Demo Requests (${demos.length})`, icon: Mail },
          { id: 'pitches', label: '4 Sales Pitch Narratives', icon: Presentation },
          { id: 'templates', label: 'Outreach Templates', icon: Mail },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium ${
              tab === t.id ? 'bg-blue-600 text-white keep-white' : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'pipeline' && (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="space-y-3">
            {leads.map((l) => (
              <div key={l.leadId} className="enterprise-surface space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] text-slate-500">{l.leadId} · {l.industry}</span>
                    {l.isExample && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-800">EXAMPLE</span>}
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{l.organization}</h3>
                  </div>
                  <select
                    value={l.stage}
                    onChange={(e) => changeStage(l.leadId, e.target.value)}
                    className="theme-input text-[11px]"
                  >
                    {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Contact:</strong> {l.contact} ({l.buyerRole}) · <strong>Next:</strong> {l.nextAction} ({l.followUpDate})
                </div>
                <div className="text-[11px] text-slate-500"><strong>Objections:</strong> {l.objections} · <strong>Budget:</strong> {l.budgetSignal}</div>
              </div>
            ))}
          </div>

          <form onSubmit={addLead} className="enterprise-surface h-fit space-y-3 p-5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold"><Plus className="h-4 w-4" /> Add Opportunity</h3>
            <input required value={newOrg} onChange={(e) => setNewOrg(e.target.value)} placeholder="Organization" className="theme-input w-full" />
            <input value={newContact} onChange={(e) => setNewContact(e.target.value)} placeholder="Contact Name" className="theme-input w-full" />
            <input value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="Buyer Role" className="theme-input w-full" />
            <input value={newIndustry} onChange={(e) => setNewIndustry(e.target.value)} placeholder="Industry" className="theme-input w-full" />
            <button type="submit" className="btn-primary keep-white w-full">Save Lead</button>
          </form>
        </div>
      )}

      {tab === 'demos' && (
        <div className="enterprise-surface space-y-3 p-6">
          {demos.length === 0 ? (
            <div className="text-xs text-slate-500">No demo requests submitted yet. Test the workflow from the Request Demo tab.</div>
          ) : (
            demos.map((d) => (
              <div key={d.id} className="enterprise-muted p-4 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">{d.organization} — {d.name} ({d.role})</div>
                <div className="mt-0.5 text-slate-500">{d.workEmail} · Track: <code>{d.track}</code> · Scale: {d.deploymentScale}</div>
                <div className="mt-1 text-slate-600 dark:text-slate-300">{d.useCase}</div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'pitches' && (
        <div className="grid gap-4 lg:grid-cols-[0.4fr_0.6fr]">
          <div className="space-y-2">
            {PITCHES.map((p, i) => (
              <button
                key={p.id}
                onClick={() => setPitchIdx(i)}
                className={`w-full rounded-xl border p-4 text-left ${
                  pitchIdx === i ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <div className="text-sm font-bold text-slate-900 dark:text-white">{p.title}</div>
                <div className="text-[11px] text-slate-500">{p.focus}</div>
              </button>
            ))}
          </div>
          <div className="enterprise-surface space-y-3 p-6">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{PITCHES[pitchIdx]?.title}</h2>
            <p className="text-xs text-slate-500">{PITCHES[pitchIdx]?.focus}</p>
            <ul className="space-y-2.5 pt-2 text-sm text-slate-700 dark:text-slate-200">
              {PITCHES[pitchIdx]?.points.map((pt) => (
                <li key={pt} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">• {pt}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="enterprise-surface space-y-3 p-6 text-xs">
          <div className="enterprise-muted p-4">
            <div className="font-bold text-slate-900 dark:text-white">Cold Outreach — Railway Division / Innovation</div>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
{`Subject: Predictive passenger connection intelligence — RailTech pilot concept

Hello [Name],

During fog disruptions, passengers often know a train is late but not whether their connecting train is still catchable. We built Fog Mode, a read-only intelligence layer over authorized timetable & status feeds (no signalling/control changes).

Would you be open to a 20-minute walkthrough to evaluate whether a bounded single-division RailTech pilot is worth exploring?`}
            </pre>
          </div>
          <div className="enterprise-muted p-4">
            <div className="font-bold text-slate-900 dark:text-white">AWS Partner Discovery Note</div>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
{`Subject: Fog Mode — serverless railway intelligence architecture & Software Path discovery

Hi [Name],

We architected Fog Mode on AWS (EventBridge, SQS/DLQ, Lambda, DynamoDB, SNS, Cognito, CloudWatch) as a multi-tenant journey-risk platform for railways. We are preparing our APN Software Path enrollment and WAFR self-review and would value a brief partner discovery call.`}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
