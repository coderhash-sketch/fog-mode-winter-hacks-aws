import React from 'react';
import type { ConfidenceLevel, JourneyStatus } from '@fog-mode/api-types';
import { confidenceColor, statusColor } from '../lib/format';

interface Props {
  pSurvive: number;
  ciLower: number;
  ciUpper: number;
  status: JourneyStatus;
  confidence: ConfidenceLevel;
  size?: number;
}

export function VerdictRing({ pSurvive, ciLower, ciUpper, status, confidence, size = 168 }: Props) {
  const stroke = 10;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, pSurvive));
  const dashOffset = circ * (1 - pct);
  const c = statusColor(status);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {/* Outer tick halo */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r + 8}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={1}
          strokeDasharray="3 7"
        />
        {/* Base track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={stroke}
        />
        {/* Credible interval arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={c.hex}
          strokeOpacity={0.22}
          strokeWidth={stroke + 6}
          strokeDasharray={`${Math.max(0, ciUpper - ciLower) * circ} ${circ}`}
          strokeDashoffset={-ciLower * circ}
          strokeLinecap="round"
        />
        {/* Main survival arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={c.hex}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          style={{
            filter: `drop-shadow(0 0 10px ${c.hex})`,
            transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-mono text-[10px] font-bold tracking-[0.22em] ${c.text}`}>{c.label}</span>
        <span className="mt-0.5 font-display text-4xl font-bold leading-none text-white tabular-nums">
          {Math.round(pct * 100)}
          <span className="text-lg text-slate-400">%</span>
        </span>
        <span className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
          90% CI {Math.round(ciLower * 100)}–{Math.round(ciUpper * 100)}%
        </span>
        <span className={`mt-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${confidenceColor(confidence)}`}>
          {confidence} conf
        </span>
      </div>
    </div>
  );
}
