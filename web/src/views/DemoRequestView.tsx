import React, { useState } from 'react';
import { CheckCircle2, Calendar, Cloud, Building2, Cpu, TrainFront } from 'lucide-react';
import { api, type DemoRequestPayload } from '../lib/api';

const TRACKS: Array<{
  id: DemoRequestPayload['track'];
  title: string;
  desc: string;
  icon: React.ElementType;
  flow: string;
}> = [
  { id: 'aws_partner', title: 'AWS / Cloud Partner Demo', desc: 'Event-driven architecture, CDK review, workload sizing & APN roadmap.', icon: Cloud, flow: 'Architecture Explorer → Workload Calc → Resilience/DLQ → Partner Readiness' },
  { id: 'railway_executive', title: 'Railway Executive Demo', desc: 'Passenger disruption outcomes, division KPIs & RailTech 50:50 pilot.', icon: Building2, flow: 'Exec Overview → Delhi Fog Scenario → Incident Mgmt → Pilot Proposal' },
  { id: 'railway_technical', title: 'Railway Technical Demo', desc: 'Provider adapters, Monte Carlo calibration, RBAC, security & SLAs.', icon: Cpu, flow: 'Freshness Engine → Benchmarks → Audit Export → Security Model' },
  { id: 'passenger_experience', title: 'Passenger Experience Demo', desc: 'Pre-departure leave-home guidance, connections & 3D station transfer.', icon: TrainFront, flow: '68-Train Search → Connection Risk → Alternatives → 3D Station Twin' },
];

export function DemoRequestView() {
  const [form, setForm] = useState<Omit<DemoRequestPayload, 'consent'>>({
    organization: '',
    name: '',
    workEmail: '',
    role: '',
    track: 'railway_executive',
    useCase: '',
    deploymentScale: '1 railway division (pilot)',
    preferredDate: '',
    additionalNotes: '',
    website: '',
  });
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ id: string; honestyNote: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError('Please confirm consent to store your demo request locally.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitDemoRequest({ ...form, consent: true });
      setConfirmation({ id: res.id, honestyNote: res.honestyNote });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit demo request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="enterprise-surface p-7">
        <div className="hud-label">Request a Tailored Demonstration</div>
        <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
          Select a demo track built for your role
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Every submission is validated and persisted in the backend API (and viewable by the Founder Workspace).
          External email dispatch is not connected in local development mode.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TRACKS.map((t) => {
            const active = form.track === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setForm({ ...form, track: t.id })}
                className={`rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-200 bg-slate-50/70 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <t.icon className="h-4 w-4 text-blue-600" />
                <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white">{t.title}</div>
                <p className="mt-1 text-[11px] text-slate-500">{t.desc}</p>
                <div className="mt-2 border-t border-slate-200 pt-2 font-mono text-[9px] text-slate-500 dark:border-slate-700">
                  {t.flow}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {confirmation ? (
        <div className="enterprise-surface border-emerald-500/40 p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Demo Request Stored
          </h2>
          <p className="mt-1 font-mono text-xs text-slate-500">Reference ID: {confirmation.id}</p>
          <p className="mx-auto mt-3 max-w-xl rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <strong>Transparency note:</strong> {confirmation.honestyNote}
          </p>
          <button onClick={() => setConfirmation(null)} className="btn-cyber mt-5">
            Submit another request
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="enterprise-surface space-y-4 p-7">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Organization *</span>
              <input required value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} placeholder="e.g. Northern Railway / AWS India" className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Full Name *</span>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Work Email *</span>
              <input required type="email" value={form.workEmail} onChange={(e) => setForm({ ...form, workEmail: e.target.value })} placeholder="name@organization.com" className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Role / Title *</span>
              <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="e.g. Sr. DOM / Partner SA" className="theme-input w-full" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Expected Deployment Scale *</span>
              <select value={form.deploymentScale} onChange={(e) => setForm({ ...form, deploymentScale: e.target.value })} className="theme-input w-full">
                <option>1 railway division (pilot)</option>
                <option>Multiple divisions (1 zone)</option>
                <option>Multi-zone / national network</option>
                <option>AWS Partner discovery / co-sell evaluation</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="flex items-center gap-1 font-semibold"><Calendar className="h-3.5 w-3.5" /> Preferred Demo Date</span>
              <input type="date" value={form.preferredDate} onChange={(e) => setForm({ ...form, preferredDate: e.target.value })} className="theme-input w-full" />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Primary Use Case *</span>
            <textarea required minLength={5} rows={3} value={form.useCase} onChange={(e) => setForm({ ...form, useCase: e.target.value })} placeholder="Describe the disruption, connection-risk, or cloud architecture problem you want to evaluate." className="theme-input w-full" />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Additional Requirements (optional)</span>
            <textarea rows={2} value={form.additionalNotes} onChange={(e) => setForm({ ...form, additionalNotes: e.target.value })} className="theme-input w-full" />
          </label>
          {/* Honeypot anti-spam field */}
          <input
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
            className="hidden"
            aria-hidden="true"
          />
          <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-blue-600" />
            <span>I consent to Fog Mode storing these details solely to coordinate the requested product demonstration. No automated marketing emails are sent.</span>
          </label>
          {error && <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700">{error}</div>}
          <button type="submit" disabled={submitting} className="btn-primary keep-white px-6 py-2.5 text-sm">
            {submitting ? 'Submitting...' : 'Submit Demo Request'}
          </button>
        </form>
      )}
    </div>
  );
}
