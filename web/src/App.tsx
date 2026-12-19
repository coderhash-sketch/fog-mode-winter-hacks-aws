import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calculator,
  Clock,
  Cloud,
  CloudFog,
  Compass,
  FlaskConical,
  Home,
  Mail,
  Menu,
  Moon,
  ScrollText,
  Sun,
  TrainFront,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AuditEntry,
  CorridorId,
  CreateJourneyRequest,
  JourneyRecord,
  ScenarioDefinition,
  TelemetrySnapshot,
} from '@fog-mode/api-types';
import { api } from './lib/api';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
  type NotificationItem,
  type NotificationPermissionState,
} from './lib/notifications';
import { useTheme } from './contexts/ThemeContext';
import { ModeBadge } from './components/ModeBadge';
import { NotificationCenter } from './components/NotificationCenter';
import { HomeView } from './views/HomeView';
import { EnterpriseView } from './views/EnterpriseView';
import { PartnerView } from './views/PartnerView';
import { RailwaysView } from './views/RailwaysView';
import { CommercialView } from './views/CommercialView';
import { DemoRequestView } from './views/DemoRequestView';
import { FounderView } from './views/FounderView';
import { JudgeModeView } from './views/JudgeModeView';
import { OverviewView } from './views/OverviewView';
import { JourneysView } from './views/JourneysView';
import { JourneyDetailView } from './views/JourneyDetailView';
import { SimulatorView } from './views/SimulatorView';
import { BenchmarksView } from './views/BenchmarksView';
import { AuditView } from './views/AuditView';
import { TelemetryView } from './views/TelemetryView';
import { TopologyView } from './views/TopologyView';
import { PreDepartureView } from './views/PreDepartureView';

type TabId =
  | 'home'
  | 'topology'
  | 'predeparture'
  | 'journeys'
  | 'detail'
  | 'enterprise'
  | 'overview'
  | 'simulator'
  | 'benchmarks'
  | 'audit'
  | 'telemetry'
  | 'partner'
  | 'railways'
  | 'commercial'
  | 'demo'
  | 'founder'
  | 'judge';

type ExperienceMode = 'passenger' | 'enterprise' | 'partner';

const NAV_BY_MODE: Record<ExperienceMode, Array<{ id: TabId; label: string; icon: React.ElementType }>> = {
  passenger: [
    { id: 'home', label: 'Overview', icon: Home },
    { id: 'predeparture', label: 'Pre-Departure', icon: Clock },
    { id: 'journeys', label: 'Journeys', icon: TrainFront },
    { id: 'topology', label: '3D Network', icon: CloudFog },
    { id: 'demo', label: 'Request Demo', icon: Mail },
  ],
  enterprise: [
    { id: 'enterprise', label: 'Operations', icon: Building2 },
    { id: 'overview', label: 'Engineering', icon: Compass },
    { id: 'benchmarks', label: 'Validation', icon: BarChart3 },
    { id: 'simulator', label: 'Chaos Lab', icon: FlaskConical },
    { id: 'audit', label: 'Audit Log', icon: ScrollText },
    { id: 'telemetry', label: 'Cloud & DDB', icon: Activity },
  ],
  partner: [
    { id: 'partner', label: 'AWS Partner', icon: Cloud },
    { id: 'railways', label: 'Indian Railways', icon: TrainFront },
    { id: 'commercial', label: 'Pricing & ROI', icon: Calculator },
    { id: 'judge', label: 'Judge Mode', icon: BarChart3 },
    { id: 'founder', label: 'Founder CRM', icon: Briefcase },
  ],
};

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>('passenger');
  const [tab, setTab] = useState<TabId>('home');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() => getBrowserNotificationPermission());
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);

  const [corridor, setCorridor] = useState<CorridorId>('uk-thames');
  const [activeUser, setActiveUser] = useState('meera');
  const [activeRole, setActiveRole] = useState('passenger');
  const [scope, setScope] = useState<'mine' | 'all'>('all');

  const [journeys, setJourneys] = useState<JourneyRecord[]>([]);
  const [activeJourneyId, setActiveJourneyId] = useState<string | null>(null);
  const [detailJourneyId, setDetailJourneyId] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioDefinition[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [pipelineTrace, setPipelineTrace] = useState<Array<{ id: string; ts: string; stage: string; eventType: string; summary: string; status: string }>>([]);
  const [snsNotifications, setSnsNotifications] = useState<Array<any>>([]);
  const [dlq, setDlq] = useState<Array<{ ts: string; reason: string; raw: unknown }>>([]);
  const [auditEntries, setAuditEntries] = useState<Array<AuditEntry & { journeyLabel: string }>>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [executionMode, setExecutionMode] = useState<string>('LOCAL_DEMO');
  const [toast, setToast] = useState<{ text: string; tone: 'cyan' | 'amber' | 'risk' } | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const navItems = NAV_BY_MODE[experienceMode];

  const notify = (text: string, tone: 'cyan' | 'amber' | 'risk' = 'cyan') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast(null), 4200);
  };

  const navigateTo = (target: string) => {
    const t = target as TabId;
    setTab(t);
    if (['enterprise', 'overview', 'benchmarks', 'simulator', 'audit', 'telemetry'].includes(t)) {
      setExperienceMode('enterprise');
    } else if (['partner', 'railways', 'commercial', 'founder', 'judge'].includes(t)) {
      setExperienceMode('partner');
    } else if (['home', 'predeparture', 'journeys', 'topology', 'detail'].includes(t)) {
      setExperienceMode('passenger');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchMode = (mode: ExperienceMode) => {
    setExperienceMode(mode);
    const defaultTab: Record<ExperienceMode, TabId> = {
      passenger: 'home',
      enterprise: 'enterprise',
      partner: 'partner',
    };
    setTab(defaultTab[mode]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pushToNotificationCenter = useCallback(async (item: Omit<NotificationItem, 'deliveryStatus' | 'channel'>) => {
    const delivered = await sendBrowserNotification(item);
    setNotifItems((prev) => [delivered, ...prev].slice(0, 40));
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [jRes, tRes, aRes] = await Promise.all([
        api.listJourneys(scope),
        api.getTelemetry(),
        api.getAudit(scope),
      ]);
      setJourneys(jRes.journeys);
      setTelemetry(tRes.telemetry);
      setPipelineTrace(tRes.pipelineTrace);
      setSnsNotifications(tRes.snsNotifications);
      setDlq(tRes.dlq);
      setAuditEntries(aRes.entries);
      setApiError(null);
      if (!activeJourneyId && jRes.journeys[0]) {
        setActiveJourneyId(jRes.journeys[0].journeyId);
      }

      setNotifItems((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        const added: NotificationItem[] = [];
        for (const n of tRes.snsNotifications.slice(0, 8)) {
          if (!existingIds.has(n.id)) {
            added.push({
              id: n.id,
              ts: n.ts,
              journeyId: n.journeyId,
              trainRef: n.journeyId,
              severity: n.urgency === 'critical' ? 'critical' : n.urgency === 'high' ? 'at_risk' : 'watch',
              title: n.headline,
              body: n.explanation,
              recommendedAction: n.alternatives?.[1]?.label ?? n.alternatives?.[0]?.label ?? 'Inspect journey alternatives',
              deliveryStatus: 'SENT',
              channel: 'sns_emulated',
              acknowledged: false,
            });
          }
        }
        return added.length > 0 ? [...added, ...prev].slice(0, 40) : prev;
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach Fog Mode API on port 4000');
    } finally {
      setLoading(false);
    }
  }, [scope, activeJourneyId]);

  useEffect(() => {
    api.listScenarios().then((res) => setScenarios(res.scenarios)).catch(() => {});
    fetch('/api/health').then((r) => r.json()).then((d) => {
      if (typeof d?.executionMode === 'string') setExecutionMode(d.executionMode);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    refreshAll();
    const id = window.setInterval(refreshAll, 12000);
    return () => window.clearInterval(id);
  }, [refreshAll]);

  const handleRequestPush = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPerm(res);
    notify(`Browser push permission: ${res.toUpperCase()}`, res === 'granted' ? 'cyan' : 'amber');
  };

  const handleSendTestPush = async () => {
    await pushToNotificationCenter({
      id: `test-${Date.now()}`,
      ts: new Date().toISOString(),
      trainRef: '22436 → 12418',
      severity: 'at_risk',
      title: 'Fog Mode Test Connection Alert',
      body: 'Browser push delivery is working. Your test connection via Prayagraj is monitored.',
      recommendedAction: 'Open Journeys to view ranked alternatives.',
      acknowledged: false,
    });
    notify('Dispatched browser push test notification', 'cyan');
  };

  const handleSwitchUser = async (uid: string) => {
    const session = await api.demoLogin(uid);
    api.setSession(session);
    setActiveUser(session.userId);
    setActiveRole(session.role);
    notify(`Signed in as ${session.name} (${session.role} · local demo auth)`, 'cyan');
    await refreshAll();
  };

  const handleCreateJourney = async (payload: CreateJourneyRequest) => {
    const created = await api.createJourney(payload);
    setActiveJourneyId(created.journeyId);
    setCorridor(created.corridor);
    notify(`Monitoring ${created.label}`, 'cyan');
    await refreshAll();
  };

  const handleDeleteJourney = async (id: string) => {
    await api.deleteJourney(id);
    if (activeJourneyId === id) setActiveJourneyId(null);
    notify('Journey removed from watch index', 'amber');
    await refreshAll();
  };

  const handleRunScenario = async (
    id: string,
    faults?: { dropRate?: number; duplicateRate?: number; reorderRate?: number; extraDelaySec?: number }
  ) => {
    setBusy(true);
    try {
      const res = await api.runScenario(id, { faults, userId: activeUser });
      setActiveJourneyId(res.journey.journeyId);
      setCorridor(res.journey.corridor);
      await refreshAll();
      notify(`${res.scenario.shortCode}: ${res.journey.lastEvaluation?.headline ?? res.journey.status}`, res.journey.status === 'AtRisk' || res.journey.status === 'WillMiss' ? 'risk' : 'cyan');
      return res;
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFeed = async () => {
    setBusy(true);
    try {
      const nextOutage = telemetry?.feedHealthy ?? true;
      await api.setFeedOutage(nextOutage);
      await refreshAll();
      notify(
        nextOutage
          ? 'FEED OUTAGE INJECTED — degraded honestly to SCHEDULE-ONLY'
          : 'Primary railway feed restored',
        nextOutage ? 'amber' : 'cyan'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSweep = async () => {
    setBusy(true);
    try {
      const res = await api.runSweep(6);
      await refreshAll();
      notify(`Staleness sweep complete (+6 min virtual time, ${res.swept} journeys re-evaluated)`, 'amber');
    } finally {
      setBusy(false);
    }
  };

  const handleInjectMalformed = async () => {
    await api.injectMalformedEvent();
    await refreshAll();
    notify('Malformed payload routed to SQS DLQ', 'amber');
  };

  const openDetail = (id: string) => {
    setDetailJourneyId(id);
    setActiveJourneyId(id);
    setTab('detail');
    setExperienceMode('passenger');
  };

  const unreadCount = notifItems.filter((n) => !n.acknowledged).length;
  const activeJourney = journeys.find((j) => j.journeyId === activeJourneyId) ?? journeys[0] ?? null;
  const fogIntensity = !telemetry?.feedHealthy
    ? 0.55
    : activeJourney?.lastEvaluation?.weatherCorrelation ?? 0.2;

  return (
    <div className="cyber-grid-bg min-h-screen">
      {/* Enterprise Navigation Header */}
      <header className="sticky top-0 z-40 border-b backdrop-blur-xl" style={{ backgroundColor: 'var(--header-bg)', borderColor: 'var(--border-subtle)' }}>
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <button onClick={() => navigateTo('home')} className="flex items-center gap-2.5 text-left">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white keep-white shadow-sm">
                <CloudFog className="h-5 w-5" />
              </div>
              <div className="hidden sm:block">
                <div className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white">Fog Mode</div>
                <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500">Journey Intelligence</div>
              </div>
            </button>

            {/* Three Connected Product Experiences Switcher */}
            <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-700 dark:bg-slate-800/80 lg:flex" role="tablist" aria-label="Product experience">
              {(['passenger', 'enterprise', 'partner'] as ExperienceMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode(m)}
                  role="tab"
                  aria-selected={experienceMode === m}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                    experienceMode === m
                      ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const active = tab === item.id || (tab === 'detail' && item.id === 'journeys');
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1.5 text-[11px] font-medium transition ${
                    active
                      ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5'
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden md:block">
              <ModeBadge mode={telemetry?.mode ?? 'SIMULATED'} feedHealthy={telemetry?.feedHealthy ?? true} />
            </div>

            <button
              onClick={() => setNotifOpen(true)}
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-blue-400 hover:text-blue-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
              aria-label="Open Notification Center"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[9px] font-bold text-white keep-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-blue-400 hover:text-blue-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-slate-900 md:flex">
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-violet-300" />
              <select
                value={activeUser}
                onChange={(e) => handleSwitchUser(e.target.value)}
                className="max-w-[108px] truncate bg-transparent font-mono text-[10px] font-semibold text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                aria-label="Switch demo RBAC user"
              >
                <option value="meera">meera</option>
                <option value="asha">asha</option>
                <option value="rohan">rohan</option>
                <option value="station-pryj">station-pryj</option>
                <option value="drm-nr">drm-nr</option>
                <option value="analyst-ir">analyst-ir</option>
                <option value="exec-ir">exec-ir</option>
                <option value="founder">founder</option>
                <option value="admin">admin</option>
              </select>
            </div>

            <button onClick={() => setMobileMenu((v) => !v)} className="btn-ghost p-2 xl:hidden" aria-label="Menu">
              {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenu && (
          <div className="border-t border-slate-200 p-3 xl:hidden dark:border-white/10" style={{ backgroundColor: 'var(--bg-elevated)' }}>
            <div className="mb-2 flex gap-1">
              {(['passenger', 'enterprise', 'partner'] as ExperienceMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    switchMode(m);
                    setMobileMenu(false);
                  }}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold capitalize ${
                    experienceMode === m ? 'bg-blue-600 text-white keep-white' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenu(false);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    tab === item.id ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Honest Feed Outage Banner */}
      {telemetry && !telemetry.feedHealthy && (
        <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-center font-mono text-xs text-amber-900 dark:text-amber-300">
          <AlertTriangle className="mr-2 inline h-4 w-4 text-amber-700 dark:text-amber-400" />
          NO LIVE DATA — Feed heartbeat lost. All journeys degraded to SCHEDULE-ONLY / Unknown. Never showing false Safe certainty.
        </div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`preserve-dark fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-2xl ${
              toast.tone === 'risk'
                ? 'border-rose-500/60 bg-[#1B0912]/95 text-rose-200'
                : toast.tone === 'amber'
                  ? 'border-amber-400/50 bg-[#1A1306]/95 text-amber-200'
                  : 'border-blue-400/50 bg-[#0A1628]/95 text-blue-100'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notification Center Drawer */}
      <NotificationCenter
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        items={notifItems}
        permission={notifPerm}
        onRequestPermission={handleRequestPush}
        onSendTestPush={handleSendTestPush}
        onAcknowledge={(id) =>
          setNotifItems((prev) =>
            prev.map((n) => (n.id === id ? { ...n, acknowledged: true, deliveryStatus: 'ACKNOWLEDGED' } : n))
          )
        }
        onDismiss={(id) => setNotifItems((prev) => prev.filter((n) => n.id !== id))}
      />

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6">
        {apiError ? (
          <div className="enterprise-surface p-8 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" />
            <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">API Server Disconnected</h2>
            <p className="mt-1 text-xs text-slate-500">{apiError}</p>
            <p className="mt-2 font-mono text-[11px] text-blue-600">Start the API with: npm run dev:api</p>
            <button onClick={refreshAll} className="btn-primary keep-white mt-4">Retry Connection</button>
          </div>
        ) : loading ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-blue-600/20 border-t-blue-600" />
            <div className="font-mono text-xs uppercase tracking-[0.16em] text-slate-500">Loading Fog Mode Platform...</div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab + (detailJourneyId ?? '')}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {tab === 'home' && (
                <HomeView
                  onNavigate={navigateTo}
                  onOpenDetail={openDetail}
                  onSwitchMode={switchMode}
                  onRefresh={refreshAll}
                />
              )}

              {tab === 'enterprise' && (
                <EnterpriseView
                  activeRole={activeRole}
                  onSwitchUser={handleSwitchUser}
                  onOpenDetail={openDetail}
                />
              )}

              {tab === 'partner' && <PartnerView onNavigate={navigateTo} />}

              {tab === 'railways' && <RailwaysView />}

              {tab === 'commercial' && <CommercialView onNavigate={navigateTo} />}

              {tab === 'demo' && <DemoRequestView />}

              {tab === 'founder' && (
                <FounderView activeRole={activeRole} onSwitchUser={handleSwitchUser} />
              )}

              {tab === 'judge' && (
                <JudgeModeView onOpenDetail={openDetail} onRefresh={refreshAll} />
              )}

              {tab === 'topology' && <TopologyView />}

              {tab === 'predeparture' && (
                <PreDepartureView
                  onSendAlert={async (payload) => {
                    await pushToNotificationCenter({
                      id: `predep-${Date.now()}`,
                      ts: new Date().toISOString(),
                      trainRef: payload.trainRef,
                      severity: payload.severity,
                      title: payload.title,
                      body: payload.body,
                      recommendedAction: payload.recommendedAction,
                      acknowledged: false,
                    });
                    notify(`Pre-departure alert queued for ${payload.trainRef}`, payload.severity === 'critical' ? 'risk' : 'amber');
                  }}
                />
              )}

              {tab === 'overview' && (
                <OverviewView
                  corridor={corridor}
                  onChangeCorridor={setCorridor}
                  journeys={journeys}
                  activeJourney={activeJourney}
                  onSelectJourney={(j) => {
                    setActiveJourneyId(j.journeyId);
                    setCorridor(j.corridor);
                  }}
                  onOpenDetail={openDetail}
                  telemetry={telemetry}
                  pipelineTrace={pipelineTrace}
                  scenarios={scenarios}
                  onRunScenario={async (id) => {
                    await handleRunScenario(id);
                  }}
                  onToggleFeed={handleToggleFeed}
                  onSweep={handleSweep}
                  onNavigate={(t) => navigateTo(t)}
                  fogIntensity={fogIntensity}
                  busy={busy}
                />
              )}

              {tab === 'journeys' && (
                <JourneysView
                  journeys={journeys}
                  activeUser={activeUser}
                  scope={scope}
                  onChangeScope={setScope}
                  onCreate={handleCreateJourney}
                  onDelete={handleDeleteJourney}
                  onOpenDetail={openDetail}
                />
              )}

              {tab === 'detail' && detailJourneyId && (
                <JourneyDetailView
                  journeyId={detailJourneyId}
                  onBack={() => setTab('journeys')}
                  onUpdated={refreshAll}
                />
              )}

              {tab === 'simulator' && (
                <SimulatorView
                  scenarios={scenarios}
                  pipelineTrace={pipelineTrace}
                  feedHealthy={telemetry?.feedHealthy ?? true}
                  onRunScenario={handleRunScenario}
                  onToggleFeed={handleToggleFeed}
                  onSweep={handleSweep}
                  onInjectMalformed={handleInjectMalformed}
                  onOpenDetail={openDetail}
                />
              )}

              {tab === 'benchmarks' && <BenchmarksView />}

              {tab === 'audit' && <AuditView entries={auditEntries} />}

              {tab === 'telemetry' && (
                <TelemetryView
                  telemetry={telemetry}
                  snsNotifications={snsNotifications}
                  dlq={dlq}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="mt-12 border-t py-6 text-center text-[11px] text-slate-500" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6">
          <span><strong>Fog Mode</strong> — Predictive Journey Intelligence for Railways</span>
          <span className="font-mono text-[10px]">
            Exec: {executionMode} · Theme: {theme.toUpperCase()} · 3D Engine: Permanent Dark · Role: {activeRole} · Data: SIMULATED (no live NTES claims)
          </span>
        </div>
      </footer>
    </div>
  );
}
