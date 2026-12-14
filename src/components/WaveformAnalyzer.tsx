import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Play } from 'lucide-react';
import type { SeismicStation, WaveformAnalysisResult } from '../types/seismic';
import { fetchWaveformData } from '../services/publicSeismicClient';
import { formatPersianDateTime } from '../utils/formatters';
import {
  type PlotlyAnnotation,
  type PlotlyLayout,
  type PlotlyShape,
  purgePlotlyChart,
  renderPlotlyChart,
} from '../utils/plotlyLoader';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface WaveformAnalyzerProps {
  stations: SeismicStation[];
  initialStation?: SeismicStation | null;
}

const KNOWN_OPEN_BROADBAND_PRESETS = [
  { network: 'II', station: 'UOSS', location: '00', channel: 'BHZ', label: 'II.UOSS (Univ. of Sharjah · حاشیه خلیج فارس)' },
  { network: 'IU', station: 'GNI', location: '00', channel: 'BHZ', label: 'IU.GNI (Garni, Armenia · مرز شمال‌غرب)' },
  { network: 'II', station: 'KIV', location: '00', channel: 'BHZ', label: 'II.KIV (Kislovodsk · قفقاز)' },
  { network: 'IU', station: 'ANTO', location: '00', channel: 'BHZ', label: 'IU.ANTO (Ankara · آناتولی)' },
];

export const WaveformAnalyzer: React.FC<WaveformAnalyzerProps> = ({
  stations,
  initialStation,
}) => {
  const permittedStations = useMemo(
    () => stations.filter((s) => s.dataAvailability === 'waveform_permitted').slice(0, 40),
    [stations]
  );

  const [network, setNetwork] = useState(initialStation?.network || 'II');
  const [stationCode, setStationCode] = useState(initialStation?.code || 'UOSS');
  const [locationCode, setLocationCode] = useState('00');
  const [channel, setChannel] = useState('BHZ');
  const [durationSec, setDurationSec] = useState(120);
  const [offsetMin, setOffsetMin] = useState(60);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waveform, setWaveform] = useState<WaveformAnalysisResult | null>(null);

  const timeChartRef = useRef<HTMLDivElement | null>(null);
  const staChartRef = useRef<HTMLDivElement | null>(null);
  const specChartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialStation) {
      setNetwork(initialStation.network);
      setStationCode(initialStation.code);
      const preferredCha =
        initialStation.channels.find((c) => c === 'BHZ' || c === 'HHZ') ||
        initialStation.channels[0] ||
        'BHZ';
      setChannel(preferredCha);
    }
  }, [initialStation?.id]);

  const loadWaveform = async (
    net = network,
    sta = stationCode,
    cha = channel,
    loc = locationCode,
    dur = durationSec,
    off = offsetMin
  ) => {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchWaveformData({
        network: net,
        station: sta,
        channel: cha,
        location: loc,
        durationSec: dur,
        endOffsetMinutes: off,
      });
      if (!json.waveform) {
        setWaveform(null);
        setError(json.error || 'شکل‌موجی برای این ایستگاه و بازه زمانی دریافت نشد.');
      } else {
        setWaveform(json.waveform);
      }
    } catch (err) {
      setWaveform(null);
      setError(err instanceof Error ? err.message : 'خطا در ارتباط با سرویس شکل‌موج');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWaveform(network, stationCode, channel, locationCode, durationSec, offsetMin);
  }, []);

  // Render Plotly scientific charts whenever waveform data updates
  useEffect(() => {
    if (!waveform) return;
    let cancelled = false;

    const commonLayout: PlotlyLayout = {
      paper_bgcolor: 'rgba(255, 255, 255, 0)',
      plot_bgcolor: '#F8FBFF',
      font: { family: 'JetBrains Mono, Vazirmatn, sans-serif', color: '#1E3A5F', size: 11 },
      margin: { t: 32, r: 24, b: 40, l: 56 },
      xaxis: {
        gridcolor: 'rgba(29, 78, 216, 0.08)',
        zerolinecolor: 'rgba(29, 78, 216, 0.16)',
      },
      yaxis: {
        gridcolor: 'rgba(29, 78, 216, 0.08)',
        zerolinecolor: 'rgba(29, 78, 216, 0.16)',
      },
    };

    const shapes: PlotlyShape[] = [];
    const annotations: PlotlyAnnotation[] = [];

    if (waveform.pWavePickTime) {
      shapes.push({
        type: 'line',
        x0: waveform.pWavePickTime,
        x1: waveform.pWavePickTime,
        y0: 0,
        y1: 1,
        yref: 'paper',
        line: { color: '#D97706', width: 2, dash: 'dash' },
      });
      annotations.push({
        x: waveform.pWavePickTime,
        y: 0.96,
        yref: 'paper',
        text: 'Candidate P-Pick',
        showarrow: false,
        font: { color: '#92400E', size: 10 },
        bgcolor: '#FEF3C7',
      });
    }

    if (!cancelled && timeChartRef.current) {
      void renderPlotlyChart(
        timeChartRef.current,
        [
          {
            x: waveform.timestamps,
            y: waveform.samples,
            type: 'scatter',
            mode: 'lines',
            name: `${waveform.network}.${waveform.station}.${waveform.channel}`,
            line: { color: '#1D4ED8', width: 1.25 },
          },
        ],
        {
          ...commonLayout,
          title: {
            text: `Time Series · ${waveform.network}.${waveform.station}.${waveform.location}.${waveform.channel} (${waveform.encoding})`,
            font: { size: 12, color: '#0B1B36' },
          },
          yaxis: { ...commonLayout.yaxis, title: { text: 'Counts (Detrended)' } },
          shapes,
          annotations,
        }
      );
    }

    if (!cancelled && staChartRef.current) {
      void renderPlotlyChart(
        staChartRef.current,
        [
          {
            x: waveform.timestamps,
            y: waveform.staLta,
            type: 'scatter',
            mode: 'lines',
            name: 'STA/LTA',
            line: { color: '#0D9488', width: 1.5 },
            fill: 'tozeroy',
            fillcolor: 'rgba(13, 148, 136, 0.12)',
          },
          {
            x: [waveform.timestamps[0], waveform.timestamps[waveform.timestamps.length - 1]],
            y: [3.2, 3.2],
            type: 'scatter',
            mode: 'lines',
            name: 'Trigger Threshold (3.2)',
            line: { color: '#D97706', width: 1.2, dash: 'dot' },
          },
        ],
        {
          ...commonLayout,
          title: {
            text: 'STA/LTA Characteristic Function (1.0s / 10.0s)',
            font: { size: 12, color: '#0B1B36' },
          },
          yaxis: { ...commonLayout.yaxis, title: { text: 'Ratio' } },
        }
      );
    }

    if (!cancelled && specChartRef.current && waveform.spectrumFrequencies.length > 0) {
      void renderPlotlyChart(
        specChartRef.current,
        [
          {
            x: waveform.spectrumFrequencies,
            y: waveform.spectrumMagnitudes,
            type: 'scatter',
            mode: 'lines',
            name: 'Amplitude Spectrum',
            line: { color: '#0284C7', width: 1.5 },
            fill: 'tozeroy',
            fillcolor: 'rgba(2, 132, 199, 0.14)',
          },
        ],
        {
          ...commonLayout,
          title: {
            text: 'Frequency Amplitude Spectrum (DFT)',
            font: { size: 12, color: '#0B1B36' },
          },
          xaxis: { ...commonLayout.xaxis, title: { text: 'Frequency (Hz)' } },
          yaxis: { ...commonLayout.yaxis, title: { text: 'Magnitude' } },
        }
      );
    }

    return () => {
      cancelled = true;
      purgePlotlyChart(timeChartRef.current);
      purgePlotlyChart(staChartRef.current);
      purgePlotlyChart(specChartRef.current);
    };
  }, [waveform]);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Control Panel */}
      <div className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1B36]">تحلیل علمی شکل‌موج و طیف لرزه‌ای (Plotly.js)</h2>
            <p className="text-xs text-slate-600 mt-1">
              دریافت واقعی رکوردهای باینری miniSEED از سرویس EarthScope FDSN Dataselect و پردازش STA/LTA
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {waveform?.isRealObservation && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>مشاهده واقعی miniSEED · {waveform.sampleCount} نمونه</span>
              </span>
            )}
            <ReportExportButtons
              compact
              disabled={!waveform || loading}
              buildSpec={(): StructuredReportSpec => {
                const w = waveform!;
                return {
                  filenameBase: `seismo-iran-waveform-${w.station}-${w.channel}`,
                  titleFa: `گزارش تحلیل شکل‌موج لرزه‌ای و طیف فرکانسی — ${w.station} (${w.channel})`,
                  subtitleFa:
                    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                  metaLines: [
                    `ایستگاه و کانال: ${w.station} · کانال ${w.channel} · نرخ نمونه‌برداری: ${w.sampleRateHz} Hz`,
                    `بازه زمانی داده (UTC): ${w.startTime} تا ${w.endTime} · تعداد نمونه: ${w.sampleCount}`,
                  ],
                  kpis: [
                    {
                      label: 'ایستگاه / کانال',
                      value: `${w.station}.${w.channel}`,
                      sub: w.isRealObservation ? 'رکورد واقعی miniSEED' : 'وضعیت داده',
                      tone: 'navy',
                    },
                    {
                      label: 'نرخ نمونه‌برداری',
                      value: `${w.sampleRateHz} Hz`,
                      sub: `${w.sampleCount} نمونه`,
                      tone: 'blue',
                    },
                    {
                      label: 'بیشینه STA/LTA',
                      value: w.maxStaLta.toFixed(2),
                      sub: 'شاخص آشکارساز موج P',
                      tone: w.maxStaLta >= 3.2 ? 'amber' : 'teal',
                    },
                    {
                      label: 'زمان کاندیدای موج P',
                      value: w.pWavePickTime ? formatPersianDateTime(w.pWavePickTime) : 'نامشخص',
                      sub: w.pWavePickTime ? 'عبور از آستانه STA/LTA' : 'سیگنال زمینه آرام',
                      tone: 'sky',
                    },
                  ],
                  sections: [
                    {
                      title: 'سری زمانی شکل‌موج دریافتی (Time Series)',
                      chartTitle: `شکل‌موج ایستگاه ${w.station} (${w.channel})`,
                      chartEl: timeChartRef.current,
                    },
                    {
                      title: 'آشکارساز STA/LTA برای تشخیص موج P',
                      chartTitle: 'پروفایل نسبت STA/LTA و آستانه تریگر',
                      chartEl: staChartRef.current,
                    },
                    {
                      title: 'طیف دامنه فرکانسی (FFT Magnitude Spectrum)',
                      chartTitle: 'طیف فرکانسی سیگنال لرزه‌ای (Hz)',
                      chartEl: specChartRef.current,
                    },
                  ],
                  methodologyNoteFa:
                    'داده‌ها مستقیماً از سرویس EarthScope FDSN Dataselect در قالب باینری miniSEED دریافت و در مرورگر رمزگشایی و تحلیل STA/LTA و تبدیل فوریه (FFT) شده‌اند.',
                  dataSourceFooterFa: 'EarthScope FDSN Dataselect (miniSEED)',
                };
              }}
            />
          </div>
        </div>

        {/* Station Presets + Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">ایستگاه مجاز FDSN</label>
            <select
              value={`${network}.${stationCode}`}
              onChange={(e) => {
                const [n, s] = e.target.value.split('.');
                setNetwork(n);
                setStationCode(s);
              }}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <optgroup label="ایستگاه‌های باز پیشنهادی">
                {KNOWN_OPEN_BROADBAND_PRESETS.map((p) => (
                  <option key={`${p.network}.${p.station}`} value={`${p.network}.${p.station}`}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              {permittedStations.length > 0 && (
                <optgroup label="کشف‌شده در محدوده ایران">
                  {permittedStations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.id} — {st.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">کانال (Channel)</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <option value="BHZ">BHZ (عمودی پهن‌باند)</option>
              <option value="BHN">BHN (شمالی-جنوبی)</option>
              <option value="BHE">BHE (شرقی-غربی)</option>
              <option value="HHZ">HHZ (نرخ بالا)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">پنجره زمانی</label>
            <select
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <option value={60}>۶۰ ثانیه</option>
              <option value={120}>۱۲۰ ثانیه</option>
              <option value={180}>۱۸۰ ثانیه</option>
              <option value={300}>۳۰۰ ثانیه</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">تاخیر از زمان حال</label>
            <select
              value={offsetMin}
              onChange={(e) => setOffsetMin(Number(e.target.value))}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <option value={15}>۱۵ دقیقه قبل</option>
              <option value={60}>۱ ساعت قبل</option>
              <option value={180}>۳ ساعت قبل</option>
              <option value={720}>۱۲ ساعت قبل</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => loadWaveform()}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{loading ? 'در حال دریافت...' : 'دریافت شکل‌موج'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Honest Error / Unavailable State */}
      {error && (
        <div className="seismic-panel rounded-2xl p-5 border-amber-200 bg-amber-50/90 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-amber-900">شکل‌موج واقعی دریافت نشد</p>
            <p className="leading-relaxed">{error}</p>
            <p className="text-slate-600">
              این سامانه هیچ سیگنال مصنوعی یا نمایشی به‌جای داده واقعی تولید نمی‌کند. ایستگاه باز دیگری (مانند II.UOSS یا IU.GNI) یا بازه زمانی دیگری را امتحان کنید.
            </p>
          </div>
        </div>
      )}

      {/* Waveform Metrics & Plotly Charts */}
      {waveform && (
        <>
          <div className="seismic-panel rounded-2xl overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">نرخ نمونه‌برداری</span>
                <span className="font-mono-tech text-lg font-bold text-blue-700">{waveform.sampleRateHz} Hz</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">بیشینه دامنه</span>
                <span className="font-mono-tech text-lg font-bold text-[#0B1B36]">{waveform.peakAmplitude}</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">RMS دامنه</span>
                <span className="font-mono-tech text-lg font-bold text-[#0B1B36]">{waveform.rmsAmplitude}</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">بیشینه STA/LTA</span>
                <span className={`font-mono-tech text-lg font-bold ${waveform.maxStaLta >= 3.2 ? 'text-amber-700' : 'text-teal-700'}`}>
                  {waveform.maxStaLta}
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">فرکانس غالب</span>
                <span className="font-mono-tech text-lg font-bold text-sky-700">
                  {waveform.dominantFrequencyHz !== null ? `${waveform.dominantFrequencyHz} Hz` : '—'}
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">آغاز پنجره</span>
                <span className="text-xs font-bold text-[#0B1B36]">{formatPersianDateTime(waveform.startTime)}</span>
              </div>
            </div>
          </div>

          <div className="seismic-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between px-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-blue-800 font-semibold">
                <Activity className="w-4 h-4 text-blue-700" />
                <span>{waveform.notesFa}</span>
              </span>
              <span className="font-mono-tech text-[10px] text-slate-500 hidden md:inline" dir="ltr">
                FDSN Dataselect miniSEED
              </span>
            </div>

            <div ref={timeChartRef} className="w-full h-[300px]" />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div ref={staChartRef} className="w-full h-[250px]" />
              <div ref={specChartRef} className="w-full h-[250px]" />
            </div>
          </div>
        </>
      )}
    </div>
  );
};
