import React from 'react';
import { Bell, CheckCircle2, Send, ShieldAlert, X } from 'lucide-react';
import type { NotificationItem, NotificationPermissionState } from '../lib/notifications';

interface Props {
  open: boolean;
  onClose: () => void;
  items: NotificationItem[];
  permission: NotificationPermissionState;
  onRequestPermission: () => Promise<void>;
  onSendTestPush: () => Promise<void>;
  onAcknowledge: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function NotificationCenter({
  open,
  onClose,
  items,
  permission,
  onRequestPermission,
  onSendTestPush,
  onAcknowledge,
  onDismiss,
}: Props) {
  if (!open) return null;

  const severityBadge = (sev: NotificationItem['severity']) => {
    switch (sev) {
      case 'critical':
        return 'border-risk/50 bg-risk/15 text-risk';
      case 'at_risk':
        return 'border-rose-400/50 bg-rose-500/15 text-rose-400';
      case 'stale':
      case 'watch':
        return 'border-amber-400/50 bg-amber-500/15 text-amber-400';
      case 'resolved':
        return 'border-emerald-400/50 bg-emerald-500/15 text-emerald-400';
      default:
        return 'border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm" onClick={onClose}>
      <aside
        className="glass-panel-strong flex h-full w-full max-w-md flex-col rounded-none border-l p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Notification Center"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-cyan-neon" />
            <h2 className="font-display text-base font-bold text-white">Notification Center</h2>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5" aria-label="Close notifications">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Real Browser Push Permission Bar */}
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="hud-label text-[9px]">Web Push Channel (Real API)</div>
              <div className="mt-0.5 font-mono text-[11px] font-semibold">
                Permission:{' '}
                <span
                  className={
                    permission === 'granted'
                      ? 'text-emerald-400'
                      : permission === 'denied'
                        ? 'text-risk'
                        : 'text-amber-400'
                  }
                >
                  {permission.toUpperCase()}
                </span>
              </div>
            </div>
            {permission !== 'granted' ? (
              <button onClick={onRequestPermission} className="btn-cyber py-1.5 text-[10px]">
                Enable Push
              </button>
            ) : (
              <button onClick={onSendTestPush} className="btn-ghost py-1.5 text-[10px]">
                <Send className="h-3 w-3" /> Test Alert
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400">
            In-app &amp; Web Push run locally via Service Worker (`/sw.js`). Amazon SNS email/SMS requires deployed AWS credentials.
          </p>
        </div>

        {/* Notification Feed */}
        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {items.length === 0 ? (
            <div className="rounded-xl border border-white/10 p-8 text-center text-xs text-slate-400">
              No active notifications. Safe journeys remain silent to prevent alert fatigue.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 transition ${
                  item.acknowledged ? 'border-white/5 opacity-70' : 'border-white/15 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${severityBadge(item.severity)}`}>
                    {item.severity.replace('_', ' ')}
                  </span>
                  <span className="font-mono text-[9px] text-slate-400">
                    {item.deliveryStatus} · {item.channel}
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-xs font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{item.body}</p>
                <div className="mt-1.5 font-mono text-[10px] text-cyan-neon">
                  Next: {item.recommendedAction}
                </div>
                {item.failureReason && (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-amber-400">
                    <ShieldAlert className="h-3 w-3 shrink-0" /> {item.failureReason}
                  </div>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">
                  <span className="font-mono text-[9px] text-slate-500">
                    {item.trainRef} · {item.ts.slice(11, 19)} UTC
                  </span>
                  <div className="flex gap-2">
                    {!item.acknowledged && (
                      <button
                        onClick={() => onAcknowledge(item.id)}
                        className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-emerald-400 hover:underline"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Ack
                      </button>
                    )}
                    <button
                      onClick={() => onDismiss(item.id)}
                      className="font-mono text-[10px] text-slate-400 hover:text-risk"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
