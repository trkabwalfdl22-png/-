import React, { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Box, Map as MapIcon, RefreshCw } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, NAV_ITEMS, type NavTabId } from './components/Header';
import { LiveAlarmBanner } from './components/LiveAlarmBanner';
import {
  readUserPreferences,
  updateUserPreferences,
} from './services/clientStorage';
import {
  acknowledgeAlarmEventId,
  buildAlarmSpeechSummary,
  createTestM5AlarmEvent,
  evaluateEventsForM5Alarm,
  getAudioEngineState,
  readRealTimeAlarmConfig,
  saveRealTimeAlarmConfig,
  startContinuousAlarmSiren,
  stopAlarmSiren,
  subscribeAudioState,
  unlockAlarmAudio,
} from './services/eew/alarmEngine';
import {
  checkAndNotifyNewCatalogueEvents,
  recordRealTimeM5Alarm,
} from './services/eew/notificationService';
import { usgsProvider } from './services/providers/usgsProvider';
import {
  fetchDashboardAndStations,
  fetchEventsData,
  getCachedEventsSnapshot,
  readCachedDashboardSnapshot,
} from './services/publicSeismicClient';
import type {
  ActiveSeismicAlarm,
  AudioEngineState,
  DashboardSummary,
  DataFreshnessMode,
  EarthquakeEvent,
  EEWEngineState,
  FaultRuptureScenarioSpec,
  RealTimeAlarmConfig,
  SeismicStation,
  StationWaveStatus,
} from './types/seismic';
import { formatPersianDateTime } from './utils/formatters';
import { prefetchPlotly } from './utils/plotlyLoader';
import type { IranCityRecord } from './data/iranCities';

const loadSeismicMap = () =>
  import('./components/SeismicMap').then((m) => ({ default: m.SeismicMap }));
const loadSeismicMap3D = () =>
  import('./components/SeismicMap3D').then((m) => ({ default: m.SeismicMap3D }));
const loadStationExplorer = () =>
  import('./components/StationExplorer').then((m) => ({ default: m.StationExplorer }));
const loadEventExplorer = () =>
  import('./components/EventExplorer').then((m) => ({ default: m.EventExplorer }));
const loadCityHazardDashboard = () =>
  import('./components/CityHazardDashboard').then((m) => ({ default: m.CityHazardDashboard }));
const loadSeismicAnalysisView = () =>
  import('./components/SeismicAnalysisView').then((m) => ({ default: m.SeismicAnalysisView }));
const loadEarlyWarningCenter = () =>
  import('./components/EarlyWarningCenter').then((m) => ({ default: m.EarlyWarningCenter }));
const loadDataSourcesView = () =>
  import('./components/DataSourcesView').then((m) => ({ default: m.DataSourcesView }));
const loadAboutProject = () =>
  import('./components/AboutProject').then((m) => ({ default: m.AboutProject }));

const SeismicMap = lazy(loadSeismicMap);
const SeismicMap3D = lazy(loadSeismicMap3D);
const StationExplorer = lazy(loadStationExplorer);
const EventExplorer = lazy(loadEventExplorer);
const CityHazardDashboard = lazy(loadCityHazardDashboard);
const SeismicAnalysisView = lazy(loadSeismicAnalysisView);
const EarlyWarningCenter = lazy(loadEarlyWarningCenter);
const DataSourcesView = lazy(loadDataSourcesView);
const AboutProject = lazy(loadAboutProject);

const KEEP_ALIVE_TABS = new Set<NavTabId>([
  'stations',
  'earthquakes',
  'cities',
  'analysis',
  'eew',
  'sources',
  'about',
]);

function parseHashTab(): NavTabId {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as NavTabId;
  return NAV_ITEMS.some((i) => i.id === raw) ? raw : 'dashboard';
}

function ViewFallback() {
  return (
    <div className="seismic-panel rounded-2xl p-10 text-center text-xs text-slate-500">
      در حال بارگذاری ماژول علمی...
    </div>
  );
}

export default function App() {
  const initialTab = parseHashTab();
  const [activeTab, setActiveTab] = useState<NavTabId>(initialTab);
  const [visitedTabs, setVisitedTabs] = useState<Set<NavTabId>>(() =>
    KEEP_ALIVE_TABS.has(initialTab) ? new Set([initialTab]) : new Set()
  );
  const [analysisSubTab, setAnalysisSubTab] = useState<'hazard' | 'provinces' | 'omori' | 'waveform'>('hazard');

  const [savedPrefs] = useState(() => readUserPreferences());
  const [timeWindow, setTimeWindow] = useState<'1h' | '24h' | '7d' | '30d'>(savedPrefs.timeWindow || '7d');
  const [minMag, setMinMag] = useState<number>(typeof savedPrefs.minMag === 'number' ? savedPrefs.minMag : 0);
  const [maxDepth, setMaxDepth] = useState<number>(typeof savedPrefs.maxDepth === 'number' ? savedPrefs.maxDepth : 700);
  const [province, setProvince] = useState<string>(savedPrefs.province || 'all');

  // Instant t=0ms SWR hydration from cached local snapshot
  const initialDashSnap = useRef(readCachedDashboardSnapshot()).current;
  const initialEventsSnap = useRef(
    getCachedEventsSnapshot({
      window: savedPrefs.timeWindow || '7d',
      minMag: typeof savedPrefs.minMag === 'number' ? savedPrefs.minMag : 0,
      maxDepth: typeof savedPrefs.maxDepth === 'number' ? savedPrefs.maxDepth : 700,
      province: savedPrefs.province || 'all',
    })
  ).current;

  const [summary, setSummary] = useState<DashboardSummary | null>(initialDashSnap?.summary || null);
  const [freshnessMode, setFreshnessMode] = useState<DataFreshnessMode>(
    initialDashSnap?.summary ? 'cached' : 'live'
  );
  const [eew, setEew] = useState<EEWEngineState | null>(initialDashSnap?.eew || null);
  const [stations, setStations] = useState<SeismicStation[]>(initialDashSnap?.stations || []);
  const [events, setEvents] = useState<EarthquakeEvent[]>(initialEventsSnap?.events || []);
  const [eventsLoading, setEventsLoading] = useState(false);

  const [dataMode, setDataMode] = useState<'backend' | 'direct_public' | 'cached_fallback' | 'unavailable'>('direct_public');
  const [connectionNotice, setConnectionNotice] = useState<string | null>(null);
  const [cacheTimestamp, setCacheTimestamp] = useState<string | undefined>(initialDashSnap?.cacheTimestamp);

  const preloadedTabsRef = useRef<Set<NavTabId>>(new Set());

  const preloadTab = useCallback((tab: NavTabId) => {
    if (preloadedTabsRef.current.has(tab)) return;
    preloadedTabsRef.current.add(tab);

    switch (tab) {
      case 'map':
        void loadSeismicMap();
        void loadSeismicMap3D();
        break;
      case 'stations':
        void loadStationExplorer();
        break;
      case 'earthquakes':
        void loadEventExplorer();
        break;
      case 'cities':
        void loadCityHazardDashboard();
        prefetchPlotly();
        break;
      case 'analysis':
        void loadSeismicAnalysisView();
        prefetchPlotly();
        break;
      case 'eew':
        void loadEarlyWarningCenter();
        break;
      case 'sources':
        void loadDataSourcesView();
        break;
      case 'about':
        void loadAboutProject();
        break;
      default:
        break;
    }
  }, []);

  // Warm common lazy modules during browser idle time after initial paint
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | null = null;
    let fallbackTimer: number | null = null;
    const warmCommonTabs = () => {
      preloadTab('earthquakes');
      preloadTab('stations');
      preloadTab('analysis');
      preloadTab('cities');
    };

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(warmCommonTabs, { timeout: 2200 });
    } else {
      fallbackTimer = window.setTimeout(warmCommonTabs, 1400);
    }

    return () => {
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [preloadTab]);

  useEffect(() => {
    updateUserPreferences({ timeWindow, minMag, maxDepth, province });
  }, [timeWindow, minMag, maxDepth, province]);

  // Sync hash routing for website deep-linking & browser back/forward
  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashTab();
      startTransition(() => {
        setActiveTab(next);
        if (KEEP_ALIVE_TABS.has(next)) {
          setVisitedTabs((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
        }
      });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Refit hidden-then-shown Plotly charts cleanly when returning to analysis or cities
  useEffect(() => {
    if (activeTab === 'analysis' || activeTab === 'cities') {
      const raf = requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeTab]);

  // Keep browser document title aligned with official Persian & English branding
  useEffect(() => {
    const activeItem = NAV_ITEMS.find((item) => item.id === activeTab);
    document.title =
      activeTab === 'dashboard' || !activeItem
        ? 'لرزه‌نگار ایران | SEISMO IRAN'
        : `${activeItem.labelFa} — لرزه‌نگار ایران | SEISMO IRAN`;
  }, [activeTab]);

  const navigateToTab = useCallback((tab: NavTabId, subTab?: 'hazard' | 'provinces' | 'omori' | 'waveform') => {
    preloadTab(tab);
    startTransition(() => {
      if (subTab) setAnalysisSubTab(subTab);
      setActiveTab(tab);
      if (KEEP_ALIVE_TABS.has(tab)) {
        setVisitedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
      }
    });
    if (typeof window !== 'undefined' && window.location.hash !== `#${tab}`) {
      window.location.hash = tab;
    }
  }, [preloadTab]);

  const [selectedEvent, setSelectedEvent] = useState<EarthquakeEvent | null>(null);
  const [selectedStation, setSelectedStation] = useState<SeismicStation | null>(null);
  const [faultScenarioSpec, setFaultScenarioSpec] = useState<FaultRuptureScenarioSpec | null>(null);
  const [waveformTargetStation, setWaveformTargetStation] = useState<SeismicStation | null>(null);
  const [omoriTargetEvent, setOmoriTargetEvent] = useState<EarthquakeEvent | null>(null);
  const [mapViewMode, setMapViewMode] = useState<'3d' | '2d'>('3d');
  const [waveStatuses, setWaveStatuses] = useState<Record<string, StationWaveStatus>>({});

  const [wsConnected, setWsConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Real-time M > 5.0 audio & visual alarm state
  const [alarmConfig, setAlarmConfig] = useState<RealTimeAlarmConfig>(() =>
    readRealTimeAlarmConfig()
  );
  const [activeAlarm, setActiveAlarm] = useState<ActiveSeismicAlarm | null>(null);
  const [audioState, setAudioState] = useState<AudioEngineState>(() => getAudioEngineState());
  const [isPollingLive, setIsPollingLive] = useState(false);
  const [lastLivePollAt, setLastLivePollAt] = useState<string | null>(null);
  const [recentHighMagEvents, setRecentHighMagEvents] = useState<EarthquakeEvent[]>([]);
  const [historyRevision, setHistoryRevision] = useState(0);

  const alarmConfigRef = useRef(alarmConfig);
  alarmConfigRef.current = alarmConfig;
  const activeAlarmRef = useRef(activeAlarm);
  activeAlarmRef.current = activeAlarm;
  const knownAlarmEventIdsRef = useRef<Set<string>>(new Set());
  const hasInitialAlarmSnapshotRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeAudioState((next) => setAudioState(next));
    return () => {
      unsub();
      stopAlarmSiren();
    };
  }, []);

  const handleUpdateAlarmConfig = useCallback((next: RealTimeAlarmConfig) => {
    setAlarmConfig(next);
    saveRealTimeAlarmConfig(next);
  }, []);

  const handleUnlockAudio = useCallback(async () => {
    const next = await unlockAlarmAudio();
    setAudioState(next);
  }, []);

  const triggerAlarmForEvent = useCallback(
    (
      ev: EarthquakeEvent,
      opts: { isTestSimulation: boolean; sourceChannel: ActiveSeismicAlarm['sourceChannel'] }
    ) => {
      const cfg = alarmConfigRef.current;
      const speechText =
        cfg.soundProfile === 'voice_plus_siren' ? buildAlarmSpeechSummary(ev) : undefined;

      void unlockAlarmAudio().then((state) => {
        setAudioState(state);
        startContinuousAlarmSiren({
          profile: cfg.soundProfile,
          volume: cfg.volume,
          loopUntilAcknowledged: cfg.loopUntilAcknowledged,
          speechText,
          onAutoStop: () => {
            setActiveAlarm((prev) => (prev ? { ...prev, soundPlaying: false } : null));
          },
        });
      });

      const alarmObj: ActiveSeismicAlarm = {
        id: opts.isTestSimulation ? `test_${Date.now()}` : `alarm_${ev.id}`,
        event: ev,
        triggeredAt: new Date().toISOString(),
        isTestSimulation: opts.isTestSimulation,
        soundPlaying: true,
        thresholdMag: cfg.thresholdMag,
        sourceChannel: opts.sourceChannel,
      };
      setActiveAlarm(alarmObj);

      recordRealTimeM5Alarm({
        event: ev,
        isSimulation: opts.isTestSimulation,
        sendBrowserNotification: cfg.browserNotification,
      });
      setHistoryRevision((n) => n + 1);
    },
    []
  );

  const evaluateIncomingForAlarm = useCallback(
    (incoming: EarthquakeEvent[], sourceChannel: ActiveSeismicAlarm['sourceChannel']) => {
      const cfg = alarmConfigRef.current;
      const { triggeringEvent, matchingHighMagEvents } = evaluateEventsForM5Alarm({
        events: incoming,
        config: cfg,
        knownEventIds: knownAlarmEventIdsRef.current,
        isInitialSnapshot: !hasInitialAlarmSnapshotRef.current,
      });
      hasInitialAlarmSnapshotRef.current = true;

      setRecentHighMagEvents((prev) => {
        const merged = new Map<string, EarthquakeEvent>();
        for (const ev of [...matchingHighMagEvents, ...prev]) {
          if (ev.magnitude > cfg.thresholdMag) {
            merged.set(ev.id, ev);
          }
        }
        return Array.from(merged.values())
          .sort((a, b) => Date.parse(b.originTime) - Date.parse(a.originTime))
          .slice(0, 30);
      });

      if (triggeringEvent && activeAlarmRef.current?.event.id !== triggeringEvent.id) {
        triggerAlarmForEvent(triggeringEvent, {
          isTestSimulation: false,
          sourceChannel,
        });
      }
    },
    [triggerAlarmForEvent]
  );

  const pollLiveFeedForAlarm = useCallback(async () => {
    setIsPollingLive(true);
    try {
      const res = await usgsProvider.fetchRecentFeed();
      setLastLivePollAt(new Date().toISOString());
      if (res.events.length > 0) {
        evaluateIncomingForAlarm(res.events, 'live_feed');
      }
    } finally {
      setIsPollingLive(false);
    }
  }, [evaluateIncomingForAlarm]);

  const handleSilenceAlarm = useCallback(() => {
    stopAlarmSiren();
    setActiveAlarm((prev) => (prev ? { ...prev, soundPlaying: false } : null));
  }, []);

  const handleAcknowledgeAlarm = useCallback(() => {
    stopAlarmSiren();
    const cur = activeAlarmRef.current;
    if (cur && !cur.isTestSimulation) {
      acknowledgeAlarmEventId(cur.event.id);
    }
    setActiveAlarm(null);
  }, []);

  const handleTriggerTestAlarm = useCallback(() => {
    const testAlarm = createTestM5AlarmEvent();
    triggerAlarmForEvent(testAlarm.event, {
      isTestSimulation: true,
      sourceChannel: 'manual_test',
    });
  }, [triggerAlarmForEvent]);

  const handleUpdateWaveStatuses = useCallback((patch: Record<string, StationWaveStatus>) => {
    setWaveStatuses((prev) => ({ ...prev, ...patch }));
  }, []);

  const loadDashboardAndStations = useCallback(async (forceRefresh = false) => {
    const res = await fetchDashboardAndStations(forceRefresh);
    setSummary(res.summary);
    setFreshnessMode(res.freshnessMode);
    setEew(res.eew);
    setStations(res.stations);
    setDataMode(res.mode);
    setCacheTimestamp(res.cacheTimestamp);
    setConnectionNotice(res.errorMessage || null);
    return res.mode;
  }, []);

  const eventsCountRef = useRef(events.length);
  eventsCountRef.current = events.length;

  const loadEvents = useCallback(
    async (forceRefresh = false) => {
      if (eventsCountRef.current === 0 || forceRefresh) {
        setEventsLoading(true);
      }
      try {
        const res = await fetchEventsData({
          window: timeWindow,
          minMag,
          maxDepth,
          province,
          forceRefresh,
        });
        setEvents(res.events);
        checkAndNotifyNewCatalogueEvents(res.events);
        if (res.fromCache) {
          setCacheTimestamp(res.cacheTimestamp);
          setFreshnessMode('cached');
          setConnectionNotice(
            'در حال نمایش فهرست زمین‌لرزه‌های ذخیره‌شده قبلی — سرویس زنده رویدادهای USGS موقتاً در دسترس نیست.'
          );
        } else if (res.error) {
          setConnectionNotice(`خطا در دریافت رویدادها: ${res.error}`);
        }
      } finally {
        setEventsLoading(false);
      }
    },
    [timeWindow, minMag, maxDepth, province]
  );

  useEffect(() => {
    let ws: WebSocket | null = null;
    let disposed = false;

    loadDashboardAndStations(false).then((mode) => {
      if (disposed || mode !== 'backend') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/telemetry`;
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.summary) setSummary(msg.summary);
          if (msg.eew) setEew(msg.eew);
          if (msg.event && typeof msg.event.magnitude === 'number') {
            evaluateIncomingForAlarm([msg.event as EarthquakeEvent], 'websocket');
          }
        } catch {
          // ignore malformed frame
        }
      };
    });

    return () => {
      disposed = true;
      ws?.close();
    };
  }, [loadDashboardAndStations, evaluateIncomingForAlarm]);

  useEffect(() => {
    loadEvents(false);
  }, [loadEvents]);

  // Keep high-mag list and M > threshold alarm detector synced when catalog events update
  useEffect(() => {
    if (events.length > 0) {
      evaluateIncomingForAlarm(events, 'live_feed');
    }
  }, [events, alarmConfig.thresholdMag, alarmConfig.provinceFilter, evaluateIncomingForAlarm]);

  // Dedicated real-time polling loop for M > 5.0 events while visible
  useEffect(() => {
    if (!alarmConfig.enabled) return;

    const initialTimer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        void pollLiveFeedForAlarm();
      }
    }, 1800);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollLiveFeedForAlarm();
      }
    }, alarmConfig.pollIntervalSec * 1000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [alarmConfig.enabled, alarmConfig.pollIntervalSec, pollLiveFeedForAlarm]);

  // Automatic 5-minute refresh while website tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadDashboardAndStations(true);
        loadEvents(true);
      }
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, [loadDashboardAndStations, loadEvents]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([loadDashboardAndStations(true), loadEvents(true)]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleFocusEventOnMap = (ev: EarthquakeEvent, mode: '2d' | '3d' = '3d') => {
    setSelectedStation(null);
    setSelectedEvent(ev);
    setMapViewMode(mode);
    navigateToTab('map');
  };

  const handleFocusStationOnMap = (st: SeismicStation, mode: '2d' | '3d' = '3d') => {
    setSelectedEvent(null);
    setSelectedStation(st);
    setMapViewMode(mode);
    navigateToTab('map');
  };

  const handleFocusCityOnMap = (_city: IranCityRecord, mode: '2d' | '3d' = '3d') => {
    setSelectedEvent(null);
    setSelectedStation(null);
    setMapViewMode(mode);
    navigateToTab('map');
  };

  const handleSimulateFaultOnMap3D = (spec: FaultRuptureScenarioSpec) => {
    setSelectedStation(null);
    setSelectedEvent(null);
    setFaultScenarioSpec({ ...spec });
    setMapViewMode('3d');
    navigateToTab('map');
  };

  const handleAnalyzeStationWaveform = (st: SeismicStation) => {
    setWaveformTargetStation(st);
    navigateToTab('analysis', 'waveform');
  };

  const handleAnalyzeOmoriAftershocks = (ev: EarthquakeEvent) => {
    setOmoriTargetEvent(ev);
    navigateToTab('analysis', 'omori');
  };

  const isLiveConnected = wsConnected || dataMode === 'direct_public' || dataMode === 'backend';

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        onPreloadTab={preloadTab}
        wsConnected={isLiveConnected}
        isRefreshing={isRefreshing}
        onRefresh={handleManualRefresh}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 lg:px-6 py-6 space-y-5">
        {activeAlarm && (
          <LiveAlarmBanner
            alarm={activeAlarm}
            onAcknowledge={handleAcknowledgeAlarm}
            onSilenceOnly={handleSilenceAlarm}
            onOpenEEWCenter={() => navigateToTab('eew')}
            onFocusOnMap={handleFocusEventOnMap}
            onAnalyzeOmori={handleAnalyzeOmoriAftershocks}
          />
        )}

        {/* Honest Connection / Cache Status Banner with Retry */}
        {(connectionNotice || dataMode === 'cached_fallback' || dataMode === 'unavailable') && (
          <div
            role="status"
            className="no-print seismic-panel rounded-2xl px-4 py-3 border-amber-200 bg-amber-50/90 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-medium">{connectionNotice}</span>
                {cacheTimestamp && (
                  <span className="text-amber-700 mr-2 font-mono-tech">
                    (زمان ذخیره: {formatPersianDateTime(cacheTimestamp)})
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>تلاش مجدد</span>
            </button>
          </div>
        )}

        <ErrorBoundary>
          {/* Active Map / Dashboard views stay exclusively mounted to preserve single WebGL context */}
          {activeTab === 'dashboard' && (
            <DashboardView
              summary={summary}
              freshnessMode={freshnessMode}
              eew={eew}
              events={events}
              stations={stations}
              waveStatuses={waveStatuses}
              onUpdateWaveStatuses={handleUpdateWaveStatuses}
              selectedEvent={selectedEvent}
              selectedStation={selectedStation}
              onSelectEvent={setSelectedEvent}
              onSelectStation={setSelectedStation}
              timeWindow={timeWindow}
              onTimeWindowChange={setTimeWindow}
              minMag={minMag}
              onMinMagChange={setMinMag}
              onNavigateTab={navigateToTab}
              onPreloadTab={preloadTab}
              onAnalyzeStationWaveform={handleAnalyzeStationWaveform}
            />
          )}

          {activeTab === 'map' && (
            <Suspense fallback={<ViewFallback />}>
              <div className="space-y-4 animate-view-enter">
                <div className="flex flex-wrap items-center justify-between gap-3 seismic-panel rounded-2xl px-5 py-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-bold text-[#0B1B36]">حالت نمایش نقشه لرزه‌نگاری ایران:</span>
                    <span className="hidden sm:inline">
                      {mapViewMode === '3d'
                        ? 'توپوگرافی سه‌بعدی، ایستگاه‌ها، کانون‌های عمقی و انتشار امواج P/S'
                        : 'نقشه ۲بعدی OpenStreetMap / Leaflet با لایه تراکم و گسل'}
                    </span>
                  </div>

                  <div className="inline-flex rounded-xl bg-[#F4F8FF] border border-blue-100 p-1">
                    <button
                      type="button"
                      onClick={() => setMapViewMode('3d')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        mapViewMode === '3d'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-blue-700'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>نقشه سه‌بعدی (ایستگاه‌ها و امواج)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapViewMode('2d')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        mapViewMode === '2d'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-blue-700'
                      }`}
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      <span>نقشه ۲بعدی (OSM / Leaflet)</span>
                    </button>
                  </div>
                </div>

                {mapViewMode === '3d' ? (
                  <SeismicMap3D
                    stations={stations}
                    events={events}
                    waveStatuses={waveStatuses}
                    onUpdateWaveStatuses={handleUpdateWaveStatuses}
                    selectedStation={selectedStation}
                    selectedEvent={selectedEvent}
                    onSelectStation={setSelectedStation}
                    onSelectEvent={setSelectedEvent}
                    onAnalyzeStationWaveform={handleAnalyzeStationWaveform}
                    initialFaultScenario={faultScenarioSpec}
                  />
                ) : (
                  <SeismicMap
                    events={events}
                    stations={stations}
                    selectedEvent={selectedEvent}
                    selectedStation={selectedStation}
                    onSelectEvent={setSelectedEvent}
                    onSelectStation={setSelectedStation}
                    timeWindow={timeWindow}
                    onTimeWindowChange={setTimeWindow}
                    minMag={minMag}
                    onMinMagChange={setMinMag}
                    onAnalyzeStationWaveform={handleAnalyzeStationWaveform}
                    onSwitchTo3D={() => setMapViewMode('3d')}
                  />
                )}
              </div>
            </Suspense>
          )}

          {/* Visited non-WebGL tabs stay mounted (CSS hidden when inactive) for instant 0ms switching */}
          {visitedTabs.has('stations') && (
            <div className={activeTab === 'stations' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <StationExplorer
                  stations={stations}
                  onFocusStationOnMap={handleFocusStationOnMap}
                  onAnalyzeWaveform={handleAnalyzeStationWaveform}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('earthquakes') && (
            <div className={activeTab === 'earthquakes' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <EventExplorer
                  events={events}
                  loading={eventsLoading}
                  timeWindow={timeWindow}
                  onTimeWindowChange={setTimeWindow}
                  minMag={minMag}
                  onMinMagChange={setMinMag}
                  maxDepth={maxDepth}
                  onMaxDepthChange={setMaxDepth}
                  province={province}
                  onProvinceChange={setProvince}
                  onFocusEventOnMap={handleFocusEventOnMap}
                  onAnalyzeOmori={handleAnalyzeOmoriAftershocks}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('cities') && (
            <div className={activeTab === 'cities' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <CityHazardDashboard
                  stations={stations}
                  onFocusCityOnMap={handleFocusCityOnMap}
                  onFocusStationOnMap={handleFocusStationOnMap}
                  onAnalyzeWaveform={handleAnalyzeStationWaveform}
                  onSimulateFaultOnMap3D={handleSimulateFaultOnMap3D}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('analysis') && (
            <div className={activeTab === 'analysis' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <SeismicAnalysisView
                  stations={stations}
                  initialStation={waveformTargetStation}
                  initialOmoriEvent={omoriTargetEvent}
                  initialSubTab={analysisSubTab}
                  onFocusEventOnMap={handleFocusEventOnMap}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('eew') && (
            <div className={activeTab === 'eew' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <EarlyWarningCenter
                  eew={eew}
                  alarmConfig={alarmConfig}
                  onUpdateAlarmConfig={handleUpdateAlarmConfig}
                  activeAlarm={activeAlarm}
                  onAcknowledgeAlarm={handleAcknowledgeAlarm}
                  onSilenceAlarm={handleSilenceAlarm}
                  onTriggerTestAlarm={handleTriggerTestAlarm}
                  onPollLiveNow={pollLiveFeedForAlarm}
                  isPollingLive={isPollingLive}
                  lastLivePollAt={lastLivePollAt}
                  recentHighMagEvents={recentHighMagEvents}
                  audioState={audioState}
                  onUnlockAudio={handleUnlockAudio}
                  historyRevision={historyRevision}
                  onFocusEventOnMap={handleFocusEventOnMap}
                  onAnalyzeOmori={handleAnalyzeOmoriAftershocks}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('sources') && (
            <div className={activeTab === 'sources' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <DataSourcesView
                  sources={summary?.sources || []}
                  freshnessMode={freshnessMode}
                  lastUpdate={summary?.lastSuccessfulUpdate || null}
                  isRefreshing={isRefreshing}
                  onRefreshSources={handleManualRefresh}
                />
              </Suspense>
            </div>
          )}

          {visitedTabs.has('about') && (
            <div className={activeTab === 'about' ? 'block' : 'hidden'}>
              <Suspense fallback={<ViewFallback />}>
                <AboutProject sources={summary?.sources || []} />
              </Suspense>
            </div>
          )}
        </ErrorBoundary>
      </main>

      <footer className="no-print border-t border-blue-100 bg-white/95 py-5 px-4 lg:px-8 text-xs text-slate-600 mt-8">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 font-medium text-[#0B1B36]">
            <div className="flex items-center gap-1.5 shrink-0">
              <img
                src="./assets/aistudio/file_00000000ade48243ae2da240a61a948d_06e1e4e2.png"
                alt="لوگوی دانشگاه بین‌المللی امام خمینی (ره)"
                className="w-8 h-8 rounded-lg border border-blue-100 bg-white p-0.5 object-contain"
              />
              <img
                src="./assets/aistudio/file_00000000328081f4a41ba5a0888c08e9_72f02371.webp"
                alt="لوگوی انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)"
                className="w-8 h-8 rounded-lg border border-blue-100 bg-white p-0.5 object-contain"
              />
            </div>
            <span>
              لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)
            </span>
          </div>
          <div className="font-mono-tech text-[11px] text-slate-500">
            لرزه‌نگار ایران | SEISMO IRAN · OpenStreetMap · Three.js · USGS · EarthScope FDSN
          </div>
        </div>
      </footer>
    </div>
  );
}
