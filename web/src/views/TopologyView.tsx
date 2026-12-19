import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Camera,
  CloudFog,
  Compass,
  GitBranch,
  MapPin,
  Radio,
  ShieldAlert,
  TrainFront,
} from 'lucide-react';
import {
  decideAlert,
  evaluateConnection,
  getStationConfig,
  planRecovery,
} from '@fog-mode/core';
import {
  FEATURED_INDIA_ROUTES,
  INDIA_STATIONS,
  type IndiaCorridor,
  type IndiaStationNode,
} from '../lib/india-network';
import { IndiaTopology3D, STATE_COLORS, type RouteRiskState } from '../components/three/IndiaTopology3D';
import { IndianStation3D, type StationCameraPreset } from '../components/three/IndianStation3D';
import { VerdictRing } from '../components/VerdictRing';
import { formatDurationMin } from '../lib/format';

export function TopologyView() {
  const [sceneMode, setSceneMode] = useState<'india' | 'station'>('india');
  const [cameraPreset, setCameraPreset] = useState<StationCameraPreset>('hero');
  const [routeId, setRouteId] = useState<string>(FEATURED_INDIA_ROUTES[0]!.id);

  // Real-time parameters wired directly to @fog-mode/core Monte Carlo engine!
  const [delayMin, setDelayMin] = useState(6);
  const [transferWindowMin, setTransferWindowMin] = useState(11);
  const [dataAgeMin, setDataAgeMin] = useState(2);
  const [fogIntensity, setFogIntensity] = useState(0.55);
  const [holdProbPct, setHoldProbPct] = useState(0);
  const [stepFree, setStepFree] = useState(false);
  const [liftOutage, setLiftOutage] = useState(false);
  const [feedOutage, setFeedOutage] = useState(false);
  const [showAlternatives, setShowAlternatives] = useState(true);

  const [selectedStation, setSelectedStation] = useState<IndiaStationNode | null>(
    INDIA_STATIONS.find((s) => s.code === 'CNB') ?? INDIA_STATIONS[0]!
  );
  const [selectedTrain, setSelectedTrain] = useState<{
    number: string;
    name: string;
    corridor: IndiaCorridor;
    state: RouteRiskState;
  } | null>(null);

  const route = useMemo(
    () => FEATURED_INDIA_ROUTES.find((r) => r.id === routeId) ?? FEATURED_INDIA_ROUTES[0]!,
    [routeId]
  );

  const applyRoute = (id: string) => {
    const r = FEATURED_INDIA_ROUTES.find((x) => x.id === id);
    if (!r) return;
    setRouteId(id);
    setDelayMin(r.defaultDelayMin);
    setTransferWindowMin(r.slackMin);
    setFogIntensity(r.defaultFog);
    setSelectedStation(INDIA_STATIONS.find((s) => s.code === r.junction) ?? null);
  };

  const applyPreset = (preset: 'normal' | 'fog' | 'critical' | 'lift' | 'outage') => {
    setFeedOutage(false);
    setLiftOutage(false);
    setStepFree(false);
    if (preset === 'normal') {
      setDelayMin(1);
      setTransferWindowMin(14);
      setDataAgeMin(1);
      setFogIntensity(0.1);
      setHoldProbPct(0);
      setShowAlternatives(false);
    } else if (preset === 'fog') {
      setDelayMin(6);
      setTransferWindowMin(11);
      setDataAgeMin(7);
      setFogIntensity(0.85);
      setHoldProbPct(20);
      setShowAlternatives(true);
    } else if (preset === 'critical') {
      setDelayMin(12);
      setTransferWindowMin(9);
      setDataAgeMin(2);
      setFogIntensity(0.6);
      setHoldProbPct(0);
      setShowAlternatives(true);
    } else if (preset === 'lift') {
      setDelayMin(4);
      setTransferWindowMin(12);
      setStepFree(true);
      setLiftOutage(true);
      setFogIntensity(0.25);
      setShowAlternatives(true);
    } else if (preset === 'outage') {
      setFeedOutage(true);
      setDataAgeMin(18);
      setShowAlternatives(true);
    }
  };

  // LIVE computation via @fog-mode/core (ZERO fake numbers!)
  const engineOutput = useMemo(() => {
    const baseMs = Date.parse('2026-12-19T18:00:00.000Z');
    const nowIso = new Date(baseMs + 12 * 60_000).toISOString();
    const sourceTs = new Date(Date.parse(nowIso) - dataAgeMin * 60_000).toISOString();
    const leg1Arr = new Date(baseMs + 30 * 60_000).toISOString();
    const leg2Dep = new Date(baseMs + (30 + transferWindowMin) * 60_000).toISOString();
    const leg2Arr = new Date(baseMs + (56 + transferWindowMin) * 60_000).toISOString();

    const journey = {
      journeyId: `sig-${route.id}`,
      corridor: 'delhi-ncr' as const,
      interchange: 'NDLS',
      legs: [
        {
          from: route.origin,
          to: route.junction,
          depart: new Date(baseMs).toISOString(),
          arrive: leg1Arr,
          serviceRef: route.leg1Service,
          serviceName: route.leg1Name,
          serviceDate: '2026-12-19',
          platform: 'P4',
          headwayMin: 20,
          isLastService: false,
        },
        {
          from: route.junction,
          to: route.destination,
          depart: leg2Dep,
          arrive: leg2Arr,
          serviceRef: route.leg2Service,
          serviceName: route.leg2Name,
          serviceDate: '2026-12-19',
          platform: 'P12',
          headwayMin: route.headwayMin,
          isLastService: route.isLastService,
        },
      ] as [any, any],
      profile: {
        stepFree,
        luggage: 'light' as const,
        pace: stepFree ? ('assisted' as const) : ('normal' as const),
        unfamiliarStation: false,
        withChildren: false,
      },
      notify: {
        channels: ['in_app' as const],
        quietHours: { enabled: false, startHour: 23, endHour: 6 },
      },
      status: 'Monitoring' as const,
      liftOutageOverride: liftOutage,
      boardedDifferentTrain: false,
    };

    const station = getStationConfig('NDLS');
    const evalRes = evaluateConnection({
      journey,
      leg1State: {
        serviceId: route.leg1Service,
        serviceDate: '2026-12-19',
        delayEstimateSec: delayMin * 60,
        sourceTs,
        status: delayMin > 1 ? 'delayed' : 'on_time',
        platform: 'P4',
        version: 1,
        weatherCorrelation: fogIntensity,
      },
      leg2State: {
        serviceId: route.leg2Service,
        serviceDate: '2026-12-19',
        delayEstimateSec: fogIntensity > 0.6 ? 120 : 0,
        sourceTs,
        status: holdProbPct > 30 ? 'held' : 'on_time',
        platform: 'P12',
        version: 1,
        holdProbability: holdProbPct / 100,
        holdDurationSec: 210,
        weatherCorrelation: fogIntensity,
      },
      station,
      nowIso,
      feedOutage,
      samplesOverride: 1500,
      seedOverride: `sig-${route.id}-${delayMin}-${transferWindowMin}-${dataAgeMin}-${Math.round(fogIntensity * 20)}-${liftOutage}`,
    });

    const recovery = planRecovery({
      journey,
      evaluation: evalRes,
      station,
      leg1DelaySec: delayMin * 60,
      weatherCorrelation: fogIntensity,
      nowIso,
    });

    const decision = decideAlert({
      journey,
      evaluation: { ...evalRes, tauPnrSec: recovery.tauPnrSec },
      alternatives: recovery.options,
      history: { hysteresisState: 'safe', recentAlertsCount: 0 },
      nowIso,
    });

    return { evalRes, recovery, decision };
  }, [route, delayMin, transferWindowMin, dataAgeMin, fogIntensity, holdProbPct, stepFree, liftOutage, feedOutage]);

  const { evalRes, recovery, decision } = engineOutput;

  // Map live prediction verdict onto exact signature visual states
  const riskState: RouteRiskState =
    evalRes.verdict === 'AtRisk' || evalRes.verdict === 'WillMiss'
      ? 'critical'
      : evalRes.verdict === 'Tight' || evalRes.verdict === 'Unknown'
        ? 'warning'
        : 'normal';

  const activeStation = selectedStation ?? INDIA_STATIONS.find((s) => s.code === route.junction)!;

  return (
    <div className="space-y-5">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hud-label text-cyan-neon">Signature 3D Experience · Live Engine Connected</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-neon/40 bg-cyan-neon/10 px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-cyan-neon">
              <Radio className="h-2.5 w-2.5 animate-pulse" />
              SIMULATED · INDIAN RAILWAYS
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            {sceneMode === 'india' ? 'Interactive 3D Railway Network of India' : `${activeStation.name} — Live 3D Station`}
          </h1>
        </div>

        {/* Toggle between India 3D Network & Full Physical 3D Station */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/15 bg-[#050C1B]/80 p-1 backdrop-blur-xl">
            <button
              onClick={() => setSceneMode('india')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-display text-xs font-semibold transition ${
                sceneMode === 'india'
                  ? 'bg-cyan-neon/20 text-cyan-neon shadow-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              3D India Network
            </button>
            <button
              onClick={() => setSceneMode('station')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-display text-xs font-semibold transition ${
                sceneMode === 'station'
                  ? 'bg-violet-neon/25 text-violet-200 shadow-violet'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <TrainFront className="h-3.5 w-3.5" />
              Live 3D Station
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: 3D Viewport (Left 8 cols) + Real-Time Risk Intelligence Panel (Right 4 cols) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="relative h-[520px] w-full lg:h-[660px] xl:col-span-8">
          {sceneMode === 'india' ? (
            <IndiaTopology3D
              featuredRoute={route}
              riskState={riskState}
              fogIntensity={fogIntensity}
              delayMin={delayMin}
              showAlternatives={showAlternatives}
              selectedStationCode={activeStation.code}
              selectedTrainId={selectedTrain?.number ?? null}
              onSelectStation={(st) => {
                setSelectedStation(st);
                setSelectedTrain(null);
              }}
              onSelectTrain={(tr) => setSelectedTrain(tr)}
              heightClass="h-full"
            />
          ) : (
            <IndianStation3D
              stationName={activeStation.name}
              stationCode={activeStation.code}
              riskState={riskState}
              fogIntensity={fogIntensity}
              delayMin={delayMin}
              liftOutage={liftOutage}
              showAlternative={showAlternatives && riskState === 'critical'}
              transferMin={evalRes.transfer.medianSec / 60}
              pSurvivePct={Math.round(evalRes.pSurvive * 100)}
              cameraPreset={cameraPreset}
              heightClass="h-full"
            />
          )}

          {/* Legend Strip */}
          <div className="preserve-dark pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#040914]/85 px-3 py-1.5 font-mono text-[9px] font-semibold backdrop-blur-xl">
            <span className="inline-flex items-center gap-1.5 text-cyan-neon">
              <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS.normal }} /> CYAN · Normal
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-400">
              <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS.warning }} /> AMBER · Disruption
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-400">
              <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS.critical }} /> RED · Critical
            </span>
            <span className="inline-flex items-center gap-1.5 text-violet-300">
              <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS.alternative }} /> VIOLET · Alternative
            </span>
          </div>

          {/* Camera Preset Bar inside 3D Station Mode */}
          {sceneMode === 'station' && (
            <div className="preserve-dark absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-[#040914]/90 p-1.5 backdrop-blur-xl">
              <Camera className="mx-1 h-3.5 w-3.5 text-cyan-neon" />
              {(
                [
                  { id: 'hero', label: 'Trackside Hero' },
                  { id: 'platform', label: 'Platform Walk' },
                  { id: 'aerial', label: 'Aerial FOB' },
                  { id: 'orbit', label: 'Free Orbit' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  onClick={() => setCameraPreset(cam.id)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                    cameraPreset === cam.id ? 'bg-cyan-neon/25 text-cyan-neon' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          )}

          {/* Selected Station / Train floating info card */}
          <div className="preserve-dark absolute bottom-3 right-3 z-20 hidden w-[260px] rounded-xl border border-white/15 bg-[#050B18]/90 p-3 backdrop-blur-2xl sm:block">
            {selectedTrain ? (
              <div>
                <div className="flex items-center justify-between">
                  <span className="hud-label text-[9px] text-cyan-neon">Train Telemetry</span>
                  <button onClick={() => setSelectedTrain(null)} className="text-[10px] text-slate-500 hover:text-white">×</button>
                </div>
                <div className="mt-0.5 font-display text-sm font-bold text-white">
                  {selectedTrain.number} · {selectedTrain.name}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  {selectedTrain.corridor.name} ({selectedTrain.corridor.distanceKm} km)
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px]">
                  <span style={{ color: STATE_COLORS[selectedTrain.state] }} className="font-bold uppercase">
                    {selectedTrain.state}
                  </span>
                  <span className="text-slate-300">+{delayMin}m forecast</span>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 hud-label text-[9px] text-cyan-neon">
                    <MapPin className="h-3 w-3" /> {activeStation.zone} Zone
                  </span>
                  <span className="font-mono text-[9px] text-slate-400">{activeStation.platforms} PF</span>
                </div>
                <div className="mt-0.5 font-display text-sm font-bold text-white">{activeStation.name}</div>
                <div className="mt-1 space-y-0.5 font-mono text-[10px] text-slate-400">
                  {activeStation.defaultTrains.slice(0, 2).map((t) => (
                    <div key={t} className="truncate">• {t}</div>
                  ))}
                </div>
                {sceneMode === 'india' && (
                  <button onClick={() => setSceneMode('station')} className="btn-cyber mt-2.5 w-full py-1.5 text-[10px]">
                    Enter Full 3D Station
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* REAL-TIME RISK INTELLIGENCE PANEL (Wired live to @fog-mode/core!) */}
        <div className="glass-panel-strong flex flex-col justify-between gap-4 p-4 xl:col-span-4">
          <div className="space-y-3">
            {/* Route Selector */}
            <div>
              <div className="hud-label mb-1.5">Active Indian Journey Corridor</div>
              <select
                value={routeId}
                onChange={(e) => applyRoute(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-display text-xs font-semibold text-white focus:border-cyan-neon focus:outline-none"
              >
                {FEATURED_INDIA_ROUTES.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#050C1B]">
                    {r.label} ({r.leg1Service} → {r.leg2Service})
                  </option>
                ))}
              </select>
            </div>

            {/* Live Verdict Ring */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3">
              <VerdictRing
                pSurvive={evalRes.pSurvive}
                ciLower={evalRes.ci.lower}
                ciUpper={evalRes.ci.upper}
                status={evalRes.verdict}
                confidence={evalRes.confidence}
                size={128}
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                  Miss Risk: <strong className="text-rose-400">{Math.round((1 - evalRes.pSurvive) * 100)}%</strong>
                </div>
                <div className="font-mono text-[10px] text-slate-300">
                  τ_pnr: <strong className={recovery.tauPnrSec < 300 ? 'text-risk' : 'text-cyan-neon'}>{recovery.tauPnrSec > 0 ? formatDurationMin(recovery.tauPnrSec) : 'PASSED'}</strong>
                </div>
                <div className="font-mono text-[10px] text-slate-300">
                  Transfer: <strong className="text-white">{(evalRes.transfer.medianSec / 60).toFixed(1)}m</strong>
                </div>
                <div className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  decision.action === 'SUPPRESS'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-risk/60 bg-risk/20 text-risk'
                }`}>
                  {decision.action === 'SUPPRESS' ? 'POLICY: SILENT' : `POLICY: ${decision.action}`}
                </div>
              </div>
            </div>

            {/* One-Click Risk Presets */}
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 xl:grid-cols-3">
              <button onClick={() => applyPreset('normal')} className="btn-ghost py-1.5 text-[10px] text-cyan-neon">Normal</button>
              <button onClick={() => applyPreset('fog')} className="btn-ghost py-1.5 text-[10px] text-amber-300">Fog Wave</button>
              <button onClick={() => applyPreset('critical')} className="btn-danger py-1.5 text-[10px]">Critical</button>
              <button onClick={() => applyPreset('lift')} className="btn-ghost py-1.5 text-[10px] text-rose-300">Lift Fault</button>
              <button onClick={() => applyPreset('outage')} className="btn-ghost py-1.5 text-[10px] text-slate-300">No Feed</button>
              <button
                onClick={() => setShowAlternatives((v) => !v)}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[10px] font-semibold transition ${
                  showAlternatives ? 'border-violet-neon bg-violet-neon/20 text-violet-200' : 'border-white/10 text-slate-400'
                }`}
              >
                <GitBranch className="h-3 w-3" /> Alt Routes
              </button>
            </div>

            {/* Interactive Engine Sliders */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Leg 1 Delay ({route.leg1Service})</span>
                  <span className="font-bold text-cyan-neon">+{delayMin} min</span>
                </div>
                <input type="range" min={0} max={18} value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))} className="w-full accent-cyan-neon" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Transfer Window (Slack)</span>
                  <span className="font-bold text-white">{transferWindowMin} min</span>
                </div>
                <input type="range" min={5} max={24} value={transferWindowMin} onChange={(e) => setTransferWindowMin(Number(e.target.value))} className="w-full accent-sky-400" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1 text-slate-400"><CloudFog className="h-3 w-3 text-violet-300" /> Winter Fog Density (ρ)</span>
                  <span className="font-bold text-violet-300">{Math.round(fogIntensity * 100)}%</span>
                </div>
                <input type="range" min={0} max={0.95} step={0.05} value={fogIntensity} onChange={(e) => setFogIntensity(Number(e.target.value))} className="w-full accent-violet-400" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Feed Data Age (Staleness)</span>
                  <span className={`font-bold ${dataAgeMin >= 6 ? 'text-amber-400' : 'text-emerald-400'}`}>{dataAgeMin} min</span>
                </div>
                <input type="range" min={0} max={22} value={dataAgeMin} onChange={(e) => setDataAgeMin(Number(e.target.value))} className="w-full accent-amber-400" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Operator Hold P(h)</span>
                  <span className="font-bold text-emerald-400">{holdProbPct}%</span>
                </div>
                <input type="range" min={0} max={100} step={10} value={holdProbPct} onChange={(e) => setHoldProbPct(Number(e.target.value))} className="w-full accent-emerald-400" />
              </label>

              <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={stepFree} onChange={(e) => setStepFree(e.target.checked)} className="accent-cyan-neon" />
                  <Accessibility className="h-3 w-3 text-cyan-neon" /> Step-Free
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={liftOutage} onChange={(e) => setLiftOutage(e.target.checked)} className="accent-risk" />
                  <AlertTriangle className="h-3 w-3 text-risk" /> Lift Outage
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={feedOutage} onChange={(e) => setFeedOutage(e.target.checked)} className="accent-amber-400" />
                  <ShieldAlert className="h-3 w-3 text-amber-400" /> Kill Feed
                </label>
              </div>
            </div>
          </div>

          {/* Live Alternative Recommendation */}
          <div className="rounded-xl border border-violet-neon/35 bg-violet-neon/10 p-3">
            <div className="hud-label text-[9px] text-violet-300">Violet Recovery Alternative</div>
            <div className="mt-1 font-display text-xs font-bold text-white">
              {recovery.options[1]?.label ?? recovery.options[0]?.label ?? 'No alternative required'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-300">
              {evalRes.explanation}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Corridor Explorer Strip */}
      <div className="glass-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="hud-label">Click any major junction hub to inspect or enter its physical 3D station</div>
            <h2 className="font-display text-sm font-semibold text-white">Indian Railways Junction Network</h2>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            Simulated pack · NTES public API unavailable (Blueprint §3.2)
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {INDIA_STATIONS.map((s) => {
            const isSel = s.code === activeStation.code;
            const isJnc = s.code === route.junction;
            return (
              <button
                key={s.code}
                onClick={() => {
                  setSelectedStation(s);
                  setSelectedTrain(null);
                }}
                className={`rounded-lg border px-2.5 py-1.5 font-mono text-[10px] transition ${
                  isJnc
                    ? 'border-rose-400/60 bg-rose-500/15 font-bold text-rose-200'
                    : isSel
                      ? 'border-cyan-neon bg-cyan-neon/20 font-bold text-cyan-neon'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-neon/40 hover:text-white'
                }`}
              >
                {s.code} <span className="text-[9px] opacity-65">· {s.city}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
