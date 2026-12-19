import React from 'react';
import { Radio, AlertTriangle, Play, Cpu, Database, Clock, WifiOff } from 'lucide-react';
import type { DataMode } from '@fog-mode/api-types';

export type CommercialDataStatus = 'LIVE VERIFIED' | 'HISTORICAL' | 'SIMULATED' | 'STALE' | 'UNAVAILABLE';

export function DataStatusBadge({
  status,
  detail,
  className = '',
}: {
  status: CommercialDataStatus;
  detail?: string;
  className?: string;
}) {
  const styles: Record<CommercialDataStatus, { cls: string; icon: React.ReactNode }> = {
    'LIVE VERIFIED': {
      cls: 'border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      icon: <Radio className="h-3 w-3" />,
    },
    HISTORICAL: {
      cls: 'border-blue-600/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
      icon: <Database className="h-3 w-3" />,
    },
    SIMULATED: {
      cls: 'border-cyan-600/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
      icon: <Cpu className="h-3 w-3" />,
    },
    STALE: {
      cls: 'border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
      icon: <Clock className="h-3 w-3" />,
    },
    UNAVAILABLE: {
      cls: 'border-rose-600/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
      icon: <WifiOff className="h-3 w-3" />,
    },
  };
  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${s.cls} ${className}`}
      title={detail ?? status}
    >
      {s.icon}
      {status}
      {detail ? <span className="opacity-75">· {detail}</span> : null}
    </span>
  );
}

export function ModeBadge({ mode, feedHealthy = true }: { mode: DataMode; feedHealthy?: boolean }) {
  const effective: DataMode = !feedHealthy ? 'SCHEDULE-ONLY' : mode;
  const styles: Record<DataMode, { cls: string; icon: React.ReactNode; label: string }> = {
    LIVE: {
      cls: 'border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      icon: <Radio className="h-3 w-3" />,
      label: 'LIVE VERIFIED',
    },
    REPLAY: {
      cls: 'border-violet-600/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
      icon: <Play className="h-3 w-3" />,
      label: 'DEMO REPLAY',
    },
    SIMULATED: {
      cls: 'border-cyan-600/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
      icon: <Cpu className="h-3 w-3" />,
      label: 'SIMULATED',
    },
    'SCHEDULE-ONLY': {
      cls: 'border-amber-600/40 bg-amber-500/15 text-amber-800 dark:text-amber-300',
      icon: <AlertTriangle className="h-3 w-3" />,
      label: 'STALE · SCHEDULE-ONLY',
    },
  };

  const s = styles[effective];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider ${s.cls}`}>
      {s.icon}
      {s.label}
    </span>
  );
}
