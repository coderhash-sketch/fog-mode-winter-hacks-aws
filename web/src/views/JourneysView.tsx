import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import type { CorridorId, CreateJourneyRequest, JourneyRecord } from '@fog-mode/api-types';
import { validateJourney } from '@fog-mode/core';
import { INDIA_STATIONS } from '../lib/india-network';
import { confidenceColor, formatClockTime, formatRelativeAge, statusColor } from '../lib/format';

interface Props {
  journeys: JourneyRecord[];
  activeUser: string;
  scope: 'mine' | 'all';
  onChangeScope: (s: 'mine' | 'all') => void;
  onCreate: (payload: CreateJourneyRequest) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenDetail: (id: string) => void;
}

const STATION_DATALIST = [
  ...INDIA_STATIONS.map((s) => ({ code: s.code, label: `${s.name} (${s.city})` })),
  { code: 'PAD', label: 'London Paddington (UK)' },
  { code: 'RDG', label: 'Reading Interchange (UK)' },
  { code: 'OXF', label: 'Oxford (UK)' },
  { code: 'DID', label: 'Didcot Parkway (UK)' },
];

export function JourneysView({
  journeys,
  activeUser,
  scope,
  onChangeScope,
  onCreate,
  onDelete,
  onOpenDetail,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [corridor, setCorridor] = useState<CorridorId>('delhi-ncr');
  const [label, setLabel] = useState('Delhi → Prayagraj → Kanpur (90m window)');
  const [travelDate, setTravelDate] = useState('2026-12-19');
  const [from, setFrom] = useState('NDLS');
  const [interchange, setInterchange] = useState('PRYJ');
  const [to, setTo] = useState('CNB');
  const [service1, setService1] = useState('22436');
  const [service2, setService2] = useState('12418');
  const [slackMin, setSlackMin] = useState(90);
  const [headwayMin, setHeadwayMin] = useState(60);
  const [isLastService, setIsLastService] = useState(false);
  const [stepFree, setStepFree] = useState(false);
  const [luggage, setLuggage] = useState<'none' | 'light' | 'heavy'>('light');
  const [pace, setPace] = useState<'fast' | 'normal' | 'slow' | 'assisted'>('normal');
  const [unfamiliar, setUnfamiliar] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const applyPreset = (preset: 'pryj' | 'uk' | 'delhi') => {
    if (preset === 'pryj') {
      setCorridor('delhi-ncr');
      setFrom('NDLS');
      setInterchange('PRYJ');
      setTo('CNB');
      setService1('22436');
      setService2('12418');
      setSlackMin(90);
      setLabel('Delhi → Prayagraj → Kanpur (Primary Scenario)');
    } else if (preset === 'uk') {
      setCorridor('uk-thames');
      setFrom('PAD');
      setInterchange('RDG');
      setTo('OXF');
      setService1('GW101');
      setService2('GW201');
      setSlackMin(10);
      setLabel('Paddington → Reading → Oxford');
    } else {
      setCorridor('delhi-ncr');
      setFrom('GGN');
      setInterchange('NDLS');
      setTo('GZB');
      setService1('NR108');
      setService2('NR241');
      setSlackMin(14);
      setLabel('Gurugram → New Delhi → Ghaziabad');
    }
  };

  // Build candidate payload & run real Journey Validation Engine before submission!
  const candidatePayload: CreateJourneyRequest = useMemo(() => {
    const base = Date.parse(`${travelDate}T18:00:00.000Z`);
    const safeBase = Number.isNaN(base) ? Date.parse('2026-12-19T18:00:00.000Z') : base;
    const leg1Arr = safeBase + 60 * 60_000;
    const leg2Dep = leg1Arr + slackMin * 60_000;
    const leg2Arr = leg2Dep + 45 * 60_000;
    return {
      label,
      corridor,
      interchange,
      legs: [
        {
          from,
          to: interchange,
          depart: new Date(safeBase).toISOString(),
          arrive: new Date(leg1Arr).toISOString(),
          serviceRef: service1,
          serviceDate: travelDate,
          platform: corridor === 'uk-thames' ? 'P7' : 'P4',
          headwayMin: 20,
          isLastService: false,
        },
        {
          from: interchange,
          to,
          depart: new Date(leg2Dep).toISOString(),
          arrive: new Date(leg2Arr).toISOString(),
          serviceRef: service2,
          serviceDate: travelDate,
          platform: 'P10',
          headwayMin,
          isLastService,
        },
      ],
      profile: { stepFree, luggage, pace, unfamiliarStation: unfamiliar, withChildren: false },
      notify: { channels: ['in_app', 'email'], quietHours: { enabled: false, startHour: 23, endHour: 6 } },
    };
  }, [label, corridor, travelDate, from, interchange, to, service1, service2, slackMin, headwayMin, isLastService, stepFree, luggage, pace, unfamiliar]);

  const validation = useMemo(() => validateJourney(candidatePayload), [candidatePayload]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) return;
    setSubmitting(true);
    try {
      await onCreate(candidatePayload);
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="hud-label">Intelligent Journey Builder · Validation & Lifecycle Engine</div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Passenger Journeys & Accessibility</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
            <button
              onClick={() => onChangeScope('mine')}
              className={`rounded-lg px-3 py-1 font-mono text-[10px] font-semibold uppercase transition ${
                scope === 'mine' ? 'bg-cyan-neon/20 text-cyan-neon' : 'text-slate-400 hover:text-white'
              }`}
            >
              My Journeys ({activeUser})
            </button>
            <button
              onClick={() => onChangeScope('all')}
              className={`rounded-lg px-3 py-1 font-mono text-[10px] font-semibold uppercase transition ${
                scope === 'all' ? 'bg-violet-neon/25 text-violet-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Users (Demo)
            </button>
          </div>
          <button onClick={() => setShowForm((v) => !v)} className="btn-cyber">
            <Plus className="h-4 w-4" />
            Plan Connection
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="glass-panel-strong space-y-4 p-5">
          <datalist id="fog-stations">
            {STATION_DATALIST.map((s) => (
              <option key={s.code} value={s.code}>{s.label}</option>
            ))}
          </datalist>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Intelligent Two-Leg Journey Builder</h2>
              <p className="text-[11px] text-slate-400">Validated live via Dijkstra platform pathfinding &amp; Minimum Safe Transfer Buffer. Schedules are simulated demo inputs.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => applyPreset('pryj')} className="btn-cyber text-[10px]">
                Primary: Delhi → PRYJ → Kanpur
              </button>
              <button type="button" onClick={() => applyPreset('delhi')} className="btn-ghost text-[10px]">
                Delhi NCR Ring
              </button>
              <button type="button" onClick={() => applyPreset('uk')} className="btn-ghost text-[10px]">
                UK Thames
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="hud-label">Journey Label</span>
              <input value={label} onChange={(e) => setLabel(e.target.value)} className="theme-input w-full" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Travel Date</span>
              <input type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Origin Station</span>
              <input list="fog-stations" value={from} onChange={(e) => setFrom(e.target.value.toUpperCase())} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Interchange Station</span>
              <input list="fog-stations" value={interchange} onChange={(e) => setInterchange(e.target.value.toUpperCase())} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Final Destination</span>
              <input list="fog-stations" value={to} onChange={(e) => setTo(e.target.value.toUpperCase())} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">First Train (Leg 1)</span>
              <input value={service1} onChange={(e) => setService1(e.target.value.toUpperCase())} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Connecting Train (Leg 2)</span>
              <input value={service2} onChange={(e) => setService2(e.target.value.toUpperCase())} className="theme-input w-full font-mono" />
            </label>
            <label className="space-y-1">
              <span className="hud-label">Transfer Window (min)</span>
              <input type="number" min={0} max={240} value={slackMin} onChange={(e) => setSlackMin(Number(e.target.value))} className="theme-input w-full font-mono" />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" checked={stepFree} onChange={(e) => setStepFree(e.target.checked)} className="accent-cyan-neon" />
              <Accessibility className="h-3.5 w-3.5 text-cyan-neon" /> Step-Free Access
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" checked={unfamiliar} onChange={(e) => setUnfamiliar(e.target.checked)} className="accent-violet-400" />
              Unfamiliar Station
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" checked={isLastService} onChange={(e) => setIsLastService(e.target.checked)} className="accent-risk" />
              Last Service
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
              <select value={luggage} onChange={(e) => setLuggage(e.target.value as any)} className="theme-input py-1">
                <option value="none">No luggage</option>
                <option value="light">Light luggage</option>
                <option value="heavy">Heavy luggage</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              <select value={pace} onChange={(e) => setPace(e.target.value as any)} className="theme-input py-1">
                <option value="fast">Fast pace</option>
                <option value="normal">Normal pace</option>
                <option value="slow">Slow pace</option>
                <option value="assisted">Assisted pace</option>
              </select>
            </label>
          </div>

          {/* Live Journey Validation Banner */}
          <div
            className={`rounded-xl border p-3 text-xs ${
              !validation.valid
                ? 'border-risk/50 bg-risk/10 text-rose-400'
                : validation.issues.length > 0
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                {validation.valid ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                {validation.summary}
              </span>
              <span className="font-mono text-[10px]">
                Min Safe Transfer: {validation.minimumSafeTransferMin}m
              </span>
            </div>
            {validation.issues.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 pl-5 text-[11px] list-disc">
                {validation.issues.map((iss) => (
                  <li key={iss.code}>{iss.message}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={submitting || !validation.valid} className="btn-cyber disabled:opacity-45">
              {submitting ? 'Validating & Saving...' : 'Start Monitoring Connection'}
            </button>
          </div>
        </form>
      )}

      {journeys.length === 0 ? (
        <div className="glass-panel p-12 text-center">
          <p className="font-display text-lg font-semibold text-white">No journeys found for {activeUser}</p>
          <p className="mt-1 text-sm text-slate-400">Use &ldquo;Plan Connection&rdquo; above or replay a scenario in the Simulator Lab.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {journeys.map((j) => {
            const c = statusColor(j.status);
            return (
              <div key={j.journeyId} className="glass-panel flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${c.bg} ${c.border} ${c.text}`}>
                          {c.label}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase ${confidenceColor(j.confidence)}`}>
                          {j.confidence}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                          owner: {j.userId}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-semibold text-white">{j.label}</h3>
                    </div>
                    <div className="text-right">
                      <div className={`font-display text-3xl font-bold tabular-nums ${c.text}`}>
                        {Math.round(j.pSurvive * 100)}%
                      </div>
                      <div className="font-mono text-[9px] text-slate-400 tabular-nums">
                        CI {Math.round(j.ci.lower * 100)}–{Math.round(j.ci.upper * 100)}%
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 font-mono text-[11px] text-slate-300">
                    <div className="flex items-center justify-between">
                      <span>{j.legs[0].from} → {j.interchange} ({j.legs[0].serviceRef})</span>
                      <span className="text-slate-400">arr {formatClockTime(j.legs[0].arrive)} · {j.legs[0].platform ?? 'TBD'}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span>{j.interchange} → {j.legs[1].to} ({j.legs[1].serviceRef})</span>
                      <span className="text-slate-400">dep {formatClockTime(j.legs[1].depart)} · {j.legs[1].platform ?? 'TBD'}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-slate-400">
                    <span>Data age: {formatRelativeAge(j.dataAgeSec)}</span>
                    <span>·</span>
                    <span>Headway: {j.legs[1].headwayMin}m</span>
                    {j.legs[1].isLastService && <span className="text-risk">· LAST SERVICE</span>}
                    {j.profile.stepFree && <span className="text-violet-300">· STEP-FREE</span>}
                    {j.liftOutageOverride && <span className="text-risk">· LIFT OUTAGE</span>}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <button
                    onClick={() => onDelete(j.journeyId)}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 transition hover:text-risk"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                  <button onClick={() => onOpenDetail(j.journeyId)} className="btn-cyber">
                    Deep Dive &amp; 3D Station
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
