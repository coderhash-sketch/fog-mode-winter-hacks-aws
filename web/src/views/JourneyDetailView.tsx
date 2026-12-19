import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudFog,
  GitBranch,
  SlidersHorizontal,
  TrainFront,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AuditEntry, JourneyRecord, StationConfig, UpdateJourneyRequest } from '@fog-mode/api-types';
import type { WhatIfResult } from '@fog-mode/core';
import { StationTopology3D } from '../components/three/StationTopology3D';
import { VerdictRing } from '../components/VerdictRing';
import { api } from '../lib/api';
import { formatClockTime, formatDurationMin, formatRelativeAge, statusColor } from '../lib/format';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  journeyId: string;
  onBack: () => void;
  onUpdated: () => Promise<void>;
}

export function JourneyDetailView({ journeyId, onBack, onUpdated }: Props) {
  const { chartColors } = useTheme();
  const [data, setData] = useState<(JourneyRecord & { station: StationConfig; audit: AuditEntry[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [whatIfDelayMin, setWhatIfDelayMin] = useState(6);
  const [whatIfAgeMin, setWhatIfAgeMin] = useState(2);
  const [whatIfHold, setWhatIfHold] = useState(0);
  const [whatIfFog, setWhatIfFog] = useState(0.2);
  const [whatIfLift, setWhatIfLift] = useState(false);
  const [whatIfResults, setWhatIfResults] = useState<WhatIfResult[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJourney(journeyId);
      setData(res);
      setWhatIfLift(res.liftOutageOverride);
      setWhatIfDelayMin(Math.round((res.history[res.history.length - 1]?.leg1DelaySec ?? 0) / 60));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [journeyId]);

  const patch = async (payload: UpdateJourneyRequest) => {
    setBusy(true);
    try {
      await api.updateJourney(journeyId, payload);
      await load();
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const runCounterfactual = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await api.runWhatIf(journeyId, {
        label: 'Custom Counterfactual',
        leg1DelaySec: whatIfDelayMin * 60,
        leg2DelaySec: 0,
        dataAgeSec: whatIfAgeMin * 60,
        crowdFactor: 1.2 + whatIfFog * 0.4,
        liftOutage: whatIfLift,
        stepFree: data.profile.stepFree,
        holdProbability: whatIfHold / 100,
        weatherCorrelation: whatIfFog,
        latePlatformChange: false,
        feedOutage: false,
      });
      setWhatIfResults(res.comparisons);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return <div className="glass-panel p-12 text-center font-mono text-sm text-cyan-neon">Loading journey telemetry...</div>;
  }

  if (error || !data) {
    return (
      <div className="glass-panel space-y-4 p-8">
        <p className="font-display text-lg font-semibold text-risk">{error ?? 'Journey not found'}</p>
        <button onClick={onBack} className="btn-ghost"><ArrowLeft className="h-4 w-4" /> Back</button>
      </div>
    );
  }

  const evalData = data.lastEvaluation;
  const c = statusColor(data.status);
  const timelineData = data.history
    .slice()
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .map((h, i) => ({
      label: h.ts.slice(11, 16) || `T${i}`,
      p: Math.round(h.pSurvive * 100),
      lo: Math.round(h.ciLower * 100),
      hi: Math.round(h.ciUpper * 100),
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="btn-ghost px-2.5 py-2"><ArrowLeft className="h-4 w-4" /></button>
          <div>
            <div className="hud-label">Journey Deep-Dive · {data.journeyId}</div>
            <h1 className="font-display text-2xl font-bold text-white">{data.label}</h1>
          </div>
        </div>

        {/* Interactive real-world mutation controls */}
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() => patch({ profile: { stepFree: !data.profile.stepFree } })}
            className={data.profile.stepFree ? 'btn-cyber' : 'btn-ghost'}
          >
            <Accessibility className="h-3.5 w-3.5" />
            Step-Free: {data.profile.stepFree ? 'ON' : 'OFF'}
          </button>
          <button
            disabled={busy}
            onClick={() => patch({ liftOutageOverride: !data.liftOutageOverride })}
            className={data.liftOutageOverride ? 'btn-danger' : 'btn-ghost'}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Lift Outage (S11): {data.liftOutageOverride ? 'ACTIVE' : 'OFF'}
          </button>
          <button
            disabled={busy}
            onClick={() => patch({ platformOverride: { leg: 2, platform: data.legs[1].platform === 'P15' ? 'P12' : 'P15', lateAnnouncement: true } })}
            className="btn-ghost"
          >
            <GitBranch className="h-3.5 w-3.5 text-violet-300" />
            Swap Plat → {data.legs[1].platform === 'P15' ? 'P12' : 'P15'} (S5)
          </button>
          <button
            disabled={busy}
            onClick={() => patch({ boardedDifferentTrain: !data.boardedDifferentTrain })}
            className={data.boardedDifferentTrain ? 'btn-cyber' : 'btn-ghost'}
          >
            <TrainFront className="h-3.5 w-3.5" />
            {data.boardedDifferentTrain ? 'Silenced (S14)' : 'Boarded Diff Train (S14)'}
          </button>
        </div>
      </div>

      {/* Top row: Verdict Ring + 3D Station Topology */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel-strong flex flex-col justify-between p-5 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <VerdictRing
              pSurvive={data.pSurvive}
              ciLower={data.ci.lower}
              ciUpper={data.ci.upper}
              status={data.status}
              confidence={data.confidence}
              size={180}
            />
            <p className={`mt-3 font-display text-sm font-semibold ${c.text}`}>
              {evalData?.headline}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {evalData?.explanation}
            </p>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
            <div>
              <div className="hud-label text-[9px]">τ_pnr</div>
              <div className="font-mono text-xs font-bold text-cyan-neon">
                {data.tauPnrSec > 0 ? formatDurationMin(data.tauPnrSec) : 'PASSED'}
              </div>
            </div>
            <div>
              <div className="hud-label text-[9px]">Data Age</div>
              <div className="font-mono text-xs font-bold text-slate-200">{formatRelativeAge(data.dataAgeSec)}</div>
            </div>
            <div>
              <div className="hud-label text-[9px]">MC Draws</div>
              <div className="font-mono text-xs font-bold text-violet-300">{evalData?.monteCarloSamples ?? 2000}</div>
            </div>
          </div>
        </div>

        <div className="glass-panel p-4 lg:col-span-8">
          <div className="mb-2 flex items-center justify-between px-1">
            <div>
              <div className="hud-label">Interactive 3D Interchange Topology</div>
              <h2 className="font-display text-base font-semibold text-white">{data.station.name}</h2>
            </div>
            {evalData && (
              <div className="text-right font-mono text-[11px] text-slate-300">
                Median <span className="font-bold text-cyan-neon">{formatDurationMin(evalData.transfer.medianSec)}</span> · p90 {formatDurationMin(evalData.transfer.p90Sec)}
              </div>
            )}
          </div>
          {evalData && <StationTopology3D station={data.station} transfer={evalData.transfer} heightClass="h-[295px]" />}
          {evalData && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
              <span>{evalData.transfer.routeNotes}</span>
              <span className="font-mono text-[10px] text-slate-500">
                walk {evalData.transfer.walkSec}s · stairs {evalData.transfer.stairsPenaltySec}s · lift {evalData.transfer.liftWaitSec}s · crowd ×{evalData.transfer.crowdMultiplier}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Charts: Monte Carlo Histogram + Risk Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-panel p-5">
          <div className="mb-3">
            <div className="hud-label">Monte Carlo Margin Distribution · M = D2&apos; − A1 − T − b</div>
            <h2 className="font-display text-base font-semibold text-white">Connection Survival Histogram</h2>
          </div>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={evalData?.marginHistogram ?? []}>
                <XAxis
                  dataKey="binStartSec"
                  tickFormatter={(v) => `${Math.round(v / 60)}m`}
                  stroke={chartColors.axis}
                  fontSize={10}
                />
                <YAxis stroke={chartColors.axis} fontSize={10} />
                <Tooltip
                  contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }}
                  labelFormatter={(v) => `Margin: ${(Number(v) / 60).toFixed(1)} min`}
                />
                <ReferenceLine x={0} stroke={chartColors.axis} strokeDasharray="3 3" />
                <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                  {(evalData?.marginHistogram ?? []).map((entry, idx) => (
                    <Cell key={idx} fill={entry.survived ? chartColors.normal : chartColors.critical} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {evalData && (
            <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-400">
              <span>Left of 0 = Missed connection</span>
              <span>Gaussian approx: {Math.round(evalData.pSurviveGaussian * 100)}% vs MC: {Math.round(evalData.pSurvive * 100)}%</span>
            </div>
          )}
        </div>

        <div className="glass-panel p-5">
          <div className="mb-3">
            <div className="hud-label">Evolution Over Time with 90% Credible Band</div>
            <h2 className="font-display text-base font-semibold text-white">Survival Probability Timeline</h2>
          </div>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData.length > 0 ? timelineData : [{ label: 'Now', p: Math.round(data.pSurvive * 100), lo: Math.round(data.ci.lower * 100), hi: Math.round(data.ci.upper * 100) }]}>
                <defs>
                  <linearGradient id="survGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00F0FF" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#00F0FF" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke={chartColors.axis} fontSize={10} />
                <YAxis domain={[0, 100]} stroke={chartColors.axis} fontSize={10} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                <Area type="monotone" dataKey="hi" stroke={chartColors.alternative} strokeOpacity={0.45} fill={chartColors.alternative} fillOpacity={0.12} name="CI Upper" />
                <Area type="monotone" dataKey="p" stroke={chartColors.normal} strokeWidth={2.5} fill="url(#survGrad)" name="P(survive) %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Factors + Recovery Alternatives */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel p-5 lg:col-span-5">
          <div className="mb-3">
            <div className="hud-label">Plain-Language Attribution (Blueprint F6)</div>
            <h2 className="font-display text-base font-semibold text-white">Why This Verdict?</h2>
          </div>
          <div className="space-y-2.5">
            {(evalData?.factors ?? []).map((f) => (
              <div key={f.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-semibold text-white">{f.label}</span>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      f.direction === 'positive'
                        ? 'text-emerald-400'
                        : f.direction === 'negative'
                          ? 'text-rose-400'
                          : 'text-slate-300'
                    }`}
                  >
                    {f.impactSec >= 0 ? '+' : ''}
                    {(f.impactSec / 60).toFixed(1)}m
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{f.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel p-5 lg:col-span-7">
          <div className="mb-3">
            <div className="hud-label">Dynamic Recovery Planner (Blueprint F5)</div>
            <h2 className="font-display text-base font-semibold text-white">Ranked Onward Options</h2>
          </div>
          <div className="space-y-2.5">
            {data.alternatives.map((opt, idx) => (
              <div
                key={opt.optionId}
                className={`glass-card flex flex-wrap items-center justify-between gap-3 p-3.5 ${
                  data.selectedAlternativeId === opt.optionId ? 'border-violet-neon/60 bg-violet-neon/10' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {idx === 0 && <span className="rounded bg-cyan-neon/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-neon">TOP RANKED</span>}
                    <span className="font-display text-sm font-semibold text-white">{opt.label}</span>
                    {opt.sharedFateWarning && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                        <CloudFog className="h-3 w-3" /> SHARED-FATE FOG
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{opt.reason}</p>
                  <div className="mt-1 font-mono text-[10px] text-slate-500">
                    {opt.interchange} · {opt.platform ?? 'TBD'} · dep {formatClockTime(opt.departTime)} · arr {formatClockTime(opt.arriveDestTime)} · {opt.changes} changes
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-display text-lg font-bold text-cyan-neon tabular-nums">
                      {Math.round(opt.pSurvive * 100)}%
                    </div>
                    <div className="font-mono text-[9px] text-slate-400">
                      {opt.expectedExtraDelayMin < 900 ? `+${opt.expectedExtraDelayMin}m` : 'N/A'}
                    </div>
                  </div>
                  {opt.type !== 'no_viable_service' && (
                    <button
                      disabled={busy}
                      onClick={() => patch({ selectedAlternativeId: opt.optionId })}
                      className="btn-ghost px-2.5 py-1.5"
                    >
                      {data.selectedAlternativeId === opt.optionId ? <CheckCircle2 className="h-4 w-4 text-violet-300" /> : 'Select'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Counterfactual What-If Engine */}
      <div className="glass-panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="hud-label">Counterfactual What-If Lab (Blueprint F9)</div>
            <h2 className="font-display text-lg font-semibold text-white">Simulate Delay, Staleness, Fog & Hold Scenarios</h2>
          </div>
          <button disabled={busy} onClick={runCounterfactual} className="btn-cyber">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Run Counterfactual
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Leg 1 Delay</span><span className="text-cyan-neon">+{whatIfDelayMin} min</span>
            </div>
            <input type="range" min={0} max={20} value={whatIfDelayMin} onChange={(e) => setWhatIfDelayMin(Number(e.target.value))} className="w-full accent-cyan-neon" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Data Age</span><span className="text-amber-400">{whatIfAgeMin} min</span>
            </div>
            <input type="range" min={0} max={25} value={whatIfAgeMin} onChange={(e) => setWhatIfAgeMin(Number(e.target.value))} className="w-full accent-amber-400" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Operator Hold P(h)</span><span className="text-emerald-400">{whatIfHold}%</span>
            </div>
            <input type="range" min={0} max={100} value={whatIfHold} onChange={(e) => setWhatIfHold(Number(e.target.value))} className="w-full accent-emerald-400" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Fog Correlation ρ</span><span className="text-violet-300">{whatIfFog.toFixed(2)}</span>
            </div>
            <input type="range" min={0} max={0.9} step={0.05} value={whatIfFog} onChange={(e) => setWhatIfFog(Number(e.target.value))} className="w-full accent-violet-400" />
          </label>
          <label className="flex items-center gap-2 pt-3 text-xs text-slate-300">
            <input type="checkbox" checked={whatIfLift} onChange={(e) => setWhatIfLift(e.target.checked)} className="accent-risk" />
            Lift Out of Order
          </label>
        </div>

        {whatIfResults && (
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {whatIfResults.map((r) => {
              const rc = statusColor(r.verdict);
              return (
                <div key={r.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-semibold text-white">{r.label}</span>
                    <span className={`font-mono text-[9px] font-bold uppercase ${rc.text}`}>{rc.label}</span>
                  </div>
                  <div className={`mt-2 font-display text-3xl font-bold tabular-nums ${rc.text}`}>
                    {Math.round(r.pSurvive * 100)}%
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    CI {Math.round(r.ciLower * 100)}–{Math.round(r.ciUpper * 100)}% · Transfer {r.transferMedianMin}m
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-300">{r.bestOptionLabel}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
