import net from 'node:net';
import type {
  DashboardSummary,
  DataSourceStatus,
  EarthquakeEvent,
  SeismicStation,
  WaveformAnalysisResult,
} from '../src/types/seismic.ts';
import { parseMiniSeedBuffer } from './mseedParser.ts';
import { analyzeSeismicTrace } from './signalAnalysis.ts';

const IRAN_BBOX = {
  minLat: 24.0,
  maxLat: 40.2,
  minLon: 43.5,
  maxLon: 64.0,
};

const PROVINCE_CENTERS: Array<{ nameFa: string; lat: number; lon: number }> = [
  { nameFa: 'تهران', lat: 35.69, lon: 51.39 },
  { nameFa: 'البرز', lat: 35.84, lon: 50.99 },
  { nameFa: 'قزوین', lat: 36.27, lon: 50.0 },
  { nameFa: 'آذربایجان شرقی', lat: 38.07, lon: 46.29 },
  { nameFa: 'آذربایجان غربی', lat: 37.55, lon: 45.07 },
  { nameFa: 'اردبیل', lat: 38.25, lon: 48.29 },
  { nameFa: 'گیلان', lat: 37.28, lon: 49.58 },
  { nameFa: 'مازندران', lat: 36.56, lon: 53.06 },
  { nameFa: 'گلستان', lat: 36.84, lon: 54.44 },
  { nameFa: 'خراسان رضوی', lat: 36.26, lon: 59.61 },
  { nameFa: 'خراسان شمالی', lat: 37.47, lon: 57.33 },
  { nameFa: 'خراسان جنوبی', lat: 32.86, lon: 59.22 },
  { nameFa: 'سمنان', lat: 35.57, lon: 53.39 },
  { nameFa: 'قم', lat: 34.64, lon: 50.87 },
  { nameFa: 'مرکزی', lat: 34.09, lon: 49.69 },
  { nameFa: 'همدان', lat: 34.79, lon: 48.51 },
  { nameFa: 'زنجان', lat: 36.67, lon: 48.48 },
  { nameFa: 'کردستان', lat: 35.31, lon: 47.0 },
  { nameFa: 'کرمانشاه', lat: 34.31, lon: 47.06 },
  { nameFa: 'ایلام', lat: 33.63, lon: 46.42 },
  { nameFa: 'لرستان', lat: 33.48, lon: 48.35 },
  { nameFa: 'خوزستان', lat: 31.32, lon: 48.67 },
  { nameFa: 'چهارمحال و بختیاری', lat: 32.32, lon: 50.86 },
  { nameFa: 'اصفهان', lat: 32.65, lon: 51.67 },
  { nameFa: 'یزد', lat: 31.89, lon: 54.36 },
  { nameFa: 'فارس', lat: 29.59, lon: 52.58 },
  { nameFa: 'بوشهر', lat: 28.92, lon: 50.82 },
  { nameFa: 'کهگیلویه و بویراحمد', lat: 30.67, lon: 51.6 },
  { nameFa: 'هرمزگان', lat: 27.18, lon: 56.26 },
  { nameFa: 'کرمان', lat: 30.28, lon: 57.08 },
  { nameFa: 'سیستان و بلوچستان', lat: 29.49, lon: 60.86 },
];

function inferProvinceFa(place: string, lat: number, lon: number): string | null {
  const lower = (place || '').toLowerCase();
  if (!lower.includes('iran') && (lat < 25 || lat > 39.8 || lon < 44 || lon > 63.3)) {
    return 'منطقه مرزی / پیرامونی';
  }
  let best: { nameFa: string; dist: number } | null = null;
  for (const p of PROVINCE_CENTERS) {
    const d = Math.hypot(lat - p.lat, lon - p.lon);
    if (!best || d < best.dist) {
      best = { nameFa: p.nameFa, dist: d };
    }
  }
  return best && best.dist <= 3.5 ? best.nameFa : 'سایر مناطق ایران';
}

async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  retries = 2,
  timeoutMs = 10000
): Promise<{ response: Response; latencyMs: number }> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'User-Agent': 'SEISMO-IRAN/1.0 (IKIU Geological Sciences Student Association)',
          ...(options.headers || {}),
        },
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - t0;
      if (response.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      return { response, latencyMs };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

function testTcpEndpoint(host: string, port: number, timeoutMs = 4000): Promise<{ ok: boolean; latencyMs: number; banner?: string; error?: string }> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const finish = (res: { ok: boolean; latencyMs: number; banner?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(res);
    };

    socket.setTimeout(timeoutMs);
    socket.connect(port, host, () => {
      // Send SeedLink HELLO command to verify protocol responsiveness
      socket.write('HELLO\r\n');
    });

    socket.on('data', (chunk) => {
      finish({
        ok: true,
        latencyMs: Date.now() - t0,
        banner: chunk.toString('utf8').replace(/[\r\n]+/g, ' ').trim().slice(0, 120),
      });
    });

    socket.on('timeout', () => {
      finish({
        ok: false,
        latencyMs: Date.now() - t0,
        error: `TCP/SeedLink timeout after ${timeoutMs}ms`,
      });
    });

    socket.on('error', (err) => {
      finish({
        ok: false,
        latencyMs: Date.now() - t0,
        error: err.message,
      });
    });
  });
}

export class SeismicDataSourceManager {
  private sources: Map<string, DataSourceStatus> = new Map();
  private cachedStations: SeismicStation[] = [];
  private stationsCachedAt = 0;
  private cachedEvents24hIran: EarthquakeEvent[] = [];
  private cachedGlobal24hCount = 0;
  private eventsCachedAt = 0;
  private lastSuccessfulUpdate: string | null = null;
  private isInitialized = false;
  private refreshPromise: Promise<void> | null = null;

  constructor() {
    this.initCatalog();
  }

  private initCatalog() {
    const now = null;
    const initial: DataSourceStatus[] = [
      {
        id: 'IR_I',
        nameFa: 'شبکه لرزه‌نگاری کشوری ایران (مرکز لرزه‌نگاری کشوری)',
        nameEn: 'Iranian National Seismic Network (FDSN: I)',
        category: 'national_network',
        endpoint: 'https://www.fdsn.org/ws/networks/1/query?network=I',
        networkCode: 'I',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['FDSN-Registry', 'StationXML (Restricted)', 'miniSEED (Authorized)'],
        requiresAuth: true,
        authConfigured: false,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'کد شبکه FDSN «I» در دایرکتوری بین‌المللی ثبت شده است؛ دسترسی بلادرنگ شکل‌موج نیازمند اتصال مجاز نهادی است.',
      },
      {
        id: 'IR_I1',
        nameFa: 'شبکه شتاب‌نگاری ایران (مرکز تحقیقات راه، مسکن و شهرسازی)',
        nameEn: 'Iranian Strong Motion Network (FDSN: I1)',
        category: 'national_network',
        endpoint: 'https://www.fdsn.org/ws/networks/1/query?network=I1',
        networkCode: 'I1',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['FDSN-Registry', 'DOI 10.7914/SN/I1', 'Strong-Motion (Restricted)'],
        requiresAuth: true,
        authConfigured: false,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'کد شبکه FDSN «I1» با شناسه DOI 10.7914/SN/I1 ثبت شده است؛ دریافت مستقیم رکوردها نیازمند پیکربندی مجوز است.',
      },
      {
        id: 'EARTHSCOPE_STATION',
        nameFa: 'سرویس فراداده ایستگاه‌های EarthScope (FDSNWS)',
        nameEn: 'EarthScope Station Web Service',
        category: 'fdsn_station',
        endpoint: 'https://service.earthscope.org/fdsnws/station/1/query',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['FDSN StationXML', 'FDSN Text'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'کشف خودکار ایستگاه‌ها و کانال‌های لرزه‌نگاری ثبت‌شده در محدوده جغرافیایی ایران و کمربند آلپ-هیمالیا.',
      },
      {
        id: 'EARTHSCOPE_WAVEFORM',
        nameFa: 'سرویس دریافت شکل‌موج EarthScope (Dataselect)',
        nameEn: 'EarthScope Waveform Service (Dataselect)',
        category: 'waveform',
        endpoint: 'https://service.earthscope.org/fdsnws/dataselect/1/query',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['miniSEED (Steim-1/Steim-2/Int32)'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'دریافت داده‌های واقعی miniSEED برای ایستگاه‌های باز و مجاز FDSN در پیرامون ایران.',
      },
      {
        id: 'USGS_FEED',
        nameFa: 'خوراک ۲۴ ساعته زمین‌لرزه‌های USGS (GeoJSON)',
        nameEn: 'USGS All-Day Earthquake GeoJSON Feed',
        category: 'event_feed',
        endpoint: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['GeoJSON'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'پایش پیوسته رخدادهای ۲۴ ساعت گذشته با دقت مکانی، عمق و شاخص‌های عدم قطعیت.',
      },
      {
        id: 'USGS_EVENT',
        nameFa: 'سرویس رویدادهای تاریخی و دوره‌ای USGS (FDSNWS)',
        nameEn: 'USGS FDSN Event Query Service',
        category: 'event_feed',
        endpoint: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['GeoJSON', 'QuakeML', 'CSV'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'جستجوی فیلترشده رخدادهای ایران در بازه‌های ۱ ساعته، ۲۴ ساعته، ۷ روزه و ۳۰ روزه.',
      },
      {
        id: 'FDSN_DIRECTORY',
        nameFa: 'دایرکتوری رسمی شبکه‌های لرزه‌نگاری FDSN',
        nameEn: 'FDSN Web Services & Network Registry',
        category: 'registry',
        endpoint: 'https://www.fdsn.org/webservices/',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['JSON Registry', 'HTML Directory'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'مرجع بین‌المللی شناسایی کدهای شبکه، DOI و درگاه‌های مجاز FDSN.',
      },
      {
        id: 'EARTHSCOPE_SEEDLINK',
        nameFa: 'درگاه جریان بلادرنگ SeedLink (EarthScope)',
        nameEn: 'EarthScope Real-Time SeedLink Endpoint',
        category: 'streaming',
        endpoint: 'rtserve.iris.washington.edu:18000',
        status: 'testing',
        statusLabelFa: 'در حال بررسی',
        supportedFormats: ['SeedLink v3 / miniSEED packets'],
        requiresAuth: false,
        authConfigured: true,
        lastCheckedAt: now,
        lastSuccessAt: now,
        errorMessage: null,
        notesFa: 'بررسی دسترسی پروتکل SeedLink برای جریان پیوسته؛ ایستگاه‌های داخلی ایران بدون مجوز در این درگاه پخش نمی‌شوند.',
      },
    ];
    for (const s of initial) {
      this.sources.set(s.id, s);
    }
  }

  public async ensureInitialized(): Promise<void> {
    const stale = Date.now() - this.eventsCachedAt > 90_000;
    if (!this.isInitialized || stale) {
      await this.refreshAll();
    }
  }

  public async refreshAll(): Promise<void> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }
    this.refreshPromise = this._performRefreshAll().finally(() => {
      this.refreshPromise = null;
      this.isInitialized = true;
    });
    return this.refreshPromise;
  }

  private async _performRefreshAll(): Promise<void> {
    await Promise.allSettled([
      this.checkFdsnDirectoryAndIranNetworks(),
      this.fetchEarthScopeStations(),
      this.checkEarthScopeWaveformService(),
      this.fetchUsgs24hFeed(),
      this.checkUsgsEventService(),
      this.checkSeedLinkEndpoint(),
    ]);
  }

  private updateSource(id: string, patch: Partial<DataSourceStatus>) {
    const prev = this.sources.get(id);
    if (!prev) return;
    this.sources.set(id, { ...prev, ...patch });
  }

  private async checkFdsnDirectoryAndIranNetworks(): Promise<void> {
    const checkedAt = new Date().toISOString();
    try {
      const { response: dirRes, latencyMs: dirLat } = await fetchWithRetry('https://www.fdsn.org/webservices/', {}, 1, 8000);
      const { response: netRes, latencyMs: netLat } = await fetchWithRetry('https://www.fdsn.org/ws/networks/1/query', {}, 1, 10000);

      if (dirRes.ok && netRes.ok) {
        const netJson = (await netRes.json()) as {
          networks?: Array<{ fdsn_code: string; name: string; doi?: string; start_date?: string; end_date?: string | null }>;
        };
        const list = netJson.networks || [];
        const netI = list.find((n) => n.fdsn_code === 'I');
        const netI1 = list.find((n) => n.fdsn_code === 'I1');

        this.updateSource('FDSN_DIRECTORY', {
          status: 'connected',
          statusLabelFa: 'متصل',
          httpStatus: dirRes.status,
          latencyMs: Math.round((dirLat + netLat) / 2),
          lastCheckedAt: checkedAt,
          lastSuccessAt: checkedAt,
          errorMessage: null,
          recordCount: list.length,
        });

        // Probe EarthScope for networks I and I1 to verify whether public metadata/waveforms exist
        const esCheck = await fetchWithRetry(
          'https://service.earthscope.org/fdsnws/station/1/query?network=I,I1&level=station&format=text',
          {},
          1,
          8000
        );

        this.updateSource('IR_I', {
          status: 'restricted',
          statusLabelFa: 'ثبت‌شده در FDSN · دسترسی مستقیم محدود',
          httpStatus: esCheck.response.status,
          latencyMs: esCheck.latencyMs,
          lastCheckedAt: checkedAt,
          lastSuccessAt: netI ? checkedAt : null,
          errorMessage:
            esCheck.response.status === 204
              ? 'EarthScope فراداده عمومی برای شبکه I منتشر نمی‌کند (HTTP 204)؛ اتصال مستقیم نیازمند درگاه مجاز IRSC است.'
              : null,
          notesFa: netI
            ? `ثبت رسمی در FDSN: «${netI.name}» (از ${netI.start_date || 'نامشخص'}). دسترسی آزاد شکل‌موج بلادرنگ ارائه نمی‌شود.`
            : 'ثبت‌شده در FDSN؛ بدون دسترسی آزاد عمومی.',
        });

        this.updateSource('IR_I1', {
          status: 'restricted',
          statusLabelFa: 'ثبت‌شده در FDSN · دسترسی مستقیم محدود',
          httpStatus: esCheck.response.status,
          latencyMs: esCheck.latencyMs,
          lastCheckedAt: checkedAt,
          lastSuccessAt: netI1 ? checkedAt : null,
          errorMessage:
            esCheck.response.status === 204
              ? 'EarthScope فراداده عمومی برای شبکه I1 منتشر نمی‌کند (HTTP 204)؛ دسترسی مستقیم نیازمند مجوز BHRC است.'
              : null,
          notesFa: netI1
            ? `ثبت رسمی در FDSN: «${netI1.name}» (${netI1.doi ? `DOI: ${netI1.doi}` : ''}).`
            : 'ثبت‌شده در FDSN؛ بدون دسترسی آزاد عمومی.',
        });
        this.lastSuccessfulUpdate = checkedAt;
      } else {
        throw new Error(`HTTP ${dirRes.status}/${netRes.status}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FDSN Directory unavailable';
      this.updateSource('FDSN_DIRECTORY', {
        status: 'disconnected',
        statusLabelFa: 'عدم دسترسی',
        lastCheckedAt: checkedAt,
        errorMessage: msg,
      });
      this.updateSource('IR_I', {
        status: 'restricted',
        statusLabelFa: 'عدم دسترسی عمومی',
        lastCheckedAt: checkedAt,
        errorMessage: msg,
      });
      this.updateSource('IR_I1', {
        status: 'restricted',
        statusLabelFa: 'عدم دسترسی عمومی',
        lastCheckedAt: checkedAt,
        errorMessage: msg,
      });
    }
  }

  private async fetchEarthScopeStations(): Promise<void> {
    const checkedAt = new Date().toISOString();
    if (this.cachedStations.length > 0 && Date.now() - this.stationsCachedAt < 10 * 60_000) {
      return;
    }

    const stationUrl = `https://service.earthscope.org/fdsnws/station/1/query?minlat=${IRAN_BBOX.minLat}&maxlat=${IRAN_BBOX.maxLat}&minlon=${IRAN_BBOX.minLon}&maxlon=${IRAN_BBOX.maxLon}&level=station&format=text`;
    const channelUrl = `https://service.earthscope.org/fdsnws/station/1/query?minlat=${IRAN_BBOX.minLat}&maxlat=${IRAN_BBOX.maxLat}&minlon=${IRAN_BBOX.minLon}&maxlon=${IRAN_BBOX.maxLon}&level=channel&format=text`;

    try {
      const { response, latencyMs } = await fetchWithRetry(stationUrl, {}, 2, 12000);
      if (!response.ok) {
        throw new Error(`EarthScope Station HTTP ${response.status}`);
      }
      const text = await response.text();
      const lines = text.split('\n').filter((l) => l && !l.startsWith('#'));

      // Fetch channels to attach real channel codes to each station
      const channelMap = new Map<string, Set<string>>();
      try {
        const chRes = await fetchWithRetry(channelUrl, {}, 1, 12000);
        if (chRes.response.ok) {
          const chText = await chRes.response.text();
          for (const line of chText.split('\n')) {
            if (!line || line.startsWith('#')) continue;
            const parts = line.split('|');
            if (parts.length >= 4) {
              const key = `${parts[0].trim()}.${parts[1].trim()}`;
              const cha = parts[3].trim();
              if (!channelMap.has(key)) channelMap.set(key, new Set());
              channelMap.get(key)!.add(cha);
            }
          }
        }
      } catch {
        // Channel enrichment is optional; keep station metadata
      }

      const dedup = new Map<string, SeismicStation>();
      const nowMs = Date.now();

      for (const line of lines) {
        const cols = line.split('|');
        if (cols.length < 7) continue;
        const network = cols[0].trim();
        const code = cols[1].trim();
        const lat = Number(cols[2]);
        const lon = Number(cols[3]);
        const elev = Number(cols[4]);
        const siteName = cols[5].trim() || `${network}.${code}`;
        const startTime = cols[6]?.trim() || null;
        const endTime = cols[7]?.trim() || null;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

        const key = `${network}.${code}`;
        const endMs = endTime ? Date.parse(endTime) : Number.POSITIVE_INFINITY;
        const isOperational = !endTime || (Number.isFinite(endMs) && endMs > nowMs);

        const existing = dedup.get(key);
        // Prefer active deployment epoch if multiple epochs exist
        if (existing && existing.isOperational && !isOperational) {
          continue;
        }

        const channels = Array.from(channelMap.get(key) || []);
        const hasBroadband = channels.some((c) => c.startsWith('BH') || c.startsWith('HH'));

        dedup.set(key, {
          id: key,
          network,
          code,
          name: siteName === '-' ? `Station ${key}` : siteName,
          latitude: Number(lat.toFixed(5)),
          longitude: Number(lon.toFixed(5)),
          elevationM: Number.isFinite(elev) ? Math.round(elev) : 0,
          startTime,
          endTime,
          isOperational,
          operationalStatusFa: isOperational ? 'بازه عملیاتی باز (تأییدشده در فراداده)' : 'بازه تاریخی / غیرفعال',
          channels,
          dataAvailability: isOperational && hasBroadband ? 'waveform_permitted' : 'metadata_only',
          availabilityLabelFa:
            isOperational && hasBroadband ? 'دریافت miniSEED از Dataselect مجاز' : 'فراداده ایستگاه موجود',
          sourceId: 'EARTHSCOPE_STATION',
          lastConnectedAt: checkedAt,
          connectionStatus: 'connected',
        });
      }

      this.cachedStations = Array.from(dedup.values()).sort((a, b) => {
        if (a.isOperational !== b.isOperational) return a.isOperational ? -1 : 1;
        return a.id.localeCompare(b.id);
      });
      this.stationsCachedAt = Date.now();
      this.lastSuccessfulUpdate = checkedAt;

      this.updateSource('EARTHSCOPE_STATION', {
        status: 'connected',
        statusLabelFa: 'متصل',
        httpStatus: response.status,
        latencyMs,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
        recordCount: this.cachedStations.length,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'EarthScope Station query failed';
      this.updateSource('EARTHSCOPE_STATION', {
        status: 'disconnected',
        statusLabelFa: 'خطای اتصال',
        lastCheckedAt: checkedAt,
        errorMessage: msg,
      });
    }
  }

  private async checkEarthScopeWaveformService(): Promise<void> {
    const checkedAt = new Date().toISOString();
    try {
      const { response, latencyMs } = await fetchWithRetry(
        'https://service.earthscope.org/fdsnws/dataselect/1/version',
        {},
        1,
        8000
      );
      if (response.ok) {
        this.updateSource('EARTHSCOPE_WAVEFORM', {
          status: 'connected',
          statusLabelFa: 'متصل',
          httpStatus: response.status,
          latencyMs,
          lastCheckedAt: checkedAt,
          lastSuccessAt: checkedAt,
          errorMessage: null,
        });
        this.lastSuccessfulUpdate = checkedAt;
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (err) {
      this.updateSource('EARTHSCOPE_WAVEFORM', {
        status: 'disconnected',
        statusLabelFa: 'قطع',
        lastCheckedAt: checkedAt,
        errorMessage: err instanceof Error ? err.message : 'Dataselect unavailable',
      });
    }
  }

  private mapUsgsFeature(f: any, sourceId: string, sourceName: string): EarthquakeEvent | null {
    const coords = f?.geometry?.coordinates;
    const props = f?.properties;
    if (!Array.isArray(coords) || coords.length < 3 || !props) return null;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    const depth = Number(coords[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    return {
      id: String(f.id || `${props.net || 'us'}${props.code || props.time}`),
      magnitude: Number((props.mag ?? 0).toFixed(2)),
      magnitudeType: String(props.magType || 'ml'),
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lon.toFixed(4)),
      depthKm: Number.isFinite(depth) ? Number(depth.toFixed(1)) : 10,
      originTime: new Date(Number(props.time)).toISOString(),
      updatedTime: props.updated ? new Date(Number(props.updated)).toISOString() : null,
      place: String(props.place || 'Unknown region'),
      provinceFa: inferProvinceFa(String(props.place || ''), lat, lon),
      network: String(props.net || 'us').toUpperCase(),
      sourceId,
      sourceName,
      status: String(props.status || 'automatic'),
      url: props.url || null,
      felt: typeof props.felt === 'number' ? props.felt : null,
      cdi: typeof props.cdi === 'number' ? props.cdi : null,
      mmi: typeof props.mmi === 'number' ? props.mmi : null,
      tsunami: Number(props.tsunami || 0),
      uncertainty: {
        horizontalErrorKm: typeof props.horizontalError === 'number' ? Number(props.horizontalError.toFixed(2)) : null,
        depthErrorKm: typeof props.depthError === 'number' ? Number(props.depthError.toFixed(2)) : null,
        magError: typeof props.magError === 'number' ? Number(props.magError.toFixed(3)) : null,
        rmsSec: typeof props.rms === 'number' ? Number(props.rms.toFixed(3)) : null,
        azimuthalGapDeg: typeof props.gap === 'number' ? Number(props.gap.toFixed(1)) : null,
        stationCount: typeof props.nst === 'number' ? props.nst : null,
      },
    };
  }

  private async fetchUsgs24hFeed(): Promise<void> {
    const checkedAt = new Date().toISOString();
    try {
      const { response, latencyMs } = await fetchWithRetry(
        'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
        {},
        2,
        10000
      );
      if (!response.ok) throw new Error(`USGS Feed HTTP ${response.status}`);
      const json = (await response.json()) as { features?: any[] };
      const features = json.features || [];
      this.cachedGlobal24hCount = features.length;

      const iranEvents: EarthquakeEvent[] = [];
      for (const f of features) {
        const ev = this.mapUsgsFeature(f, 'USGS_FEED', 'USGS GeoJSON 24h Feed');
        if (!ev) continue;
        if (
          ev.latitude >= IRAN_BBOX.minLat &&
          ev.latitude <= IRAN_BBOX.maxLat &&
          ev.longitude >= IRAN_BBOX.minLon &&
          ev.longitude <= IRAN_BBOX.maxLon
        ) {
          iranEvents.push(ev);
        }
      }

      iranEvents.sort((a, b) => Date.parse(b.originTime) - Date.parse(a.originTime));
      this.cachedEvents24hIran = iranEvents;
      this.eventsCachedAt = Date.now();
      this.lastSuccessfulUpdate = checkedAt;

      this.updateSource('USGS_FEED', {
        status: 'connected',
        statusLabelFa: 'متصل',
        httpStatus: response.status,
        latencyMs,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
        recordCount: iranEvents.length,
      });
    } catch (err) {
      this.updateSource('USGS_FEED', {
        status: 'disconnected',
        statusLabelFa: 'خطای دریافت',
        lastCheckedAt: checkedAt,
        errorMessage: err instanceof Error ? err.message : 'USGS feed failed',
      });
    }
  }

  private async checkUsgsEventService(): Promise<void> {
    const checkedAt = new Date().toISOString();
    try {
      const { response, latencyMs } = await fetchWithRetry(
        'https://earthquake.usgs.gov/fdsnws/event/1/version',
        {},
        1,
        8000
      );
      if (response.ok) {
        this.updateSource('USGS_EVENT', {
          status: 'connected',
          statusLabelFa: 'متصل',
          httpStatus: response.status,
          latencyMs,
          lastCheckedAt: checkedAt,
          lastSuccessAt: checkedAt,
          errorMessage: null,
        });
        this.lastSuccessfulUpdate = checkedAt;
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (err) {
      this.updateSource('USGS_EVENT', {
        status: 'disconnected',
        statusLabelFa: 'قطع',
        lastCheckedAt: checkedAt,
        errorMessage: err instanceof Error ? err.message : 'USGS Event API unavailable',
      });
    }
  }

  private async checkSeedLinkEndpoint(): Promise<void> {
    const checkedAt = new Date().toISOString();
    const host = 'rtserve.iris.washington.edu';
    const port = 18000;
    const probe = await testTcpEndpoint(host, port, 3500);

    if (probe.ok) {
      this.updateSource('EARTHSCOPE_SEEDLINK', {
        status: 'connected',
        statusLabelFa: 'پاسخگو (SeedLink)',
        latencyMs: probe.latencyMs,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
        notesFa: `پاسخ واقعی پروتکل SeedLink دریافت شد (${probe.banner || 'HELLO OK'}). پخش ایستگاه‌های داخلی ایران نیازمند مجوز شبکه است.`,
      });
      this.lastSuccessfulUpdate = checkedAt;
    } else {
      this.updateSource('EARTHSCOPE_SEEDLINK', {
        status: 'restricted',
        statusLabelFa: 'مسدود یا بدون دسترسی مستقیم TCP',
        latencyMs: probe.latencyMs,
        lastCheckedAt: checkedAt,
        errorMessage: probe.error || 'TCP port 18000 unreachable from current sandbox network',
        notesFa: 'پورت ۱۸۰۰۰ SeedLink در محیط فعلی یا شبکه بالادستی در دسترس نیست؛ موتور هشدار سریع در وضعیت آزمایشی/غیرمتصل باقی می‌ماند.',
      });
    }
  }

  public async queryEvents(params: {
    window: '1h' | '24h' | '7d' | '30d';
    minMag?: number;
    maxDepth?: number;
    province?: string;
  }): Promise<{ events: EarthquakeEvent[]; queryUrl: string; retrievedAt: string; error?: string }> {
    await this.ensureInitialized();
    const now = Date.now();
    const hoursMap: Record<string, number> = {
      '1h': 1,
      '24h': 24,
      '7d': 24 * 7,
      '30d': 24 * 30,
    };
    const hours = hoursMap[params.window] || 24;
    const startIso = new Date(now - hours * 3600_000).toISOString();

    const qs = new URLSearchParams({
      format: 'geojson',
      starttime: startIso,
      minlatitude: String(IRAN_BBOX.minLat),
      maxlatitude: String(IRAN_BBOX.maxLat),
      minlongitude: String(IRAN_BBOX.minLon),
      maxlongitude: String(IRAN_BBOX.maxLon),
      orderby: 'time',
      limit: '300',
    });
    if (typeof params.minMag === 'number' && params.minMag > 0) {
      qs.set('minmagnitude', String(params.minMag));
    }
    if (typeof params.maxDepth === 'number' && params.maxDepth > 0 && params.maxDepth < 700) {
      qs.set('maxdepth', String(params.maxDepth));
    }

    const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?${qs.toString()}`;

    try {
      const { response, latencyMs } = await fetchWithRetry(url, {}, 1, 12000);
      if (!response.ok) {
        throw new Error(`USGS Event API HTTP ${response.status}`);
      }
      const json = (await response.json()) as { features?: any[] };
      let events = (json.features || [])
        .map((f) => this.mapUsgsFeature(f, 'USGS_EVENT', 'USGS FDSN Event Service'))
        .filter((e): e is EarthquakeEvent => e !== null);

      if (params.province && params.province !== 'all') {
        events = events.filter((e) => e.provinceFa === params.province);
      }

      const checkedAt = new Date().toISOString();
      this.updateSource('USGS_EVENT', {
        status: 'connected',
        statusLabelFa: 'متصل',
        httpStatus: response.status,
        latencyMs,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
        recordCount: events.length,
      });

      return { events, queryUrl: url, retrievedAt: checkedAt };
    } catch (err) {
      // Fall back to cached 24h events only if window is 1h or 24h
      const fallback =
        params.window === '1h' || params.window === '24h' ? this.cachedEvents24hIran : [];
      return {
        events: fallback,
        queryUrl: url,
        retrievedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Query failed',
      };
    }
  }

  public async fetchRealWaveform(params: {
    network: string;
    station: string;
    channel?: string;
    location?: string;
    durationSec?: number;
    endOffsetMinutes?: number;
  }): Promise<{ waveform: WaveformAnalysisResult | null; error?: string; httpStatus?: number }> {
    const netCode = (params.network || 'II').toUpperCase();
    const staCode = (params.station || 'UOSS').toUpperCase();
    const chaCode = (params.channel || 'BHZ').toUpperCase();
    const locCode = params.location || '00';
    const durationSec = Math.min(300, Math.max(30, params.durationSec || 120));
    const offsetMin = Math.max(5, params.endOffsetMinutes || 60);

    const endDate = new Date(Date.now() - offsetMin * 60_000);
    const startDate = new Date(endDate.getTime() - durationSec * 1000);

    const qs = new URLSearchParams({
      net: netCode,
      sta: staCode,
      cha: chaCode,
      loc: locCode,
      starttime: startDate.toISOString().slice(0, 19),
      endtime: endDate.toISOString().slice(0, 19),
    });

    const url = `https://service.earthscope.org/fdsnws/dataselect/1/query?${qs.toString()}`;

    try {
      const { response, latencyMs } = await fetchWithRetry(url, {}, 1, 14000);
      const checkedAt = new Date().toISOString();

      if (response.status === 204) {
        return {
          waveform: null,
          httpStatus: 204,
          error: `داده‌ای برای ایستگاه ${netCode}.${staCode}.${locCode}.${chaCode} در این بازه زمانی در EarthScope موجود نیست (HTTP 204 No Content).`,
        };
      }
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        return {
          waveform: null,
          httpStatus: response.status,
          error: `سرویس Dataselect پاسخ HTTP ${response.status} بازگرداند: ${errText.slice(0, 180)}`,
        };
      }

      const arrayBuf = await response.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      const parsed = parseMiniSeedBuffer(buf);

      if (!parsed || parsed.samples.length === 0) {
        return {
          waveform: null,
          httpStatus: response.status,
          error: 'فایل miniSEED دریافت شد اما رمزگشایی نمونه‌ها ممکن نشد یا خالی بود.',
        };
      }

      // Limit plotted points to <= 2400 samples for smooth interactive Plotly rendering
      const maxPoints = 2400;
      const step = parsed.samples.length > maxPoints ? Math.ceil(parsed.samples.length / maxPoints) : 1;
      const slicedSamples = step === 1 ? parsed.samples : parsed.samples.filter((_, idx) => idx % step === 0);
      const effectiveRate = parsed.sampleRateHz / step;

      const metrics = analyzeSeismicTrace(slicedSamples, effectiveRate);
      const startMs = Date.parse(parsed.startTimeIso);
      const timestamps = metrics.detrendedSamples.map((_, i) =>
        new Date(startMs + (i / effectiveRate) * 1000).toISOString()
      );
      const endTimeIso = timestamps[timestamps.length - 1] || parsed.startTimeIso;

      this.updateSource('EARTHSCOPE_WAVEFORM', {
        status: 'connected',
        statusLabelFa: 'متصل',
        httpStatus: response.status,
        latencyMs,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
      });

      return {
        waveform: {
          network: parsed.network,
          station: parsed.station,
          location: parsed.location,
          channel: parsed.channel,
          startTime: parsed.startTimeIso,
          endTime: endTimeIso,
          sampleRateHz: Number(effectiveRate.toFixed(2)),
          sampleCount: metrics.detrendedSamples.length,
          encoding: parsed.encodingName,
          sourceUrl: url,
          isRealObservation: true,
          timestamps,
          samples: metrics.detrendedSamples,
          staLta: metrics.staLta,
          pWavePickIndex: metrics.pWavePickIndex,
          pWavePickTime:
            metrics.pWavePickIndex !== null ? timestamps[metrics.pWavePickIndex] || null : null,
          maxStaLta: metrics.maxStaLta,
          peakAmplitude: metrics.peakAmplitude,
          rmsAmplitude: metrics.rmsAmplitude,
          dominantFrequencyHz: metrics.dominantFrequencyHz,
          spectrumFrequencies: metrics.spectrumFrequencies,
          spectrumMagnitudes: metrics.spectrumMagnitudes,
          notesFa: `داده واقعی miniSEED (${parsed.encodingName}) از سرویس EarthScope FDSN Dataselect با نرخ نمونه‌برداری ${parsed.sampleRateHz} Hz بازیابی و تحلیل شد.`,
        },
      };
    } catch (err) {
      return {
        waveform: null,
        error: err instanceof Error ? err.message : 'Waveform fetch error',
      };
    }
  }

  public async getSummary(): Promise<DashboardSummary> {
    await this.ensureInitialized();
    const sources = Array.from(this.sources.values());
    const accessibleCount = sources.filter((s) => s.status === 'connected').length;
    const largest =
      this.cachedEvents24hIran.length > 0
        ? [...this.cachedEvents24hIran].sort((a, b) => b.magnitude - a.magnitude)[0]
        : null;

    const stationsReady = this.sources.get('EARTHSCOPE_STATION')?.status === 'connected';
    const eventsReady = this.sources.get('USGS_FEED')?.status === 'connected';
    const operationalCount = stationsReady
      ? this.cachedStations.filter((s) => s.isOperational === true).length
      : null;

    return {
      earthquakesLast24hIran: eventsReady ? this.cachedEvents24hIran.length : null,
      earthquakesLast24hGlobalCount: eventsReady ? this.cachedGlobal24hCount : null,
      largestEarthquake: largest,
      discoveredStationsCount: stationsReady ? this.cachedStations.length : null,
      operationalStationsCount: operationalCount,
      accessibleSourcesCount: accessibleCount,
      totalSourcesCount: sources.length,
      lastSuccessfulUpdate: this.lastSuccessfulUpdate,
      sources,
    };
  }

  public async getStations(): Promise<SeismicStation[]> {
    await this.ensureInitialized();
    return this.cachedStations;
  }

  public getSources(): DataSourceStatus[] {
    return Array.from(this.sources.values());
  }
}
