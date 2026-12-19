import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Filter,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  TrainFront,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, type IncidentRecord } from '../lib/api';
import { useTheme } from '../contexts/ThemeContext';
import { DataStatusBadge } from '../components/ModeBadge';

type EntTab =
  | 'overview'
  | 'regional'
  | 'predep'
  | 'connections'
  | 'incidents'
  | 'comms'
  | 'kpis'
  | 'governance';

interface EnterpriseViewProps {
  activeRole: string;
  onSwitchUser: (uid: string) => Promise<void>;
  onOpenDetail: (id: string) => void;
}

export function EnterpriseView({ activeRole, onSwitchUser, onOpenDetail }: EnterpriseViewProps) {
  const { chartColors } = useTheme();
  const [subTab, setSubTab] = useState<EntTab>('overview');
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getEnterpriseOverview>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [zoneFilter, setZoneFilter] = useState('all');
  const [stationFilter, setStationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [newInc, setNewInc] = useState({
    title: '',
    zone: 'Northern Railway',
    division: 'Delhi',
    stationCode: 'NDLS',
    affectedServices: '22436, 12418',
    recommendedCommunication: 'Advisory pending official verification.',
  });
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getEnterpriseOverview();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access denied');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, activeRole]);

  const actOnIncident = async (inc: IncidentRecord, action: 'acknowledge' | 'assign' | 'escalate' | 'resolve') => {
    try {
      await api.updateIncident(inc.incidentId, {
        action,
        assignedTo: action === 'assign' ? data?.actor.userId : undefined,
        note: noteDraft[inc.incidentId],
      });
      setNoteDraft((p) => ({ ...p, [inc.incidentId]: '' }));
      setToast(`Updated ${inc.incidentId}: ${action}`);
      window.setTimeout(() => setToast(null), 3000);
      await load();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Action rejected by RBAC policy');
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInc.title.trim()) return;
    setCreating(true);
    try {
      await api.createIncident({
        title: newInc.title.trim(),
        zone: newInc.zone,
        division: newInc.division,
        stationCode: newInc.stationCode,
        affectedServices: newInc.affectedServices.split(',').map((s) => s.trim()).filter(Boolean),
        recommendedCommunication: newInc.recommendedCommunication,
      });
      setNewInc({ ...newInc, title: '' });
      setToast('Incident created and written to audit log.');
      await load();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Failed to create incident');
    } finally {
      setCreating(false);
    }
  };

  const downloadAudit = async (format: 'json' | 'csv') => {
    try {
      const content = await api.downloadAuditExport(format);
      const blob = new Blob([content], { type: format === 'csv' ? 'text/csv' : 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fog-mode-governance-audit.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  if (error && !data) {
    return (
      <div className="enterprise-surface mx-auto max-w-2xl p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-amber-600" />
        <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
          Enterprise Role Required
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {error} This proves Fog Mode enforces server-side RBAC: passenger sessions cannot view division operations
          or incident records.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Switch to an authorized demo operations role (local auth emulation; Cognito JWT defined in CDK):
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={() => onSwitchUser('drm-nr')} className="btn-primary keep-white">
            Sign in as DRM Delhi (division_admin)
          </button>
          <button onClick={() => onSwitchUser('station-pryj')} className="btn-cyber">
            Station Ops PRYJ (station_operator)
          </button>
          <button onClick={() => onSwitchUser('exec-ir')} className="btn-ghost">
            Executive (read-only)
          </button>
          <button onClick={() => onSwitchUser('admin')} className="btn-ghost">
            Platform Admin
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: EntTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Executive Overview', icon: Activity },
    { id: 'regional', label: 'Regional Risk', icon: MapPin },
    { id: 'predep', label: 'Pre-Departure Risk', icon: Clock },
    { id: 'connections', label: 'Connection Risk', icon: TrainFront },
    { id: 'incidents', label: 'Disruptions & Incidents', icon: AlertTriangle },
    { id: 'comms', label: 'Passenger Comms', icon: Bell },
    { id: 'kpis', label: 'Performance & Outcomes', icon: CheckCircle2 },
    { id: 'governance', label: 'Audit & Governance', icon: Shield },
  ];

  const k = data?.kpis;
  const filteredJourneys = (data?.journeys ?? []).filter((j) => {
    const stOk = !stationFilter || j.interchange.toLowerCase().includes(stationFilter.toLowerCase()) || j.label.toLowerCase().includes(stationFilter.toLowerCase());
    const statusOk = statusFilter === 'all' || j.status.toLowerCase() === statusFilter.toLowerCase();
    return stOk && statusOk;
  });

  const filteredIncidents = (data?.incidents ?? []).filter((inc) => {
    const zOk = zoneFilter === 'all' || inc.zone === zoneFilter;
    const sOk = statusFilter === 'all' || inc.status === statusFilter;
    return zOk && sOk;
  });

  const riskChartData = ['Safe', 'Tight', 'AtRisk', 'WillMiss', 'Unknown'].map((status) => ({
    status,
    count: (data?.journeys ?? []).filter((j) => j.status === status).length,
  }));

  const canMutate = data && ['platform_admin', 'railway_org_admin', 'division_admin', 'station_operator'].includes(data.actor.role);

  return (
    <div className="space-y-6">
      <div className="enterprise-surface flex flex-wrap items-start justify-between gap-4 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hud-label">Fog Mode Enterprise · Railway Operations Console</span>
            <DataStatusBadge status="SIMULATED" detail="Demonstration Data" />
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
            What is happening, who is at risk, and what should we do?
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Signed in as <strong>{data?.actor.name}</strong> · Role: <code>{data?.actor.role}</code> · Tenant:{' '}
            <code>{data?.actor.tenantId}</code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-ghost" disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => downloadAudit('csv')} className="btn-cyber">
            <Download className="h-3.5 w-3.5" /> Export Audit CSV
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2 text-xs font-medium text-blue-800 dark:text-blue-200">
          {toast}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-700">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
              subTab === t.id
                ? 'bg-blue-600 text-white keep-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && k && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Journeys Monitored', val: k.journeysMonitored, note: 'Live runtime DB' },
              { label: 'Trains Tracked', val: `${k.trainsMonitored} / ${k.catalogueTrainsAvailable}`, note: 'Active / catalogue' },
              { label: 'Elevated Risk', val: k.elevatedRiskPassengers, note: 'Tight / AtRisk / WillMiss' },
              { label: 'At-Risk Connections', val: k.atRiskConnections, note: 'Actionable attention' },
              { label: 'Active Disruptions', val: k.activeDisruptions, note: 'Open incidents' },
              { label: 'Alerts Delivered', val: k.alertsDelivered, note: 'Local SNS ledger' },
              { label: 'Alerts Suppressed', val: k.alertsSuppressed, note: 'Noise reduction' },
              { label: 'Deduped (stateHash)', val: k.alertsDeduped, note: 'Idempotent policy' },
              { label: 'Avg Data Freshness', val: `${k.avgDataFreshnessSec}s`, note: k.feedHealthy ? 'Feed healthy' : 'Feed degraded' },
              { label: 'Pipeline p95 Latency', val: `${k.p95LatencyMs.toFixed(1)}ms`, note: 'In-memory runtime' },
            ].map((item) => (
              <div key={item.label} className="enterprise-surface p-4">
                <div className="hud-label">{item.label}</div>
                <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{item.val}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{item.note}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="enterprise-surface p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Connection Risk Distribution (Active Runtime)
              </h3>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskChartData}>
                    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                    <XAxis dataKey="status" tick={{ fill: chartColors.axis, fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: chartColors.axis, fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: chartColors.tooltipBg, borderColor: chartColors.tooltipBorder, color: chartColors.tooltipText }}
                    />
                    <Bar dataKey="count" fill={chartColors.brand} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="enterprise-surface p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Priority Incidents</h3>
              <div className="mt-3 space-y-2.5">
                {(data?.incidents ?? []).map((inc) => (
                  <div key={inc.incidentId} className="enterprise-muted p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-slate-500">{inc.incidentId} · {inc.division}</span>
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                        {inc.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">{inc.title}</div>
                    <div className="mt-1 text-[11px] text-slate-500">Confidence: {inc.dataConfidence} · Services: {inc.affectedServices.join(', ')}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'regional' && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Filter className="h-4 w-4 text-slate-500" />
            <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="theme-input">
              <option value="all">All Railway Zones</option>
              <option value="Northern Railway">Northern Railway</option>
              <option value="North Central Railway">North Central Railway</option>
            </select>
            <input
              value={stationFilter}
              onChange={(e) => setStationFilter(e.target.value)}
              placeholder="Filter station / route (e.g. PRYJ, RDG)"
              className="theme-input w-64"
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="theme-input">
              <option value="all">All Risk States</option>
              <option value="Safe">Safe</option>
              <option value="Tight">Tight</option>
              <option value="AtRisk">AtRisk</option>
              <option value="WillMiss">WillMiss</option>
              <option value="Unknown">Unknown</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2 pr-4">Journey</th>
                  <th className="py-2 pr-4">Interchange</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">P(Survive)</th>
                  <th className="py-2 pr-4">Freshness</th>
                  <th className="py-2 pr-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredJourneys.map((j) => (
                  <tr key={j.journeyId} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{j.label}</td>
                    <td className="py-2.5 pr-4 font-mono">{j.interchange}</td>
                    <td className="py-2.5 pr-4 font-semibold">{j.status}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{(j.pSurvive * 100).toFixed(1)}%</td>
                    <td className="py-2.5 pr-4 font-mono">{j.dataAgeSec}s ({j.confidence})</td>
                    <td className="py-2.5 pr-4">
                      <button onClick={() => onOpenDetail(j.journeyId)} className="font-semibold text-blue-600 hover:underline">
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'predep' && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Pre-Departure Watchlist (Delhi-Origin Sample)
            </h3>
            <DataStatusBadge status="SIMULATED" detail="Incoming rake feeds unavailable live" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2 pr-4">Train</th>
                  <th className="py-2 pr-4">Origin</th>
                  <th className="py-2 pr-4">Incoming Rake</th>
                  <th className="py-2 pr-4">Rake Confidence</th>
                  <th className="py-2 pr-4">Guidance</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { train: '12560 Shiv Ganga Exp', origin: 'NDLS', rake: '12559 (+48m demo)', conf: 'Probable', note: 'Recheck before leaving; no official reschedule.' },
                  { train: '22436 Varanasi Vande Bharat', origin: 'NDLS', rake: '22435 (+12m demo)', conf: 'Verified (ref)', note: 'Normal preparation window.' },
                  { train: '12302 Howrah Rajdhani', origin: 'NDLS', rake: '12301 (Unknown)', conf: 'Unknown', note: 'Do not infer delay from unverified link.' },
                ].map((r) => (
                  <tr key={r.train} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{r.train}</td>
                    <td className="py-2.5 pr-4 font-mono">{r.origin}</td>
                    <td className="py-2.5 pr-4">{r.rake}</td>
                    <td className="py-2.5 pr-4 font-mono">{r.conf}</td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'connections' && (
        <div className="enterprise-surface space-y-3 p-6">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Monitored Passenger Connections
          </h3>
          {(data?.journeys ?? []).map((j) => (
            <div key={j.journeyId} className="enterprise-muted flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{j.label}</div>
                <div className="mt-0.5 text-xs text-slate-500">
                  Interchange: <strong>{j.interchange}</strong> · Transfer median:{' '}
                  {Math.round((j.lastEvaluation?.transfer?.medianSec ?? 360) / 60)}m · Alternatives: {j.alternatives.length}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="font-mono text-base font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {(j.pSurvive * 100).toFixed(1)}%
                  </div>
                  <div className="hud-label">{j.status}</div>
                </div>
                <button onClick={() => onOpenDetail(j.journeyId)} className="btn-ghost">Open Twin</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'incidents' && (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="space-y-4">
            {filteredIncidents.map((inc) => (
              <div key={inc.incidentId} className="enterprise-surface space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-500">{inc.incidentId}</span>
                      <DataStatusBadge status="SIMULATED" />
                    </div>
                    <h4 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">{inc.title}</h4>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {inc.zone} · {inc.division} ({inc.stationCode}) · Trains: {inc.affectedServices.join(', ')} · Confidence: {inc.dataConfidence}
                    </div>
                  </div>
                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-blue-700 dark:text-blue-300">
                    {inc.status}
                  </span>
                </div>

                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                  <strong>Recommended passenger communication:</strong> {inc.recommendedCommunication}
                </p>

                {canMutate ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={noteDraft[inc.incidentId] ?? ''}
                      onChange={(e) => setNoteDraft((p) => ({ ...p, [inc.incidentId]: e.target.value }))}
                      placeholder="Add operator note..."
                      className="theme-input flex-1 min-w-[180px]"
                    />
                    <button onClick={() => actOnIncident(inc, 'acknowledge')} className="btn-ghost">Ack</button>
                    <button onClick={() => actOnIncident(inc, 'assign')} className="btn-ghost">Assign to me</button>
                    <button onClick={() => actOnIncident(inc, 'escalate')} className="btn-danger">Escalate</button>
                    <button onClick={() => actOnIncident(inc, 'resolve')} className="btn-cyber">Resolve</button>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500">Read-only role: incident mutations disabled by RBAC.</div>
                )}

                <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">
                  <strong>Audit history ({inc.history.length}):</strong>{' '}
                  {inc.history[0]?.action} by <code>{inc.history[0]?.actorId}</code> ({inc.history[0]?.actorRole}) — {inc.history[0]?.note}
                </div>
              </div>
            ))}
          </div>

          <div className="enterprise-surface h-fit p-5">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Plus className="h-4 w-4" /> Log Operational Advisory
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Never modifies official railway dispatch data; records passenger-information incidents only.
            </p>
            <form onSubmit={handleCreateIncident} className="mt-4 space-y-3">
              <input value={newInc.title} onChange={(e) => setNewInc({ ...newInc, title: e.target.value })} placeholder="Incident title" className="theme-input w-full" required />
              <div className="grid grid-cols-2 gap-2">
                <input value={newInc.zone} onChange={(e) => setNewInc({ ...newInc, zone: e.target.value })} placeholder="Zone" className="theme-input w-full" />
                <input value={newInc.division} onChange={(e) => setNewInc({ ...newInc, division: e.target.value })} placeholder="Division" className="theme-input w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={newInc.stationCode} onChange={(e) => setNewInc({ ...newInc, stationCode: e.target.value })} placeholder="Station" className="theme-input w-full" />
                <input value={newInc.affectedServices} onChange={(e) => setNewInc({ ...newInc, affectedServices: e.target.value })} placeholder="Trains" className="theme-input w-full" />
              </div>
              <textarea
                value={newInc.recommendedCommunication}
                onChange={(e) => setNewInc({ ...newInc, recommendedCommunication: e.target.value })}
                rows={3}
                className="theme-input w-full"
              />
              <button type="submit" disabled={!canMutate || creating} className="btn-primary keep-white w-full">
                {creating ? 'Creating...' : 'Create Incident'}
              </button>
            </form>
          </div>
        </div>
      )}

      {subTab === 'comms' && k && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="enterprise-muted p-4"><div className="hud-label">Delivered (local SNS)</div><div className="mt-1 font-display text-2xl font-bold">{k.alertsDelivered}</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label">Suppressed</div><div className="mt-1 font-display text-2xl font-bold">{k.alertsSuppressed}</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label">Deduped</div><div className="mt-1 font-display text-2xl font-bold">{k.alertsDeduped}</div></div>
            <div className="enterprise-muted p-4"><div className="hud-label">DLQ Failures</div><div className="mt-1 font-display text-2xl font-bold">{k.dlqCount}</div></div>
          </div>
          <p className="text-xs text-slate-500">
            Channel status: <strong>Browser Web Push</strong> (local live when permitted) · <strong>Amazon SNS Email/SMS</strong> (CDK defined, not cloud-deployed).
          </p>
          <div className="space-y-2">
            {(data?.snsNotifications ?? []).slice(0, 8).map((n: any) => (
              <div key={n.id} className="enterprise-muted p-3 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">{n.headline}</div>
                <div className="mt-0.5 text-slate-500">{n.explanation}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'kpis' && k && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="enterprise-surface p-6">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Product Performance Metrics (Synthetic Benchmark)
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li>• Brier Score (N=120 synthetic): <strong>0.1272</strong></li>
              <li>• ROC AUC / PR AUC: <strong>0.9319 / 0.9524</strong></li>
              <li>• False warning rate: <strong>37.9%</strong> · Missed rate: <strong>0.0%</strong></li>
              <li>• Alerts per journey: <strong>1.29</strong> (vs B0 2.92, B3 4.00)</li>
              <li>• Processing p95 latency: <strong>{k.p95LatencyMs.toFixed(1)} ms</strong> (local in-memory)</li>
            </ul>
          </div>
          <div className="enterprise-surface p-6">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Railway Operational Outcomes (Requires Field Pilot)
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Fog Mode deliberately separates <strong>software/model metrics</strong> from <strong>real-world railway outcomes</strong>.
              Metrics such as verified reduction in missed connections, passenger satisfaction lift, or enquiry call
              reduction will populate only after an authorized division pilot completes baseline vs pilot measurement.
            </p>
            <div className="mt-3">
              <DataStatusBadge status="UNAVAILABLE" detail="Awaiting controlled field pilot" />
            </div>
          </div>
        </div>
      )}

      {subTab === 'governance' && (
        <div className="enterprise-surface space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
              <FileText className="h-4 w-4" /> Immutable Operator & Decision Governance Log
            </h3>
            <div className="flex gap-2">
              <button onClick={() => downloadAudit('json')} className="btn-ghost">Export JSON</button>
              <button onClick={() => downloadAudit('csv')} className="btn-cyber">Export CSV</button>
            </div>
          </div>
          <div className="space-y-2">
            {(data?.operatorAudit ?? []).length === 0 ? (
              <div className="text-xs text-slate-500">No operator mutations recorded yet. Acknowledge or create an incident to verify attributable logging.</div>
            ) : (
              (data?.operatorAudit ?? []).map((a) => (
                <div key={a.id} className="enterprise-muted flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <div>
                    <span className="font-mono text-[10px] text-slate-500">{a.ts}</span> ·{' '}
                    <strong>{a.actorId}</strong> (<code>{a.actorRole}</code>) · {a.summary}
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">{a.tenantId}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
