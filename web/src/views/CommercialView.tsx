import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Download,
  FileCheck,
  Package,
  Printer,
  Shield,
} from 'lucide-react';
import { api } from '../lib/api';

const PACKAGES = [
  {
    name: 'Fog Mode Essential',
    target: 'Single-corridor pilot / small operator',
    includes: ['Train status monitoring (adapter-based)', 'Basic pre-departure intelligence', 'Basic passenger journey risk'],
    model: 'Shared SaaS',
  },
  {
    name: 'Fog Mode Professional',
    target: 'Division-level passenger protection',
    includes: ['Full 4-layer pre-departure predictions', 'Connection survival probability (Monte Carlo)', 'Journey recovery alternatives', 'Deduplicated passenger alerts'],
    model: 'Shared or Dedicated Tenant',
  },
  {
    name: 'Fog Mode Enterprise',
    target: 'Multi-division railway networks',
    includes: ['Enterprise Operations Console', '7-role RBAC & tenant isolation', 'Incident & audit governance', 'API & feed integrations', 'Executive KPI reporting'],
    model: 'Dedicated Tenant / AWS ap-south-1',
  },
  {
    name: 'Fog Mode Custom',
    target: 'National rail / PSUs / CRIS-IRCTC',
    includes: ['Customer-controlled cloud deployment', 'Custom integrations & SLAs', 'Dedicated support engineering', 'Tailored operational workflows'],
    model: 'Customer-Controlled Cloud',
  },
];

export function CommercialView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [sub, setSub] = useState<'roi' | 'packaging' | 'procurement'>('roi');
  const [docs, setDocs] = useState<Array<{ name: string; category: string; sizeBytes: number }>>([]);

  // ROI Calculator Inputs (User-provided editable assumptions)
  const [trains, setTrains] = useState(100);
  const [avgPassengers, setAvgPassengers] = useState(800);
  const [dailyJourneysPct, setDailyJourneysPct] = useState(15); // % of passengers using monitored journeys
  const [disruptionFreqPct, setDisruptionFreqPct] = useState(12); // % days/services disrupted
  const [commCostPerAffected, setCommCostPerAffected] = useState(0.18); // $ equivalent handling/comms cost
  const [opsCostReductionPct, setOpsCostReductionPct] = useState(18); // assumed conservative %
  const [annualSubscription, setAnnualSubscription] = useState(36000);
  const [implementationCost, setImplementationCost] = useState(15000);

  // Packaging Configurator inputs
  const [pkgDivisions, setPkgDivisions] = useState(1);
  const [pkgTrains, setPkgTrains] = useState(50);
  const [deployModel, setDeployModel] = useState<'shared' | 'dedicated' | 'customer_cloud'>('dedicated');

  useEffect(() => {
    api.listDocs().then((res) => setDocs(res.docs)).catch(() => {});
  }, []);

  // ROI Computations
  const annualMonitoredJourneys = Math.round(trains * avgPassengers * (dailyJourneysPct / 100) * 365);
  const potentiallyAffectedJourneys = Math.round(annualMonitoredJourneys * (disruptionFreqPct / 100));
  const earlierNotificationOpportunities = Math.round(potentiallyAffectedJourneys * 0.65); // modelled assumption
  const estAnnualHandlingSavings = Math.round(potentiallyAffectedJourneys * commCostPerAffected * (opsCostReductionPct / 100));
  const totalYear1Cost = annualSubscription + implementationCost;
  const illustrativeRoiPct = totalYear1Cost > 0 ? Math.round(((estAnnualHandlingSavings - totalYear1Cost) / totalYear1Cost) * 100) : 0;
  const breakEvenMonths =
    estAnnualHandlingSavings > 0 ? Number(((totalYear1Cost / estAnnualHandlingSavings) * 12).toFixed(1)) : null;

  // Transparent Licensing vs Infra vs Implementation split (illustrative assumptions)
  const estInfraAnnual = Math.round(pkgTrains * 18 + pkgDivisions * 1800 + (deployModel === 'dedicated' ? 4200 : deployModel === 'customer_cloud' ? 6000 : 1200));
  const estLicenseAnnual = Math.round(pkgTrains * 240 + pkgDivisions * 12000);
  const estImplOnce = Math.round(8000 + pkgDivisions * 4000 + (deployModel === 'customer_cloud' ? 9000 : 0));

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

  return (
    <div className="space-y-6">
      <section className="enterprise-surface flex flex-wrap items-start justify-between gap-4 p-7">
        <div>
          <div className="hud-label">Commercial Packaging · Pricing Assumptions · ROI · Procurement</div>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Transparent, pilot-friendly enterprise economics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            All figures below are <strong>editable illustrative assumptions</strong> — not published contractual prices or
            guaranteed financial savings.
          </p>
        </div>
        <div className="no-print flex gap-2">
          <button onClick={() => window.print()} className="btn-cyber">
            <Printer className="h-3.5 w-3.5" /> Export PDF Report
          </button>
          <button onClick={() => onNavigate('demo')} className="btn-primary keep-white">Request Custom Quote</button>
        </div>
      </section>

      <div className="no-print flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-700">
        {[
          { id: 'roi', label: 'Interactive ROI Calculator', icon: Calculator },
          { id: 'packaging', label: 'Packaging & Pricing Configurator', icon: Package },
          { id: 'procurement', label: 'Procurement Readiness Center', icon: FileCheck },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSub(t.id as any)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium ${
              sub === t.id
                ? 'bg-blue-600 text-white keep-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {sub === 'roi' && (
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="enterprise-surface space-y-4 p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              User-Provided Inputs & Editable Assumptions
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              {[
                { label: 'Monitored Trains', val: trains, set: setTrains, min: 10, max: 2000, step: 10 },
                { label: 'Avg Passengers / Train', val: avgPassengers, set: setAvgPassengers, min: 100, max: 2000, step: 50 },
                { label: 'Monitored Journey Share (%)', val: dailyJourneysPct, set: setDailyJourneysPct, min: 1, max: 100, step: 1 },
                { label: 'Disruption Frequency (%)', val: disruptionFreqPct, set: setDisruptionFreqPct, min: 1, max: 50, step: 1 },
                { label: 'Handling / Comms Cost ($ / affected)', val: commCostPerAffected, set: setCommCostPerAffected, min: 0.02, max: 2, step: 0.02 },
                { label: 'Assumed Handling Reduction (%)', val: opsCostReductionPct, set: setOpsCostReductionPct, min: 0, max: 50, step: 1 },
                { label: 'Proposed Annual Subscription ($)', val: annualSubscription, set: setAnnualSubscription, min: 6000, max: 300000, step: 2000 },
                { label: 'One-Time Implementation Cost ($)', val: implementationCost, set: setImplementationCost, min: 0, max: 100000, step: 1000 },
              ].map((f) => (
                <label key={f.label} className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{f.label}</span>
                  <input
                    type="number"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={f.val}
                    onChange={(e) => f.set(Number(e.target.value))}
                    className="theme-input w-full font-mono"
                  />
                </label>
              ))}
            </div>
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-amber-900 dark:text-amber-200">
              <strong>Disclosure:</strong> Verified historical measurements = <em>None yet (pilot required)</em>. Savings
              below are strictly <strong>illustrative modelled estimates</strong> derived from the numbers entered above.
            </div>
          </div>

          <div className="enterprise-surface space-y-4 p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Illustrative Annual ROI Summary
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="enterprise-muted p-4">
                <div className="hud-label">Annual Journeys Monitored</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums">{annualMonitoredJourneys.toLocaleString()}</div>
              </div>
              <div className="enterprise-muted p-4">
                <div className="hud-label">Potentially Affected</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums">{potentiallyAffectedJourneys.toLocaleString()}</div>
              </div>
              <div className="enterprise-muted p-4">
                <div className="hud-label">Earlier Notification Chances*</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums">{earlierNotificationOpportunities.toLocaleString()}</div>
              </div>
              <div className="enterprise-muted p-4">
                <div className="hud-label">Total Year-1 Cost</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums">${totalYear1Cost.toLocaleString()}</div>
              </div>
            </div>
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-5">
              <div className="hud-label text-blue-700 dark:text-blue-300">Illustrative Estimated Handling Savings / Year</div>
              <div className="mt-1 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                ${estAnnualHandlingSavings.toLocaleString()}
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold">
                <span>Illustrative Year-1 ROI: <strong className={illustrativeRoiPct >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{illustrativeRoiPct}%</strong></span>
                <span>Est. Break-even: <strong>{breakEvenMonths ? `${breakEvenMonths} months` : 'N/A'}</strong></span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              * Assumes 65% of affected journeys receive actionable advance updates before departure/interchange.
              Actual realized savings must be measured against a pre-pilot baseline.
            </p>
          </div>
        </div>
      )}

      {sub === 'packaging' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PACKAGES.map((p) => (
              <div key={p.name} className="enterprise-surface flex flex-col justify-between p-5">
                <div>
                  <div className="hud-label">Proposed Tier</div>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">{p.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{p.target}</p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    {p.includes.map((inc) => (
                      <li key={inc} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        {inc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-5 border-t border-slate-100 pt-3 font-mono text-[10px] text-slate-500 dark:border-slate-800">
                  Deployment: {p.model}
                </div>
              </div>
            ))}
          </div>

          <div className="enterprise-surface space-y-4 p-6">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Pricing Structure Configurator (Illustrative — Licensing Separated from Infra)
            </h3>
            <div className="grid gap-4 md:grid-cols-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium">Divisions ({pkgDivisions})</span>
                <input type="range" min={1} max={20} value={pkgDivisions} onChange={(e) => setPkgDivisions(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Monitored Trains ({pkgTrains})</span>
                <input type="range" min={10} max={500} step={10} value={pkgTrains} onChange={(e) => setPkgTrains(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Deployment Model</span>
                <select value={deployModel} onChange={(e) => setDeployModel(e.target.value as any)} className="theme-input w-full">
                  <option value="shared">Shared SaaS (lowest cost)</option>
                  <option value="dedicated">Dedicated Tenant (balanced)</option>
                  <option value="customer_cloud">Customer-Controlled Cloud (highest isolation)</option>
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="enterprise-muted p-4">
                <div className="hud-label">Est. Infrastructure / Year</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums">${estInfraAnnual.toLocaleString()}</div>
              </div>
              <div className="enterprise-muted p-4">
                <div className="hud-label">Est. Software Licensing / Year</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums">${estLicenseAnnual.toLocaleString()}</div>
              </div>
              <div className="enterprise-muted p-4">
                <div className="hud-label">Est. One-Time Implementation</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums">${estImplOnce.toLocaleString()}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {sub === 'procurement' && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-blue-600" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Enterprise Procurement-Readiness Evaluation Pack
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Self-serve technical, security, deployment, pricing, SLA, and limitation briefs so procurement teams can
            evaluate Fog Mode independently.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((d) => (
              <div key={d.name} className="enterprise-muted flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] text-slate-500">{d.category}</div>
                  <div className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-white">{d.name}</div>
                </div>
                <button onClick={() => downloadDoc(d.name)} className="btn-ghost shrink-0 px-2.5 py-1.5" title="Download">
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
