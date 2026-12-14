import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  Compass,
  FileCheck2,
  Layers,
  MapPin,
  RefreshCw,
  TrendingDown,
  Upload,
  Waves,
} from 'lucide-react';
import {
  readCachedDataset,
  writeCachedDataset,
} from '../services/clientStorage';
import { fetchEventsData } from '../services/publicSeismicClient';
import {
  buildSeismicAnalysisReport,
  IRAN_ALL_BBOX,
  SEISMOTECTONIC_ZONES,
} from '../services/seismicAnalysisEngine';
import type {
  AnalysisRegionBBox,
  EarthquakeEvent,
  FaultGeoJson,
  SeismicAnalysisReport,
  SeismicStation,
} from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';
import { type PlotlyData, type PlotlyLayout, purgePlotlyChart, renderPlotlyChart } from '../utils/plotlyLoader';
import { OmoriAftershockView } from './OmoriAftershockView';
import { ProvinceComparisonView } from './ProvinceComparisonView';
import { ReportExportButtons } from './ReportExportButtons';
import { WaveformAnalyzer } from './WaveformAnalyzer';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface SeismicAnalysisViewProps {
  stations: SeismicStation[];
  initialStation?: SeismicStation | null;
  initialOmoriEvent?: EarthquakeEvent | null;
  initialSubTab?: 'hazard' | 'provinces' | 'omori' | 'waveform';
  onFocusEventOnMap?: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
}

type IntervalMode = '30d' | '90d' | '365d' | 'custom';

function isoDateDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export const SeismicAnalysisView: React.FC<SeismicAnalysisViewProps> = ({
  stations,
  initialStation,
  initialOmoriEvent,
  initialSubTab = 'hazard',
  onFocusEventOnMap,
}) => {
  const [subTab, setSubTab] = useState<'hazard' | 'provinces' | 'omori' | 'waveform'>(initialSubTab);
  const [localOmoriEvent, setLocalOmoriEvent] = useState<EarthquakeEvent | null>(
    initialOmoriEvent ?? null
  );

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialStation) {
      setSubTab('waveform');
    }
  }, [initialStation?.id]);

  useEffect(() => {
    if (initialOmoriEvent) {
      setLocalOmoriEvent(initialOmoriEvent);
      setSubTab('omori');
    }
  }, [initialOmoriEvent?.id]);

  // Analysis Configuration
  const [regionId, setRegionId] = useState<string>('iran_all');
  const [customBBox, setCustomBBox] = useState<AnalysisRegionBBox>({
    id: 'custom',
    nameFa: 'محدوده جغرافیایی دلخواه',
    nameEn: 'Custom Bounding Box',
    minLat: 34.5,
    maxLat: 37.5,
    minLon: 49.0,
    maxLon: 54.0,
    faultSystemFa: 'ناحیه انتخابی کاربر',
  });

  const [intervalMode, setIntervalMode] = useState<IntervalMode>('90d');
  const [customStartDate, setCustomStartDate] = useState<string>(() => isoDateDaysAgo(90));
  const [customEndDate, setCustomEndDate] = useState<string>(() => isoDateDaysAgo(0));

  const [events, setEvents] = useState<EarthquakeEvent[]>([]);
  const [baselineEvents, setBaselineEvents] = useState<EarthquakeEvent[] | null>(null);
  const [baselineError, setBaselineError] = useState<string | undefined>(undefined);
  const [fromCache, setFromCache] = useState(false);
  const [cacheTs, setCacheTs] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verifiedFaults, setVerifiedFaults] = useState<FaultGeoJson | null>(null);
  const [faultUploadStatus, setFaultUploadStatus] = useState<string | null>(null);

  const grChartRef = useRef<HTMLDivElement | null>(null);
  const depthChartRef = useRef<HTMLDivElement | null>(null);
  const temporalChartRef = useRef<HTMLDivElement | null>(null);
  const spatialChartRef = useRef<HTMLDivElement | null>(null);

  const selectedRegion: AnalysisRegionBBox = useMemo(() => {
    if (regionId === 'iran_all') return IRAN_ALL_BBOX;
    if (regionId === 'custom') return customBBox;
    return SEISMOTECTONIC_ZONES.find((z) => z.id === regionId) || IRAN_ALL_BBOX;
  }, [regionId, customBBox]);

  useEffect(() => {
    readCachedDataset<FaultGeoJson>('custom_faults_geojson').then((res) => {
      if (res?.data && Array.isArray(res.data.features)) {
        setVerifiedFaults(res.data);
      }
    });
  }, []);

  const lastLoadedQueryRef = useRef<string | null>(null);

  const computedDateRange = useMemo(() => {
    if (intervalMode === 'custom') {
      const startIso = new Date(`${customStartDate}T00:00:00.000Z`).toISOString();
      const endIso = new Date(`${customEndDate}T23:59:59.999Z`).toISOString();
      return { startIso, endIso };
    }
    const days = intervalMode === '30d' ? 30 : intervalMode === '90d' ? 90 : 365;
    const endMs = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 3_600_000;
    const startMs = endMs - days * 86_400_000;
    return { startIso: new Date(startMs).toISOString(), endIso: new Date(endMs).toISOString() };
  }, [intervalMode, customStartDate, customEndDate]);

  const runAnalysisQuery = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const fetchBBox =
        regionId === 'custom'
          ? {
              minLat: customBBox.minLat,
              maxLat: customBBox.maxLat,
              minLon: customBBox.minLon,
              maxLon: customBBox.maxLon,
            }
          : undefined;

      const mainPromise =
        intervalMode === 'custom'
          ? fetchEventsData({
              startIso: computedDateRange.startIso,
              endIso: computedDateRange.endIso,
              bbox: fetchBBox,
              forceRefresh,
            })
          : fetchEventsData({
              window: intervalMode,
              bbox: fetchBBox,
              forceRefresh,
            });

      const basePromise =
        intervalMode !== '365d'
          ? fetchEventsData({
              window: '365d',
              bbox: fetchBBox,
              forceRefresh: false,
            })
          : null;

      // Render main results immediately without waiting on 365d baseline
      const mainRes = await mainPromise;
      setEvents(mainRes.events);
      setFromCache(mainRes.fromCache);
      setCacheTs(mainRes.cacheTimestamp);
      if (mainRes.error && mainRes.events.length === 0) {
        setError(mainRes.error);
      }
      setLoading(false);

      if (basePromise) {
        const baseRes = await basePromise;
        setBaselineEvents(baseRes.events);
        setBaselineError(baseRes.error);
      } else {
        setBaselineEvents(mainRes.events);
        setBaselineError(mainRes.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در اجرای تحلیل لرزه‌ای');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab !== 'hazard') return;
    const queryKey = `${intervalMode}_${regionId}`;
    if (lastLoadedQueryRef.current === queryKey && events.length > 0) return;
    lastLoadedQueryRef.current = queryKey;
    void runAnalysisQuery(false);
  }, [subTab, intervalMode, regionId]);

  const report: SeismicAnalysisReport = useMemo(() => {
    return buildSeismicAnalysisReport({
      events,
      stations,
      region: selectedRegion,
      startIso: computedDateRange.startIso,
      endIso: computedDateRange.endIso,
      faults: verifiedFaults,
      historicalBaseline: baselineEvents
        ? { events: baselineEvents, days: 365, errorMessage: baselineError }
        : null,
    });
  }, [events, stations, selectedRegion, computedDateRange, verifiedFaults, baselineEvents, baselineError]);

  const topEventsInRegion = useMemo(() => {
    return events
      .filter(
        (e) =>
          e.latitude >= selectedRegion.minLat &&
          e.latitude <= selectedRegion.maxLat &&
          e.longitude >= selectedRegion.minLon &&
          e.longitude <= selectedRegion.maxLon
      )
      .sort((a, b) => b.magnitude - a.magnitude)
      .slice(0, 8);
  }, [events, selectedRegion]);

  // Render Plotly Charts
  useEffect(() => {
    if (subTab !== 'hazard') return;

    const baseLayout: PlotlyLayout = {
      paper_bgcolor: 'rgba(255,255,255,0)',
      plot_bgcolor: '#F8FBFF',
      font: { family: 'JetBrains Mono, Vazirmatn, sans-serif', color: '#1E3A5F', size: 11 },
      margin: { t: 36, r: 24, b: 44, l: 54 },
      xaxis: { gridcolor: 'rgba(29,78,216,0.08)', zerolinecolor: 'rgba(29,78,216,0.16)' },
      yaxis: { gridcolor: 'rgba(29,78,216,0.08)', zerolinecolor: 'rgba(29,78,216,0.16)' },
    };

    // 1. Gutenberg-Richter FMD Plot
    if (grChartRef.current) {
      const bins = report.gutenbergRichter.bins;
      if (bins.length > 0) {
        const traces: PlotlyData[] = [
          {
            x: bins.map((b) => b.magnitude),
            y: bins.map((b) => b.cumulativeCount),
            type: 'scatter',
            mode: 'markers+lines',
            name: 'تجمعی مشاهده‌شده N(≥M)',
            marker: { color: '#1D4ED8', size: 7 },
            line: { color: '#1D4ED8', width: 1.5 },
          },
          {
            x: bins.map((b) => b.magnitude),
            y: bins.map((b) => b.incrementalCount),
            type: 'bar',
            name: 'فراوانی افزایشی (ΔM=0.2)',
            marker: { color: 'rgba(2, 132, 199, 0.35)' },
          },
        ];

        const fittedBins = bins.filter((b) => b.fittedCumulativeCount !== null);
        if (report.gutenbergRichter.sufficientForBValue && fittedBins.length > 0) {
          traces.push({
            x: fittedBins.map((b) => b.magnitude),
            y: fittedBins.map((b) => b.fittedCumulativeCount as number),
            type: 'scatter',
            mode: 'lines',
            name: `برازش GR (b=${report.gutenbergRichter.bValue})`,
            line: { color: '#D97706', width: 2.2, dash: 'dash' },
          });
        }

        void renderPlotlyChart(grChartRef.current, traces, {
          ...baseLayout,
          title: {
            text: 'توزیع فراوانی–بزرگا (Gutenberg–Richter FMD)',
            font: { size: 12, color: '#0B1B36' },
          },
          xaxis: { ...baseLayout.xaxis, title: { text: 'Magnitude (M)' } },
          yaxis: {
            ...baseLayout.yaxis,
            type: 'log',
            title: { text: 'Count (Log₁₀ Scale)' },
          },
          legend: { orientation: 'h', y: -0.22 },
        });
      } else {
        purgePlotlyChart(grChartRef.current);
      }
    }

    // 2. Depth Bands Bar Chart
    if (depthChartRef.current) {
      void renderPlotlyChart(
        depthChartRef.current,
        [
          {
            x: report.depthBands.map((b) => b.rangeLabel),
            y: report.depthBands.map((b) => b.count),
            type: 'bar',
            marker: {
              color: ['#D97706', '#0284C7', '#1D4ED8', '#0D9488'],
            },
            text: report.depthBands.map((b) => `${b.count} (${b.sharePct}%)`),
            textposition: 'auto',
          },
        ],
        {
          ...baseLayout,
          title: {
            text: 'توزیع ژرفای کانونی زمین‌لرزه‌ها (km)',
            font: { size: 12, color: '#0B1B36' },
          },
          xaxis: { ...baseLayout.xaxis, title: { text: 'بازه عمق کانونی' } },
          yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد رخداد' } },
        }
      );
    }

    // 3. Temporal Frequency & Energy Chart
    if (temporalChartRef.current && report.temporalBuckets.length > 0) {
      void renderPlotlyChart(
        temporalChartRef.current,
        [
          {
            x: report.temporalBuckets.map((b) => b.dateLabel),
            y: report.temporalBuckets.map((b) => b.count),
            type: 'bar',
            name: 'تعداد رخداد',
            marker: { color: '#0284C7' },
          },
          {
            x: report.temporalBuckets.map((b) => b.dateLabel),
            y: report.temporalBuckets.map((b) => b.maxMag),
            type: 'scatter',
            mode: 'lines+markers',
            name: 'بیشینه بزرگا (M)',
            yaxis: 'y2',
            line: { color: '#D97706', width: 2 },
            marker: { size: 5 },
          },
        ],
        {
          ...baseLayout,
          title: {
            text: 'روند زمانی لرزه‌خیزی و بیشینه بزرگا',
            font: { size: 12, color: '#0B1B36' },
          },
          yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد رخداد' } },
          yaxis2: {
            title: { text: 'Max M' },
            overlaying: 'y',
            side: 'right',
            showgrid: false,
          },
          legend: { orientation: 'h', y: -0.25 },
        }
      );
    }

    // 4. Spatial Density Grid Chart
    if (spatialChartRef.current && report.spatialCells.length > 0) {
      void renderPlotlyChart(
        spatialChartRef.current,
        [
          {
            x: report.spatialCells.map((c) => c.lonCenter),
            y: report.spatialCells.map((c) => c.latCenter),
            mode: 'markers',
            type: 'scatter',
            text: report.spatialCells.map(
              (c) => `سلول ${c.latCenter.toFixed(1)}°N, ${c.lonCenter.toFixed(1)}°E<br>تعداد: ${c.count} | Max M: ${c.maxMag.toFixed(1)}`
            ),
            marker: {
              size: report.spatialCells.map((c) => Math.min(34, 8 + Math.sqrt(c.count) * 4)),
              color: report.spatialCells.map((c) => c.count),
              colorscale: [
                [0, '#BAE6FD'],
                [0.4, '#0284C7'],
                [0.75, '#1D4ED8'],
                [1, '#D97706'],
              ],
              showscale: true,
              colorbar: { title: { text: 'تراکم' }, thickness: 12 },
              line: { color: '#FFFFFF', width: 1 },
            },
          },
        ],
        {
          ...baseLayout,
          title: {
            text: 'تراکم فضایی لرزه‌خیزی (شبکه ۰٫۶° × ۰٫۶°)',
            font: { size: 12, color: '#0B1B36' },
          },
          xaxis: {
            ...baseLayout.xaxis,
            title: { text: 'طول جغرافیایی (°E)' },
            range: [selectedRegion.minLon - 0.5, selectedRegion.maxLon + 0.5],
          },
          yaxis: {
            ...baseLayout.yaxis,
            title: { text: 'عرض جغرافیایی (°N)' },
            range: [selectedRegion.minLat - 0.5, selectedRegion.maxLat + 0.5],
          },
        }
      );
    }

    return () => {
      purgePlotlyChart(grChartRef.current);
      purgePlotlyChart(depthChartRef.current);
      purgePlotlyChart(temporalChartRef.current);
      purgePlotlyChart(spatialChartRef.current);
    };
  }, [subTab, report, selectedRegion]);

  const handleFaultUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as FaultGeoJson;
      if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
        setFaultUploadStatus('فایل باید در قالب استاندارد GeoJSON FeatureCollection باشد.');
        return;
      }
      setVerifiedFaults(parsed);
      await writeCachedDataset('custom_faults_geojson', parsed);
      setFaultUploadStatus(
        `لایه گسل با ${parsed.features.length} عارضه بارگذاری شد و محاسبه فاصله از گسل به‌روزرسانی گردید.`
      );
    } catch {
      setFaultUploadStatus('خطا در خواندن فایل GeoJSON گسل‌ها.');
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Module Sub-Navigation */}
      <div className="no-print seismic-panel rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#0B1B36]">
            تحلیل علمی لرزه‌خیزی، ارزیابی خطر و پردازش شکل‌موج
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            تحلیل آماری کاتالوگ واقعی (Gutenberg–Richter، انرژی، ژرفا، مقایسه تاریخی) و تحلیلگر رکوردهای miniSEED
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-[#F4F8FF] border border-blue-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('hazard')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'hazard' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:text-blue-700'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>تحلیل خطر و آماری لرزه‌ای</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('provinces')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'provinces' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:text-blue-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>گزارش و مقایسه استانی</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('omori')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'omori' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:text-blue-700'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>قانون اموری و پس‌لرزه‌ها (۱۰۰ km)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('waveform')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'waveform' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:text-blue-700'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span>آزمایشگاه تحلیل شکل‌موج (miniSEED)</span>
          </button>
        </div>
      </div>

      {subTab === 'waveform' ? (
        <WaveformAnalyzer stations={stations} initialStation={initialStation} />
      ) : subTab === 'provinces' ? (
        <ProvinceComparisonView onFocusEventOnMap={onFocusEventOnMap} />
      ) : subTab === 'omori' ? (
        <OmoriAftershockView
          initialMainshock={localOmoriEvent}
          onFocusEventOnMap={onFocusEventOnMap}
        />
      ) : (
        <>
          {/* Scientific Boundary & Time Controls */}
          <section className="seismic-panel rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-[#0B1B36]">پیکربندی محدوده مکانی و بازه زمانی تحلیل</h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {fromCache && cacheTs && (
                  <span className="text-amber-700 font-medium bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                    داده کش محلی ({formatPersianDateTime(cacheTs)})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => runAnalysisQuery(true)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'در حال محاسبه...' : 'واکشی و محاسبه زنده'}</span>
                </button>
                <ReportExportButtons
                  disabled={loading}
                  buildSpec={(): StructuredReportSpec => ({
                    filenameBase: `seismo-iran-hazard-${selectedRegion.id}`,
                    titleFa: `گزارش علمی تحلیل خطر لرزه‌ای — ${selectedRegion.nameFa}`,
                    subtitleFa:
                      'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                    metaLines: [
                      `محدوده جغرافیایی: ${selectedRegion.nameFa} (${selectedRegion.minLat}°–${selectedRegion.maxLat}°N · ${selectedRegion.minLon}°–${selectedRegion.maxLon}°E)`,
                      `بازه زمانی: ${formatPersianDateTime(report.startIso)} تا ${formatPersianDateTime(report.endIso)} (${report.durationDays} روز) · صدور: ${formatPersianDateTime(report.generatedAt)}`,
                    ],
                    kpis: [
                      {
                        label: 'تعداد کل رخدادها',
                        value: String(report.totalEvents),
                        sub: `بازه ${report.durationDays} روزه`,
                        tone: 'navy',
                      },
                      {
                        label: 'بیشینه بزرگا (Mmax)',
                        value: report.maxMagnitude !== null ? `M ${report.maxMagnitude.toFixed(1)}` : '—',
                        sub: `میانگین: ${report.meanMagnitude ?? '—'}`,
                        tone: 'amber',
                      },
                      {
                        label: 'پارامتر b گوتنبرگ–ریشتر',
                        value:
                          report.gutenbergRichter.bValue !== null
                            ? `${report.gutenbergRichter.bValue}`
                            : 'ناکافی',
                        sub:
                          report.gutenbergRichter.completenessMagMc !== null
                            ? `Mc = ${report.gutenbergRichter.completenessMagMc}`
                            : report.gutenbergRichter.statusReasonFa,
                        tone: 'blue',
                      },
                      {
                        label: 'انرژی تابشی کل',
                        value:
                          report.totalRadiatedEnergyLog10J !== null
                            ? `10^${report.totalRadiatedEnergyLog10J} J`
                            : '—',
                        sub: 'برآورد گوتنبرگ–ریشتر',
                        tone: 'teal',
                      },
                      {
                        label: 'میانگین ژرفای کانونی',
                        value: report.meanDepthKm !== null ? `${report.meanDepthKm} km` : '—',
                        sub: `میانه: ${report.medianDepthKm ?? '—'} km`,
                        tone: 'sky',
                      },
                    ],
                    sections: [
                      {
                        title: 'یافته‌های کلیدی تحلیل خطر و رژیم گوتنبرگ–ریشتر',
                        bullets: [
                          `وضعیت برازش گوتنبرگ–ریشتر: ${report.gutenbergRichter.statusReasonFa}${
                            report.gutenbergRichter.bValue !== null
                              ? ` (b = ${report.gutenbergRichter.bValue} ± ${report.gutenbergRichter.bStdErrorShiBolt ?? '—'}، a = ${report.gutenbergRichter.aValue ?? '—'})`
                              : ''
                          }`,
                          report.historicalComparison?.baselineLoaded
                            ? `مقایسه با مبنای ۳۶۵ روزه: نرخ فعلی ${report.historicalComparison.activeDailyRate} رخداد/روز در برابر نرخ مبنا ${report.historicalComparison.baselineDailyRate} رخداد/روز (${report.historicalComparison.rateRatio !== null ? `${report.historicalComparison.rateRatio}x` : '—'}).`
                            : 'مقایسه نرخ تاریخی بر اساس بازه انتخابی ثبت شده است.',
                          report.faultProximity.faultDatasetLoaded
                            ? `هم‌جواری گسلی: از ${report.faultProximity.analyzedEventsCount} رخداد، ${report.faultProximity.within10KmCount} مورد در فاصله کمتر از ۱۰ کیلومتر و ${report.faultProximity.within25KmCount} مورد در فاصله کمتر از ۲۵ کیلومتر از گسل‌ها ثبت شده‌اند.`
                            : 'لایه گسل سفارشی بارگذاری نشده است.',
                        ],
                      },
                      {
                        title: 'نمودار توزیع فراوانی–بزرگا (Gutenberg–Richter FMD)',
                        chartTitle: 'توزیع فراوانی–بزرگا (Gutenberg–Richter FMD)',
                        chartEl: grChartRef.current,
                      },
                      {
                        title: 'نمودار توزیع ژرفای کانونی',
                        chartTitle: 'توزیع ژرفای کانونی زمین‌لرزه‌ها (km)',
                        chartEl: depthChartRef.current,
                      },
                      {
                        title: 'روند زمانی لرزه‌خیزی و بیشینه بزرگا',
                        chartTitle: 'روند زمانی لرزه‌خیزی و بیشینه بزرگا',
                        chartEl: temporalChartRef.current,
                      },
                      {
                        title: 'تراکم فضایی لرزه‌خیزی',
                        chartTitle: 'تراکم فضایی لرزه‌خیزی (شبکه ۰٫۶° × ۰٫۶°)',
                        chartEl: spatialChartRef.current,
                      },
                      {
                        title: 'توزیع لایه‌های عمقی زمین‌لرزه‌ها',
                        table: {
                          headers: ['لایه عمقی', 'بازه عمق', 'تعداد رخداد', 'سهم درصدی'],
                          rtlCols: [0, 1],
                          colWeights: [1.5, 1.3, 1, 1],
                          rows: report.depthBands.map((b) => [
                            b.labelFa,
                            b.rangeLabel,
                            String(b.count),
                            `${b.sharePct}%`,
                          ]),
                        },
                      },
                      {
                        title: 'مقایسه لرزه‌خیزی پهنه‌های لرزه‌زمین‌ساختی ایران',
                        table: {
                          headers: [
                            'پهنه زمین‌ساختی',
                            'تعداد',
                            'M≥3.5',
                            'بیشینه M',
                            'میانگین ژرفا',
                            'نرخ روزانه',
                            'ایستگاه فعال',
                          ],
                          rtlCols: [0],
                          colWeights: [2, 0.8, 0.8, 0.9, 1, 0.9, 1],
                          rows: report.regionalComparisons.map((r) => [
                            r.nameFa,
                            String(r.eventCount),
                            String(r.eventsM35Count),
                            r.maxMagnitude !== null ? `M ${r.maxMagnitude.toFixed(1)}` : '—',
                            r.meanDepthKm !== null ? `${r.meanDepthKm} km` : '—',
                            String(r.dailyRate),
                            `${r.stationsOperational}/${r.stationsTotal}`,
                          ]),
                        },
                      },
                    ],
                    methodologyNoteFa:
                      'مقدار b به روش بیشینه درست‌نمایی آکی (1965) با تصحیح باینینگ و برآورد انحراف معیار شی–بولت محاسبه شده است. انرژی تابشی بر اساس رابطه log10(E)=4.8+1.5M تخمین زده می‌شود.',
                    dataSourceFooterFa: `منبع داده: ${report.dataSourceNameFa}`,
                  })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  محدوده جغرافیایی / پهنه لرزه‌زمین‌ساختی
                </label>
                <select
                  value={regionId}
                  onChange={(e) => setRegionId(e.target.value)}
                  className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
                >
                  <option value="iran_all">{IRAN_ALL_BBOX.nameFa} (۲۴°–۴۰٫۲°N · ۴۳٫۵°–۶۴°E)</option>
                  {SEISMOTECTONIC_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.nameFa}
                    </option>
                  ))}
                  <option value="custom">محدوده جغرافیایی دلخواه (Custom Bounding Box)</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">بازه زمانی مطالعه</label>
                <div className="grid grid-cols-4 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
                  {(
                    [
                      { id: '30d', label: '۳۰ روز' },
                      { id: '90d', label: '۹۰ روز' },
                      { id: '365d', label: '۱ سال' },
                      { id: 'custom', label: 'دلخواه' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setIntervalMode(item.id)}
                      className={`py-1.5 text-xs rounded-lg cursor-pointer transition-colors ${
                        intervalMode === item.id
                          ? 'bg-blue-700 text-white font-semibold'
                          : 'text-slate-600 hover:text-blue-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {regionId === 'custom' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-blue-50">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">حداقل عرض (°N)</label>
                  <input
                    type="number"
                    step="0.2"
                    value={customBBox.minLat}
                    onChange={(e) => setCustomBBox((p) => ({ ...p, minLat: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">حداکثر عرض (°N)</label>
                  <input
                    type="number"
                    step="0.2"
                    value={customBBox.maxLat}
                    onChange={(e) => setCustomBBox((p) => ({ ...p, maxLat: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">حداقل طول (°E)</label>
                  <input
                    type="number"
                    step="0.2"
                    value={customBBox.minLon}
                    onChange={(e) => setCustomBBox((p) => ({ ...p, minLon: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">حداکثر طول (°E)</label>
                  <input
                    type="number"
                    step="0.2"
                    value={customBBox.maxLon}
                    onChange={(e) => setCustomBBox((p) => ({ ...p, maxLon: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-mono-tech"
                  />
                </div>
              </div>
            )}

            {intervalMode === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-blue-50 items-end">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">تاریخ شروع (میلادی)</label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">تاریخ پایان (میلادی)</label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-mono-tech"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runAnalysisQuery(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white py-2 px-4 text-xs font-semibold cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>اعمال بازه سفارشی</span>
                </button>
              </div>
            )}
          </section>

          {error && (
            <div className="seismic-panel rounded-2xl p-4 border-amber-200 bg-amber-50/90 flex items-center gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* KPI Strip */}
          <section className="seismic-panel rounded-2xl overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">کل رخدادهای مشاهده‌شده</span>
                <span className="font-mono-tech text-2xl font-bold text-[#0B1B36]">
                  {report.totalEvents}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  بازه {report.durationDays} روزه
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">بیشینه بزرگا (Max M)</span>
                <span className="font-mono-tech text-2xl font-bold text-amber-700">
                  {report.maxMagnitude !== null ? `M ${report.maxMagnitude.toFixed(1)}` : '—'}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  میانگین: {report.meanMagnitude ?? '—'} · میانه: {report.medianMagnitude ?? '—'}
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">انرژی لرزه‌ای آزادشده</span>
                <span className="font-mono-tech text-xl font-bold text-blue-700">
                  {report.totalRadiatedEnergyLog10J !== null ? `10^${report.totalRadiatedEnergyLog10J} J` : '—'}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">رابطه گوتنبرگ–ریشتر</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">میانگین / میانه ژرفا</span>
                <span className="font-mono-tech text-xl font-bold text-teal-700">
                  {report.meanDepthKm !== null ? `${report.meanDepthKm} km` : '—'}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  میانه عمق: {report.medianDepthKm ?? '—'} km
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">بزرگای تکمیل (M_c)</span>
                <span className="font-mono-tech text-2xl font-bold text-sky-700">
                  {report.gutenbergRichter.completenessMagMc !== null
                    ? report.gutenbergRichter.completenessMagMc.toFixed(1)
                    : '—'}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  روش MAXC ({report.gutenbergRichter.eventsAboveMcCount} رخداد ≥ M_c)
                </span>
              </div>
              <div className="p-4">
                <span className="text-[11px] text-slate-500 block">پارامتر b (Aki–Utsu)</span>
                <span className="font-mono-tech text-xl font-bold text-[#0B1B36]">
                  {report.gutenbergRichter.bValue !== null
                    ? `${report.gutenbergRichter.bValue} ± ${report.gutenbergRichter.bStdErrorShiBolt}`
                    : 'ناکافی'}
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  {report.gutenbergRichter.sufficientForBValue
                    ? `a = ${report.gutenbergRichter.aValue}`
                    : `حداقل ${report.gutenbergRichter.minimumRequiredCount} رخداد نیاز است`}
                </span>
              </div>
            </div>
          </section>

          {/* Scientific Disclaimer on Prediction vs Hazard Assessment */}
          <div className="rounded-2xl border border-blue-200 bg-[#F4F8FF] p-4 flex items-start gap-3 text-xs text-slate-700">
            <BookOpen className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[#0B1B36]">اصل علمی تحلیل لرزه‌ای:</strong>{' '}
              زمین‌لرزه در علوم زمین مدرن در بازه‌های کوتاه‌مدت قابل پیش‌بینی قطعی (Prediction) نیست. این بخش بر پایه کاتالوگ واقعی، توزیع فراوانی–بزرگا (Gutenberg–Richter)، رژیم عمقی و مقایسه نرخ تاریخی به ارزیابی <strong>لرزه‌خیزی مشاهده‌شده و شاخص‌های آماری خطر</strong> می‌پردازد و از تولید هرگونه احتمال ساختگی پرهیز می‌کند.
            </p>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="seismic-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0B1B36]">رابطه فراوانی–بزرگا (Gutenberg–Richter)</span>
                <span className="font-mono-tech text-blue-700">
                  {report.gutenbergRichter.sufficientForBValue ? 'برازش آماری معتبر' : 'نمونه ناکافی برای خط b'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed bg-[#F8FBFF] border border-blue-100 rounded-xl p-2.5">
                {report.gutenbergRichter.statusReasonFa}
              </p>
              <div ref={grChartRef} className="w-full h-[310px]" />
            </section>

            <section className="seismic-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0B1B36]">تحلیل ژرفای کانونی (Depth Distribution)</span>
                <span className="font-mono-tech text-slate-500">{selectedRegion.nameFa}</span>
              </div>
              <div ref={depthChartRef} className="w-full h-[340px]" />
            </section>

            <section className="seismic-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0B1B36]">پایش زمانی نرخ فعالیت و انرژی</span>
                {report.historicalComparison?.baselineLoaded && (
                  <span className="font-mono-tech text-teal-700 font-semibold">
                    مقایسه با نرخ ۳۶۵ روزه:{' '}
                    {report.historicalComparison.rateRatio !== null
                      ? `${report.historicalComparison.rateRatio}×`
                      : '—'}
                  </span>
                )}
              </div>
              {report.historicalComparison?.baselineLoaded && (
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F8FBFF] border border-blue-100 p-2.5 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">نرخ بازه فعال</span>
                    <strong className="font-mono-tech text-blue-700">
                      {report.historicalComparison.activeDailyRate} / روز
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">نرخ مبنای ۳۶۵ روزه</span>
                    <strong className="font-mono-tech text-[#0B1B36]">
                      {report.historicalComparison.baselineDailyRate} / روز
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">بیشینه بزرگای ۳۶۵ روزه</span>
                    <strong className="font-mono-tech text-amber-700">
                      {report.historicalComparison.baselineMaxMag !== null
                        ? `M ${report.historicalComparison.baselineMaxMag.toFixed(1)}`
                        : '—'}
                    </strong>
                  </div>
                </div>
              )}
              <div ref={temporalChartRef} className="w-full h-[300px]" />
            </section>

            <section className="seismic-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0B1B36]">نقشه تراکم فضایی رخدادها</span>
                <span className="font-mono-tech text-slate-500">
                  {report.spatialCells.length} سلول فعال ۰٫۶°
                </span>
              </div>
              <div ref={spatialChartRef} className="w-full h-[340px]" />
            </section>
          </div>

          {/* Active Fault Proximity + Top Events */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 seismic-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-600" />
                  <span>هم‌جواری با گسل‌های فعال (Fault Proximity)</span>
                </h3>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>بارگذاری GeoJSON گسل‌ها</span>
                  <input type="file" accept=".geojson,.json" onChange={handleFaultUpload} className="hidden" />
                </label>
              </div>

              {faultUploadStatus && (
                <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl p-2.5">
                  {faultUploadStatus}
                </p>
              )}

              {!report.faultProximity.faultDatasetLoaded ? (
                <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-4 text-xs text-slate-600 leading-relaxed space-y-2">
                  <p>
                    در حال حاضر هیچ فایل تأییدشده گسل‌های فعال ایران (GeoJSON LineString) در حافظه محلی مرورگر بارگذاری نشده است. سامانه برای حفظ صحت علمی از ترسیم خطوط تقریبی گسل خودداری می‌کند.
                  </p>
                  <p className="text-slate-500">
                    پس از بارگذاری لایه گسل‌های رسمی (مثلاً پایگاه داده گسل‌های کواترنری ایران)، فاصله کانونی هر زمین‌لرزه تا نزدیک‌ترین قطعه گسل به‌صورت خودکار محاسبه می‌شود.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                  <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3">
                    <span className="text-slate-500 block">تعداد عوارض گسل</span>
                    <strong className="font-mono-tech text-lg text-[#0B1B36]">
                      {report.faultProximity.faultFeatureCount}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3">
                    <span className="text-slate-500 block">فاصله ≤ ۱۰ km تا گسل</span>
                    <strong className="font-mono-tech text-lg text-amber-700">
                      {report.faultProximity.within10KmCount} رخداد
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3">
                    <span className="text-slate-500 block">فاصله ≤ ۲۵ km / ۵۰ km</span>
                    <strong className="font-mono-tech text-base text-blue-700">
                      {report.faultProximity.within25KmCount} / {report.faultProximity.within50KmCount}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3">
                    <span className="text-slate-500 block">میانگین / کمینه فاصله</span>
                    <strong className="font-mono-tech text-base text-teal-700">
                      {report.faultProximity.meanNearestDistKm ?? '—'} / {report.faultProximity.minNearestDistKm ?? '—'} km
                    </strong>
                  </div>
                </div>
              )}
            </section>

            <section className="lg:col-span-7 seismic-panel rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B1B36]">شاخص‌ترین رخدادهای محدوده انتخابی</h3>
                <span className="text-[11px] font-mono-tech text-slate-500">Top {topEventsInRegion.length}</span>
              </div>
              <div className="divide-y divide-blue-50 max-h-[260px] overflow-y-auto">
                {topEventsInRegion.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">رخدادی در این محدوده ثبت نشده است.</div>
                ) : (
                  topEventsInRegion.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F4F8FF] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0B1B36] truncate">{ev.place}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {ev.provinceFa || 'ایران'} · عمق {ev.depthKm} km · {formatPersianDateTime(ev.originTime)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-tech font-bold text-amber-700">M {ev.magnitude.toFixed(1)}</span>
                        {ev.magnitude >= 4.5 && (
                          <button
                            type="button"
                            onClick={() => {
                              setLocalOmoriEvent(ev);
                              setSubTab('omori');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            title="تخمین نرخ پس‌لرزه در شعاع ۱۰۰ کیلومتری (قانون اموری)"
                          >
                            <TrendingDown className="w-3 h-3" />
                            <span>اموری</span>
                          </button>
                        )}
                        {onFocusEventOnMap && (
                          <button
                            type="button"
                            onClick={() => onFocusEventOnMap(ev, '3d')}
                            className="p-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer"
                            title="نمایش در نقشه سه‌بعدی"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* 8 Seismotectonic Zones Observed Activity Table */}
          <section className="seismic-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-100 bg-[#F8FBFF] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1B36]">
                  مقایسه لرزه‌خیزی مشاهده‌شده در ۸ پهنه لرزه‌زمین‌ساختی ایران
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  مقادیر تماماً برگرفته از رخدادهای واقعی ثبت‌شده در بازه زمانی انتخابی است (بدون نرخ پیش‌بینی ساختگی)
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
                  <tr>
                    <th className="py-3 px-4 font-semibold">پهنه لرزه‌زمین‌ساختی</th>
                    <th className="py-3 px-4 font-semibold">سامانه گسلی شاخص</th>
                    <th className="py-3 px-4 font-semibold">کل رخدادها</th>
                    <th className="py-3 px-4 font-semibold">M ≥ 3.5 / 4.5</th>
                    <th className="py-3 px-4 font-semibold">بیشینه بزرگا</th>
                    <th className="py-3 px-4 font-semibold">انرژی (log₁₀ J)</th>
                    <th className="py-3 px-4 font-semibold">نرخ روزانه</th>
                    <th className="py-3 px-4 font-semibold">ایستگاه‌های FDSN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-50">
                  {report.regionalComparisons.map((z) => (
                    <tr
                      key={z.regionId}
                      onClick={() => setRegionId(z.regionId)}
                      className={`hover:bg-[#F4F8FF] cursor-pointer transition-colors ${
                        regionId === z.regionId ? 'bg-sky-50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-[#0B1B36]">{z.nameFa}</td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">{z.faultSystemFa}</td>
                      <td className="py-3 px-4 font-mono-tech font-bold text-blue-700">{z.eventCount}</td>
                      <td className="py-3 px-4 font-mono-tech text-slate-700">
                        {z.eventsM35Count} / {z.eventsM45Count}
                      </td>
                      <td className="py-3 px-4 font-mono-tech font-semibold text-amber-700">
                        {z.maxMagnitude !== null ? `M ${z.maxMagnitude.toFixed(1)}` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono-tech text-slate-700">
                        {z.releasedEnergyLog10J ?? '—'}
                      </td>
                      <td className="py-3 px-4 font-mono-tech text-slate-700">{z.dailyRate}</td>
                      <td className="py-3 px-4 font-mono-tech text-teal-700">
                        {z.stationsOperational} فعال از {z.stationsTotal}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mandatory Scientific & Methodological Transparency Panel */}
          <section className="seismic-panel rounded-2xl p-6 space-y-4 bg-[#F8FBFF]">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
              <FileCheck2 className="w-4 h-4 text-blue-700" />
              <span>گزارش شفافیت روش‌شناسی و عدم قطعیت تحلیل (Methodological Transparency)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
                <div className="font-bold text-blue-800">۱. منبع و پوشش داده</div>
                <p className="text-slate-600 leading-relaxed">
                  منبع: {report.dataSourceNameFa}. پوشش کاتالوگ جهانی USGS در فلات ایران عمدتاً برای زمین‌لرزه‌های با بزرگای M ≥ 2.5 تا M ≥ 3.8 کامل است و ریزلرزه‌های محلی تنها در شبکه‌های ملی ثبت می‌شوند.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
                <div className="font-bold text-blue-800">۲. محدوده مکانی و بازه زمانی</div>
                <p className="text-slate-600 leading-relaxed font-mono-tech">
                  {report.region.nameFa} ({report.region.minLat}°–{report.region.maxLat}°N, {report.region.minLon}°–{report.region.maxLon}°E) · مدت {report.durationDays} روز
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
                <div className="font-bold text-blue-800">۳. روش محاسبه و معادلات</div>
                <p className="text-slate-600 leading-relaxed">
                  بزرگای تکمیل M_c با روش Maximum Curvature (Wiemer &amp; Wyss)، شیب b با حداکثر درست‌نمایی Aki–Utsu (1965)، خطای استاندارد Shi &amp; Bolt (1982) و انرژی تابشی با log₁₀(E_s) = 1.5M + 4.8.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
                <div className="font-bold text-blue-800">۴. فرض‌های کلیدی</div>
                <p className="text-slate-600 leading-relaxed">
                  پویش یکنواخت شبکه در بازه مطالعه، عدم خوشه‌زدایی پسلرزه‌ها (Declustering) مگر در گزارش تفکیک نرخ تاریخی، و یکنواختی نسبی مقیاس‌های بزرگای گزارش‌شده.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1 md:col-span-2">
                <div className="font-bold text-amber-800">۵. محدودیت‌ها و حدود عدم قطعیت</div>
                <p className="text-slate-600 leading-relaxed">
                  در بازه‌های کوتاه یا مناطق با تعداد رخداد N(M ≥ M_c) &lt; 25 مقدار b محاسبه نمی‌شود. عدم قطعیت عمق کانونی در شبکه‌های دورلرزه (Teleseismic) معمولاً بین ۵ تا ۱۵ کیلومتر است. این گزارش شاخص آماری وضعیت گذشته/حال است و پیش‌بینی زمان زلزله آینده محسوب نمی‌شود.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
