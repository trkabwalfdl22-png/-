import type { DataSourceStatus, EarthquakeEvent } from '../../types/seismic';
import { fetchJsonSafe, fetchWithTimeout } from './httpUtils';
import {
  IRAN_DEFAULT_BBOX,
  type EarthquakeProviderAdapter,
  type EventQueryParams,
  type ProviderEventResult,
} from './types';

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

export function inferProvinceFa(place: string, lat: number, lon: number): string | null {
  const lower = (place || '').toLowerCase();
  if (!lower.includes('iran') && (lat < 25 || lat > 39.8 || lon < 44 || lon > 63.3)) {
    return 'منطقه مرزی / پیرامونی';
  }
  let best: { nameFa: string; dist: number } | null = null;
  for (const p of PROVINCE_CENTERS) {
    const d = Math.hypot(lat - p.lat, lon - p.lon);
    if (!best || d < best.dist) best = { nameFa: p.nameFa, dist: d };
  }
  return best && best.dist <= 3.5 ? best.nameFa : 'سایر مناطق ایران';
}

function mapUsgsFeature(f: any, sourceId: string, sourceName: string): EarthquakeEvent | null {
  const coords = f?.geometry?.coordinates;
  const props = f?.properties;
  if (!Array.isArray(coords) || coords.length < 3 || !props) return null;
  const lon = Number(coords[0]);
  const lat = Number(coords[1]);
  const depth = Number(coords[2]);
  const mag = Number(props.mag);
  const timeMs = Number(props.time);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180 ||
    !Number.isFinite(timeMs)
  ) {
    return null;
  }

  return {
    id: String(f.id || `${props.net || 'us'}${props.code || timeMs}`),
    magnitude: Number.isFinite(mag) ? Number(mag.toFixed(2)) : 0,
    magnitudeType: String(props.magType || 'ml'),
    latitude: Number(lat.toFixed(4)),
    longitude: Number(lon.toFixed(4)),
    depthKm: Number.isFinite(depth) && depth >= 0 ? Number(depth.toFixed(1)) : 10,
    originTime: new Date(timeMs).toISOString(),
    updatedTime: props.updated ? new Date(Number(props.updated)).toISOString() : null,
    place: String(props.place || 'Unknown region'),
    provinceFa: inferProvinceFa(String(props.place || ''), lat, lon),
    network: String(props.net || 'us').toUpperCase(),
    sourceId,
    sourceName,
    status: String(props.status || 'automatic'),
    url: typeof props.url === 'string' ? props.url : null,
    felt: typeof props.felt === 'number' ? props.felt : null,
    cdi: typeof props.cdi === 'number' ? props.cdi : null,
    mmi: typeof props.mmi === 'number' ? props.mmi : null,
    tsunami: Number(props.tsunami || 0),
    uncertainty: {
      horizontalErrorKm:
        typeof props.horizontalError === 'number' ? Number(props.horizontalError.toFixed(2)) : null,
      depthErrorKm:
        typeof props.depthError === 'number' ? Number(props.depthError.toFixed(2)) : null,
      magError: typeof props.magError === 'number' ? Number(props.magError.toFixed(3)) : null,
      rmsSec: typeof props.rms === 'number' ? Number(props.rms.toFixed(3)) : null,
      azimuthalGapDeg: typeof props.gap === 'number' ? Number(props.gap.toFixed(1)) : null,
      stationCount: typeof props.nst === 'number' ? props.nst : null,
    },
  };
}

export function deduplicateEvents(events: EarthquakeEvent[]): EarthquakeEvent[] {
  const byId = new Map<string, EarthquakeEvent>();
  for (const ev of events) {
    const existing = byId.get(ev.id);
    if (!existing) {
      byId.set(ev.id, ev);
    } else if (
      (ev.updatedTime && (!existing.updatedTime || ev.updatedTime > existing.updatedTime)) ||
      (ev.status === 'reviewed' && existing.status !== 'reviewed')
    ) {
      byId.set(ev.id, ev);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.originTime) - Date.parse(a.originTime)
  );
}

export class UsgsEarthquakeProvider implements EarthquakeProviderAdapter {
  readonly id = 'USGS';
  readonly nameFa = 'سازمان زمین‌شناسی آمریکا (USGS)';

  async fetchRecentFeed(): Promise<ProviderEventResult> {
    const endpoint = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson';
    const checkedAt = new Date().toISOString();
    const res = await fetchJsonSafe<{ features?: unknown[] }>(endpoint, 12_000);

    if (!res.ok || !res.data || !Array.isArray(res.data.features)) {
      return {
        events: [],
        error: res.error || 'خوراک ۲۴ ساعته USGS در دسترس نیست.',
        status: {
          id: 'USGS_FEED',
          nameFa: 'خوراک ۲۴ ساعته زمین‌لرزه‌های USGS (GeoJSON)',
          nameEn: 'USGS All-Day Earthquake GeoJSON Feed',
          category: 'event_feed',
          endpoint,
          status: 'disconnected',
          statusLabelFa: 'خطای اتصال',
          httpStatus: res.status || null,
          latencyMs: res.latencyMs || null,
          supportedFormats: ['GeoJSON'],
          requiresAuth: false,
          authConfigured: true,
          corsBrowserAccessible: true,
          lastCheckedAt: checkedAt,
          lastSuccessAt: null,
          errorMessage: res.error || 'USGS feed unavailable',
          notesFa: 'سرویس عمومی USGS موقتاً در دسترس نیست.',
        },
      };
    }

    const features = res.data.features;
    const mapped = features
      .map((f) => mapUsgsFeature(f, 'USGS_FEED', 'USGS GeoJSON 24h Feed'))
      .filter((e): e is EarthquakeEvent => {
        if (!e) return false;
        return (
          e.latitude >= IRAN_DEFAULT_BBOX.minLat &&
          e.latitude <= IRAN_DEFAULT_BBOX.maxLat &&
          e.longitude >= IRAN_DEFAULT_BBOX.minLon &&
          e.longitude <= IRAN_DEFAULT_BBOX.maxLon
        );
      });

    const events = deduplicateEvents(mapped);

    return {
      events,
      globalCount: features.length,
      status: {
        id: 'USGS_FEED',
        nameFa: 'خوراک ۲۴ ساعته زمین‌لرزه‌های USGS (GeoJSON)',
        nameEn: 'USGS All-Day Earthquake GeoJSON Feed',
        category: 'event_feed',
        endpoint,
        status: 'connected',
        statusLabelFa: 'متصل (مستقیم)',
        httpStatus: res.status,
        latencyMs: res.latencyMs,
        supportedFormats: ['GeoJSON'],
        requiresAuth: false,
        authConfigured: true,
        corsBrowserAccessible: true,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        errorMessage: null,
        notesFa: 'اتصال مستقیم مرورگر به خوراک عمومی USGS بدون نیاز به کلید API.',
        recordCount: events.length,
      },
    };
  }

  async probeHealth(): Promise<DataSourceStatus> {
    const endpoint = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
    const checkedAt = new Date().toISOString();
    try {
      const { response, latencyMs } = await fetchWithTimeout(
        'https://earthquake.usgs.gov/fdsnws/event/1/version',
        {},
        8000
      );
      return {
        id: 'USGS_EVENT',
        nameFa: 'سرویس رویدادهای دوره‌ای و تاریخی USGS (FDSNWS)',
        nameEn: 'USGS FDSN Event Query Service',
        category: 'event_feed',
        endpoint,
        status: response.ok ? 'connected' : 'degraded',
        statusLabelFa: response.ok ? 'متصل (مستقیم)' : 'خطا',
        httpStatus: response.status,
        latencyMs,
        supportedFormats: ['GeoJSON', 'QuakeML', 'CSV'],
        requiresAuth: false,
        authConfigured: true,
        corsBrowserAccessible: true,
        lastCheckedAt: checkedAt,
        lastSuccessAt: response.ok ? checkedAt : null,
        errorMessage: response.ok ? null : `HTTP ${response.status}`,
        notesFa: 'سرویس عمومی FDSNWS بدون کلید API برای بازه‌های دلخواه و تحلیل تاریخی.',
      };
    } catch (err) {
      return {
        id: 'USGS_EVENT',
        nameFa: 'سرویس رویدادهای دوره‌ای و تاریخی USGS (FDSNWS)',
        nameEn: 'USGS FDSN Event Query Service',
        category: 'event_feed',
        endpoint,
        status: 'disconnected',
        statusLabelFa: 'عدم دسترسی',
        supportedFormats: ['GeoJSON'],
        requiresAuth: false,
        authConfigured: true,
        corsBrowserAccessible: true,
        lastCheckedAt: checkedAt,
        lastSuccessAt: null,
        errorMessage: err instanceof Error ? err.message : 'Unavailable',
        notesFa: 'عدم دسترسی به USGS Event Service.',
      };
    }
  }

  async queryEvents(params: EventQueryParams): Promise<{
    events: EarthquakeEvent[];
    error?: string;
    latencyMs?: number;
    httpStatus?: number;
  }> {
    const hoursMap: Record<string, number> = {
      '1h': 1,
      '24h': 24,
      '7d': 168,
      '30d': 720,
      '90d': 2160,
      '365d': 8760,
    };
    const bbox = params.bbox || IRAN_DEFAULT_BBOX;
    const startIso =
      params.startIso ||
      new Date(Date.now() - (hoursMap[params.window || '7d'] || 168) * 3600_000).toISOString();

    const qs = new URLSearchParams({
      format: 'geojson',
      starttime: startIso,
      minlatitude: String(bbox.minLat),
      maxlatitude: String(bbox.maxLat),
      minlongitude: String(bbox.minLon),
      maxlongitude: String(bbox.maxLon),
      orderby: 'time',
      limit: String(Math.min(2000, Math.max(50, params.limit || 500))),
    });
    if (params.endIso) qs.set('endtime', params.endIso);
    if (typeof params.minMag === 'number' && params.minMag > 0) {
      qs.set('minmagnitude', String(params.minMag));
    }
    if (typeof params.maxDepth === 'number' && params.maxDepth > 0 && params.maxDepth < 700) {
      qs.set('maxdepth', String(params.maxDepth));
    }

    const res = await fetchJsonSafe<{ features?: unknown[] }>(
      `https://earthquake.usgs.gov/fdsnws/event/1/query?${qs.toString()}`,
      15_000
    );

    if (!res.ok || !res.data || !Array.isArray(res.data.features)) {
      return {
        events: [],
        error: res.error || 'USGS FDSN Event API پاسخ معتبری بازنگرداند.',
        latencyMs: res.latencyMs,
        httpStatus: res.status,
      };
    }

    let events = deduplicateEvents(
      res.data.features
        .map((f) => mapUsgsFeature(f, 'USGS_EVENT', 'USGS FDSN Event Service'))
        .filter((e): e is EarthquakeEvent => e !== null)
    );

    if (params.province && params.province !== 'all') {
      events = events.filter((e) => e.provinceFa === params.province);
    }

    return {
      events,
      latencyMs: res.latencyMs,
      httpStatus: res.status,
    };
  }
}

export const usgsProvider = new UsgsEarthquakeProvider();
