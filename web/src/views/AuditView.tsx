import React, { useState } from 'react';
import { ShieldCheck, Search } from 'lucide-react';
import type { AuditEntry } from '@fog-mode/api-types';
import { statusColor } from '../lib/format';

interface Props {
  entries: Array<AuditEntry & { journeyLabel: string }>;
}

export function AuditView({ entries }: Props) {
  const [filter, setFilter] = useState<'all' | 'SENT' | 'SUPPRESSED' | 'DEDUPED' | 'reconciliation'>('all');
  const [query, setQuery] = useState('');

  const filtered = entries.filter((e) => {
    if (filter === 'reconciliation' && e.type !== 'reconciliation') return false;
    if (filter !== 'all' && filter !== 'reconciliation' && e.deliveryStatus !== filter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        e.headline.toLowerCase().includes(q) ||
        e.explanation.toLowerCase().includes(q) ||
        e.journeyLabel.toLowerCase().includes(q) ||
        (e.stateHash ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="hud-label">Operational Excellence · Immutable Ledger (Blueprint F20)</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Decision Audit Trail & Alert Ledger</h1>
      </div>

      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          {(['all', 'SENT', 'SUPPRESSED', 'DEDUPED', 'reconciliation'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase transition ${
                filter === f
                  ? 'border-cyan-neon/50 bg-cyan-neon/15 text-cyan-neon'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stateHash, journey..."
            className="rounded-lg border border-white/15 bg-black/40 py-2 pl-8 pr-3 text-xs text-white focus:border-cyan-neon focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="glass-panel p-10 text-center text-sm text-slate-400">No audit entries match the current filter.</div>
        ) : (
          filtered.map((e) => {
            const c = e.verdict ? statusColor(e.verdict) : null;
            const statusCls =
              e.deliveryStatus === 'SENT'
                ? 'border-risk/50 bg-risk/15 text-risk'
                : e.deliveryStatus === 'DEDUPED'
                  ? 'border-violet-neon/50 bg-violet-neon/15 text-violet-200'
                  : e.type === 'reconciliation'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                    : 'border-slate-600/40 bg-slate-700/20 text-slate-300';

            return (
              <div key={e.auditId} className="glass-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${statusCls}`}>
                        {e.type === 'reconciliation' ? 'CONTRADICTION' : (e.deliveryStatus ?? e.type)}
                      </span>
                      {c && (
                        <span className={`font-mono text-[9px] font-semibold uppercase ${c.text}`}>
                          {c.label}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-slate-500">{e.ts.slice(11, 19)} UTC</span>
                      {e.stateHash && (
                        <span className="inline-flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                          <ShieldCheck className="h-2.5 w-2.5 text-emerald-400" /> hash:{e.stateHash}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-semibold text-white">{e.headline}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{e.explanation}</p>
                    <div className="mt-1.5 font-mono text-[10px] text-slate-500">{e.journeyLabel}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-right font-mono text-[10px]">
                    {e.outputs?.expectedGain !== undefined && (
                      <div className="rounded border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5">
                        <div className="text-[9px] text-slate-500">E[Gain]</div>
                        <div className="font-bold text-cyan-neon">{String(e.outputs.expectedGain)}</div>
                      </div>
                    )}
                    {e.outputs?.interruptCost !== undefined && (
                      <div className="rounded border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5">
                        <div className="text-[9px] text-slate-500">C_int(n)</div>
                        <div className="font-bold text-violet-300">{String(e.outputs.interruptCost)}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
