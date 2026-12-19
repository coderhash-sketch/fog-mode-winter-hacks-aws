import type { ConfidenceLevel, JourneyStatus } from '@fog-mode/api-types';

export function statusColor(status: JourneyStatus): {
  text: string;
  bg: string;
  border: string;
  hex: string;
  label: string;
} {
  switch (status) {
    case 'Safe':
      return { text: 'text-emerald-400', bg: 'bg-emerald-500/15', border: 'border-emerald-400/40', hex: '#10B981', label: 'SAFE' };
    case 'Tight':
      return { text: 'text-amber-400', bg: 'bg-amber-500/15', border: 'border-amber-400/40', hex: '#F59E0B', label: 'TIGHT' };
    case 'AtRisk':
      return { text: 'text-rose-400', bg: 'bg-rose-500/15', border: 'border-rose-400/50', hex: '#FF3B6B', label: 'AT RISK' };
    case 'WillMiss':
      return { text: 'text-red-400', bg: 'bg-red-500/20', border: 'border-red-400/60', hex: '#EF4444', label: 'WILL MISS' };
    case 'Recovering':
      return { text: 'text-violet-300', bg: 'bg-violet-500/20', border: 'border-violet-400/50', hex: '#8B5CF6', label: 'RECOVERING' };
    case 'Unknown':
      return { text: 'text-slate-300', bg: 'bg-slate-500/20', border: 'border-slate-400/40', hex: '#64748B', label: 'UNKNOWN' };
    case 'Completed':
      return { text: 'text-cyan-neon', bg: 'bg-cyan-neon/15', border: 'border-cyan-neon/40', hex: '#00F0FF', label: 'COMPLETED' };
    case 'Cancelled':
      return { text: 'text-slate-400', bg: 'bg-slate-700/30', border: 'border-slate-600/40', hex: '#475569', label: 'CANCELLED' };
    default:
      return { text: 'text-sky-300', bg: 'bg-sky-500/15', border: 'border-sky-400/35', hex: '#38BDF8', label: status.toUpperCase() };
  }
}

export function confidenceColor(conf: ConfidenceLevel): string {
  switch (conf) {
    case 'High':
      return 'text-emerald-400 border-emerald-400/30 bg-emerald-500/10';
    case 'Medium':
      return 'text-cyan-neon border-cyan-neon/30 bg-cyan-neon/10';
    case 'Low':
      return 'text-amber-400 border-amber-400/35 bg-amber-500/10';
    default:
      return 'text-slate-300 border-slate-500/40 bg-slate-500/15';
  }
}

export function formatPct(p: number): string {
  return `${Math.round(p * 100)}%`;
}

export function formatDurationMin(sec: number): string {
  const abs = Math.abs(sec);
  const mins = Math.floor(abs / 60);
  const s = Math.round(abs % 60);
  const sign = sec < 0 ? '-' : '';
  if (mins === 0) return `${sign}${s}s`;
  if (s === 0) return `${sign}${mins}m`;
  return `${sign}${mins}m ${s}s`;
}

export function formatClockTime(iso?: string): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  return d.toISOString().slice(11, 16);
}

export function formatRelativeAge(ageSec: number): string {
  if (ageSec < 60) return `${Math.round(ageSec)}s ago`;
  const m = Math.round(ageSec / 60);
  return `${m} min ago`;
}
