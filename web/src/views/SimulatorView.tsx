import React, { useState } from 'react';
import { Bug, Play, Power, RefreshCw, ShieldAlert } from 'lucide-react';
import type { JourneyRecord, ScenarioDefinition } from '@fog-mode/api-types';
import { statusColor } from '../lib/format';

interface Props {
  scenarios: ScenarioDefinition[];
  pipelineTrace: Array<{ id: string; ts: string; stage: string; eventType: string; summary: string; status: string }>;
  feedHealthy: boolean;
  onRunScenario: (
    id: string,
    faults?: { dropRate?: number; duplicateRate?: number; reorderRate?: number; extraDelaySec?: number }
  ) => Promise<{ journey: JourneyRecord; faults: { droppedCount: number; duplicatedCount: number; reorderedCount: number; feedKilled: boolean } } | void>;
  onToggleFeed: () => Promise<void>;
  onSweep: () => Promise<void>;
  onInjectMalformed: () => Promise<void>;
  onOpenDetail: (id: string) => void;
}

export function SimulatorView({
  scenarios,
  pipelineTrace,
  feedHealthy,
  onRunScenario,
  onToggleFeed,
  onSweep,
  onInjectMalformed,
  onOpenDetail,
}: Props) {
  const [dropRate, setDropRate] = useState(0);
  const [duplicateRate, setDuplicateRate] = useState(0);
  const [reorderRate, setReorderRate] = useState(0);
  const [extraDelayMin, setExtraDelayMin] = useState(0);
  const [lastRun, setLastRun] = useState<{
    scenario: ScenarioDefinition;
    journey: JourneyRecord;
    faults: { droppedCount: number; duplicatedCount: number; reorderedCount: number; feedKilled: boolean };
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleRun = async (s: ScenarioDefinition) => {
    setBusyId(s.id);
    try {
      const res = await onRunScenario(s.id, {
        dropRate: dropRate / 100,
        duplicateRate: duplicateRate / 100,
        reorderRate: reorderRate / 100,
        extraDelaySec: extraDelayMin * 60,
      });
      if (res) {
        setLastRun({ scenario: s, journey: res.journey, faults: res.faults });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="hud-label">Deterministic Scenario Replay & Fault Injection (Blueprint Section 9.7)</div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Simulation & Chaos Lab (S1–S14)</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onSweep} className="btn-ghost"><RefreshCw className="h-3.5 w-3.5" /> Sweep +6m</button>
          <button onClick={onInjectMalformed} className="btn-ghost"><Bug className="h-3.5 w-3.5 text-amber-400" /> Poison Event → DLQ</button>
          <button onClick={onToggleFeed} className={feedHealthy ? 'btn-danger' : 'btn-cyber'}>
            <Power className="h-3.5 w-3.5" /> {feedHealthy ? 'Kill Feed (S10)' : 'Restore Feed'}
          </button>
        </div>
      </div>

      {/* Fault Injector Controls */}
      <div className="glass-panel-strong p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <h2 className="font-display text-base font-semibold text-white">Fault Injector Configuration</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Drop Rate</span><span className="text-amber-400">{dropRate}%</span>
            </div>
            <input type="range" min={0} max={60} step={10} value={dropRate} onChange={(e) => setDropRate(Number(e.target.value))} className="w-full accent-amber-400" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Duplicate Rate</span><span className="text-violet-300">{duplicateRate}%</span>
            </div>
            <input type="range" min={0} max={100} step={10} value={duplicateRate} onChange={(e) => setDuplicateRate(Number(e.target.value))} className="w-full accent-violet-400" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Reorder Rate</span><span className="text-cyan-neon">{reorderRate}%</span>
            </div>
            <input type="range" min={0} max={100} step={10} value={reorderRate} onChange={(e) => setReorderRate(Number(e.target.value))} className="w-full accent-cyan-neon" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400">
              <span>Extra Delay Injection</span><span className="text-risk">+{extraDelayMin}m</span>
            </div>
            <input type="range" min={0} max={12} value={extraDelayMin} onChange={(e) => setExtraDelayMin(Number(e.target.value))} className="w-full accent-risk" />
          </label>
        </div>
      </div>

      {/* Last Run Result Banner */}
      {lastRun && (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-4 border-cyan-neon/40 p-5">
          <div>
            <div className="hud-label text-cyan-neon">Last Deterministic Replay · {lastRun.scenario.shortCode}</div>
            <h3 className="mt-0.5 font-display text-lg font-semibold text-white">{lastRun.scenario.name}</h3>
            <p className="mt-1 text-xs text-slate-300">{lastRun.journey.lastEvaluation?.headline}</p>
            <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10px] text-slate-400">
              <span>Expected: {lastRun.scenario.expectedFinalVerdict}</span>
              <span>Actual: <strong className={statusColor(lastRun.journey.status).text}>{lastRun.journey.status}</strong></span>
              <span>Dropped: {lastRun.faults.droppedCount}</span>
              <span>Dupes: {lastRun.faults.duplicatedCount}</span>
              <span>Reordered: {lastRun.faults.reorderedCount}</span>
            </div>
          </div>
          <button onClick={() => onOpenDetail(lastRun.journey.journeyId)} className="btn-cyber">
            Inspect Result
          </button>
        </div>
      )}

      {/* Scenario Catalog Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {scenarios.map((s) => {
          const c = statusColor(s.expectedFinalVerdict);
          return (
            <div key={s.id} className="glass-panel flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-cyan-neon/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-neon">
                    {s.shortCode}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${c.bg} ${c.border} ${c.text}`}>
                    {c.label}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-sm font-semibold text-white">{s.name}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{s.description}</p>
                <div className="mt-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 text-[10px] text-slate-300">
                  <strong className="text-slate-200">Expected:</strong> {s.expectedBehaviour}
                </div>
              </div>
              <button
                disabled={busyId === s.id}
                onClick={() => handleRun(s)}
                className="btn-cyber mt-3 w-full"
              >
                <Play className="h-3.5 w-3.5" />
                {busyId === s.id ? 'Replaying...' : 'Run Deterministic Replay'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Event Trace Table */}
      <div className="glass-panel p-5">
        <div className="mb-3 hud-label">Recent Pipeline Executions (Ingest → EventBridge → Evaluate → Recovery → Policy → SNS)</div>
        <div className="max-h-[280px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 font-mono text-[10px] uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Stage</th>
                <th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3">Summary</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
              {pipelineTrace.slice(0, 25).map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2 pr-3 text-slate-500">{ev.ts.slice(11, 19)}</td>
                  <td className="py-2 pr-3 font-semibold text-cyan-neon">{ev.stage}</td>
                  <td className="py-2 pr-3 text-slate-200">{ev.eventType}</td>
                  <td className="py-2 pr-3 font-sans text-slate-300">{ev.summary}</td>
                  <td className="py-2 uppercase text-[10px] text-slate-400">{ev.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
