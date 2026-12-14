import type { SeismicStation, StationWaveStatus, WaveActivityLevel } from '../types/seismic';
import { fetchWaveformData } from './publicSeismicClient';

function classifyStaLta(maxStaLta: number): { level: WaveActivityLevel; labelFa: string } {
  if (maxStaLta >= 3.2) {
    return { level: 'triggered', labelFa: 'تحریک موج لرزه‌ای (STA/LTA ≥ 3.2)' };
  }
  if (maxStaLta >= 1.8) {
    return { level: 'elevated', labelFa: 'نوسان متوسط امواج (STA/LTA 1.8–3.2)' };
  }
  return { level: 'quiet', labelFa: 'آرام / نویز زمینه عادی' };
}

function downsamplePreview(samples: number[], targetCount = 72): number[] {
  if (samples.length <= targetCount) return samples;
  const step = Math.ceil(samples.length / targetCount);
  const out: number[] = [];
  for (let i = 0; i < samples.length; i += step) {
    out.push(samples[i]);
  }
  return out;
}

export async function probeStationWaveStatus(station: SeismicStation): Promise<StationWaveStatus> {
  const checkedAt = new Date().toISOString();

  if (station.dataAvailability !== 'waveform_permitted') {
    return {
      stationId: station.id,
      level: 'metadata_only',
      levelLabelFa: station.isOperational
        ? 'ایستگاه فعال (بدون کانال پهن‌باند باز)'
        : 'بازه تاریخی / غیرفعال در فراداده',
      maxStaLta: null,
      rmsAmplitude: null,
      peakAmplitude: null,
      dominantFrequencyHz: null,
      sampleRateHz: null,
      pWavePickTime: null,
      checkedAt,
    };
  }

  const preferredChannel =
    station.channels.find((c) => c === 'BHZ' || c === 'HHZ') ||
    station.channels[0] ||
    'BHZ';

  // Try 45-minute recent window first (checking '00' and '--' locations in parallel), then 180-minute fallback
  for (const offsetMin of [45, 180]) {
    const [res00, resEmptyLoc] = await Promise.all([
      fetchWaveformData({
        network: station.network,
        station: station.code,
        channel: preferredChannel,
        location: '00',
        durationSec: 90,
        endOffsetMinutes: offsetMin,
      }),
      fetchWaveformData({
        network: station.network,
        station: station.code,
        channel: preferredChannel,
        location: '--',
        durationSec: 90,
        endOffsetMinutes: offsetMin,
      }),
    ]);

    const wf = res00.waveform || resEmptyLoc.waveform;
    if (wf) {
      const cls = classifyStaLta(wf.maxStaLta);
      return {
        stationId: station.id,
        level: cls.level,
        levelLabelFa: cls.labelFa,
        maxStaLta: wf.maxStaLta,
        rmsAmplitude: wf.rmsAmplitude,
        peakAmplitude: wf.peakAmplitude,
        dominantFrequencyHz: wf.dominantFrequencyHz,
        sampleRateHz: wf.sampleRateHz,
        pWavePickTime: wf.pWavePickTime,
        checkedAt,
        previewSamples: downsamplePreview(wf.samples),
        errorMessage: null,
      };
    }
  }

  return {
    stationId: station.id,
    level: 'no_data',
    levelLabelFa: 'داده شکل‌موج اخیر در Dataselect یافت نشد (HTTP 204)',
    maxStaLta: null,
    rmsAmplitude: null,
    peakAmplitude: null,
    dominantFrequencyHz: null,
    sampleRateHz: null,
    pWavePickTime: null,
    checkedAt,
    errorMessage: 'در بازه ۳ ساعت اخیر بسته‌ای در EarthScope منتشر نشده است.',
  };
}

export async function probeOpenStationsWaveBatch(
  stations: SeismicStation[],
  onProgress?: (status: StationWaveStatus) => void,
  maxStations = 6
): Promise<Record<string, StationWaveStatus>> {
  const priorityIds = new Set(['II.UOSS', 'IU.GNI', 'II.KIV', 'IU.ANTO', 'IU.KBL', 'II.ABPO']);
  const candidates = stations
    .filter((s) => s.dataAvailability === 'waveform_permitted')
    .sort((a, b) => {
      const aP = priorityIds.has(a.id) ? 0 : 1;
      const bP = priorityIds.has(b.id) ? 0 : 1;
      if (aP !== bP) return aP - bP;
      return a.id.localeCompare(b.id);
    })
    .slice(0, maxStations);

  const results: Record<string, StationWaveStatus> = {};
  let cursor = 0;
  const concurrency = Math.min(3, candidates.length);

  async function worker() {
    while (cursor < candidates.length) {
      const idx = cursor++;
      const st = candidates[idx];
      if (!st) break;
      const status = await probeStationWaveStatus(st);
      results[st.id] = status;
      onProgress?.(status);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}
