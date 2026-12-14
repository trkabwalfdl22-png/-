import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Compass,
  Download,
  FileCheck2,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { IRAN_CITIES_DATABASE } from '../data/iranCities';
import {
  buildOmoriAnalysisReport,
  formatOmoriForecastCsv,
  REASENBERG_JONES_GENERIC,
} from '../services/omoriEngine';
import { fetchEventsData } from '../services/publicSeismicClient';
import type {
  EarthquakeEvent,
  OmoriAnalysisReport,
  OmoriMainshockSpec,
} from '../types/seismic';
import { formatPersianDateTime, getMagnitudeStyle } from '../utils/formatters';
import {
  type PlotlyData,
  type PlotlyLayout,
  purgePlotlyChart,
  renderPlotlyChart,
} from '../utils/plotlyLoader';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface OmoriAftershockViewProps {
  initialMainshock?: EarthquakeEvent | null;
  onFocusEventOnMap?: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
}

const MAJOR_SCENARIO_CITY_IDS = new Set([
  'tehran',
  'karaj',
  'qazvin',
  'tabriz',
  'khoy',
  'urmia',
  'isfahan',
  'shiraz',
  'mashhad',
  'ahvaz',
  'kerman',
  'bam',
  'bandarabbas',
  'zahedan',
  'rasht',
  'sari',
  'kermanshah',
  'sanandaj',
  'hamadan',
  'yazd',
  'bushehr',
  'qom',
  'ilam',
  'birjand',
  'semnan',
]);

const MAJOR_PRESET_CITIES = IRAN_CITIES_DATABASE.filter((c) =>
  MAJOR_SCENARIO_CITY_IDS.has(c.id)
);

function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function kmToCircleCoords(
  centerLat: number,
  centerLon: number,
  radiusKm: number,
  steps = 72
): { lons: number[]; lats: number[] } {
  const lons: number[] = [];
  const lats: number[] = [];
  const cosLat = Math.max(0.25, Math.cos((centerLat * Math.PI) / 180));
  const dLat = radiusKm / 110.57;
  const dLon = radiusKm / (111.32 * cosLat);
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    lats.push(centerLat + dLat * Math.sin(theta));
    lons.push(centerLon + dLon * Math.cos(theta));
  }
  return { lons, lats };
}

export const OmoriAftershockView: React.FC<OmoriAftershockViewProps> = ({
  initialMainshock,
  onFocusEventOnMap,
}) => {
  const RADIUS_KM = 100;

  const [mode, setMode] = useState<'observed' | 'hypothetical'>('observed');
  const [majorCatalog, setMajorCatalog] = useState<EarthquakeEvent[]>([]);
  const [selectedMainshockId, setSelectedMainshockId] = useState<string>(
    initialMainshock?.id || ''
  );
  const [catalogLoading, setCatalogLoading] = useState(false);

  // Hypothetical scenario controls
  const [hypoCityId, setHypoCityId] = useState<string>(MAJOR_PRESET_CITIES[0]?.id || '');
  const [hypoLat, setHypoLat] = useState<number>(MAJOR_PRESET_CITIES[0]?.lat || 35.6892);
  const [hypoLon, setHypoLon] = useState<number>(MAJOR_PRESET_CITIES[0]?.lon || 51.389);
  const [hypoPlace, setHypoPlace] = useState<string>(
    MAJOR_PRESET_CITIES[0] ? `${MAJOR_PRESET_CITIES[0].nameFa} (سناریو)` : 'تهران (سناریو)'
  );
  const [hypoMag, setHypoMag] = useState<number>(6.2);
  const [hypoDepth, setHypoDepth] = useState<number>(12);

  // Surrounding 100-km catalog for selected real mainshock
  const [surroundingEvents, setSurroundingEvents] = useState<EarthquakeEvent[]>([]);
  const [sequenceLoading, setSequenceLoading] = useState(false);
  const [sequenceError, setSequenceError] = useState<string | null>(null);

  // Omori calibration settings
  const [targetCutOffMag, setTargetCutOffMag] = useState<number>(3.5);
  const [manualOverride, setManualOverride] = useState<boolean>(false);
  const [manualP, setManualP] = useState<number>(REASENBERG_JONES_GENERIC.pExponent);
  const [manualC, setManualC] = useState<number>(REASENBERG_JONES_GENERIC.cDays);
  const [manualB, setManualB] = useState<number>(REASENBERG_JONES_GENERIC.bValue);
  const [manualARJ, setManualARJ] = useState<number>(REASENBERG_JONES_GENERIC.aRJ);

  const decayChartRef = useRef<HTMLDivElement | null>(null);
  const cumulativeChartRef = useRef<HTMLDivElement | null>(null);
  const spatialChartRef = useRef<HTMLDivElement | null>(null);

  // Load 1-year catalog of M >= 4.5 earthquakes across Iran to populate real mainshock selector
  const loadMajorCatalog = async (forceRefresh = false) => {
    setCatalogLoading(true);
    try {
      const res = await fetchEventsData({
        window: '365d',
        minMag: 4.5,
        limit: 400,
        forceRefresh,
      });
      const sorted = [...res.events].sort((a, b) => {
        if (Math.abs(b.magnitude - a.magnitude) >= 0.4) return b.magnitude - a.magnitude;
        return Date.parse(b.originTime) - Date.parse(a.originTime);
      });
      if (initialMainshock && !sorted.some((e) => e.id === initialMainshock.id)) {
        sorted.unshift(initialMainshock);
      }
      setMajorCatalog(sorted);
      if (initialMainshock) {
        setSelectedMainshockId(initialMainshock.id);
      } else if (sorted.length > 0 && !selectedMainshockId) {
        setSelectedMainshockId(sorted[0].id);
      }
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    void loadMajorCatalog(false);
  }, []);

  useEffect(() => {
    if (initialMainshock) {
      setMode('observed');
      setSelectedMainshockId(initialMainshock.id);
      setMajorCatalog((prev) =>
        prev.some((e) => e.id === initialMainshock.id) ? prev : [initialMainshock, ...prev]
      );
    }
  }, [initialMainshock?.id]);

  const activeMainshockEvent = useMemo(() => {
    return majorCatalog.find((e) => e.id === selectedMainshockId) || majorCatalog[0] || null;
  }, [majorCatalog, selectedMainshockId]);

  // Fetch all events in +/- window within 100-km bounding box around the selected real mainshock
  useEffect(() => {
    if (mode !== 'observed' || !activeMainshockEvent) return;
    let cancelled = false;

    const loadSequence = async () => {
      setSequenceLoading(true);
      setSequenceError(null);
      try {
        const mainMs = Date.parse(activeMainshockEvent.originTime);
        const startMs = mainMs - 30 * 86_400_000;
        const endMs = Math.min(Date.now(), mainMs + 90 * 86_400_000);
        const latPad = RADIUS_KM / 110.57 + 0.08;
        const lonPad =
          RADIUS_KM / (111.32 * Math.max(0.3, Math.cos((activeMainshockEvent.latitude * Math.PI) / 180))) +
          0.08;

        const res = await fetchEventsData({
          startIso: new Date(startMs).toISOString(),
          endIso: new Date(endMs).toISOString(),
          bbox: {
            minLat: Number((activeMainshockEvent.latitude - latPad).toFixed(3)),
            maxLat: Number((activeMainshockEvent.latitude + latPad).toFixed(3)),
            minLon: Number((activeMainshockEvent.longitude - lonPad).toFixed(3)),
            maxLon: Number((activeMainshockEvent.longitude + lonPad).toFixed(3)),
          },
          limit: 1500,
        });

        if (cancelled) return;
        setSurroundingEvents(res.events);
        if (res.error && res.events.length === 0) {
          setSequenceError(res.error);
        }
      } catch (err) {
        if (!cancelled) {
          setSequenceError(
            err instanceof Error ? err.message : 'خطا در دریافت توالی پس‌لرزه‌های شعاع ۱۰۰ کیلومتر'
          );
        }
      } finally {
        if (!cancelled) setSequenceLoading(false);
      }
    };

    void loadSequence();
    return () => {
      cancelled = true;
    };
  }, [mode, activeMainshockEvent?.id]);

  const activeMainshockSpec: OmoriMainshockSpec = useMemo(() => {
    if (mode === 'hypothetical' || !activeMainshockEvent) {
      return {
        id: 'HYPOTHETICAL_MAINSHOCK',
        isHypothetical: true,
        place: hypoPlace,
        provinceFa: 'سناریوی تحلیلی',
        magnitude: hypoMag,
        depthKm: hypoDepth,
        latitude: hypoLat,
        longitude: hypoLon,
        originTime: new Date().toISOString(),
      };
    }
    return {
      id: activeMainshockEvent.id,
      isHypothetical: false,
      place: activeMainshockEvent.place,
      provinceFa: activeMainshockEvent.provinceFa,
      magnitude: activeMainshockEvent.magnitude,
      depthKm: activeMainshockEvent.depthKm,
      latitude: activeMainshockEvent.latitude,
      longitude: activeMainshockEvent.longitude,
      originTime: activeMainshockEvent.originTime,
    };
  }, [mode, activeMainshockEvent, hypoPlace, hypoMag, hypoDepth, hypoLat, hypoLon]);

  const report: OmoriAnalysisReport = useMemo(() => {
    return buildOmoriAnalysisReport({
      mainshock: activeMainshockSpec,
      surroundingEvents: mode === 'observed' ? surroundingEvents : [],
      radiusKm: RADIUS_KM,
      targetCutOffMag,
      observationWindowDays: 90,
      backgroundWindowDays: 30,
      manualOverrides: {
        enabled: manualOverride,
        p: manualP,
        c: manualC,
        bValue: manualB,
        aRJ: manualARJ,
      },
    });
  }, [
    activeMainshockSpec,
    mode,
    surroundingEvents,
    targetCutOffMag,
    manualOverride,
    manualP,
    manualC,
    manualB,
    manualARJ,
  ]);

  // Sync manual sliders whenever automatic fit updates while not in manual override
  const applyCurrentFitToSliders = () => {
    setManualP(report.parameters.p);
    setManualC(report.parameters.c);
    setManualB(report.parameters.bValue);
    setManualARJ(report.parameters.aRJ);
    setManualOverride(true);
  };

  // Render Plotly Charts
  useEffect(() => {
    const baseLayout: PlotlyLayout = {
      paper_bgcolor: 'rgba(255,255,255,0)',
      plot_bgcolor: '#F8FBFF',
      font: { family: 'JetBrains Mono, Vazirmatn, sans-serif', color: '#1E3A5F', size: 11 },
      margin: { t: 38, r: 24, b: 48, l: 56 },
      xaxis: { gridcolor: 'rgba(29,78,216,0.08)', zerolinecolor: 'rgba(29,78,216,0.16)' },
      yaxis: { gridcolor: 'rgba(29,78,216,0.08)', zerolinecolor: 'rgba(29,78,216,0.16)' },
    };

    // 1. Decay Curve n(t) = K / (t + c)^p
    if (decayChartRef.current && report.rateBins.length > 0) {
      const bins = report.rateBins;
      const traces: PlotlyData[] = [
        {
          x: bins.map((b) => b.tMidDays),
          y: bins.map((b) => b.rateUpper95),
          type: 'scatter',
          mode: 'lines',
          line: { width: 0 },
          showlegend: false,
          hoverinfo: 'skip',
        },
        {
          x: bins.map((b) => b.tMidDays),
          y: bins.map((b) => b.rateLower95),
          type: 'scatter',
          mode: 'lines',
          fill: 'tonexty',
          fillcolor: 'rgba(2, 132, 199, 0.12)',
          line: { width: 0 },
          name: 'باند اطمینان ۹۵٪ پواسون',
        },
        {
          x: bins.map((b) => b.tMidDays),
          y: bins.map((b) => b.modeledRatePerDay),
          type: 'scatter',
          mode: 'lines',
          name: `منحنی اموری–اوتسو (p=${report.parameters.p})`,
          line: { color: '#1D4ED8', width: 2.5 },
        },
      ];

      if (!report.mainshock.isHypothetical) {
        const obsBins = bins.filter((b) => b.observedRatePerDay > 0);
        if (obsBins.length > 0) {
          traces.push({
            x: obsBins.map((b) => b.tMidDays),
            y: obsBins.map((b) => b.observedRatePerDay),
            type: 'scatter',
            mode: 'markers',
            name: `نرخ مشاهده‌شده (M ≥ ${report.targetCutOffMag.toFixed(1)})`,
            marker: { color: '#D97706', size: 8, symbol: 'circle' },
          });
        }
        if (report.backgroundDailyRateBefore > 0) {
          traces.push({
            x: [bins[0].tMidDays, bins[bins.length - 1].tMidDays],
            y: [report.backgroundDailyRateBefore, report.backgroundDailyRateBefore],
            type: 'scatter',
            mode: 'lines',
            name: 'نرخ زمینه پیش از زلزله اصلی',
            line: { color: '#0D9488', width: 1.5, dash: 'dot' },
          });
        }
      }

      void renderPlotlyChart(decayChartRef.current, traces, {
        ...baseLayout,
        title: {
          text: `نرخ واپاشی پس‌لرزه‌ها n(t) در شعاع ${RADIUS_KM} کیلومتر`,
          font: { size: 12, color: '#0B1B36' },
        },
        xaxis: {
          ...baseLayout.xaxis,
          type: 'log',
          title: { text: 'زمان سپری‌شده پس از زلزله اصلی (روز — مقیاس لگاریتمی)' },
        },
        yaxis: {
          ...baseLayout.yaxis,
          type: 'log',
          title: { text: 'نرخ وقوع (رخداد / روز)' },
        },
        legend: { orientation: 'h', y: -0.24 },
      });
    }

    // 2. Cumulative Aftershock Count N(t)
    if (cumulativeChartRef.current && report.cumulativeSeries.length > 0) {
      const series = report.cumulativeSeries;
      const traces: PlotlyData[] = [
        {
          x: series.map((s) => s.daysSinceMainshock),
          y: series.map((s) => s.modeledCumulative),
          type: 'scatter',
          mode: 'lines',
          name: 'پیش‌بینی تجمعی اموری N(t)',
          line: { color: '#0284C7', width: 2.4 },
        },
      ];

      if (!report.mainshock.isHypothetical) {
        const obsPts = series.filter((s) => s.observedCumulative !== null);
        if (obsPts.length > 0) {
          traces.push({
            x: obsPts.map((s) => s.daysSinceMainshock),
            y: obsPts.map((s) => s.observedCumulative as number),
            type: 'scatter',
            mode: 'lines+markers',
            name: 'تعداد تجمعی ثبت‌شده',
            line: { color: '#D97706', width: 2, shape: 'hv' },
            marker: { size: 4 },
          });
        }
      }

      void renderPlotlyChart(cumulativeChartRef.current, traces, {
        ...baseLayout,
        title: {
          text: `تعداد تجمعی پس‌لرزه‌ها N(t) با آستانه M ≥ ${report.targetCutOffMag.toFixed(1)}`,
          font: { size: 12, color: '#0B1B36' },
        },
        xaxis: {
          ...baseLayout.xaxis,
          title: { text: 'روز پس از زلزله اصلی' },
        },
        yaxis: {
          ...baseLayout.yaxis,
          title: { text: 'تعداد تجمعی پس‌لرزه' },
        },
        legend: { orientation: 'h', y: -0.22 },
      });
    }

    // 3. Spatial 100 km Ring Scatter
    if (spatialChartRef.current) {
      const circle100 = kmToCircleCoords(
        report.mainshock.latitude,
        report.mainshock.longitude,
        RADIUS_KM
      );
      const circle50 = kmToCircleCoords(
        report.mainshock.latitude,
        report.mainshock.longitude,
        50
      );

      const traces: PlotlyData[] = [
        {
          x: circle100.lons,
          y: circle100.lats,
          type: 'scatter',
          mode: 'lines',
          name: 'مرز شعاع ۱۰۰ کیلومتر',
          line: { color: '#1D4ED8', width: 1.8, dash: 'dash' },
          hoverinfo: 'skip',
        },
        {
          x: circle50.lons,
          y: circle50.lats,
          type: 'scatter',
          mode: 'lines',
          name: 'شعاع ۵۰ کیلومتر',
          line: { color: '#0284C7', width: 1.1, dash: 'dot' },
          hoverinfo: 'skip',
        },
        {
          x: [report.mainshock.longitude],
          y: [report.mainshock.latitude],
          type: 'scatter',
          mode: 'markers',
          name: `زلزله اصلی (M ${report.mainshock.magnitude.toFixed(1)})`,
          marker: { color: '#DC2626', size: 15, symbol: 'star', line: { color: '#FFFFFF', width: 1 } },
          text: [`${report.mainshock.place}<br>M ${report.mainshock.magnitude.toFixed(1)}`],
        },
      ];

      if (report.aftershocks.length > 0) {
        traces.push({
          x: report.aftershocks.map((a) => a.event.longitude),
          y: report.aftershocks.map((a) => a.event.latitude),
          type: 'scatter',
          mode: 'markers',
          name: `پس‌لرزه‌های ثبت‌شده (${report.aftershocks.length})`,
          text: report.aftershocks.map(
            (a) =>
              `M ${a.event.magnitude.toFixed(1)} · فاصله ${a.distanceKm} km<br>+${a.elapsedDays.toFixed(1)} روز · ${a.event.place}`
          ),
          marker: {
            size: report.aftershocks.map((a) => Math.max(7, a.event.magnitude * 2.7)),
            color: report.aftershocks.map((a) => a.elapsedDays),
            colorscale: [
              [0, '#D97706'],
              [0.35, '#0284C7'],
              [1, '#0D9488'],
            ],
            showscale: true,
            colorbar: { title: { text: 'روز' }, thickness: 10 },
            line: { color: '#FFFFFF', width: 0.8 },
          },
        });
      }

      const cosLat = Math.max(0.3, Math.cos((report.mainshock.latitude * Math.PI) / 180));
      const dLatView = (RADIUS_KM * 1.18) / 110.57;
      const dLonView = (RADIUS_KM * 1.18) / (111.32 * cosLat);

      void renderPlotlyChart(spatialChartRef.current, traces, {
        ...baseLayout,
        title: {
          text: `توزیع فضایی پس‌لرزه‌ها در شعاع ${RADIUS_KM} کیلومتری`,
          font: { size: 12, color: '#0B1B36' },
        },
        xaxis: {
          ...baseLayout.xaxis,
          title: { text: 'طول جغرافیایی (°E)' },
          range: [report.mainshock.longitude - dLonView, report.mainshock.longitude + dLonView],
        },
        yaxis: {
          ...baseLayout.yaxis,
          title: { text: 'عرض جغرافیایی (°N)' },
          range: [report.mainshock.latitude - dLatView, report.mainshock.latitude + dLatView],
          scaleanchor: 'x',
          scaleratio: 1 / cosLat,
        },
        legend: { orientation: 'h', y: -0.22 },
      });
    }

    return () => {
      purgePlotlyChart(decayChartRef.current);
      purgePlotlyChart(cumulativeChartRef.current);
      purgePlotlyChart(spatialChartRef.current);
    };
  }, [report]);

  const prob7dM4 = report.probabilityMatrix.find((r) => r.targetMag === 4.0);
  const prob30dM5 = report.probabilityMatrix.find((r) => r.targetMag === 5.0);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Control & Calibration Header */}
      <section className="seismic-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#0B1B36] flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-700" />
              <span>مدل‌سازی قانون اموری–اوتسو (Modified Omori–Utsu Law) در شعاع ۱۰۰ کیلومتر</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>تخمین نرخ واپاشی پس‌لرزه‌ها n(t) = K / (t + c)^p</span>
              <span aria-hidden="true">·</span>
              <span>پایش کانون در شعاع ۱۰۰ کیلومتری</span>
              <span aria-hidden="true">·</span>
              <span>محاسبه احتمال پواسون رزنبرگ–جونز</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#F4F8FF] border border-blue-100 p-1">
              <button
                type="button"
                onClick={() => setMode('observed')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'observed'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-blue-700'
                }`}
              >
                زلزله‌های واقعی ثبت‌شده
              </button>
              <button
                type="button"
                onClick={() => setMode('hypothetical')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'hypothetical'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-blue-700'
                }`}
              >
                شبیه‌ساز سناریوی زلزله بزرگ
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReportExportButtons
                compact
                buildSpec={(): StructuredReportSpec => ({
                  filenameBase: `seismo-iran-omori-${report.mainshock.id}`,
                  titleFa: `گزارش تحلیل قانون اموری–اوتسو و پس‌لرزه‌ها — M ${report.mainshock.magnitude.toFixed(1)}`,
                  subtitleFa:
                    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                  metaLines: [
                    `زلزله اصلی: ${report.mainshock.place} (${report.mainshock.latitude.toFixed(3)}°N, ${report.mainshock.longitude.toFixed(3)}°E · ژرفا ${report.mainshock.depthKm} km)`,
                    `نوع تحلیل: ${report.mainshock.isHypothetical ? 'سناریوی شبیه‌سازی‌شده' : 'رخداد ثبت‌شده'} · شعاع بررسی: ${RADIUS_KM} km · آستانه بزرگا: M ≥ ${report.targetCutOffMag.toFixed(1)}`,
                    `زمان وقوع مبنا: ${formatPersianDateTime(report.mainshock.originTime)} · تاریخ گزارش: ${formatPersianDateTime(new Date().toISOString())}`,
                  ],
                  kpis: [
                    {
                      label: 'نرخ کنونی پس‌لرزه',
                      value: `${report.currentModeledRatePerDay} / روز`,
                      sub: `پس از ${report.elapsedDaysNow.toFixed(2)} روز`,
                      tone: 'blue',
                    },
                    {
                      label: 'بیشترین پس‌لرزه (قانون بت)',
                      value: `M ${report.bathExpectedMaxAftershockMag.toFixed(1)}`,
                      sub:
                        report.observedMaxAftershockMag !== null
                          ? `ثبت‌شده: M ${report.observedMaxAftershockMag.toFixed(1)}`
                          : 'انتظار آماری (ΔM ≈ 1.2)',
                      tone: 'amber',
                    },
                    {
                      label: 'پس‌لرزه‌های ثبت‌شده ۱۰۰km',
                      value: report.mainshock.isHypothetical
                        ? 'سناریو'
                        : `${report.observedAftershocksCount}`,
                      sub: `M ≥ ${report.targetCutOffMag.toFixed(1)}: ${report.observedAftershocksAboveTargetCount}`,
                      tone: 'navy',
                    },
                    {
                      label: 'پارامترهای اموری (K, c, p)',
                      value: `K=${report.parameters.K.toFixed(1)} · p=${report.parameters.p.toFixed(2)}`,
                      sub: `c=${report.parameters.c.toFixed(3)}d · b=${report.parameters.bValue.toFixed(2)}`,
                      tone: 'teal',
                    },
                  ],
                  sections: [
                    {
                      title: 'توصیف کالیبراسیون و نرخ واپاشی اموری–اوتسو',
                      bullets: [
                        `روش کالیبراسیون مدل: ${report.parameters.calibrationNoteFa}`,
                        `نرخ مدل‌شده در ۲۴ ساعت اول: ${report.rateAt24hPerDay} رخداد/روز · در روز هفتم: ${report.rateAt7dPerDay} رخداد/روز · در روز سی‌ام: ${report.rateAt30dPerDay} رخداد/روز.`,
                        report.rateElevationRatioNow !== null
                          ? `نسبت نرخ فعلی پس‌لرزه به لرزه‌خیزی زمینه پیش از زلزله اصلی: ${report.rateElevationRatioNow} برابر.`
                          : 'مدل نرخ زمینه در سناریو بر اساس پارامترهای رزنبرگ–جونز کالیبره شده است.',
                      ],
                    },
                    {
                      title: 'منحنی واپاشی نرخ پس‌لرزه n(t)',
                      chartTitle: `نرخ واپاشی پس‌لرزه‌ها n(t) در شعاع ${RADIUS_KM} کیلومتر`,
                      chartEl: decayChartRef.current,
                    },
                    {
                      title: 'تعداد تجمعی پس‌لرزه‌ها N(t)',
                      chartTitle: `تعداد تجمعی پس‌لرزه‌ها N(t) با آستانه M ≥ ${report.targetCutOffMag.toFixed(1)}`,
                      chartEl: cumulativeChartRef.current,
                    },
                    {
                      title: 'توزیع فضایی پس‌لرزه‌ها در شعاع ۱۰۰ کیلومتر',
                      chartTitle: `توزیع فضایی پس‌لرزه‌ها در شعاع ${RADIUS_KM} کیلومتری`,
                      chartEl: spatialChartRef.current,
                    },
                    {
                      title: 'ماتریس احتمال وقوع پس‌لرزه بر حسب بزرگا و بازه زمانی',
                      table: {
                        headers: [
                          'آستانه بزرگا',
                          'انتظار ۲۴س',
                          'احتمال ۲۴س',
                          'انتظار ۷ روز',
                          'احتمال ۷ روز',
                          'انتظار ۳۰ روز',
                          'احتمال ۳۰ روز',
                          'احتمال ۹۰ روز',
                        ],
                        rtlCols: [0],
                        colWeights: [1.3, 1, 1, 1, 1, 1, 1, 1],
                        rows: report.probabilityMatrix.map((r) => [
                          r.labelFa,
                          String(r.expectedCount24h),
                          `${r.prob24hPct}%`,
                          String(r.expectedCount7d),
                          `${r.prob7dPct}%`,
                          String(r.expectedCount30d),
                          `${r.prob30dPct}%`,
                          `${r.prob90dPct}%`,
                        ]),
                      },
                    },
                    ...(report.aftershocks.length > 0
                      ? [
                          {
                            title: `فهرست پس‌لرزه‌های ثبت‌شده در شعاع ${RADIUS_KM} کیلومتر (${report.aftershocks.length} مورد)`,
                            table: {
                              headers: ['موقعیت', 'بزرگا', 'ژرفا (km)', 'فاصله (km)', 'سپری‌شده', 'زمان وقوع'],
                              rtlCols: [0, 5],
                              colWeights: [2.1, 0.8, 0.9, 0.9, 1, 1.5],
                              rows: report.aftershocks.slice(0, 40).map((a) => [
                                a.event.place,
                                `M ${a.event.magnitude.toFixed(1)}`,
                                String(a.event.depthKm),
                                String(a.distanceKm),
                                `+${a.elapsedDays.toFixed(1)}d`,
                                formatPersianDateTime(a.event.originTime),
                              ]),
                            },
                          },
                        ]
                      : []),
                  ],
                  methodologyNoteFa:
                    'برآورد نرخ بر اساس قانون اصلاح‌شده اموری–اوتسو n(t)=K/(t+c)^p همراه با احتمال پواسونی P(N≥1)=1−exp(−Λ) و مدل جنریک رزنبرگ–جونز برای فلات ایران انجام شده است.',
                  dataSourceFooterFa: 'کاتالوگ USGS FDSNWS · مدل Omori-Utsu 100km',
                })}
              />
              <button
                type="button"
                onClick={() =>
                  downloadCsvFile(
                    `omori_100km_${report.mainshock.id}.csv`,
                    formatOmoriForecastCsv(report)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1.5 text-[11px] font-semibold text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>خروجی CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mainshock Picker or Hypothetical Parameters */}
        {mode === 'observed' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-6">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                انتخاب زمین‌لرزه اصلی (M ≥ 4.5 ثبت‌شده در کاتالوگ ۳۶۵ روزه ایران)
              </label>
              <select
                value={selectedMainshockId}
                onChange={(e) => setSelectedMainshockId(e.target.value)}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
              >
                {majorCatalog.length === 0 ? (
                  <option value="">در حال دریافت فهرست زمین‌لرزه‌های شاخص...</option>
                ) : (
                  majorCatalog.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      M {ev.magnitude.toFixed(1)} · {ev.provinceFa || 'ایران'} · {ev.place} (
                      {formatPersianDateTime(ev.originTime)})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                آستانه بزرگای هدف پس‌لرزه‌ها
              </label>
              <div className="grid grid-cols-4 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
                {[2.5, 3.0, 3.5, 4.0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTargetCutOffMag(m)}
                    className={`py-1.5 text-xs font-mono-tech rounded-lg cursor-pointer transition-colors ${
                      targetCutOffMag === m
                        ? 'bg-blue-700 text-white font-semibold'
                        : 'text-slate-600 hover:text-blue-700'
                    }`}
                  >
                    M≥{m.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadMajorCatalog(true)}
                disabled={catalogLoading || sequenceLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${catalogLoading || sequenceLoading ? 'animate-spin' : ''}`}
                />
                <span>{sequenceLoading ? 'در حال واکشی شعاع ۱۰۰km...' : 'بروزرسانی کاتالوگ'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                شهر / کانون مرجع سناریو
              </label>
              <select
                value={hypoCityId}
                onChange={(e) => {
                  const c = MAJOR_PRESET_CITIES.find((item) => item.id === e.target.value);
                  setHypoCityId(e.target.value);
                  if (c) {
                    setHypoLat(c.lat);
                    setHypoLon(c.lon);
                    setHypoPlace(`${c.nameFa} (سناریوی فرضی)`);
                  }
                }}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
              >
                {MAJOR_PRESET_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameFa} — استان {c.provinceFa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                بزرگای زلزله اصلی (Mw)
              </label>
              <input
                type="number"
                step="0.1"
                min="4.5"
                max="8.2"
                value={hypoMag}
                onChange={(e) => setHypoMag(Math.max(4.5, Math.min(8.2, Number(e.target.value) || 6.0)))}
                className="w-full rounded-xl border border-blue-200 px-3 py-2 text-xs font-mono-tech tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                ژرفا (km)
              </label>
              <input
                type="number"
                step="1"
                min="2"
                max="100"
                value={hypoDepth}
                onChange={(e) => setHypoDepth(Math.max(2, Math.min(100, Number(e.target.value) || 12)))}
                className="w-full rounded-xl border border-blue-200 px-3 py-2 text-xs font-mono-tech tabular-nums"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                آستانه بزرگای هدف پس‌لرزه‌ها
              </label>
              <div className="grid grid-cols-4 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
                {[2.5, 3.0, 3.5, 4.0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTargetCutOffMag(m)}
                    className={`py-1.5 text-xs font-mono-tech rounded-lg cursor-pointer transition-colors ${
                      targetCutOffMag === m
                        ? 'bg-blue-700 text-white font-semibold'
                        : 'text-slate-600 hover:text-blue-700'
                    }`}
                  >
                    M≥{m.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Calibration Bar (Automatic MLE / RJ Prior vs Manual Tuning) */}
        <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <SlidersHorizontal className="w-4 h-4 text-sky-700" />
              <span className="font-bold text-[#0B1B36]">وضعیت کالیبراسیون پارامترهای اموری:</span>
              <span className="text-slate-600">{report.parameters.calibrationNoteFa}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {manualOverride ? (
                <button
                  type="button"
                  onClick={() => setManualOverride(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  بازگشت به کالیبراسیون خودکار
                </button>
              ) : (
                <button
                  type="button"
                  onClick={applyCurrentFitToSliders}
                  className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  تنظیم دستی پارامترها (p, c, b, a)
                </button>
              )}
            </div>
          </div>

          {manualOverride && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-blue-100 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-600">نمای واپاشی زمانی (p)</span>
                  <span className="font-mono-tech font-bold text-blue-700 tabular-nums">{manualP.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.70"
                  max="1.50"
                  step="0.02"
                  value={manualP}
                  onChange={(e) => setManualP(Number(e.target.value))}
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-600">تأخیر تکمیل کاتالوگ (c روز)</span>
                  <span className="font-mono-tech font-bold text-blue-700 tabular-nums">{manualC.toFixed(3)}</span>
                </div>
                <input
                  type="range"
                  min="0.01"
                  max="0.50"
                  step="0.01"
                  value={manualC}
                  onChange={(e) => setManualC(Number(e.target.value))}
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-600">شیب گوتنبرگ–ریشتر (b)</span>
                  <span className="font-mono-tech font-bold text-blue-700 tabular-nums">{manualB.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.65"
                  max="1.35"
                  step="0.02"
                  value={manualB}
                  onChange={(e) => setManualB(Number(e.target.value))}
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-600">بهره‌وری زایش (a_RJ)</span>
                  <span className="font-mono-tech font-bold text-blue-700 tabular-nums">{manualARJ.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="-2.40"
                  max="-1.00"
                  step="0.05"
                  value={manualARJ}
                  onChange={(e) => setManualARJ(Number(e.target.value))}
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {sequenceError && (
        <div className="seismic-panel rounded-2xl p-4 border-amber-200 bg-amber-50/90 flex items-center gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{sequenceError}</span>
        </div>
      )}

      {/* KPI Telemetry Strip */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">نرخ لحظه‌ای کنونی (شعاع ۱۰۰km)</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-blue-700">
              {report.currentModeledRatePerDay}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              رخداد/روز ·{' '}
              {report.rateElevationRatioNow !== null
                ? `${report.rateElevationRatioNow}× نرخ زمینه`
                : `در t = ${report.elapsedDaysNow} روز`}
            </span>
          </div>

          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">پس‌لرزه‌های ثبت‌شده (۱۰۰km)</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-[#0B1B36]">
              {report.mainshock.isHypothetical ? 'سناریو' : report.observedAftershocksCount}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              {report.mainshock.isHypothetical
                ? 'مدل‌سازی بدون داده مشاهده‌ای'
                : `${report.observedAftershocksAboveTargetCount} رخداد با M ≥ ${report.targetCutOffMag.toFixed(1)}`}
            </span>
          </div>

          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">ضرایب اموری (K · c · p)</span>
            <span className="font-mono-tech tabular-nums text-lg font-bold text-teal-700">
              {report.parameters.K} / {report.parameters.p}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5 font-mono-tech">
              c = {report.parameters.c} d · b = {report.parameters.bValue}
            </span>
          </div>

          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">بزرگ‌ترین پس‌لرزه / قانون باث</span>
            <span className="font-mono-tech tabular-nums text-xl font-bold text-amber-700">
              {report.observedMaxAftershockMag !== null
                ? `M ${report.observedMaxAftershockMag.toFixed(1)}`
                : `~M ${report.bathExpectedMaxAftershockMag.toFixed(1)}`}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              برآورد قانون باث (Mm − 1.2): M {report.bathExpectedMaxAftershockMag.toFixed(1)}
            </span>
          </div>

          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">احتمال M ≥ 4.0 (۷ روز آینده)</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-sky-700">
              {prob7dM4 ? `${prob7dM4.prob7dPct}٪` : '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              انتظار: {prob7dM4?.expectedCount7d ?? '—'} رخداد در ۱۰۰km
            </span>
          </div>

          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">احتمال M ≥ 5.0 (۳۰ روز آینده)</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-amber-700">
              {prob30dM5 ? `${prob30dM5.prob30dPct}٪` : '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              انتظار: {prob30dM5?.expectedCount30d ?? '—'} رخداد در ۱۰۰km
            </span>
          </div>
        </div>
      </section>

      {/* Reasenberg-Jones Probability Matrix Table */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-blue-100 bg-[#F8FBFF] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0B1B36]">
              ماتریس احتمال وقوع پس‌لرزه‌ها در شعاع ۱۰۰ کیلومتر (مدل رزنبرگ–جونز)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              احتمال وقوع حداقل یک پس‌لرزه در بازه‌های آینده از زمان کنونی (P = 1 − exp(−N)) به همراه میانگین تعداد مورد انتظار
            </p>
          </div>
          <span className="text-[11px] font-mono-tech text-slate-500">
            R = {RADIUS_KM} km · t₀ = {report.mainshock.isHypothetical ? '0.0' : report.elapsedDaysNow} روز
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
              <tr>
                <th className="py-3 px-4 font-semibold">بازه بزرگا</th>
                <th className="py-3 px-4 font-semibold">۲۴ ساعت آینده (احتمال / تعداد)</th>
                <th className="py-3 px-4 font-semibold">۷ روز آینده (احتمال / تعداد)</th>
                <th className="py-3 px-4 font-semibold">۳۰ روز آینده (احتمال / تعداد)</th>
                <th className="py-3 px-4 font-semibold">۹۰ روز آینده (احتمال / تعداد)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 font-mono-tech tabular-nums">
              {report.probabilityMatrix.map((row) => (
                <tr key={row.targetMag} className="hover:bg-[#F8FBFF] transition-colors">
                  <td className="py-3 px-4 font-sans font-bold text-[#0B1B36]">{row.labelFa}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-bold ${
                        row.prob24hPct >= 50
                          ? 'text-amber-700'
                          : row.prob24hPct >= 15
                          ? 'text-blue-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {row.prob24hPct}%
                    </span>
                    <span className="text-slate-400 text-[11px] mr-2">({row.expectedCount24h})</span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-bold ${
                        row.prob7dPct >= 50
                          ? 'text-amber-700'
                          : row.prob7dPct >= 15
                          ? 'text-blue-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {row.prob7dPct}%
                    </span>
                    <span className="text-slate-400 text-[11px] mr-2">({row.expectedCount7d})</span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-bold ${
                        row.prob30dPct >= 50
                          ? 'text-amber-700'
                          : row.prob30dPct >= 15
                          ? 'text-blue-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {row.prob30dPct}%
                    </span>
                    <span className="text-slate-400 text-[11px] mr-2">({row.expectedCount30d})</span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-bold ${
                        row.prob90dPct >= 50
                          ? 'text-amber-700'
                          : row.prob90dPct >= 15
                          ? 'text-blue-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {row.prob90dPct}%
                    </span>
                    <span className="text-slate-400 text-[11px] mr-2">({row.expectedCount90d})</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Three Scientific Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#0B1B36]">منحنی واپاشی نرخ پس‌لرزه (Omori Decay Rate)</span>
            <span className="font-mono-tech text-blue-700">
              n(1d) = {report.rateAt24hPerDay} · n(7d) = {report.rateAt7dPerDay} · n(30d) = {report.rateAt30dPerDay} / روز
            </span>
          </div>
          <div ref={decayChartRef} className="w-full h-[330px]" />
        </section>

        <section className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#0B1B36]">رشد تجمعی توالی پس‌لرزه‌ها N(t)</span>
            <span className="font-mono-tech text-slate-500">آستانه M ≥ {report.targetCutOffMag.toFixed(1)}</span>
          </div>
          <div ref={cumulativeChartRef} className="w-full h-[330px]" />
        </section>
      </div>

      {/* Spatial 100 km Distribution + Observed Aftershocks List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#0B1B36] flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-blue-700" />
              <span>نقشه پراکندگی فضایی در شعاع ۱۰۰ کیلومتری</span>
            </span>
            <span className="font-mono-tech text-slate-500">
              {report.mainshock.latitude.toFixed(2)}°N, {report.mainshock.longitude.toFixed(2)}°E
            </span>
          </div>
          <div ref={spatialChartRef} className="w-full h-[340px]" />
        </section>

        <section className="lg:col-span-6 seismic-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36]">
                فهرست پس‌لرزه‌های ثبت‌شده در شعاع ۱۰۰ کیلومتر
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ثبت‌شده پس از زلزله اصلی در کاتالوگ USGS · زمینه پیش از رخداد: {report.backgroundEventCountBefore} رخداد در ۳۰ روز قبل
              </p>
            </div>
            <span className="text-xs font-mono-tech text-blue-700 font-bold">
              {report.aftershocks.length} رخداد
            </span>
          </div>

          <div className="divide-y divide-blue-50 max-h-[340px] overflow-y-auto flex-1">
            {report.mainshock.isHypothetical ? (
              <div className="p-8 text-center text-xs text-slate-500">
                در حالت شبیه‌ساز سناریو، خروجی‌ها مبتنی بر مدل آماری رزنبرگ–جونز محاسبه شده‌اند و داده ثبت‌شده‌ای برای نمایش فهرست وجود ندارد.
              </div>
            ) : report.aftershocks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-1">
                <p>در کاتالوگ جهانی USGS پس‌لرزه‌ای با آستانه فعلی در شعاع ۱۰۰ کیلومتری این رخداد ثبت نشده است.</p>
                <p className="text-[11px] text-slate-400">
                  یادآوری: شبکه جهانی معمولاً رخدادهای بالای M 2.5–3.5 را ثبت می‌کند و خرده‌لرزه‌ها فقط در شبکه‌های ملی دیده می‌شوند.
                </p>
              </div>
            ) : (
              report.aftershocks.slice(0, 60).map((rec) => {
                const magStyle = getMagnitudeStyle(rec.event.magnitude);
                return (
                  <div
                    key={rec.event.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F4F8FF] text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-[#0B1B36] truncate">{rec.event.place}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 font-mono-tech">
                        <span>+{rec.elapsedDays < 1 ? `${rec.elapsedHours} ساعت` : `${rec.elapsedDays.toFixed(1)} روز`}</span>
                        <span aria-hidden="true">·</span>
                        <span>فاصله {rec.distanceKm} km</span>
                        <span aria-hidden="true">·</span>
                        <span>عمق {rec.event.depthKm} km</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-mono-tech font-bold text-sm ${magStyle.textClass}`}>
                        M {rec.event.magnitude.toFixed(1)}
                      </span>
                      {onFocusEventOnMap && (
                        <button
                          type="button"
                          onClick={() => onFocusEventOnMap(rec.event, '3d')}
                          className="p-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer"
                          title="نمایش در نقشه سه‌بعدی"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Scientific Methodological Transparency Box */}
      <section className="seismic-panel rounded-2xl p-6 space-y-4 bg-[#F8FBFF]">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
          <FileCheck2 className="w-4 h-4 text-blue-700" />
          <span>چارچوب ریاضی و حدود اعتبار قانون اموری–اوتسو</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-blue-800 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>۱. معادله اصلاح‌شده اموری–اوتسو (Utsu, 1961)</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              نرخ وقوع پس‌لرزه‌ها پس از رخداد اصلی بر اساس رابطه <span className="font-mono-tech" dir="ltr">n(t) = K / (t + c)^p</span> محاسبه می‌شود که در آن K میزان باروری پس‌لرزه‌ای، c تأخیر تکمیل کاتالوگ اولیه و p توان واپاشی زمانی است.
            </p>
          </div>

          <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-blue-800">۲. برازش MLE اوگاتا و مدل رزنبرگ–جونز</div>
            <p className="text-slate-600 leading-relaxed">
              هنگام وجود حداقل ۸ پس‌لرزه ثبت‌شده در شعاع ۱۰۰ کیلومتر، پارامترهای (K, c, p) با حداکثر درست‌نمایی پواسون غیرهمگن (Ogata, 1983) برازش می‌شوند؛ در غیر این صورت از پارامترهای پایه پوسته‌ای Reasenberg &amp; Jones (1989) استفاده می‌گردد.
            </p>
          </div>

          <div className="rounded-xl bg-white border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-amber-800">۳. تمایز مشاهده از پیش‌بینی آماری</div>
            <p className="text-slate-600 leading-relaxed">
              احتمال‌های ارائه‌شده برآوردهای آماری پواسون در شعاع ۱۰۰ کیلومتری پیرامون زلزله اصلی هستند و جایگزین پیش‌بینی قطعی زمان یا امکان‌پذیری یک گسل خاص نمی‌شوند. برای بزرگاهای پایین (M &lt; 3.5) تکمیل کاتالوگ جهانی محدود است.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
