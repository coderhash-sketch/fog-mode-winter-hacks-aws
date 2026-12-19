import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AuditEntry, JourneyRecord } from '@fog-mode/api-types';
import { DataStatusBadge } from '../components/ModeBadge';

const PITCH_SLIDES = [
  { step: 1, title: '1. Problem', body: 'Passengers taking two trains home often learn Train 1 is late, but still cannot tell whether their connection is safe when updates are patchy and platform transfer times vary.' },
  { step: 2, title: '2. Why Current Info Fails', body: 'Raw delay numbers ignore transfer walking time, platform swaps, lift availability, data staleness, and multi-source contradictions — leading to missed trains or alarm fatigue.' },
  { step: 3, title: '3. Fog Mode Solution', body: 'Three connected probabilistic engines: Pre-Departure Intelligence (68 reference trains), Connection Survival (Monte Carlo + Dijkstra), and Journey Recovery (ranked feasible alternatives).' },
  { step: 4, title: '4. Architecture', body: 'RailwayDataProvider → EventBridge → SQS+DLQ → Lambda → DynamoDB Single-Table (WatchIndex + monotonic versions) → Policy Engine (stateHash dedup) → SNS. Zero AWS imports in core.' },
  { step: 5, title: '5. Live Demo', body: 'Run any reproducible scenario below against the exact live backend runtime — never a mock animation.' },
  { step: 6, title: '6. Validation', body: 'Published synthetic benchmarks (Brier 0.1272, ROC AUC 0.9319, N=120) validate math under the generative model. We explicitly distinguish synthetic results from real-world accuracy.' },
  { step: 7, title: '7. Impact', body: 'Reduces noisy alerts (1.29 alerts/journey vs B0 2.92, B3 4.00 in synthetic eval), exposes stale data honestly, and equips passengers with actionable next-train guidance.' },
  { step: 8, title: '8. Commercial Path', body: 'Read-only intelligence layer aligned with Indian Railways RailTech Policy (50:50 rolling pilot) and AWS APN Software Path → Marketplace GA → automated FTR.' },
];

type JudgeScenarioKey =
  | 'normal'
  | 'moderate'
  | 'critical'
  | 'stale'
  | 'conflict'
  | 'missed'
  | 'alternative'
  | 'platform';

const JUDGE_SCENARIOS: Array<{
  key: JudgeScenarioKey;
  title: string;
  tag: string;
  desc: string;
  backendId: string;
  conflictTest?: boolean;
}> = [
  { key: 'normal', title: 'Normal On-Time Journey', tag: 'S1 · Safe', desc: 'Both trains fresh & on time. Policy stays completely silent.', backendId: 's1' },
  { key: 'moderate', title: 'Moderate Delay (No Spam)', tag: 'S2 · Tight', desc: 'Minor 4m delay; transfer slack remains viable. Silent watch.', backendId: 's2' },
  { key: 'critical', title: 'Critical Delay (Delhi NCR Fog Corridor)', tag: 'FOG-IN · WillMiss', desc: 'Gurugram → New Delhi → Ghaziabad dense fog disruption with ranked alternatives.', backendId: 'delhi-fog' },
  { key: 'stale', title: 'Stale / Patchy Feed', tag: 'S4 · Uncertainty', desc: 'Updates age past threshold; CI widens & confidence drops to Low.', backendId: 's4' },
  { key: 'conflict', title: 'Conflicting Multi-Source Updates', tag: 'Reconciliation', desc: 'Two feeds disagree wildly; variance inflated rather than averaged.', backendId: 's1', conflictTest: true },
  { key: 'missed', title: 'Missed Connection Risk Alert', tag: 'S3 · 1 Alert', desc: 'Leg 1 slips 9m; exactly 1 deduplicated alert sent.', backendId: 's3' },
  { key: 'alternative', title: 'Alternative Service Recovery', tag: 'S7 · Cancelled', desc: 'Connecting train cancelled; engine ranks feasible onward options.', backendId: 's7' },
  { key: 'platform', title: 'Platform Swap & Transfer Uncertainty', tag: 'S5 · Transfer', desc: 'Last-minute far platform change increases Dijkstra walk buffer.', backendId: 's5' },
];

export function JudgeModeView({
  onOpenDetail,
  onRefresh,
}: {
  onOpenDetail: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [result, setResult] = useState<{
    title: string;
    journey: JourneyRecord;
    audit: AuditEntry[];
    extraNote?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runJudgeScenario = async (sc: typeof JUDGE_SCENARIOS[number]) => {
    setRunningKey(sc.key);
    setError(null);
    try {
      const res = await api.runScenario(sc.backendId, { userId: 'meera' });
      let extraNote: string | undefined;

      if (sc.conflictTest) {
        const leg1 = res.journey.legs[0];
        const baseTs = new Date(Date.parse(res.journey.updatedAt) + 60_000).toISOString();
        await fetch('/api/sim/inject-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Demo-User': 'meera' },
          body: JSON.stringify({
            rawEvent: {
              source: 'source-alpha',
              eventId: `judge-alpha-${Date.now()}`,
              serviceId: leg1.serviceRef,
              serviceDate: leg1.serviceDate ?? leg1.depart.slice(0, 10),
              stopSeq: 2,
              stopCode: res.journey.interchange,
              kind: 'estimate',
              time: leg1.arrive,
              delaySec: 60,
              platform: leg1.platform ?? 'P7',
              status: 'on_time',
              sourceTs: baseTs,
              version: 10,
              sourceQuality: 0.9,
            },
          }),
        });
        await fetch('/api/sim/inject-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Demo-User': 'meera' },
          body: JSON.stringify({
            rawEvent: {
              source: 'source-beta',
              eventId: `judge-beta-${Date.now()}`,
              serviceId: leg1.serviceRef,
              serviceDate: leg1.serviceDate ?? leg1.depart.slice(0, 10),
              stopSeq: 2,
              stopCode: res.journey.interchange,
              kind: 'estimate',
              time: leg1.arrive,
              delaySec: 780,
              platform: leg1.platform ?? 'P7',
              status: 'delayed',
              sourceTs: baseTs,
              version: 11,
              sourceQuality: 0.9,
            },
          }),
        });
        const refreshed = await api.getJourney(res.journey.journeyId);
        extraNote = `Injected conflicting estimates (+1m vs +13m). Reconciliation contradiction flag: ${
          refreshed.lastEvaluation?.reconciliation?.contradictionDetected ? 'DETECTED (variance inflated)' : 'Checked'
        }.`;
        setResult({ title: sc.title, journey: refreshed, audit: refreshed.audit, extraNote });
      } else {
        setResult({ title: sc.title, journey: res.journey, audit: res.audit });
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scenario execution failed');
    } finally {
      setRunningKey(null);
    }
  };

  const slide = PITCH_SLIDES[slideIdx]!;

  return (
    <div className="space-y-6">
      <section className="enterprise-surface p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="hud-label flex items-center gap-1.5 text-blue-600"><Award className="h-3.5 w-3.5" /> Hackathon Judge Mode</span>
              <DataStatusBadge status="SIMULATED" detail="Live Engine · Synthetic Events" />
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
              Reproducible Evaluation Console (8 Scenarios)
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Every button runs the <strong>actual Fog Mode ingestion, reconciliation, Monte Carlo, Dijkstra transfer,
              alert policy, recovery, and audit pipeline</strong> — zero faked animations.
            </p>
          </div>
        </div>

        {/* 8-step guided pitch bar */}
        <div className="mt-5 grid gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {PITCH_SLIDES.map((s, i) => (
            <button
              key={s.step}
              onClick={() => setSlideIdx(i)}
              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                i === slideIdx
                  ? 'border-blue-600 bg-blue-600 text-white keep-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-sm text-slate-800 dark:text-slate-100">
          <span><strong>{slide.title}:</strong> {slide.body}</span>
          {slideIdx < PITCH_SLIDES.length - 1 && (
            <button onClick={() => setSlideIdx((v) => v + 1)} className="btn-cyber shrink-0 py-1.5">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* 8 Reproducible Scenarios */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {JUDGE_SCENARIOS.map((sc) => (
          <div key={sc.key} className="enterprise-surface flex flex-col justify-between p-4">
            <div>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {sc.tag}
              </span>
              <h3 className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-white">{sc.title}</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sc.desc}</p>
            </div>
            <button
              onClick={() => runJudgeScenario(sc)}
              disabled={runningKey !== null}
              className="btn-primary keep-white mt-4 w-full py-1.5 text-xs"
            >
              <Play className="h-3 w-3" /> {runningKey === sc.key ? 'Running Pipeline...' : 'Run Live'}
            </button>
          </div>
        ))}
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700">
          <AlertTriangle className="mr-1.5 inline h-4 w-4" /> {error}
        </div>
      )}

      {result && (
        <section className="enterprise-surface space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="hud-label">Live Computed Pipeline Output</div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {result.title} — {result.journey.label}
              </h2>
            </div>
            <button onClick={() => onOpenDetail(result.journey.journeyId)} className="btn-cyber">
              <TrainFront className="h-3.5 w-3.5" /> Inspect in 3D Station Twin
            </button>
          </div>

          {result.extraNote && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
              <Sparkles className="mr-1.5 inline h-4 w-4" /> {result.extraNote}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="enterprise-muted p-4"><div className="hud-label">Verdict</div><div className="mt-1 font-display text-xl font-bold">{result.journey.status}</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label">P(Survive)</div><div className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-600">{(result.journey.pSurvive * 100).toFixed(1)}%</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label">90% Interval</div><div className="mt-1 font-mono text-sm font-bold">{Math.round(result.journey.ci.lower * 100)}% – {Math.round(result.journey.ci.upper * 100)}%</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label flex items-center gap-1"><Clock className="h-3 w-3" /> Freshness</div><div className="mt-1 font-mono text-sm font-bold">{result.journey.dataAgeSec}s · {result.journey.confidence}</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label flex items-center gap-1"><Layers className="h-3 w-3" /> Alternatives</div><div className="mt-1 font-mono text-xl font-bold">{result.journey.alternatives.length}</div></div>
          </div>

          <div className="enterprise-muted p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            <strong>Engine Explanation:</strong> {result.journey.lastEvaluation?.explanation}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Top Recovery Alternatives</h3>
              <div className="space-y-2">
                {result.journey.alternatives.slice(0, 3).map((alt) => (
                  <div key={alt.optionId} className="enterprise-muted p-3 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">{alt.label}</div>
                    <div className="mt-0.5 text-slate-500">P(survive): {(alt.pSurvive * 100).toFixed(0)}% · +{alt.expectedExtraDelayMin}m · {alt.reason}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-500"><ShieldCheck className="h-3.5 w-3.5" /> Decision Audit Trail</h3>
              <div className="space-y-2">
                {result.audit.slice(0, 4).map((a) => (
                  <div key={a.auditId} className="enterprise-muted flex items-start gap-2 p-3 text-xs">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div>
                      <div className="font-semibold">{a.deliveryStatus ?? a.type} · {a.headline}</div>
                      <div className="text-[11px] text-slate-500">{a.explanation}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
