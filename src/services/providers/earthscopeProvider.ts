import type {
  DataSourceStatus,
  SeismicStation,
  StationChannelMetadata,
  WaveformAnalysisResult,
} from '../../types/seismic';
import { analyzeBrowserTrace, parseMiniSeedArrayBuffer } from '../../utils/browserMseedParser';
import { fetchTextDeduplicated, fetchWithTimeout } from './httpUtils';
import {
  IRAN_DEFAULT_BBOX,
  type StationProviderAdapter,
  type ProviderStationResult,
  type WaveformProviderAdapter,
} from './types';

export class EarthScopeProvider implements StationProviderAdapter, WaveformProviderAdapter {
  readonly id = 'EARTHSCOPE';
  readonly nameFa = 'سرویس‌های فراداده و شکل‌موج EarthScope (FDSNWS)';

  async discoverStations(bbox = IRAN_DEFAULT_BBOX): Promise<ProviderStationResult> {
    const checkedAt = new Date().toISOString();
    const endpoint = 'https://service.earthscope.org/fdsnws/station/1/query';
    const url = `${endpoint}?minlat=${bbox.minLat}&maxlat=${bbox.maxLat}&minlon=${bbox.minLon}&maxlon=${bbox.maxLon}&level=station&format=text`;

    try {
      const res = await fetchTextDeduplicated(url, 14_000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const dedup = new Map<string, SeismicStation>();
      const nowMs = Date.now();
      for (const line of res.text.split('\n')) {
        if (!line || line.startsWith('#')) continue;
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
        const prev = dedup.get(key);
        if (prev && prev.isOperational && !isOperational) continue;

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
          operationalStatusFa: isOperational
            ? 'بازه عملیاتی باز (تأییدشده در فراداده FDSN)'
            : 'بازه تاریخی / بسته‌شده در فراداده',
          channels: isOperational ? ['BHZ', 'BHN', 'BHE'] : [],
          dataAvailability: isOperational ? 'waveform_permitted' : 'metadata_only',
          availabilityLabelFa: isOperational
            ? 'دریافت miniSEED از Dataselect مجاز (نیازمند بررسی بسته)'
            : 'فقط فراداده ایستگاه موجود است',
          sourceId: 'EARTHSCOPE_STATION',
          lastConnectedAt: checkedAt,
          connectionStatus: 'connected',
        });
      }

      const stations = Array.from(dedup.values()).sort((a, b) =>
        a.isOperational !== b.isOperational ? (a.isOperational ? -1 : 1) : a.id.localeCompare(b.id)
      );

      return {
        stations,
        status: {
          id: 'EARTHSCOPE_STATION',
          nameFa: 'سرویس فراداده ایستگاه‌های EarthScope (FDSNWS)',
          nameEn: 'EarthScope Station Web Service',
          category: 'fdsn_station',
          endpoint,
          status: 'connected',
          statusLabelFa: 'متصل (مستقیم)',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          supportedFormats: ['FDSN StationXML', 'FDSN Text'],
          requiresAuth: false,
          authConfigured: true,
          corsBrowserAccessible: true,
          lastCheckedAt: checkedAt,
          lastSuccessAt: checkedAt,
          errorMessage: null,
          notesFa: 'کشف ایستگاه‌ها و فراداده تجهیزات مستقیماً از سرویس عمومی EarthScope بدون کلید.',
          recordCount: stations.length,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Station service unavailable';
      return {
        stations: [],
        error: msg,
        status: {
          id: 'EARTHSCOPE_STATION',
          nameFa: 'سرویس فراداده ایستگاه‌های EarthScope (FDSNWS)',
          nameEn: 'EarthScope Station Web Service',
          category: 'fdsn_station',
          endpoint,
          status: 'disconnected',
          statusLabelFa: 'خطای اتصال',
          supportedFormats: ['FDSN Text'],
          requiresAuth: false,
          authConfigured: true,
          corsBrowserAccessible: true,
          lastCheckedAt: checkedAt,
          lastSuccessAt: null,
          errorMessage: msg,
          notesFa: 'سرویس فراداده EarthScope موقتاً در دسترس نیست.',
        },
      };
    }
  }

  /**
   * Fetches authentic channel/instrumentation metadata (sensor description, sample rate,
   * azimuth, dip, gain scale) from FDSNWS station level=channel.
   */
  async fetchStationInstrumentation(
    network: string,
    station: string
  ): Promise<{ channels: StationChannelMetadata[]; error?: string }> {
    const qs = new URLSearchParams({
      net: network.toUpperCase(),
      sta: station.toUpperCase(),
      level: 'channel',
      format: 'text',
    });
    const url = `https://service.earthscope.org/fdsnws/station/1/query?${qs.toString()}`;

    try {
      const res = await fetchTextDeduplicated(url, 12_000);
      if (res.status === 204) {
        return { channels: [], error: 'فراداده کانالی برای این ایستگاه ثبت نشده است (HTTP 204).' };
      }
      if (!res.ok) {
        return { channels: [], error: `خطای سرویس Station level=channel (HTTP ${res.status})` };
      }

      const channels: StationChannelMetadata[] = [];
      const seen = new Set<string>();
      for (const line of res.text.split('\n')) {
        if (!line || line.startsWith('#')) continue;
        // FDSN Station level=channel pipe columns:
        // Network|Station|Location|Channel|Latitude|Longitude|Elevation|Depth|Azimuth|Dip|SensorDescription|Scale|ScaleFreq|ScaleUnits|SampleRate|StartTime|EndTime
        const cols = line.split('|');
        if (cols.length < 16) continue;
        const loc = cols[2].trim() || '--';
        const cha = cols[3].trim();
        const start = cols[15]?.trim() || null;
        const end = cols[16]?.trim() || null;
        const key = `${loc}.${cha}.${start || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const az = Number(cols[8]);
        const dip = Number(cols[9]);
        const scale = Number(cols[11]);
        const sr = Number(cols[14]);

        channels.push({
          location: loc,
          channel: cha,
          azimuthDeg: Number.isFinite(az) ? az : null,
          dipDeg: Number.isFinite(dip) ? dip : null,
          sensorDescription: cols[10]?.trim() || 'نامشخص در فراداده FDSN',
          scale: Number.isFinite(scale) ? scale : null,
          scaleUnits: cols[13]?.trim() || '',
          sampleRateHz: Number.isFinite(sr) ? sr : null,
          startTime: start,
          endTime: end,
        });
      }

      // Put currently open channels first
      channels.sort((a, b) => {
        const aOpen = !a.endTime || Date.parse(a.endTime) > Date.now();
        const bOpen = !b.endTime || Date.parse(b.endTime) > Date.now();
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        return a.channel.localeCompare(b.channel);
      });

      return { channels: channels.slice(0, 36) };
    } catch (err) {
      return {
        channels: [],
        error: err instanceof Error ? err.message : 'خطا در بازیابی مشخصات تجهیزات ایستگاه',
      };
    }
  }

  async probeHealth(): Promise<DataSourceStatus> {
    const checkedAt = new Date().toISOString();
    const endpoint = 'https://service.earthscope.org/fdsnws/dataselect/1/query';
    try {
      const { response, latencyMs } = await fetchWithTimeout(
        'https://service.earthscope.org/fdsnws/dataselect/1/version',
        {},
        8000
      );
      return {
        id: 'EARTHSCOPE_WAVEFORM',
        nameFa: 'سرویس دریافت شکل‌موج EarthScope (Dataselect)',
        nameEn: 'EarthScope Waveform Service (Dataselect)',
        category: 'waveform',
        endpoint,
        status: response.ok ? 'connected' : 'disconnected',
        statusLabelFa: response.ok ? 'متصل (مستقیم)' : 'قطع',
        httpStatus: response.status,
        latencyMs,
        supportedFormats: ['miniSEED (Steim-1/Steim-2/Int32)'],
        requiresAuth: false,
        authConfigured: true,
        corsBrowserAccessible: true,
        lastCheckedAt: checkedAt,
        lastSuccessAt: response.ok ? checkedAt : null,
        errorMessage: response.ok ? null : `HTTP ${response.status}`,
        notesFa: 'رمزگشایی مستقیم فایل‌های باینری miniSEED در مرورگر بدون کلید API.',
      };
    } catch (err) {
      return {
        id: 'EARTHSCOPE_WAVEFORM',
        nameFa: 'سرویس دریافت شکل‌موج EarthScope (Dataselect)',
        nameEn: 'EarthScope Waveform Service (Dataselect)',
        category: 'waveform',
        endpoint,
        status: 'disconnected',
        statusLabelFa: 'قطع',
        supportedFormats: ['miniSEED'],
        requiresAuth: false,
        authConfigured: true,
        corsBrowserAccessible: true,
        lastCheckedAt: checkedAt,
        lastSuccessAt: null,
        errorMessage: err instanceof Error ? err.message : 'Dataselect unavailable',
        notesFa: 'عدم دسترسی به سرویس شکل‌موج.',
      };
    }
  }

  async fetchWaveform(params: {
    network: string;
    station: string;
    channel: string;
    location: string;
    durationSec: number;
    endOffsetMinutes: number;
  }): Promise<{ waveform: WaveformAnalysisResult | null; error?: string }> {
    const endDate = new Date(Date.now() - Math.max(5, params.endOffsetMinutes) * 60_000);
    const startDate = new Date(
      endDate.getTime() - Math.min(300, Math.max(30, params.durationSec)) * 1000
    );
    const esQs = new URLSearchParams({
      net: params.network.toUpperCase(),
      sta: params.station.toUpperCase(),
      cha: params.channel.toUpperCase(),
      loc: params.location || '00',
      starttime: startDate.toISOString().slice(0, 19),
      endtime: endDate.toISOString().slice(0, 19),
    });
    const url = `https://service.earthscope.org/fdsnws/dataselect/1/query?${esQs.toString()}`;

    try {
      const { response } = await fetchWithTimeout(url, {}, 15_000);
      if (response.status === 204) {
        return {
          waveform: null,
          error: `داده‌ای برای ایستگاه ${params.network}.${params.station}.${params.location}.${params.channel} در این بازه زمانی موجود نیست (HTTP 204).`,
        };
      }
      if (!response.ok) {
        return {
          waveform: null,
          error: `سرویس EarthScope Dataselect پاسخ HTTP ${response.status} برگرداند.`,
        };
      }
      const buf = await response.arrayBuffer();
      const parsed = parseMiniSeedArrayBuffer(buf);
      if (!parsed || parsed.samples.length === 0) {
        return { waveform: null, error: 'فایل miniSEED دریافت شد اما نمونه‌ای برای نمایش یافت نشد.' };
      }

      const maxPoints = 2400;
      const step = parsed.samples.length > maxPoints ? Math.ceil(parsed.samples.length / maxPoints) : 1;
      const sliced = step === 1 ? parsed.samples : parsed.samples.filter((_, idx) => idx % step === 0);
      const effectiveRate = parsed.sampleRateHz / step;
      const metrics = analyzeBrowserTrace(sliced, effectiveRate);
      const startMs = Date.parse(parsed.startTimeIso);
      const timestamps = metrics.detrendedSamples.map((_, i) =>
        new Date(startMs + (i / effectiveRate) * 1000).toISOString()
      );

      return {
        waveform: {
          network: parsed.network,
          station: parsed.station,
          location: parsed.location,
          channel: parsed.channel,
          startTime: parsed.startTimeIso,
          endTime: timestamps[timestamps.length - 1] || parsed.startTimeIso,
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
          notesFa: `داده واقعی miniSEED (${parsed.encodingName}) مستقیماً از سرویس عمومی EarthScope با نرخ ${parsed.sampleRateHz} Hz دریافت و تحلیل شد.`,
        },
      };
    } catch (err) {
      return {
        waveform: null,
        error: err instanceof Error ? err.message : 'خطا در اتصال مستقیم به سرویس شکل‌موج EarthScope',
      };
    }
  }
}

export const earthscopeProvider = new EarthScopeProvider();
