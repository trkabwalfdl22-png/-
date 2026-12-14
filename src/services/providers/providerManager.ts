import type {
  DashboardSummary,
  DataFreshnessMode,
  DataSourceStatus,
  EarthquakeEvent,
  EEWEngineState,
  SeismicStation,
  StationChannelMetadata,
  WaveformAnalysisResult,
} from '../../types/seismic';
import { readCachedDataset, readCachedDatasetSync, writeCachedDataset } from '../clientStorage';
import { earthscopeProvider } from './earthscopeProvider';
import { probeFdsnDirectoryAndIranNetworks } from './fdsnRegistryProvider';
import { fetchWithTimeout } from './httpUtils';
import { IRAN_DEFAULT_BBOX, type EventQueryParams } from './types';
import { deduplicateEvents, usgsProvider } from './usgsProvider';

const CACHE_KEYS = {
  SUMMARY: 'summary_v2',
  STATIONS: 'stations_v2',
  EVENTS_PREFIX: 'events_v2_',
  STATION_INST_PREFIX: 'station_inst_v1_',
};

const TTL_MS = {
  SUMMARY: 5 * 60_000,
  STATIONS: 24 * 3600_000,
  EVENTS_RECENT: 5 * 60_000,
  EVENTS_ARCHIVE: 30 * 60_000,
  HISTORICAL_BASELINE: 6 * 3600_000,
  INSTRUMENTATION: 24 * 3600_000,
};

let backendCapability: boolean | null = null;
let inFlightBackendProbe: Promise<boolean> | null = null;

// Hot in-memory caches & in-flight request deduplication maps
let memoryDashboardCache: { result: DashboardFetchResult; expiresAt: number } | null = null;
let inFlightDashboardPromise: Promise<DashboardFetchResult> | null = null;

const memoryEventsCache = new Map<
  string,
  { events: EarthquakeEvent[]; cachedAt: string; expiresAt: number }
>();
const inFlightEventsPromises = new Map<
  string,
  Promise<{
    events: EarthquakeEvent[];
    fromCache: boolean;
    cacheTimestamp?: string;
    error?: string;
  }>
>();

const memoryInstCache = new Map<
  string,
  { channels: StationChannelMetadata[]; expiresAt: number }
>();
const inFlightInstPromises = new Map<
  string,
  Promise<{ channels: StationChannelMetadata[]; fromCache: boolean; error?: string }>
>();

export function isBackendGatewayActive(): boolean {
  return backendCapability === true;
}

async function detectOptionalBackend(): Promise<boolean> {
  if (backendCapability !== null) return backendCapability;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
    backendCapability = false;
    return false;
  }
  if (inFlightBackendProbe) return inFlightBackendProbe;
  inFlightBackendProbe = (async () => {
    try {
      const { response } = await fetchWithTimeout('./api/health', {}, 700);
      const ct = response.headers.get('content-type') || '';
      if (response.ok && ct.includes('application/json')) {
        const data = (await response.json()) as { status?: string };
        backendCapability = data?.status === 'ok';
        return backendCapability;
      }
    } catch {
      // Static GitHub Pages / browser-only mode
    }
    backendCapability = false;
    return false;
  })().finally(() => {
    inFlightBackendProbe = null;
  });
  return inFlightBackendProbe;
}

async function tryBackendJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  const hasBackend = await detectOptionalBackend();
  if (!hasBackend) return null;
  try {
    const { response } = await fetchWithTimeout(path, init, 10_000);
    const ct = response.headers.get('content-type') || '';
    if (response.ok && ct.includes('application/json')) {
      return (await response.json()) as T;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildStaticEEWState(): EEWEngineState {
  return {
    mode: 'experimental_disconnected',
    modeLabelFa: 'غیرفعال / آماده بهره‌برداری نیست (NOT OPERATIONAL — بدون جریان پیوسته)',
    reasonFa:
      'دریافت پیوسته و زیرثانیه‌ای شکل‌موج از ایستگاه‌های شبکه لرزه‌نگاری کشوری (I) و شتاب‌نگاری (I1) نیازمند اتصال مستقیم SeedLink و سرور پردازش بلادرنگ است که در میزبانی استاتیک وب‌سایت (مانند GitHub Pages) قابل اجرا نیست. تا زمان اتصال به جریان واقعی مجاز، سامانه در وضعیت غیرفعال قرار دارد و هیچ هشدار واقعی صادر نمی‌کند.',
    continuousStreamConnected: false,
    authorizedStationsCount: 0,
    minimumStationsRequired: 3,
    parameters: {
      staWindowSec: 1.0,
      ltaWindowSec: 10.0,
      triggerThreshold: 3.2,
      detriggerThreshold: 1.5,
      assumedVpKmPerSec: 6.0,
      assumedVsKmPerSec: 3.5,
      mlIntegrationReady: false,
    },
    stages: [
      {
        id: 'ingest',
        titleFa: '۱. دریافت جریان پیوسته شکل‌موج',
        descriptionFa: 'اتصال به بسته‌های SeedLink / miniSEED از ایستگاه‌های مجاز و پایدار.',
        status: 'requires_stream',
      },
      {
        id: 'p_picker',
        titleFa: '۲. فیلتر نویز و آشکارسازی موج P',
        descriptionFa: 'فیلتر میان‌گذر (1–15 Hz)، حذف رانش و محاسبه نسبت STA/LTA.',
        status: 'ready',
      },
      {
        id: 'coincidence',
        titleFa: '۳. راستی‌آزمایی چندایستگاهی',
        descriptionFa: 'تأیید هم‌زمانی رسیدن موج P در حداقل ۳ ایستگاه هم‌جوار برای رد نویز محلی.',
        status: 'standby',
      },
      {
        id: 'hypocenter_mag',
        titleFa: '۴. برآورد اولیه کانون و بزرگا',
        descriptionFa: 'تثبیت کانون اولیه با اختلاف زمان موج P و برآورد بزرگای اولیه.',
        status: 'standby',
      },
      {
        id: 'swave_alert',
        titleFa: '۵. برآورد موج S و توزیع هشدار',
        descriptionFa: 'محاسبه زمان رسیدن موج مخرب S با کسر تأخیر مخابراتی و ارسال اعلان.',
        status: 'standby',
      },
    ],
    scientificDisclaimerFa:
      'تذکر علمی: سامانه‌های هشدار سریع زمین‌لرزه (EEW) پیش‌بینی پیش از گسیختگی انجام نمی‌دهند؛ هشدار تنها پس از آغاز زلزله و ثبت موج سریع‌تر P صادر می‌شود و نواحی نزدیک به رومرکز ممکن است زمان هشدار اندک یا صفر داشته باشند.',
    lastEvaluatedAt: new Date().toISOString(),
  };
}

export function calculateTravelTimesLocal(distanceKm: number, depthKm = 10, processingLatencySec = 3.5) {
  const hypocentralDist = Math.hypot(Math.max(0, distanceKm), Math.max(0, depthKm));
  const pArrivalSec = hypocentralDist / 6.0;
  const sArrivalSec = hypocentralDist / 3.5;
  const theoreticalLead = Math.max(0, sArrivalSec - pArrivalSec);
  const netWarningLeadSec = Math.max(0, theoreticalLead - Math.max(0, processingLatencySec));
  return {
    hypocentralDistanceKm: Number(hypocentralDist.toFixed(1)),
    pWaveArrivalSec: Number(pArrivalSec.toFixed(1)),
    sWaveArrivalSec: Number(sArrivalSec.toFixed(1)),
    theoreticalLeadTimeSec: Number(theoreticalLead.toFixed(1)),
    netWarningLeadTimeSec: Number(netWarningLeadSec.toFixed(1)),
  };
}

export interface DashboardFetchResult {
  summary: DashboardSummary | null;
  eew: EEWEngineState;
  stations: SeismicStation[];
  mode: 'backend' | 'direct_public' | 'cached_fallback' | 'unavailable';
  freshnessMode: DataFreshnessMode;
  cacheTimestamp?: string;
  errorMessage?: string;
}

/**
 * Synchronous t=0ms cache snapshot for instant initial dashboard paint (SWR pattern).
 */
export function readCachedDashboardSnapshot(): {
  summary: DashboardSummary | null;
  stations: SeismicStation[];
  eew: EEWEngineState;
  cacheTimestamp?: string;
} | null {
  if (memoryDashboardCache?.result.summary) {
    return {
      summary: memoryDashboardCache.result.summary,
      stations: memoryDashboardCache.result.stations,
      eew: memoryDashboardCache.result.eew,
      cacheTimestamp: memoryDashboardCache.result.cacheTimestamp,
    };
  }
  const syncSummary = readCachedDatasetSync<DashboardSummary>(CACHE_KEYS.SUMMARY, { allowStale: true });
  const syncStations = readCachedDatasetSync<SeismicStation[]>(CACHE_KEYS.STATIONS, { allowStale: true });
  if (!syncSummary && (!syncStations || syncStations.data.length === 0)) return null;
  return {
    summary: syncSummary ? { ...syncSummary.data, freshnessMode: 'cached' } : null,
    stations: syncStations?.data || [],
    eew: buildStaticEEWState(),
    cacheTimestamp: syncSummary?.cachedAt || syncStations?.cachedAt,
  };
}

function filterEventsInMemory(events: EarthquakeEvent[], params: EventQueryParams): EarthquakeEvent[] {
  const minMag = params.minMag;
  const maxDepth = params.maxDepth;
  const province = params.province;
  const hasMag = typeof minMag === 'number' && minMag > 0;
  const hasDepth = typeof maxDepth === 'number' && maxDepth < 700;
  const hasProvince = Boolean(province && province !== 'all');
  if (!hasMag && !hasDepth && !hasProvince) return events;
  return events.filter((e) => {
    if (hasMag && e.magnitude < minMag!) return false;
    if (hasDepth && e.depthKm > maxDepth!) return false;
    if (hasProvince && e.provinceFa !== province) return false;
    return true;
  });
}

function getEventCacheKey(params: EventQueryParams): string {
  const isCustomRange = Boolean(params.startIso || params.endIso || params.bbox);
  const windowKey = params.window || '7d';
  if (!isCustomRange) {
    return `${CACHE_KEYS.EVENTS_PREFIX}${windowKey}`;
  }
  const s = params.startIso ? params.startIso.slice(0, 13) : '';
  const e = params.endIso ? params.endIso.slice(0, 13) : '';
  const b = params.bbox
    ? `${params.bbox.minLat.toFixed(3)}_${params.bbox.maxLat.toFixed(3)}_${params.bbox.minLon.toFixed(3)}_${params.bbox.maxLon.toFixed(3)}`
    : 'iran';
  return `${CACHE_KEYS.EVENTS_PREFIX}custom_${s}_${e}_${b}`;
}

export function getCachedEventsSnapshot(params: EventQueryParams): {
  events: EarthquakeEvent[];
  cacheTimestamp?: string;
} | null {
  const cacheKey = getEventCacheKey(params);
  const mem = memoryEventsCache.get(cacheKey);
  if (mem) {
    return {
      events: filterEventsInMemory(mem.events, params),
      cacheTimestamp: mem.cachedAt,
    };
  }
  const sync = readCachedDatasetSync<EarthquakeEvent[]>(cacheKey, { allowStale: true });
  if (sync && sync.data.length > 0) {
    return {
      events: filterEventsInMemory(sync.data, params),
      cacheTimestamp: sync.cachedAt,
    };
  }
  return null;
}

export async function fetchDashboardAndStations(forceRefresh = false): Promise<DashboardFetchResult> {
  if (!forceRefresh && memoryDashboardCache && Date.now() < memoryDashboardCache.expiresAt) {
    return memoryDashboardCache.result;
  }
  if (inFlightDashboardPromise && !forceRefresh) {
    return inFlightDashboardPromise;
  }

  const run = async (): Promise<DashboardFetchResult> => {
    // 1. Optional Node/Express gateway if running locally (parallelized!)
    const hasBackend = await detectOptionalBackend();
    if (hasBackend) {
      const [backendDash, backendSta] = await Promise.all([
        tryBackendJson<{ summary: DashboardSummary; eew: EEWEngineState }>(
          forceRefresh ? '/api/sources/refresh' : '/api/dashboard',
          forceRefresh ? { method: 'POST' } : undefined
        ),
        tryBackendJson<{ stations: SeismicStation[] }>('/api/stations'),
      ]);

      if (backendDash && backendSta) {
        const enhancedSummary: DashboardSummary = {
          ...backendDash.summary,
          freshnessMode: 'live',
        };
        const result: DashboardFetchResult = {
          summary: enhancedSummary,
          eew: backendDash.eew,
          stations: backendSta.stations,
          mode: 'backend',
          freshnessMode: 'live',
        };
        memoryDashboardCache = { result, expiresAt: Date.now() + TTL_MS.SUMMARY };
        void Promise.all([
          writeCachedDataset(CACHE_KEYS.SUMMARY, enhancedSummary, TTL_MS.SUMMARY),
          writeCachedDataset(CACHE_KEYS.STATIONS, backendSta.stations, TTL_MS.STATIONS),
        ]);
        return result;
      }
    }

    // 2. Check fresh TTL cache if not forced refresh
    if (!forceRefresh) {
      const [freshSummary, freshStations] = await Promise.all([
        readCachedDataset<DashboardSummary>(CACHE_KEYS.SUMMARY, { allowStale: false }),
        readCachedDataset<SeismicStation[]>(CACHE_KEYS.STATIONS, { allowStale: false }),
      ]);
      if (freshSummary && freshStations && freshStations.data.length > 0) {
        const result: DashboardFetchResult = {
          summary: { ...freshSummary.data, freshnessMode: 'cached' },
          eew: buildStaticEEWState(),
          stations: freshStations.data,
          mode: 'direct_public',
          freshnessMode: 'cached',
          cacheTimestamp: freshSummary.cachedAt,
        };
        memoryDashboardCache = { result, expiresAt: Date.now() + TTL_MS.SUMMARY };
        return result;
      }
    }

    // 3. Direct browser-side public HTTPS providers (USGS + EarthScope + FDSN)
    const checkedAt = new Date().toISOString();
    const [recentFeedRes, usgsHealth, stationRes, waveformHealth, registryStatuses] = await Promise.all([
      usgsProvider.fetchRecentFeed(),
      usgsProvider.probeHealth(),
      earthscopeProvider.discoverStations(IRAN_DEFAULT_BBOX),
      earthscopeProvider.probeHealth(),
      probeFdsnDirectoryAndIranNetworks(checkedAt),
    ]);

    const sources: DataSourceStatus[] = [
      recentFeedRes.status,
      usgsHealth,
      stationRes.status,
      waveformHealth,
      ...registryStatuses,
    ];

    const usgsOk = recentFeedRes.status.status === 'connected';
    const esStationOk = stationRes.status.status === 'connected';
    const iranEvents24h = recentFeedRes.events;
    const stations = stationRes.stations;

    if (!usgsOk && !esStationOk) {
      const [cachedSummary, cachedStations] = await Promise.all([
        readCachedDataset<DashboardSummary>(CACHE_KEYS.SUMMARY, { allowStale: true }),
        readCachedDataset<SeismicStation[]>(CACHE_KEYS.STATIONS, { allowStale: true }),
      ]);
      if (cachedSummary || cachedStations) {
        const result: DashboardFetchResult = {
          summary: cachedSummary?.data ? { ...cachedSummary.data, freshnessMode: 'cached', sources } : null,
          eew: buildStaticEEWState(),
          stations: cachedStations?.data || [],
          mode: 'cached_fallback',
          freshnessMode: 'cached',
          cacheTimestamp: cachedSummary?.cachedAt || cachedStations?.cachedAt,
          errorMessage:
            'اتصال زنده به سرویس‌های عمومی USGS و EarthScope برقرار نشد؛ داده‌های کش محلی با تاریخ ثبت‌شده نمایش داده می‌شوند.',
        };
        memoryDashboardCache = { result, expiresAt: Date.now() + 30_000 };
        return result;
      }

      return {
        summary: {
          earthquakesLast24hIran: null,
          earthquakesLast24hGlobalCount: null,
          largestEarthquake: null,
          latestEarthquake: null,
          discoveredStationsCount: null,
          operationalStationsCount: null,
          accessibleSourcesCount: sources.filter((s) => s.status === 'connected').length,
          totalSourcesCount: sources.length,
          lastSuccessfulUpdate: null,
          freshnessMode: 'unavailable',
          sources,
        },
        eew: buildStaticEEWState(),
        stations: [],
        mode: 'unavailable',
        freshnessMode: 'unavailable',
        errorMessage: 'سرویس‌های عمومی USGS و EarthScope موقتاً در دسترس نیستند و داده کش‌شده‌ای وجود ندارد.',
      };
    }

    const largest =
      iranEvents24h.length > 0 ? [...iranEvents24h].sort((a, b) => b.magnitude - a.magnitude)[0] : null;
    const latest = iranEvents24h.length > 0 ? iranEvents24h[0] : null;

    const summary: DashboardSummary = {
      earthquakesLast24hIran: usgsOk ? iranEvents24h.length : null,
      earthquakesLast24hGlobalCount: usgsOk ? recentFeedRes.globalCount ?? null : null,
      largestEarthquake: largest,
      latestEarthquake: latest,
      discoveredStationsCount: esStationOk ? stations.length : null,
      operationalStationsCount: esStationOk ? stations.filter((s) => s.isOperational).length : null,
      accessibleSourcesCount: sources.filter((s) => s.status === 'connected').length,
      totalSourcesCount: sources.length,
      lastSuccessfulUpdate: checkedAt,
      freshnessMode: usgsOk && esStationOk ? 'live' : 'delayed',
      sources,
    };

    const result: DashboardFetchResult = {
      summary,
      eew: buildStaticEEWState(),
      stations,
      mode: 'direct_public',
      freshnessMode: summary.freshnessMode || 'live',
    };
    memoryDashboardCache = { result, expiresAt: Date.now() + TTL_MS.SUMMARY };

    void writeCachedDataset(CACHE_KEYS.SUMMARY, summary, TTL_MS.SUMMARY);
    if (stations.length > 0) {
      void writeCachedDataset(CACHE_KEYS.STATIONS, stations, TTL_MS.STATIONS);
    }

    return result;
  };

  const promise = run().finally(() => {
    if (inFlightDashboardPromise === promise) {
      inFlightDashboardPromise = null;
    }
  });
  if (!forceRefresh) {
    inFlightDashboardPromise = promise;
  }
  return promise;
}

export async function fetchEventsData(
  params: EventQueryParams & { forceRefresh?: boolean }
): Promise<{
  events: EarthquakeEvent[];
  fromCache: boolean;
  cacheTimestamp?: string;
  error?: string;
}> {
  const isCustomRange = Boolean(params.startIso || params.endIso || params.bbox);
  const windowKey = params.window || '7d';
  const cacheKey = getEventCacheKey(params);
  const requestKey = `${cacheKey}|${params.minMag ?? ''}|${params.maxDepth ?? ''}|${params.province || 'all'}|${params.limit ?? ''}`;

  const ttl =
    windowKey === '365d'
      ? TTL_MS.HISTORICAL_BASELINE
      : windowKey === '1h' || windowKey === '24h'
      ? TTL_MS.EVENTS_RECENT
      : TTL_MS.EVENTS_ARCHIVE;

  // 1. Hot RAM cache check (sub-millisecond) for all windows unless forceRefresh
  if (!params.forceRefresh) {
    const mem = memoryEventsCache.get(cacheKey);
    if (mem && Date.now() < mem.expiresAt) {
      return {
        events: filterEventsInMemory(mem.events, params),
        fromCache: false,
        cacheTimestamp: mem.cachedAt,
      };
    }

    // 2. Fresh IndexedDB/localStorage TTL cache across ALL windows
    const freshCache = await readCachedDataset<EarthquakeEvent[]>(cacheKey, { allowStale: false });
    if (freshCache && freshCache.data.length > 0) {
      memoryEventsCache.set(cacheKey, {
        events: freshCache.data,
        cachedAt: freshCache.cachedAt,
        expiresAt: Date.now() + Math.min(ttl, 3 * 60_000),
      });
      return {
        events: filterEventsInMemory(freshCache.data, params),
        fromCache: false,
        cacheTimestamp: freshCache.cachedAt,
      };
    }

    const existingFlight = inFlightEventsPromises.get(requestKey);
    if (existingFlight) return existingFlight;
  }

  const run = async (): Promise<{
    events: EarthquakeEvent[];
    fromCache: boolean;
    cacheTimestamp?: string;
    error?: string;
  }> => {
    if (!isCustomRange && (windowKey === '1h' || windowKey === '24h' || windowKey === '7d' || windowKey === '30d')) {
      const qs = new URLSearchParams({
        window: windowKey,
        minMag: String(params.minMag ?? 0),
        maxDepth: String(params.maxDepth ?? 700),
        province: params.province || 'all',
      });

      const backendRes = await tryBackendJson<{ events: EarthquakeEvent[]; error?: string }>(
        `/api/events?${qs.toString()}`
      );
      if (backendRes && Array.isArray(backendRes.events)) {
        const deduped = deduplicateEvents(backendRes.events);
        const nowIso = new Date().toISOString();
        if (!params.minMag && (!params.maxDepth || params.maxDepth >= 700) && (!params.province || params.province === 'all')) {
          memoryEventsCache.set(cacheKey, {
            events: deduped,
            cachedAt: nowIso,
            expiresAt: Date.now() + ttl,
          });
          void writeCachedDataset(cacheKey, deduped, ttl);
        }
        return { events: deduped, fromCache: false, error: backendRes.error };
      }
    }

    const liveRes = await usgsProvider.queryEvents(params);
    if (!liveRes.error) {
      const nowIso = new Date().toISOString();
      if (!params.minMag && (!params.maxDepth || params.maxDepth >= 700) && (!params.province || params.province === 'all')) {
        memoryEventsCache.set(cacheKey, {
          events: liveRes.events,
          cachedAt: nowIso,
          expiresAt: Date.now() + ttl,
        });
        void writeCachedDataset(cacheKey, liveRes.events, ttl);
      }
      return { events: liveRes.events, fromCache: false };
    }

    const staleCache = await readCachedDataset<EarthquakeEvent[]>(cacheKey, { allowStale: true });
    if (staleCache) {
      return {
        events: filterEventsInMemory(staleCache.data, params),
        fromCache: true,
        cacheTimestamp: staleCache.cachedAt,
        error: liveRes.error,
      };
    }

    return {
      events: [],
      fromCache: false,
      error: liveRes.error,
    };
  };

  const promise = run().finally(() => {
    if (inFlightEventsPromises.get(requestKey) === promise) {
      inFlightEventsPromises.delete(requestKey);
    }
  });
  if (!params.forceRefresh) {
    inFlightEventsPromises.set(requestKey, promise);
  }
  return promise;
}

export async function fetchStationInstrumentation(
  network: string,
  station: string
): Promise<{ channels: StationChannelMetadata[]; fromCache: boolean; error?: string }> {
  const key = `${CACHE_KEYS.STATION_INST_PREFIX}${network.toUpperCase()}.${station.toUpperCase()}`;

  const mem = memoryInstCache.get(key);
  if (mem && Date.now() < mem.expiresAt) {
    return { channels: mem.channels, fromCache: true };
  }

  const inFlight = inFlightInstPromises.get(key);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const cached = await readCachedDataset<StationChannelMetadata[]>(key, { allowStale: false });
    if (cached) {
      memoryInstCache.set(key, {
        channels: cached.data,
        expiresAt: Date.now() + TTL_MS.INSTRUMENTATION,
      });
      return { channels: cached.data, fromCache: true };
    }

    const live = await earthscopeProvider.fetchStationInstrumentation(network, station);
    if (!live.error && live.channels.length > 0) {
      memoryInstCache.set(key, {
        channels: live.channels,
        expiresAt: Date.now() + TTL_MS.INSTRUMENTATION,
      });
      void writeCachedDataset(key, live.channels, TTL_MS.INSTRUMENTATION);
    }
    return { channels: live.channels, fromCache: false, error: live.error };
  })().finally(() => {
    inFlightInstPromises.delete(key);
  });

  inFlightInstPromises.set(key, promise);
  return promise;
}

export async function fetchWaveformData(params: {
  network: string;
  station: string;
  channel: string;
  location: string;
  durationSec: number;
  endOffsetMinutes: number;
}): Promise<{ waveform: WaveformAnalysisResult | null; error?: string }> {
  const qs = new URLSearchParams({
    network: params.network,
    station: params.station,
    channel: params.channel,
    location: params.location,
    durationSec: String(params.durationSec),
    endOffsetMinutes: String(params.endOffsetMinutes),
  });

  const backendRes = await tryBackendJson<{ waveform: WaveformAnalysisResult | null; error?: string }>(
    `/api/waveform?${qs.toString()}`
  );
  if (backendRes && (backendRes.waveform || backendRes.error)) {
    return backendRes;
  }

  return earthscopeProvider.fetchWaveform(params);
}
