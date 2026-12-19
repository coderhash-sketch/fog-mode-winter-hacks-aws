import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  FlaskConical,
  Power,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { CorridorId, JourneyRecord, ScenarioDefinition, TelemetrySnapshot } from '@fog-mode/api-types';
import { RailwayNetwork3D } from '../components/three/RailwayNetwork3D';
import { VerdictRing } from '../components/VerdictRing';
import { formatDurationMin, formatRelativeAge, statusColor } from '../lib/format';

interface Props {
  corridor: CorridorId;
  onChangeCorridor: (c: CorridorId) => void;
  journeys: JourneyRecord[];
  activeJourney: JourneyRecord | null;
  onSelectJourney: (j: JourneyRecord) => void;
  onOpenDetail: (id: string) => void;
  telemetry: TelemetrySnapshot | null;
  pipelineTrace: Array<{ id: string; ts: string; stage: string; eventType: string; summary: string; status: string }>;
  scenarios: ScenarioDefinition[];
  onRunScenario: (id: string) => Promise<void>;
  onToggleFeed: () => Promise<void>;
  onSweep: () => Promise<void>;
  onNavigate: (tab: string) => void;
  fogIntensity: number;
  busy: boolean;
}

export function OverviewView({
  corridor,
  onChangeCorridor,
  journeys,
  activeJourney,
  onSelectJourney,
  onOpenDetail,
  telemetry,
  pipelineTrace,
  scenarios,
  onRunScenario,
  onToggleFeed,
  onSweep,
  onNavigate,
  fogIntensity,
  busy,
}: Props) {
  const feedHealthy = telemetry?.feedHealthy ?? true;
  const quickScenarios = scenarios.filter((s) => ['s1', 's2', 's3', 's4', 's7', 's9', 's10', 's11', 'delhi-fog'].includes(s.id));

  return (
    <div className="space-y-6">
      {/* HERO 3D COMMAND VIEW */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#030712] shadow-glass">
        <RailwayNetwork3D
          corridor={corridor}
          activeJourney={activeJourney}
          fogIntensity={fogIntensity}
          feedHealthy={feedHealthy}
          heightClass="h-[460px] lg:h-[520px]"
        />

        {/* Top-left Hero Title & Corridor Switcher */}
        <div className="pointer-events-none absolute left-5 top-5 z-20 max-w-md space-y-3">
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-cyan-neon/35 bg-[#040B1A]/80 px-3 py-1 backdrop-blur-xl"
          >
            <CloudFog className="h-3.5 w-3.5 text-cyan-neon" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-neon">
              Autonomous Connection Intelligence · 2050
            </span>
          </motion.div>
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white drop-shadow-lg sm:text-4xl">
            Will you make your connection?
          </h1>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Probabilistic survival modeling, staleness-aware confidence, expected-cost alert timing, and instant recovery planning.
          </p>
          <div className="pointer-events-auto flex flex-wrap gap-2">
            <button
              onClick={() => onChangeCorridor('uk-thames')}
              className={`rounded-lg border px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition ${
                corridor === 'uk-thames'
                  ? 'border-cyan-neon bg-cyan-neon/20 text-cyan-neon shadow-cyan'
                  : 'border-white/15 bg-[#050C1B]/75 text-slate-300 hover:border-white/30'
              }`}
            >
              UK THAMES · RDG
            </button>
            <button
              onClick={() => onChangeCorridor('delhi-ncr')}
              className={`rounded-lg border px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition ${
                corridor === 'delhi-ncr'
                  ? 'border-violet-neon bg-violet-neon/25 text-violet-200 shadow-violet'
                  : 'border-white/15 bg-[#050C1B]/75 text-slate-300 hover:border-white/30'
              }`}
            >
              DELHI NCR · NDLS
            </button>
          </div>
        </div>

        {/* Floating Right Command Verdict HUD */}
        {activeJourney && (
          <motion.div
            key={activeJourney.journeyId}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            className="glass-panel-strong absolute right-4 top-4 z-20 hidden w-[300px] p-4 lg:block"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="hud-label">Active Journey Verdict</div>
                <div className="truncate font-display text-sm font-semibold text-white">{activeJourney.label}</div>
                <div className="font-mono text-[10px] text-slate-400">
                  {activeJourney.legs[0].serviceRef} → {activeJourney.interchange} → {activeJourney.legs[1].serviceRef}
                </div>
              </div>
            </div>

            <div className="my-3 flex justify-center">
              <VerdictRing
                pSurvive={activeJourney.pSurvive}
                ciLower={activeJourney.ci.lower}
                ciUpper={activeJourney.ci.upper}
                status={activeJourney.status}
                confidence={activeJourney.confidence}
                size={148}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                <div className="hud-label text-[9px]">Point of No Return</div>
                <div className={`font-mono text-xs font-bold tabular-nums ${activeJourney.tauPnrSec < 300 ? 'text-risk' : 'text-cyan-neon'}`}>
                  {activeJourney.tauPnrSec > 0 ? formatDurationMin(activeJourney.tauPnrSec) : 'PASSED'}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                <div className="hud-label text-[9px]">Data Freshness</div>
                <div className={`font-mono text-xs font-bold tabular-nums ${activeJourney.dataAgeSec >= 360 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {formatRelativeAge(activeJourney.dataAgeSec)}
                </div>
              </div>
            </div>

            {activeJourney.lastEvaluation && (
              <p className="mt-2.5 line-clamp-3 text-[11px] leading-relaxed text-slate-300">
                {activeJourney.lastEvaluation.explanation}
              </p>
            )}

            <button
              onClick={() => onOpenDetail(activeJourney.journeyId)}
              className="btn-cyber mt-3 w-full"
            >
              Inspect 3D Station & What-If
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        {/* Bottom-right live fault controls */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={onSweep}
            className="btn-ghost bg-[#050C1B]/80 backdrop-blur-xl"
            title="Advance virtual clock by 6 minutes and run Staleness Sweeper"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Sweep +6m
          </button>
          <button
            disabled={busy}
            onClick={onToggleFeed}
            className={feedHealthy ? 'btn-danger bg-[#050C1B]/80 backdrop-blur-xl' : 'btn-cyber bg-[#050C1B]/80 backdrop-blur-xl'}
          >
            <Power className="h-3.5 w-3.5" />
            {feedHealthy ? 'Kill Feed (S10)' : 'Restore Feed'}
          </button>
        </div>
      </div>

      {/* KPI TELEMETRY STRIP */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Active Journeys', value: telemetry?.activeJourneys ?? journeys.length, sub: 'Fan-out indexed', icon: Activity, color: 'text-cyan-neon' },
          { label: 'Alerts Sent', value: telemetry?.totalAlertsSent ?? 0, sub: `${telemetry?.totalAlertsSuppressed ?? 0} suppressed`, icon: AlertTriangle, color: 'text-rose-400' },
          { label: 'Duplicates Blocked', value: telemetry?.totalAlertsDeduped ?? 0, sub: 'Alert Ledger hash', icon: ShieldCheck, color: 'text-emerald-400' },
          { label: 'Pipeline Latency p95', value: `${telemetry?.latencyP95Ms ?? 0} ms`, sub: 'Target < 30,000 ms', icon: Zap, color: 'text-violet-300' },
          { label: 'Heartbeat Gap', value: `${telemetry?.heartbeatGapSec ?? 0}s`, sub: feedHealthy ? 'Feed healthy' : 'OUTAGE ACTIVE', icon: Clock, color: feedHealthy ? 'text-emerald-400' : 'text-amber-400' },
        ].map((k) => (
          <div key={k.label} className="glass-panel p-4">
            <div className="flex items-center justify-between">
              <span className="hud-label">{k.label}</span>
              <k.icon className={`h-4 w-4 ${k.color}`} />
            </div>
            <div className={`mt-2 font-display text-2xl font-bold tabular-nums ${k.color}`}>{k.value}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* QUICK SCENARIO LAUNCHER */}
      <div className="glass-panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="hud-label">Deterministic Replay Harness</div>
            <h2 className="font-display text-lg font-semibold text-white">One-Click Blueprint Scenarios (S1–S14)</h2>
          </div>
          <button onClick={() => onNavigate('simulator')} className="btn-ghost">
            <FlaskConical className="h-3.5 w-3.5 text-cyan-neon" />
            Open Full Lab ({scenarios.length} scenarios)
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {quickScenarios.map((s) => {
            const c = statusColor(s.expectedFinalVerdict);
            return (
              <button
                key={s.id}
                disabled={busy}
                onClick={() => onRunScenario(s.id)}
                className="glass-card flex items-start justify-between gap-3 p-3.5 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-cyan-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-neon">
                      {s.shortCode}
                    </span>
                    <span className={`font-mono text-[9px] font-semibold uppercase ${c.text}`}>{c.label}</span>
                  </div>
                  <div className="mt-1.5 truncate font-display text-xs font-semibold text-white">{s.name}</div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{s.description}</div>
                </div>
                <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-500" />
              </button>
            );
          })}
        </div>
      </div>

      {/* BOTTOM SPLIT: ACTIVE JOURNEYS + LIVE EVENTBRIDGE STREAM */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="hud-label">Monitored Connections</div>
              <h2 className="font-display text-lg font-semibold text-white">Active Journeys</h2>
            </div>
            <button onClick={() => onNavigate('journeys')} className="btn-ghost">
              Manage All
            </button>
          </div>
          <div className="space-y-2.5">
            {journeys.slice(0, 6).map((j) => {
              const c = statusColor(j.status);
              const selected = activeJourney?.journeyId === j.journeyId;
              return (
                <div
                  key={j.journeyId}
                  onClick={() => onSelectJourney(j)}
                  className={`glass-card flex cursor-pointer items-center justify-between gap-4 p-3.5 ${
                    selected ? 'border-cyan-neon/50 bg-cyan-neon/[0.06]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block h-2 w-2 rounded-full ${c.bg}`} style={{ backgroundColor: c.hex, boxShadow: `0 0 8px ${c.hex}` }} />
                      <span className="truncate font-display text-sm font-semibold text-white">{j.label}</span>
                      <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                        {j.userId}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400">
                      {j.legs[0].from} ({j.legs[0].serviceRef}) → {j.interchange} → {j.legs[1].to} ({j.legs[1].serviceRef}) · age {formatRelativeAge(j.dataAgeSec)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className={`font-display text-lg font-bold tabular-nums ${c.text}`}>
                        {Math.round(j.pSurvive * 100)}%
                      </div>
                      <div className="font-mono text-[9px] uppercase text-slate-400">{j.confidence}</div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetail(j.journeyId);
                      }}
                      className="btn-ghost px-2.5 py-1.5"
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-panel p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="hud-label">EventBridge · SQS · Policy · SNS</div>
              <h2 className="font-display text-lg font-semibold text-white">Live Pipeline Stream</h2>
            </div>
            <button onClick={() => onNavigate('telemetry')} className="btn-ghost">
              Inspect
            </button>
          </div>
          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
            {pipelineTrace.slice(0, 14).map((ev) => {
              const badge =
                ev.status === 'alerted'
                  ? 'border-risk/40 bg-risk/15 text-risk'
                  : ev.status === 'fault'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                    : ev.status === 'deduped'
                      ? 'border-violet-neon/40 bg-violet-neon/15 text-violet-200'
                      : ev.status === 'ignored_stale'
                        ? 'border-slate-500/40 bg-slate-500/15 text-slate-300'
                        : ev.status === 'suppressed'
                          ? 'border-slate-600/40 bg-slate-700/20 text-slate-400'
                          : 'border-cyan-neon/30 bg-cyan-neon/10 text-cyan-neon';
              return (
                <div key={ev.id} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${badge}`}>
                      {ev.stage}
                    </span>
                    <span className="font-mono text-[9px] text-slate-500">{ev.ts.slice(11, 19)}</span>
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-slate-300">{ev.summary}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
