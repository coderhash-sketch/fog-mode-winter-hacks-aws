import React, { useEffect, useState } from 'react';
import { Bell, Database, DollarSign, GitMerge, Server, ShieldAlert } from 'lucide-react';
import type { TelemetrySnapshot } from '@fog-mode/api-types';
import { api } from '../lib/api';

interface Props {
  telemetry: TelemetrySnapshot | null;
  snsNotifications: Array<{
    id: string;
    ts: string;
    journeyId: string;
    userId: string;
    urgency: string;
    channels: string[];
    headline: string;
    explanation: string;
    stateHash: string;
  }>;
  dlq: Array<{ ts: string; reason: string; raw: unknown }>;
}

export function TelemetryView({ telemetry, snsNotifications, dlq }: Props) {
  const [items, setItems] = useState<Array<{ PK: string; SK: string; EntityType: string; GSI1PK?: string; GSI2PK?: string; TTL?: number }>>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [propRes, setPropRes] = useState<{ jointReliabilityScore: number; naiveMarginalProduct: number; legResults: Array<{ legId: string; serviceId: string; pSurvive: number; expectedDownstreamDelaySec: number }> } | null>(null);
  const [rho, setRho] = useState(0.55);

  useEffect(() => {
    api.getDynamoItems().then((res) => {
      setItems(res.items);
      setTotalItems(res.count);
    });
    api.runPropagation(rho, 320).then(setPropRes);
  }, [rho]);

  // HONEST Integration Verification Matrix (never displays fake "ACTIVE" cloud status!)
  const services = [
    {
      name: 'Amazon EventBridge',
      mode: 'LOCAL EMULATION',
      cdk: 'Defined in CDK',
      connected: false,
      detail: `${telemetry?.totalEvaluations ?? 0} domain events routed locally`,
      latency: `${telemetry?.latencyP50Ms ?? 0} ms`,
    },
    {
      name: 'Amazon SQS + DLQ',
      mode: 'LOCAL EMULATION',
      cdk: 'Defined in CDK',
      connected: false,
      detail: `DLQ depth: ${dlq.length} poison event(s)`,
      latency: 'in-process',
    },
    {
      name: 'AWS Lambda (6 fns)',
      mode: 'CDK DEFINED',
      cdk: 'Not deployed',
      connected: false,
      detail: 'Ingest, Evaluate, Policy, Recovery, Sweeper, API',
      latency: `${telemetry?.latencyP95Ms ?? 0} ms p95`,
    },
    {
      name: 'Amazon DynamoDB',
      mode: 'LOCAL EMULATION',
      cdk: 'Defined in CDK',
      connected: false,
      detail: `${totalItems} single-table items · 2 GSIs · TTL`,
      latency: '< 1 ms (mem)',
    },
    {
      name: 'Amazon SNS Topics',
      mode: 'LOCAL EMULATION',
      cdk: 'Defined in CDK',
      connected: false,
      detail: `${snsNotifications.length} alerts fanned out locally (Web Push runs live)`,
      latency: 'in-process',
    },
    {
      name: 'API Gateway + Cognito',
      mode: 'LOCAL DEV SERVER',
      cdk: 'Defined in CDK',
      connected: true,
      detail: 'HTTP REST (:4000) + demo JWT PK isolation (403 tested)',
      latency: '< 5 ms',
    },
    {
      name: 'CloudWatch + X-Ray',
      mode: 'CDK DEFINED',
      cdk: 'Not deployed',
      connected: false,
      detail: 'Freshness & DLQ alarms + $15/mo Budget cap defined in CDK',
      latency: 'N/A',
    },
  ];

  // Transparent demo-scale AWS monthly cost estimate (on-demand free-tier-friendly!)
  const costBreakdown = [
    { service: 'EventBridge Custom Bus', estVolume: '100k events/mo', estUsd: '$0.10' },
    { service: 'AWS Lambda (6 thin fns)', estVolume: '250k invokes @ 256MB', estUsd: '$0.00 (Free tier)' },
    { service: 'DynamoDB On-Demand', estVolume: '300k R/W units', estUsd: '$0.38' },
    { service: 'SQS + DLQ', estVolume: '200k messages', estUsd: '$0.00 (Free tier)' },
    { service: 'SNS (Email / Push)', estVolume: '10k alerts (no SMS)', estUsd: '$0.00 (Free tier)' },
    { service: 'API Gateway HTTP API', estVolume: '100k requests', estUsd: '$0.10' },
    { service: 'CloudWatch Logs / Alarms', estVolume: '2 alarms + 1 dashboard', estUsd: '$0.20' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="hud-label">Honest AWS Verification · Zero Fake Cloud Claims (Part 12.1)</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">AWS Integration Status, Data Reliability &amp; DynamoDB</h1>
      </div>

      {/* Transparency Banner */}
      <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-300">
        <strong>Environment Truth:</strong> Cloud resources are defined as synthesizable TypeScript IaC in <code className="font-mono">infra/lib/fog-mode-stack.ts</code>, while this interactive demo executes against the local in-memory single-table runtime (<code className="font-mono">localhost:4000</code>). Browser Web Push uses the real Web Notification API. Run <code className="font-mono">cdk deploy</code> with AWS credentials to connect live cloud resources.
      </div>

      {/* Honest Service Verification Matrix */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {services.map((s) => (
          <div key={s.name} className="glass-panel p-4">
            <div className="flex items-center justify-between gap-2">
              <Server className="h-4 w-4 text-cyan-neon" />
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[8px] font-bold ${
                  s.connected
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-400'
                    : s.mode === 'LOCAL EMULATION'
                      ? 'border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon'
                      : 'border-amber-400/40 bg-amber-500/10 text-amber-400'
                }`}
              >
                {s.mode}
              </span>
            </div>
            <div className="mt-2 font-display text-sm font-semibold text-white">{s.name}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">{s.detail}</div>
            <div className="mt-2 flex justify-between font-mono text-[9px] text-slate-500">
              <span>{s.cdk}</span>
              <span>{s.latency}</span>
            </div>
          </div>
        ))}
        <div className="glass-panel border-violet-neon/30 p-4">
          <div className="flex items-center justify-between">
            <ShieldAlert className="h-4 w-4 text-violet-300" />
            <span className="font-mono text-[9px] font-semibold text-violet-300">ADR-005</span>
          </div>
          <div className="mt-2 font-display text-sm font-semibold text-white">Excluded at MVP</div>
          <div className="mt-0.5 text-[11px] text-slate-400">No Kinesis, MSK, Aurora, ECS or OpenSearch at demo scale.</div>
        </div>
      </div>

      {/* Data Reliability Dashboard (Part 4.4) */}
      <div className="glass-panel p-5">
        <div className="mb-3 hud-label">Data Reliability &amp; Freshness Monitor (Part 4.4)</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="hud-label text-[9px]">Freshness p50 / p95</div>
            <div className="mt-1 font-display text-xl font-bold text-cyan-neon tabular-nums">
              {telemetry?.dataAgeP50Sec ?? 0}s / {telemetry?.dataAgeP95Sec ?? 0}s
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="hud-label text-[9px]">Stale Journeys</div>
            <div className="mt-1 font-display text-xl font-bold text-amber-400 tabular-nums">
              {telemetry?.staleJourneysCount ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="hud-label text-[9px]">Source Contradictions</div>
            <div className="mt-1 font-display text-xl font-bold text-rose-400 tabular-nums">
              {telemetry?.contradictionsDetected ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="hud-label text-[9px]">Duplicates Blocked</div>
            <div className="mt-1 font-display text-xl font-bold text-emerald-400 tabular-nums">
              {telemetry?.totalAlertsDeduped ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* Disruption Propagation DAG & Joint Reliability Score */}
      <div className="glass-panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="hud-label">Multi-Leg Disruption Propagation DAG (Blueprint Section 8.9)</div>
            <h2 className="font-display text-base font-semibold text-white">Joint Journey Reliability Score vs Naive Marginal Product</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] text-slate-400">Fog ρ = <strong className="text-violet-300">{rho.toFixed(2)}</strong></span>
            <input type="range" min={0} max={0.9} step={0.05} value={rho} onChange={(e) => setRho(Number(e.target.value))} className="w-32 accent-violet-400" />
          </div>
        </div>
        {propRes && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-cyan-neon/30 bg-cyan-neon/10 p-3.5 text-center">
              <div className="hud-label text-[9px]">Joint R = P(all survive)</div>
              <div className="mt-1 font-display text-2xl font-bold text-cyan-neon tabular-nums">
                {Math.round(propRes.jointReliabilityScore * 100)}%
              </div>
              <div className="font-mono text-[9px] text-slate-300">Naive product: {Math.round(propRes.naiveMarginalProduct * 100)}%</div>
            </div>
            {propRes.legResults.map((l) => (
              <div key={l.legId} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-white">{l.legId} · {l.serviceId}</span>
                  <GitMerge className="h-3.5 w-3.5 text-violet-300" />
                </div>
                <div className="mt-1 font-display text-xl font-bold text-emerald-400">{Math.round(l.pSurvive * 100)}%</div>
                <div className="font-mono text-[10px] text-slate-400">Downstream delay: +{Math.round(l.expectedDownstreamDelaySec / 60)}m</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AWS Monthly Cost Estimator (Part 12.4) */}
      <div className="glass-panel overflow-x-auto p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-base font-semibold text-white">Estimated AWS Demo-Scale Cost (Budget Alarm: $15/mo cap)</h2>
          </div>
          <span className="font-mono text-xs font-bold text-emerald-400">Est. ~$0.78 / month</span>
        </div>
        <table className="w-full text-left font-mono text-[11px]">
          <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
            <tr>
              <th className="py-2 pr-4">Service</th>
              <th className="py-2 pr-4">Assumed Demo Volume</th>
              <th className="py-2">Est. Monthly Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {costBreakdown.map((c) => (
              <tr key={c.service}>
                <td className="py-1.5 pr-4 font-sans font-medium text-white">{c.service}</td>
                <td className="py-1.5 pr-4 text-slate-400">{c.estVolume}</td>
                <td className="py-1.5 text-emerald-400">{c.estUsd}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* SNS Published Notifications + DLQ */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-panel p-5">
          <div className="mb-3 flex items-center gap-2">
            <Bell className="h-4 w-4 text-rose-400" />
            <h2 className="font-display text-base font-semibold text-white">SNS Alert Topic Fan-Out (Local Runtime)</h2>
          </div>
          <div className="max-h-[260px] space-y-2 overflow-y-auto">
            {snsNotifications.length === 0 ? (
              <p className="text-xs text-slate-400">No alerts published yet.</p>
            ) : (
              snsNotifications.map((n) => (
                <div key={n.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-risk/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-risk">{n.urgency}</span>
                    <span className="font-mono text-[9px] text-slate-500">{n.channels.join(', ')} · {n.stateHash}</span>
                  </div>
                  <div className="mt-1 font-display text-xs font-semibold text-white">{n.headline}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{n.explanation}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-semibold text-white">SQS Dead-Letter Queue (DLQ)</h2>
            </div>
            <span className="font-mono text-xs text-amber-400">{dlq.length} items</span>
          </div>
          <div className="max-h-[260px] space-y-2 overflow-y-auto">
            {dlq.length === 0 ? (
              <p className="text-xs text-slate-400">DLQ is empty. Use &ldquo;Poison Event → DLQ&rdquo; in the Simulator Lab to test alarm routing.</p>
            ) : (
              dlq.map((d, i) => (
                <div key={i} className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 font-mono text-[10px]">
                  <div className="text-amber-300">{d.reason}</div>
                  <div className="mt-1 text-slate-400">{JSON.stringify(d.raw)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Single-Table DynamoDB Inspector */}
      <div className="glass-panel overflow-x-auto p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-cyan-neon" />
            <h2 className="font-display text-base font-semibold text-white">Single-Table DynamoDB Inspector (`FogModeSingleTable` — Local Emulation)</h2>
          </div>
          <span className="font-mono text-xs text-slate-400">Total records: {totalItems} · Freshness p95: {telemetry?.dataAgeP95Sec ?? 0}s</span>
        </div>
        <table className="w-full text-left font-mono text-[11px]">
          <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
            <tr>
              <th className="py-2 pr-3">EntityType</th>
              <th className="py-2 pr-3">PK</th>
              <th className="py-2 pr-3">SK</th>
              <th className="py-2 pr-3">GSIs</th>
              <th className="py-2">TTL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {items.slice(0, 28).map((item, i) => (
              <tr key={i}>
                <td className="py-1.5 pr-3 text-violet-300">{item.EntityType}</td>
                <td className="py-1.5 pr-3 text-cyan-neon">{item.PK}</td>
                <td className="py-1.5 pr-3 text-slate-300">{item.SK}</td>
                <td className="py-1.5 pr-3 text-slate-500">{item.GSI1PK ?? item.GSI2PK ?? '—'}</td>
                <td className="py-1.5 text-slate-500">{item.TTL ? new Date(item.TTL * 1000).toISOString().slice(0, 10) : 'none'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
