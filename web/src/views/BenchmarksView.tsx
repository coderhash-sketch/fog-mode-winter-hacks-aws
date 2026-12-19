import React, { useEffect, useState } from 'react';
import { Download, Play, AlertCircle } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BenchmarkReport } from '@fog-mode/api-types';
import { api, API_BASE } from '../lib/api';
import { useTheme } from '../contexts/ThemeContext';

export function BenchmarksView() {
  const { chartColors } = useTheme();
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [runs, setRuns] = useState(120);
  const [seed, setSeed] = useState('fog-mode-bench-2026');
  const [loading, setLoading] = useState(false);

  const runBench = async (refresh = false) => {
    setLoading(true);
    try {
      const res = await api.getBenchmark({ runs, seed, refresh });
      setReport(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runBench(false);
  }, []);

  const fog = report?.policies[0];
  const calData = (fog?.reliabilityBins ?? [])
    .filter((b) => b.count > 0)
    .map((b) => ({
      pred: Math.round(b.predictedMean * 100),
      obs: Math.round(b.observedFreq * 100),
      ideal: Math.round(b.predictedMean * 100),
      count: b.count,
    }));

  const compData = (report?.policies ?? []).map((p) => ({
    name: p.policyName.split(':')[0]?.replace('Fog Mode (Probabilistic + Cost)', 'Fog Mode') ?? p.policyName,
    missed: Number((p.missedAlertRate * 100).toFixed(1)),
    falseAlert: Number((p.falseAlertRate * 100).toFixed(1)),
    alerts: p.alertsPerJourneyMean,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="hud-label">Evidence Machinery · Seeded Monte Carlo Evaluation (Blueprint Section 8.10)</div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Calibration & Baseline Benchmarks</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            className="w-44 rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white"
            placeholder="Seed"
          />
          <select
            value={runs}
            onChange={(e) => setRuns(Number(e.target.value))}
            className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white"
          >
            <option value={60}>N = 60 runs</option>
            <option value={120}>N = 120 runs</option>
            <option value={240}>N = 240 runs</option>
          </select>
          <button disabled={loading} onClick={() => runBench(true)} className="btn-cyber">
            <Play className="h-3.5 w-3.5" />
            {loading ? 'Running...' : 'Re-run Benchmark'}
          </button>
          <a href={`${API_BASE}/sim/benchmarks/svg`} target="_blank" rel="noreferrer" className="btn-ghost">
            <Download className="h-3.5 w-3.5" /> SVG Plot
          </a>
          {report && (
            <button
              onClick={() => {
                const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `fog-mode-benchmark-${report.seed}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="btn-ghost"
            >
              <Download className="h-3.5 w-3.5" /> JSON Report
            </button>
          )}
        </div>
      </div>

      {/* Reproducibility & Honest Two-Track Validation Banners */}
      {report && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <strong className="font-mono text-[10px] uppercase tracking-wider">Track 1 — Simulation Benchmark: </strong>
              {report.disclaimer}
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-slate-500/35 bg-slate-500/10 p-4 text-xs text-slate-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-cyan-neon" />
            <div>
              <strong className="font-mono text-[10px] uppercase tracking-wider">Track 2 — Real-World Validation: </strong>
              Not yet validated on live railway ground truth (NTES API access unavailable). Model: <code className="font-mono">{report.modelVersion}</code> · Dataset: <code className="font-mono">{report.datasetVersion}</code>.
            </div>
          </div>
        </div>
      )}

      {/* Headline Fog Mode Metrics */}
      {fog && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { label: 'Brier Score', value: fog.brierScore, sub: 'Lower is better', color: 'text-cyan-neon' },
            { label: 'ECE (Calibration)', value: fog.ece, sub: 'Lower is better', color: 'text-emerald-400' },
            { label: 'ROC AUC', value: fog.auc, sub: 'Higher is better', color: 'text-violet-300' },
            { label: 'Missed Alert Rate', value: `${(fog.missedAlertRate * 100).toFixed(1)}%`, sub: 'No prior warning', color: 'text-rose-400' },
            { label: 'False Alert Rate', value: `${(fog.falseAlertRate * 100).toFixed(1)}%`, sub: 'Alerts on easy trips', color: 'text-amber-400' },
          ].map((m) => (
            <div key={m.label} className="glass-panel p-4">
              <div className="hud-label">{m.label}</div>
              <div className={`mt-2 font-display text-2xl font-bold tabular-nums ${m.color}`}>{m.value}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">{m.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Charts: Reliability Diagram + Missed vs False Alert comparison */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-panel p-5">
          <div className="mb-3">
            <div className="hud-label">Reliability Diagram (Perfect Calibration = Diagonal)</div>
            <h2 className="font-display text-base font-semibold text-white">Predicted vs Observed Survival Frequency</h2>
          </div>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calData}>
                <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                <XAxis dataKey="pred" stroke={chartColors.axis} fontSize={10} tickFormatter={(v) => `${v}%`} />
                <YAxis domain={[0, 100]} stroke={chartColors.axis} fontSize={10} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]} stroke={chartColors.axis} strokeDasharray="5 5" />
                <Line type="monotone" dataKey="obs" stroke={chartColors.normal} strokeWidth={2.5} dot={{ r: 5, fill: chartColors.normal }} name="Observed %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-5">
          <div className="mb-3">
            <div className="hud-label">Fog Mode vs Baselines B0–B3</div>
            <h2 className="font-display text-base font-semibold text-white">Missed Alert % vs False Alert %</h2>
          </div>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compData}>
                <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke={chartColors.axis} fontSize={10} />
                <YAxis stroke={chartColors.axis} fontSize={10} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                <Bar dataKey="missed" fill={chartColors.critical} radius={[4, 4, 0, 0]} name="Missed %" />
                <Bar dataKey="falseAlert" fill={chartColors.alternative} radius={[4, 4, 0, 0]} name="False Alert %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Policy Comparison Table */}
      <div className="glass-panel overflow-x-auto p-5">
        <div className="mb-3 hud-label">Full Measured Benchmark Table (Seed: {report?.seed}, N={report?.numRuns})</div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 font-mono text-[10px] uppercase text-slate-400">
            <tr>
              <th className="py-2 pr-4">Policy</th>
              <th className="py-2 pr-3">Brier</th>
              <th className="py-2 pr-3">ECE</th>
              <th className="py-2 pr-3">AUC</th>
              <th className="py-2 pr-3">PR AUC</th>
              <th className="py-2 pr-3">Prec / Rec</th>
              <th className="py-2 pr-3">Missed %</th>
              <th className="py-2 pr-3">False %</th>
              <th className="py-2 pr-3">Alerts/J</th>
              <th className="py-2 pr-3">Lead (m)</th>
              <th className="py-2">Flaps</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
            {(report?.policies ?? []).map((p, idx) => (
              <tr key={p.policyName} className={idx === 0 ? 'bg-cyan-neon/[0.06]' : ''}>
                <td className="py-2.5 pr-4 font-sans font-semibold text-white">{p.policyName}</td>
                <td className="py-2.5 pr-3 text-cyan-neon">{p.brierScore}</td>
                <td className="py-2.5 pr-3 text-emerald-400">{p.ece}</td>
                <td className="py-2.5 pr-3 text-violet-300">{p.auc}</td>
                <td className="py-2.5 pr-3 text-cyan-neon">{p.prAuc}</td>
                <td className="py-2.5 pr-3 text-slate-300">{(p.precision * 100).toFixed(0)}% / {(p.recall * 100).toFixed(0)}%</td>
                <td className="py-2.5 pr-3 text-rose-400">{(p.missedAlertRate * 100).toFixed(1)}%</td>
                <td className="py-2.5 pr-3 text-amber-400">{(p.falseAlertRate * 100).toFixed(1)}%</td>
                <td className="py-2.5 pr-3 text-slate-200">{p.alertsPerJourneyMean}</td>
                <td className="py-2.5 pr-3 text-slate-300">{p.leadTimeMeanMin}</td>
                <td className="py-2.5 text-slate-400">{p.flapCountMean}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sensitivity Analysis */}
      {report && (
        <div className="glass-panel overflow-x-auto p-5">
          <div className="mb-3 hud-label">Parameter Sensitivity Analysis (Blueprint Section 8.10)</div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 font-mono text-[10px] uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-4">Parameter</th>
                <th className="py-2 pr-4">Value</th>
                <th className="py-2 pr-4">Missed %</th>
                <th className="py-2 pr-4">False %</th>
                <th className="py-2 pr-4">Alerts/J</th>
                <th className="py-2">Brier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
              {report.sensitivity.map((s, i) => (
                <tr key={i}>
                  <td className="py-2 pr-4 text-cyan-neon">{s.param}</td>
                  <td className="py-2 pr-4 text-slate-200">{s.value}</td>
                  <td className="py-2 pr-4 text-rose-400">{(s.missedAlertRate * 100).toFixed(1)}%</td>
                  <td className="py-2 pr-4 text-amber-400">{(s.falseAlertRate * 100).toFixed(1)}%</td>
                  <td className="py-2 pr-4 text-slate-200">{s.alertsPerJourney}</td>
                  <td className="py-2 text-emerald-400">{s.brierScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
