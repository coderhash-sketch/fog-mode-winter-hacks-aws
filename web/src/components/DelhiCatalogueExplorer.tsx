import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import type {
  DelhiOriginCode,
  DelhiTrainRecord,
  IndiaRegion,
  PreDepartureEvaluation,
  TrainCategory,
} from '@fog-mode/core';
import { api } from '../lib/api';

interface Props {
  selectedTrainNumber: string;
  onSelectTrain: (rec: DelhiTrainRecord) => void;
  travelDurationMin: number;
  stationBufferMin: number;
}

const ORIGINS: Array<DelhiOriginCode | 'ALL'> = ['ALL', 'NDLS', 'NZM', 'ANVT', 'DLI', 'DEE'];
const REGIONS: Array<IndiaRegion | 'ALL'> = ['ALL', 'North', 'UP & Central', 'West', 'East', 'South'];
const CATEGORIES: Array<TrainCategory | 'ALL'> = [
  'ALL',
  'Vande Bharat',
  'Rajdhani',
  'Shatabdi',
  'Duronto',
  'Superfast',
  'Sampark Kranti',
  'Garib Rath',
  'Humsafar',
  'Double Decker',
];

export function DelhiCatalogueExplorer({
  selectedTrainNumber,
  onSelectTrain,
  travelDurationMin,
  stationBufferMin,
}: Props) {
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<DelhiOriginCode | 'ALL'>('ALL');
  const [region, setRegion] = useState<IndiaRegion | 'ALL'>('ALL');
  const [category, setCategory] = useState<TrainCategory | 'ALL'>('ALL');
  const [sort, setSort] = useState<'dep' | 'duration' | 'distance' | 'name'>('dep');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<DelhiTrainRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<{
    totalTrains: number;
    uniqueOrigins: number;
    uniqueDestinations: number;
    regionsCovered: number;
    liveDataSupported: number;
  } | null>(null);

  const [compareIds, setCompareIds] = useState<string[]>(['12560', '22436']);
  const [compareData, setCompareData] = useState<
    Array<{ trainNumber: string; record?: DelhiTrainRecord; evaluation: PreDepartureEvaluation }> | null
  >(null);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    api
      .queryDelhiCatalogue({ q: query, origin, region, category, sort, page, pageSize: 12 })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setSummary(res.summary);
      })
      .catch(() => {});
  }, [query, origin, region, category, sort, page]);

  const toggleCompare = (num: string) => {
    setCompareIds((prev) =>
      prev.includes(num) ? prev.filter((x) => x !== num) : prev.length < 4 ? [...prev, num] : prev
    );
  };

  const runCompare = async () => {
    if (compareIds.length < 2) return;
    const res = await api.comparePreDepartureTrains(compareIds, travelDurationMin, stationBufferMin);
    setCompareData(res.comparisons);
    setShowCompare(true);
  };

  return (
    <div className="glass-panel space-y-4 p-5">
      {/* Header & Summary Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="hud-label text-cyan-neon">Verified-Reference Delhi-Area Departure Catalogue</div>
          <h2 className="font-display text-lg font-bold text-white">
            {summary?.totalTrains ?? 68} Distinct Indian Railways Services Across All 5 Regions
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Strictly distinguishes New Delhi (NDLS), Hazrat Nizamuddin (NZM), Anand Vihar (ANVT), Old Delhi (DLI) &amp; Delhi Sarai Rohilla (DEE).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-center font-mono text-[10px]">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            <div className="text-sm font-bold text-cyan-neon">{summary?.totalTrains ?? 68}</div>
            <div className="text-[9px] text-slate-400">TRAINS</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            <div className="text-sm font-bold text-violet-300">{summary?.uniqueOrigins ?? 5}</div>
            <div className="text-[9px] text-slate-400">TERMINALS</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            <div className="text-sm font-bold text-emerald-400">{summary?.uniqueDestinations ?? 35}</div>
            <div className="text-[9px] text-slate-400">DESTS</div>
          </div>
          <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5">
            <div className="text-sm font-bold text-amber-400">{summary?.liveDataSupported ?? 0}</div>
            <div className="text-[9px] text-amber-300">LIVE API</div>
          </div>
        </div>
      </div>

      {/* Search + Filters */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search train #, name, destination, stop (e.g. 12302, Katra, Mumbai, CNB)..."
            className="theme-input w-full pl-9"
            aria-label="Search Delhi train catalogue"
          />
        </div>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as any);
            setPage(1);
          }}
          className="theme-input md:col-span-3"
          aria-label="Filter by train category"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as any)}
          className="theme-input md:col-span-2"
          aria-label="Sort trains"
        >
          <option value="dep">Sort: Departure</option>
          <option value="duration">Sort: Duration</option>
          <option value="distance">Sort: Distance</option>
          <option value="name">Sort: Name</option>
        </select>
        <button
          onClick={runCompare}
          disabled={compareIds.length < 2}
          className="btn-cyber md:col-span-2 disabled:opacity-40"
        >
          <GitCompare className="h-3.5 w-3.5" />
          Compare ({compareIds.length})
        </button>
      </div>

      {/* Origin Terminal Filter Pills (Prevents Wrong-Station Mistakes!) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="hud-label text-[9px]">Origin Terminal:</span>
        {ORIGINS.map((o) => (
          <button
            key={o}
            onClick={() => {
              setOrigin(o);
              setPage(1);
            }}
            className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition ${
              origin === o
                ? 'border-cyan-neon bg-cyan-neon/20 text-cyan-neon'
                : 'border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {o}
          </button>
        ))}

        <span className="ml-2 hud-label text-[9px]">Region:</span>
        {REGIONS.map((r) => (
          <button
            key={r}
            onClick={() => {
              setRegion(r);
              setPage(1);
            }}
            className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
              region === r
                ? 'border-violet-neon bg-violet-neon/20 text-violet-300'
                : 'border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Multi-Train Comparison Table */}
      {showCompare && compareData && (
        <div className="rounded-2xl border border-violet-neon/40 bg-violet-neon/[0.06] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="hud-label text-violet-300">Multi-Train Corridor Comparison</div>
              <h3 className="font-display text-sm font-bold text-white">Side-by-Side Departure Risk &amp; Leave-Home Timing</h3>
            </div>
            <button onClick={() => setShowCompare(false)} className="btn-ghost p-1.5" aria-label="Close comparison">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Train</th>
                  <th className="py-2 pr-3">Origin → Dest</th>
                  <th className="py-2 pr-3">Dep / Arr</th>
                  <th className="py-2 pr-3">Dur</th>
                  <th className="py-2 pr-3">On-Time (30d)</th>
                  <th className="py-2 pr-3">P(&gt;15m)</th>
                  <th className="py-2 pr-3">Leave Home</th>
                  <th className="py-2">Rake Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {compareData.map(({ trainNumber, record, evaluation }) => (
                  <tr key={trainNumber}>
                    <td className="py-2 pr-3 font-sans font-semibold text-white">
                      {trainNumber} · {record?.trainName ?? evaluation.train.trainName}
                    </td>
                    <td className="py-2 pr-3 text-cyan-neon">
                      {record?.originCode} → {record?.destinationCode}
                    </td>
                    <td className="py-2 pr-3 text-slate-300">
                      {record?.scheduledDepartureLocal} / {record?.scheduledArrivalLocal}
                    </td>
                    <td className="py-2 pr-3 text-slate-300">{record?.durationHr}h</td>
                    <td className="py-2 pr-3 text-emerald-400">{evaluation.historical.onTimePct}%</td>
                    <td className="py-2 pr-3 text-amber-400">{Math.round(evaluation.probabilities.pDelayed * 100)}%</td>
                    <td className="py-2 pr-3 text-white">{evaluation.passengerGuidance.recommendedLeaveHomeLocal}</td>
                    <td className="py-2 uppercase text-[10px] text-violet-300">{evaluation.rakeAssessment.relationshipConfidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Paginated Train Cards Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {items.map((t) => {
          const isSelected = t.trainNumber === selectedTrainNumber;
          const isCompared = compareIds.includes(t.trainNumber);
          return (
            <div
              key={t.trainNumber}
              onClick={() => onSelectTrain(t)}
              className={`glass-card cursor-pointer p-3.5 ${
                isSelected ? 'border-cyan-neon ring-1 ring-cyan-neon/40' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-cyan-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-neon">
                      {t.trainNumber}
                    </span>
                    <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] font-bold text-violet-300">
                      {t.originCode}
                    </span>
                    <span className="font-mono text-[9px] text-slate-400">{t.category}</span>
                  </div>
                  <div className="mt-1 truncate font-display text-xs font-bold text-white">{t.trainName}</div>
                </div>
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="flex shrink-0 items-center gap-1 font-mono text-[9px] text-slate-400"
                  title="Select to compare"
                >
                  <input
                    type="checkbox"
                    checked={isCompared}
                    onChange={() => toggleCompare(t.trainNumber)}
                    className="accent-violet-400"
                  />
                  Cmp
                </label>
              </div>

              <div className="mt-2 flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold text-white">
                  {t.originCode} {t.scheduledDepartureLocal} <ArrowRight className="mx-0.5 inline h-2.5 w-2.5 text-cyan-neon" /> {t.destinationCode}
                </span>
                <span className="text-slate-400">{t.durationHr}h · {t.distanceKm}km</span>
              </div>

              <div className="mt-1.5 truncate font-mono text-[9px] text-slate-400">
                Via: {t.intermediateStations.join(' · ')}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-white/[0.06] pt-2 font-mono text-[8px] uppercase">
                <span className="text-slate-400">{t.region} · {t.operatingDays}</span>
                <span className="text-amber-400">NO LIVE API · SIM HIST</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3 font-mono text-[11px]">
        <span className="text-slate-400">
          Showing {items.length} of <strong className="text-white">{total}</strong> trains · Page {page} / {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="btn-ghost px-2.5 py-1 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="btn-ghost px-2.5 py-1 disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
