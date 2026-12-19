import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Clock,
  CloudFog,
  History,
  Home,
  Link2,
  Radio,
  RefreshCw,
  ShieldCheck,
  TrainFront,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DelhiTrainRecord,
  HistoricalWindowDays,
  OfficialStatus,
  PreDepartureBenchmarkReport,
  PreDepartureEvaluation,
  PreDepartureTrainCatalogItem,
  PredictionHorizonHr,
  RakeConfidence,
} from '@fog-mode/core';
import { api } from '../lib/api';
import { useTheme } from '../contexts/ThemeContext';
import { DelhiCatalogueExplorer } from '../components/DelhiCatalogueExplorer';

interface Props {
  onSendAlert?: (payload: {
    trainRef: string;
    severity: 'watch' | 'at_risk' | 'critical' | 'stale';
    title: string;
    body: string;
    recommendedAction: string;
  }) => Promise<void>;
}

const WINDOWS: HistoricalWindowDays[] = [7, 14, 30, 90, 180, 365];

export function PreDepartureView({ onSendAlert }: Props) {
  const { chartColors } = useTheme();
  const [trains, setTrains] = useState<PreDepartureTrainCatalogItem[]>([]);
  const [trainNumber, setTrainNumber] = useState('12560');
  const [windowDays, setWindowDays] = useState<HistoricalWindowDays>(30);
  const [incomingDelayMin, setIncomingDelayMin] = useState(185);
  const [incomingCancelled, setIncomingCancelled] = useState(false);
  const [incomingDataAgeMin, setIncomingDataAgeMin] = useState(6);
  const [rakeConfidence, setRakeConfidence] = useState<RakeConfidence>('verified');
  const [alternateRakeAssigned, setAlternateRakeAssigned] = useState(false);
  const [officialStatus, setOfficialStatus] = useState<OfficialStatus>('none');
  const [sourceConflict, setSourceConflict] = useState(false);
  const [liveFeedUnavailable, setLiveFeedUnavailable] = useState(false);
  const [travelDurationMin, setTravelDurationMin] = useState(210); // 3.5 hrs away!
  const [stationBufferMin, setStationBufferMin] = useState(45);
  const [horizonFilter, setHorizonFilter] = useState<PredictionHorizonHr>(3);

  const [evaluation, setEvaluation] = useState<PreDepartureEvaluation | null>(null);
  const [modelBench, setModelBench] = useState<PreDepartureBenchmarkReport | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.listPreDepartureTrains().then((res) => {
      setTrains(res.trains);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .evaluatePreDeparture({
        trainNumber,
        windowDays,
        incomingDelayMin,
        incomingCancelled,
        incomingDataAgeMin,
        rakeConfidence,
        alternateRakeAssigned,
        officialStatus,
        officialRescheduledDelayMin: officialStatus === 'rescheduled' || officialStatus === 'delayed' ? Math.max(60, Math.round(incomingDelayMin * 0.65)) : undefined,
        sourceConflict,
        liveFeedUnavailable,
        passengerTravelDurationMin: travelDurationMin,
        stationArrivalBufferMin: stationBufferMin,
        hoursBeforeDeparture: 5,
      })
      .then((res) => {
        if (!cancelled) setEvaluation(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    trainNumber,
    windowDays,
    incomingDelayMin,
    incomingCancelled,
    incomingDataAgeMin,
    rakeConfidence,
    alternateRakeAssigned,
    officialStatus,
    sourceConflict,
    liveFeedUnavailable,
    travelDurationMin,
    stationBufferMin,
  ]);

  useEffect(() => {
    api.evaluatePreDepartureModels(trainNumber).then(setModelBench).catch(() => {});
  }, [trainNumber]);

  const selectTrain = (num: string) => {
    setTrainNumber(num);
    const t = trains.find((x) => x.trainNumber === num);
    if (t) {
      setIncomingDelayMin(t.defaultIncomingDelayMin);
      setRakeConfidence(t.defaultRakeConfidence);
      setAlternateRakeAssigned(false);
      setIncomingCancelled(false);
      setOfficialStatus('none');
      setLiveFeedUnavailable(false);
      setSourceConflict(false);
    }
  };

  const applyPreset = (p: 'normal' | 'late3h' | 'spare' | 'unknown' | 'resched' | 'cancel' | 'stale') => {
    setIncomingCancelled(false);
    setAlternateRakeAssigned(false);
    setOfficialStatus('none');
    setSourceConflict(false);
    setLiveFeedUnavailable(false);
    setIncomingDataAgeMin(6);
    setRakeConfidence('verified');
    if (p === 'normal') {
      setIncomingDelayMin(0);
    } else if (p === 'late3h') {
      setIncomingDelayMin(240);
    } else if (p === 'spare') {
      setIncomingDelayMin(300);
      setAlternateRakeAssigned(true);
    } else if (p === 'unknown') {
      setIncomingDelayMin(320);
      setRakeConfidence('unknown');
    } else if (p === 'resched') {
      setIncomingDelayMin(260);
      setOfficialStatus('rescheduled');
    } else if (p === 'cancel') {
      setOfficialStatus('cancelled');
    } else if (p === 'stale') {
      setIncomingDataAgeMin(95);
      setLiveFeedUnavailable(true);
    }
  };

  const guidanceColor =
    evaluation?.passengerGuidance.code === 'official_cancel'
      ? 'border-risk/60 bg-risk/15 text-rose-400'
      : evaluation?.passengerGuidance.code === 'official_reschedule' || evaluation?.passengerGuidance.code === 'official_delay'
        ? 'border-rose-400/50 bg-rose-500/10 text-rose-400'
        : evaluation?.passengerGuidance.code === 'recheck_before_leaving' || evaluation?.passengerGuidance.code === 'prepare_delay'
          ? 'border-amber-400/50 bg-amber-500/10 text-amber-400'
          : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-400';

  const benchRows = (modelBench?.rows ?? []).filter((r) => r.horizonHr === horizonFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hud-label text-cyan-neon">01 · Pre-Departure Intelligence Engine</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-neon/40 bg-cyan-neon/10 px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase text-cyan-neon">
              <Radio className="h-2.5 w-2.5 animate-pulse" />
              SIMULATED HISTORICAL &amp; RAKE DATA
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Should You Leave Home Yet?
          </h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Combines historical delay patterns, incoming rake turnaround feasibility, and live operational status before you travel hours to the station.
          </p>
        </div>

        <select
          value={trainNumber}
          onChange={(e) => selectTrain(e.target.value)}
          className="theme-input min-w-[280px] font-display font-semibold"
          aria-label="Select originating train"
        >
          {trains.map((t) => (
            <option key={t.trainNumber} value={t.trainNumber}>
              {t.trainNumber} · {t.trainName} ({t.scheduledDepartureLocal})
            </option>
          ))}
        </select>
      </div>

      {/* Searchable, Filterable, Paginated 68-Train Delhi-Origin Catalogue & Multi-Train Comparison */}
      <DelhiCatalogueExplorer
        selectedTrainNumber={trainNumber}
        travelDurationMin={travelDurationMin}
        stationBufferMin={stationBufferMin}
        onSelectTrain={(rec: DelhiTrainRecord) => {
          setTrainNumber(rec.trainNumber);
          setIncomingDelayMin(Math.round(rec.baseHistoricalDelayMin * 1.4));
          setRakeConfidence(rec.rakeConfidence);
          setAlternateRakeAssigned(false);
          setIncomingCancelled(false);
          setOfficialStatus('none');
          setLiveFeedUnavailable(false);
          setSourceConflict(false);
        }}
      />

      {/* 5-Stage Visual Intelligence Timeline */}
      {evaluation && (
        <div className="glass-panel grid grid-cols-2 gap-3 p-4 lg:grid-cols-5">
          {[
            { icon: History, title: '1. Historical', value: `${evaluation.historical.ewmaDelayMin}m EWMA`, sub: `${windowDays}d · n=${evaluation.historical.observationCount}` },
            { icon: Link2, title: '2. Incoming Rake', value: `+${evaluation.rakeAssessment.incomingEstimatedArrivalMinLate}m`, sub: `${evaluation.rakeAssessment.relationshipConfidence.toUpperCase()} link` },
            { icon: Radio, title: '3. Live Updates', value: liveFeedUnavailable ? 'OFFLINE' : `${evaluation.dataFreshnessMin}m old`, sub: sourceConflict ? 'Conflict!' : officialStatus === 'none' ? 'No official notice' : officialStatus.toUpperCase() },
            { icon: CloudFog, title: '4. Departure Risk', value: `${Math.round(evaluation.probabilities.pDelayed * 100)}% >15m`, sub: `Conf: ${evaluation.confidence}` },
            { icon: Home, title: '5. Leave Home', value: evaluation.passengerGuidance.recommendedLeaveHomeLocal, sub: `Recheck in ${evaluation.passengerGuidance.nextRecheckMin}m` },
          ].map((s, idx) => (
            <div key={s.title} className="relative rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <span className="hud-label text-[9px]">{s.title}</span>
                <s.icon className="h-3.5 w-3.5 text-cyan-neon" />
              </div>
              <div className="mt-1.5 font-display text-sm font-bold text-white tabular-nums">{s.value}</div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">{s.sub}</div>
              {idx < 4 && (
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-3.5 w-3.5 -translate-y-1/2 text-slate-500 lg:block" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Primary Action Guidance Banner */}
      {evaluation && (
        <div className={`rounded-2xl border p-5 ${guidanceColor}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                <span>
                  {evaluation.passengerGuidance.isOfficialConfirmation
                    ? 'AUTHORITATIVE RAILWAY NOTICE'
                    : 'PROBABILISTIC GUIDANCE · NOT AN OFFICIAL ANNOUNCEMENT'}
                </span>
                {loading && <RefreshCw className="h-3 w-3 animate-spin" />}
              </div>
              <h2 className="mt-1 font-display text-xl font-bold">{evaluation.passengerGuidance.headline}</h2>
              <p className="mt-1 text-xs leading-relaxed opacity-90">{evaluation.passengerGuidance.actionSummary}</p>
              <p className="mt-2 font-mono text-[11px] opacity-80">{evaluation.explanation}</p>
            </div>
            <div className="text-right">
              <div className="hud-label text-[9px]">Leave-Home Time</div>
              <div className="font-display text-2xl font-bold tabular-nums">
                {evaluation.passengerGuidance.recommendedLeaveHomeLocal}
              </div>
              <div className="font-mono text-[10px] opacity-80">
                Est. station arr: {evaluation.passengerGuidance.estimatedStationArrivalLocal}
              </div>
              {onSendAlert && evaluation.shouldNotify && (
                <button
                  onClick={() =>
                    onSendAlert({
                      trainRef: evaluation.train.trainNumber,
                      severity: evaluation.notificationSeverity === 'none' ? 'watch' : evaluation.notificationSeverity,
                      title: `${evaluation.train.trainNumber}: ${evaluation.passengerGuidance.headline}`,
                      body: evaluation.explanation,
                      recommendedAction: evaluation.passengerGuidance.actionSummary,
                    })
                  }
                  className="btn-cyber mt-2.5 py-1.5 text-[10px]"
                >
                  <Bell className="h-3 w-3" /> Send Push Alert
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6 SEPARATE Probabilities (Never lumped into one ambiguous %!) */}
      {evaluation && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'On-Time (≤5m)', val: evaluation.probabilities.pOnTime, color: 'text-emerald-400' },
            { label: 'Delayed (>15m)', val: evaluation.probabilities.pDelayed, color: 'text-amber-400', sub: `CI ${Math.round(evaluation.probabilityConfidenceInterval.lower * 100)}–${Math.round(evaluation.probabilityConfidenceInterval.upper * 100)}%` },
            { label: 'Sig Delay (≥45m)', val: evaluation.probabilities.pSignificantDelay, color: 'text-rose-400' },
            { label: 'Severe (≥120m)', val: evaluation.probabilities.pSevereDisruption, color: 'text-risk' },
            { label: 'Rescheduled', val: evaluation.probabilities.pRescheduled, color: 'text-violet-300' },
            { label: 'Cancelled', val: evaluation.probabilities.pCancelled, color: 'text-risk' },
          ].map((k) => (
            <div key={k.label} className="glass-panel p-4">
              <div className="hud-label text-[9px]">{k.label}</div>
              <div className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${k.color}`}>
                {Math.round(k.val * 100)}%
              </div>
              {k.sub && <div className="mt-0.5 font-mono text-[9px] text-slate-400">{k.sub}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Interactive Split: Incoming Rake + Scenario Controls (Left) & Factors + Delay Interval (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-4 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="hud-label">Interactive Scenario Lab (Tests all 20 Pre-Departure Edge Cases)</div>
              <h2 className="font-display text-base font-semibold text-white">Incoming Rake &amp; Commute Controls</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['normal', 'On Time'],
                ['late3h', '+4h Late'],
                ['spare', 'Spare Rake'],
                ['unknown', 'Unknown Link'],
                ['resched', 'Rescheduled'],
                ['cancel', 'Cancelled'],
                ['stale', 'No Feed'],
              ] as const).map(([id, lbl]) => (
                <button key={id} onClick={() => applyPreset(id)} className="btn-ghost px-2.5 py-1 text-[10px]">
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-slate-400">Incoming Rake Delay</span>
                <span className="font-bold text-amber-400">+{incomingDelayMin} min</span>
              </div>
              <input type="range" min={0} max={720} step={15} value={incomingDelayMin} onChange={(e) => setIncomingDelayMin(Number(e.target.value))} className="w-full accent-amber-400" />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-slate-400">Live Data Age</span>
                <span className="font-bold text-cyan-neon">{incomingDataAgeMin} min</span>
              </div>
              <input type="range" min={0} max={120} step={5} value={incomingDataAgeMin} onChange={(e) => setIncomingDataAgeMin(Number(e.target.value))} className="w-full accent-cyan-neon" />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-slate-400">Home → Station Travel Time</span>
                <span className="font-bold text-white">{(travelDurationMin / 60).toFixed(1)} hrs</span>
              </div>
              <input type="range" min={15} max={300} step={15} value={travelDurationMin} onChange={(e) => setTravelDurationMin(Number(e.target.value))} className="w-full accent-sky-400" />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-slate-400">Station Arrival Buffer</span>
                <span className="font-bold text-emerald-400">{stationBufferMin} min</span>
              </div>
              <input type="range" min={15} max={90} step={5} value={stationBufferMin} onChange={(e) => setStationBufferMin(Number(e.target.value))} className="w-full accent-emerald-400" />
            </label>

            <label className="space-y-1">
              <span className="hud-label text-[9px]">Rake Relationship Confidence</span>
              <select value={rakeConfidence} onChange={(e) => setRakeConfidence(e.target.value as RakeConfidence)} className="theme-input w-full">
                <option value="verified">Verified rake link</option>
                <option value="probable">Probable rake link</option>
                <option value="unknown">Unknown (do NOT propagate delay)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="hud-label text-[9px]">Official Operator Status</span>
              <select value={officialStatus} onChange={(e) => setOfficialStatus(e.target.value as OfficialStatus)} className="theme-input w-full">
                <option value="none">No official notice yet</option>
                <option value="delayed">Official delay confirmed</option>
                <option value="rescheduled">Official rescheduling confirmed</option>
                <option value="cancelled">Official cancellation confirmed</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={alternateRakeAssigned} onChange={(e) => setAlternateRakeAssigned(e.target.checked)} className="accent-emerald-400" />
              Alternate Spare Rake Assigned
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={incomingCancelled} onChange={(e) => setIncomingCancelled(e.target.checked)} className="accent-risk" />
              Incoming Service Cancelled
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={sourceConflict} onChange={(e) => setSourceConflict(e.target.checked)} className="accent-amber-400" />
              Conflicting Sources
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={liveFeedUnavailable} onChange={(e) => setLiveFeedUnavailable(e.target.checked)} className="accent-slate-400" />
              Live Feed Unavailable
            </label>
          </div>
        </div>

        {/* Turnaround & Factors Panel */}
        {evaluation && (
          <div className="glass-panel space-y-4 p-5 lg:col-span-5">
            <div>
              <div className="hud-label">Rake Turnaround &amp; Departure Interval</div>
              <h2 className="font-display text-base font-semibold text-white">
                <TrainFront className="mr-1.5 inline h-4 w-4 text-cyan-neon" />
                {evaluation.rakeAssessment.feasibilityLabel}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <div className="hud-label text-[8px]">Scheduled Turnaround</div>
                <div className="font-mono text-sm font-bold text-white">{evaluation.rakeAssessment.scheduledTurnaroundMin}m</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <div className="hud-label text-[8px]">Prep Window Left</div>
                <div className={`font-mono text-sm font-bold ${evaluation.rakeAssessment.turnaroundShortfallMin > 0 ? 'text-risk' : 'text-emerald-400'}`}>
                  {evaluation.rakeAssessment.availablePreparationMin}m
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <div className="hud-label text-[8px]">Delay p10–p90</div>
                <div className="font-mono text-sm font-bold text-cyan-neon">
                  {evaluation.predictedDelayIntervalMin.p10}–{evaluation.predictedDelayIntervalMin.p90}m
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {evaluation.factors.map((f) => (
                <div key={f.label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-white">{f.label}</span>
                    <span className={f.impact === 'negative' ? 'text-rose-400' : f.impact === 'positive' ? 'text-emerald-400' : 'text-slate-400'}>
                      {f.impact.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{f.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Historical Delay Intelligence Charts */}
      {evaluation && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="hud-label">Layer A — Historical Delay Intelligence (n={evaluation.historical.observationCount} simulated obs)</div>
              <h2 className="font-display text-lg font-bold text-white">
                Performance Summary · Reliability Score {evaluation.historical.reliabilityScore}/100 · Rake Corr r={evaluation.historical.incomingOutgoingCorrelation}
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WINDOWS.map((w) => (
                <button
                  key={w}
                  onClick={() => setWindowDays(w)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                    windowDays === w
                      ? 'border-cyan-neon bg-cyan-neon/20 text-cyan-neon'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {w}d
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="glass-panel p-4">
              <div className="hud-label mb-2">Departure Delay Distribution ({windowDays}d)</div>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={evaluation.historical.delayHistogram}>
                    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                    <XAxis dataKey="bucket" stroke={chartColors.axis} fontSize={9} />
                    <YAxis stroke={chartColors.axis} fontSize={9} />
                    <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                    <Bar dataKey="count" fill={chartColors.normal} radius={[4, 4, 0, 0]} name="Departures" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel p-4">
              <div className="hud-label mb-2">Day-of-Week Mean Delay ({windowDays}d)</div>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={evaluation.historical.dayOfWeekStats}>
                    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                    <XAxis dataKey="day" stroke={chartColors.axis} fontSize={9} />
                    <YAxis stroke={chartColors.axis} fontSize={9} tickFormatter={(v) => `${v}m`} />
                    <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                    <Bar dataKey="meanDelayMin" fill={chartColors.alternative} radius={[4, 4, 0, 0]} name="Mean Delay (m)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel p-4">
              <div className="hud-label mb-2">Seasonal Monthly Trend ({windowDays}d)</div>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evaluation.historical.monthlyTrend}>
                    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                    <XAxis dataKey="month" stroke={chartColors.axis} fontSize={9} />
                    <YAxis stroke={chartColors.axis} fontSize={9} tickFormatter={(v) => `${v}m`} />
                    <Tooltip contentStyle={{ background: chartColors.tooltipBg, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText, borderRadius: 10, fontSize: 11 }} />
                    <Line type="monotone" dataKey="meanDelayMin" stroke={chartColors.warning} strokeWidth={2.5} dot={{ r: 3 }} name="Mean Delay (m)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Departure Model Evaluation Dashboard (5 Models × 4 Horizons) */}
      {modelBench && (
        <div className="glass-panel space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="hud-label">Strict Chronological Evaluation · Zero Future-Data Leakage (Section 13)</div>
              <h2 className="font-display text-lg font-bold text-white">Pre-Departure Model Comparison (Hold-out n={modelBench.testSampleSize})</h2>
            </div>
            <div className="flex gap-1.5">
              {([12, 6, 3, 1] as PredictionHorizonHr[]).map((h) => (
                <button
                  key={h}
                  onClick={() => setHorizonFilter(h)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                    horizonFilter === h
                      ? 'border-violet-neon bg-violet-neon/20 text-violet-300'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  T−{h}h
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{modelBench.disclaimer}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Model</th>
                  <th className="py-2 pr-3">MAE (m)</th>
                  <th className="py-2 pr-3">RMSE (m)</th>
                  <th className="py-2 pr-3">Brier</th>
                  <th className="py-2 pr-3">Prec / Rec</th>
                  <th className="py-2 pr-3">False %</th>
                  <th className="py-2">Missed %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {benchRows.map((r) => (
                  <tr key={r.modelName} className={r.modelName.includes('Combined') ? 'bg-cyan-neon/[0.06]' : ''}>
                    <td className="py-2 pr-4 font-sans font-semibold text-white">{r.modelName}</td>
                    <td className="py-2 pr-3 text-cyan-neon">{r.maeMin}</td>
                    <td className="py-2 pr-3 text-slate-300">{r.rmseMin}</td>
                    <td className="py-2 pr-3 text-emerald-400">{r.brierScore}</td>
                    <td className="py-2 pr-3 text-violet-300">{(r.precision * 100).toFixed(0)}% / {(r.recall * 100).toFixed(0)}%</td>
                    <td className="py-2 pr-3 text-amber-400">{r.falseWarningPct}%</td>
                    <td className="py-2 text-rose-400">{r.missedDisruptionPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
