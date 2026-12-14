import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Calendar,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  MapPin,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { downloadProvinceComparisonPdf } from '../services/pdfReportGenerator';
import { downloadProvinceComparisonDocx } from '../services/reportExportEngine';
import { fetchEventsData } from '../services/publicSeismicClient';
import {
  buildProvinceAnalyticalInsights,
  buildProvinceComparisonReport,
  formatProvinceEventsCsv,
  formatProvinceReportCsv,
} from '../services/seismicAnalysisEngine';
import type {
  EarthquakeEvent,
  ProvinceComparisonReport,
  ProvinceStatisticalSummary,
} from '../types/seismic';
import { formatPersianDateTime, getMagnitudeStyle } from '../utils/formatters';
import { type PlotlyLayout, purgePlotlyChart, renderPlotlyChart } from '../utils/plotlyLoader';

interface ProvinceComparisonViewProps {
  onFocusEventOnMap?: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
}

type PeriodMode = '7d' | '30d' | '90d' | '365d' | 'custom';
type SortField =
  | 'totalEvents'
  | 'maxMagnitude'
  | 'releasedEnergyLog10J'
  | 'dailyRate'
  | 'rateChangeRatio'
  | 'meanDepthKm';

const ZAGROS_PROVINCES = ['کرمانشاه', 'لرستان', 'ایلام', 'خوزستان', 'فارس', 'بوشهر', 'کهگیلویه و بویراحمد', 'چهارمحال و بختیاری'];
const ALBORZ_PROVINCES = ['تهران', 'البرز', 'قزوین', 'مازندران', 'گیلان', 'گلستان', 'سمنان'];
const EAST_SOUTH_PROVINCES = ['کرمان', 'هرمزگان', 'سیستان و بلوچستان', 'خراسان رضوی', 'خراسان جنوبی', 'خراسان شمالی'];

const SERIES_PALETTE = [
  '#1D4ED8',
  '#0284C7',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#059669',
  '#4F46E5',
];

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

function downloadBlob(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ProvinceComparisonView: React.FC<ProvinceComparisonViewProps> = ({
  onFocusEventOnMap,
}) => {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('90d');
  const [customStartDate, setCustomStartDate] = useState(() => isoDaysAgo(90));
  const [customEndDate, setCustomEndDate] = useState(() => isoDaysAgo(0));
  const [minMag, setMinMag] = useState<number>(0);

  const [events, setEvents] = useState<EarthquakeEvent[]>([]);
  const [baselineEvents, setBaselineEvents] = useState<EarthquakeEvent[] | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cacheTs, setCacheTs] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const [comparisonPreset, setComparisonPreset] = useState<
    'top5' | 'active' | 'zagros' | 'alborz' | 'east_south' | 'all' | 'custom'
  >('top5');
  const [customSelectedProvinces, setCustomSelectedProvinces] = useState<string[]>([
    'تهران',
    'کرمان',
    'هرمزگان',
    'فارس',
    'کرمانشاه',
    'خراسان رضوی',
  ]);
  const [sortField, setSortField] = useState<SortField>('totalEvents');
  const [sortAsc, setSortAsc] = useState(false);
  const [inspectedProvince, setInspectedProvince] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const barChartRef = useRef<HTMLDivElement | null>(null);
  const trendChartRef = useRef<HTMLDivElement | null>(null);
  const energyChartRef = useRef<HTMLDivElement | null>(null);

  const dateRange = useMemo(() => {
    if (periodMode === 'custom') {
      return {
        startIso: new Date(`${customStartDate}T00:00:00.000Z`).toISOString(),
        endIso: new Date(`${customEndDate}T23:59:59.999Z`).toISOString(),
      };
    }
    const daysMap: Record<Exclude<PeriodMode, 'custom'>, number> = {
      '7d': 7,
      '30d': 30,
      '90d': 90,
      '365d': 365,
    };
    const endMs = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 3_600_000;
    const startMs = endMs - daysMap[periodMode] * 86_400_000;
    return { startIso: new Date(startMs).toISOString(), endIso: new Date(endMs).toISOString() };
  }, [periodMode, customStartDate, customEndDate]);

  const loadComparisonData = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const mainPromise =
        periodMode === 'custom'
          ? fetchEventsData({
              startIso: dateRange.startIso,
              endIso: dateRange.endIso,
              forceRefresh,
            })
          : fetchEventsData({
              window: periodMode,
              forceRefresh,
            });

      const basePromise =
        periodMode !== '365d'
          ? fetchEventsData({
              window: '365d',
              forceRefresh: false,
            })
          : null;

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
        if (!baseRes.error || baseRes.events.length > 0) {
          setBaselineEvents(baseRes.events);
        }
      } else {
        setBaselineEvents(mainRes.events);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت داده‌های استانی');
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadComparisonData(false);
  }, [periodMode]);

  const report: ProvinceComparisonReport = useMemo(() => {
    return buildProvinceComparisonReport({
      events,
      startIso: dateRange.startIso,
      endIso: dateRange.endIso,
      baselineEvents,
      baselineDays: 365,
      minMag,
    });
  }, [events, dateRange, baselineEvents, minMag]);

  // Determine which provinces are compared in charts & highlighted
  const comparedProvinces: ProvinceStatisticalSummary[] = useMemo(() => {
    if (comparisonPreset === 'top5') {
      const active = report.provinces.filter((p) => p.totalEvents > 0).slice(0, 6);
      return active.length > 0 ? active : report.provinces.slice(0, 6);
    }
    if (comparisonPreset === 'active') {
      return report.provinces.filter((p) => p.totalEvents > 0);
    }
    if (comparisonPreset === 'zagros') {
      return report.provinces.filter((p) => ZAGROS_PROVINCES.includes(p.provinceFa));
    }
    if (comparisonPreset === 'alborz') {
      return report.provinces.filter((p) => ALBORZ_PROVINCES.includes(p.provinceFa));
    }
    if (comparisonPreset === 'east_south') {
      return report.provinces.filter((p) => EAST_SOUTH_PROVINCES.includes(p.provinceFa));
    }
    if (comparisonPreset === 'custom') {
      return report.provinces.filter((p) => customSelectedProvinces.includes(p.provinceFa));
    }
    return report.provinces;
  }, [report.provinces, comparisonPreset, customSelectedProvinces]);

  const sortedTableRows = useMemo(() => {
    const base = comparisonPreset === 'all' || comparisonPreset === 'active' || comparisonPreset === 'top5'
      ? report.provinces
      : comparedProvinces;
    const copy = [...base];
    copy.sort((a, b) => {
      const va = a[sortField] ?? -Infinity;
      const vb = b[sortField] ?? -Infinity;
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
    return copy;
  }, [report.provinces, comparedProvinces, comparisonPreset, sortField, sortAsc]);

  const insights = useMemo(
    () => buildProvinceAnalyticalInsights(report, comparedProvinces),
    [report, comparedProvinces]
  );

  const periodLabelFa = useMemo(() => {
    const map: Record<PeriodMode, string> = {
      '7d': '۷ روز اخیر',
      '30d': '۳۰ روز اخیر',
      '90d': '۹۰ روز اخیر',
      '365d': '۱ سال اخیر (۳۶۵ روز)',
      custom: `${customStartDate} تا ${customEndDate}`,
    };
    return map[periodMode];
  }, [periodMode, customStartDate, customEndDate]);

  const minMagLabelFa = useMemo(() => {
    if (minMag <= 0) return 'همه زمین‌لرزه‌های ثبت‌شده';
    return `M ≥ ${minMag.toFixed(1)}`;
  }, [minMag]);

  const groupLabelFa = useMemo(() => {
    const labels: Record<typeof comparisonPreset, string> = {
      top5: 'پُرلرزه‌ترین استان‌های بازه',
      active: 'استان‌های دارای رخداد',
      zagros: 'استان‌های زاگرس',
      alborz: 'استان‌های البرز و تهران',
      east_south: 'استان‌های شرق و جنوب',
      all: 'همه ۳۱ استان کشور',
      custom: `انتخاب دستی (${customSelectedProvinces.length} استان)`,
    };
    return labels[comparisonPreset];
  }, [comparisonPreset, customSelectedProvinces.length]);

  const inspectedEvents = useMemo(() => {
    if (!inspectedProvince) return [];
    const startMs = Date.parse(dateRange.startIso);
    const endMs = Date.parse(dateRange.endIso);
    return events
      .filter((e) => {
        const t = Date.parse(e.originTime);
        const prov = e.provinceFa || 'سایر مناطق ایران';
        return (
          prov === inspectedProvince &&
          e.magnitude >= minMag &&
          t >= startMs &&
          t <= endMs
        );
      })
      .sort((a, b) => Date.parse(b.originTime) - Date.parse(a.originTime));
  }, [inspectedProvince, events, dateRange, minMag]);

  // Render Plotly Comparison Charts
  useEffect(() => {
    const baseLayout: PlotlyLayout = {
      paper_bgcolor: 'rgba(255,255,255,0)',
      plot_bgcolor: '#F8FBFF',
      font: { family: 'JetBrains Mono, Vazirmatn, sans-serif', color: '#1E3A5F', size: 11 },
      margin: { t: 38, r: 24, b: 64, l: 52 },
      xaxis: { gridcolor: 'rgba(29,78,216,0.08)' },
      yaxis: { gridcolor: 'rgba(29,78,216,0.08)' },
    };

    const chartProvinces = comparedProvinces.slice(0, 14);

    // 1. Province Event Count Bar Comparison
    if (barChartRef.current) {
      if (chartProvinces.length > 0) {
        void renderPlotlyChart(
          barChartRef.current,
          [
            {
              x: chartProvinces.map((p) => p.provinceFa),
              y: chartProvinces.map((p) => p.totalEvents),
              type: 'bar',
              name: 'کل رخدادها',
              marker: { color: '#1D4ED8' },
            },
            {
              x: chartProvinces.map((p) => p.provinceFa),
              y: chartProvinces.map((p) => p.m35PlusCount),
              type: 'bar',
              name: 'رخدادهای M ≥ 3.5',
              marker: { color: '#D97706' },
            },
          ],
          {
            ...baseLayout,
            barmode: 'group',
            title: {
              text: 'مقایسه فراوانی زمین‌لرزه‌ها به تفکیک استان',
              font: { size: 12, color: '#0B1B36' },
            },
            yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد رخداد' } },
            legend: { orientation: 'h', y: -0.26 },
          }
        );
      } else {
        purgePlotlyChart(barChartRef.current);
      }
    }

    // 2. Side-by-Side Temporal Trend Comparison
    if (trendChartRef.current) {
      const topTrendNames = new Set(comparedProvinces.slice(0, 6).map((p) => p.provinceFa));
      const trendSeries = report.temporalSeriesByProvince.filter((s) =>
        topTrendNames.has(s.provinceFa)
      );

      if (trendSeries.length > 0 && report.bucketLabels.length > 0) {
        void renderPlotlyChart(
          trendChartRef.current,
          trendSeries.map((s, idx) => ({
            x: report.bucketLabels,
            y: s.counts,
            type: 'scatter',
            mode: 'lines+markers',
            name: s.provinceFa,
            line: { color: SERIES_PALETTE[idx % SERIES_PALETTE.length], width: 2 },
            marker: { size: 5 },
          })),
          {
            ...baseLayout,
            title: {
              text: 'روند زمانی فعالیت لرزه‌ای استان‌های منتخب در بازه زمانی',
              font: { size: 12, color: '#0B1B36' },
            },
            yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد در بازه' } },
            legend: { orientation: 'h', y: -0.28 },
          }
        );
      } else {
        purgePlotlyChart(trendChartRef.current);
      }
    }

    // 3. Radiated Energy vs Mean Depth Bubble Chart
    if (energyChartRef.current) {
      const activeWithStats = chartProvinces.filter(
        (p) => p.totalEvents > 0 && p.meanDepthKm !== null && p.releasedEnergyLog10J !== null
      );
      if (activeWithStats.length > 0) {
        void renderPlotlyChart(
          energyChartRef.current,
          [
            {
              x: activeWithStats.map((p) => p.meanDepthKm as number),
              y: activeWithStats.map((p) => p.releasedEnergyLog10J as number),
              mode: 'markers+text',
              type: 'scatter',
              text: activeWithStats.map((p) => p.provinceFa),
              textposition: 'top center',
              textfont: { size: 10, color: '#0B1B36' },
              hovertext: activeWithStats.map(
                (p) =>
                  `${p.provinceFa}<br>تعداد: ${p.totalEvents} | Max M: ${p.maxMagnitude?.toFixed(1) ?? '—'}<br>میانگین عمق: ${p.meanDepthKm} km`
              ),
              marker: {
                size: activeWithStats.map((p) => Math.max(14, (p.maxMagnitude || 3) * 5.5)),
                color: activeWithStats.map((p) => p.maxMagnitude || 3),
                colorscale: [
                  [0, '#38BDF8'],
                  [0.5, '#0284C7'],
                  [1, '#D97706'],
                ],
                showscale: true,
                colorbar: { title: { text: 'Max M' }, thickness: 12 },
                line: { color: '#FFFFFF', width: 1.5 },
              },
            },
          ],
          {
            ...baseLayout,
            title: {
              text: 'نسبت انرژی تابشی (log₁₀ J) و میانگین ژرفای کانونی استان‌ها',
              font: { size: 12, color: '#0B1B36' },
            },
            xaxis: { ...baseLayout.xaxis, title: { text: 'میانگین ژرفای کانونی (km)' } },
            yaxis: { ...baseLayout.yaxis, title: { text: 'انرژی آزادشده (log₁₀ Joules)' } },
          }
        );
      } else {
        purgePlotlyChart(energyChartRef.current);
      }
    }

    return () => {
      purgePlotlyChart(barChartRef.current);
      purgePlotlyChart(trendChartRef.current);
      purgePlotlyChart(energyChartRef.current);
    };
  }, [comparedProvinces, report]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const toggleCustomProvince = (prov: string) => {
    setComparisonPreset('custom');
    setCustomSelectedProvinces((prev) =>
      prev.includes(prov) ? prev.filter((p) => p !== prov) : [...prev, prov]
    );
  };

  const handleExportCsv = (onlySelected = false) => {
    const rowsToExport =
      onlySelected && sortedTableRows.length < report.provinces.length
        ? sortedTableRows
        : report.provinces;
    const csv = formatProvinceReportCsv(report, rowsToExport);
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = onlySelected && sortedTableRows.length < report.provinces.length ? '-selected' : '';
    downloadBlob(csv, 'text/csv;charset=utf-8;', `seismo-iran-provinces${suffix}-${stamp}.csv`);
  };

  const handleExportInspectedEventsCsv = () => {
    if (!inspectedProvince || inspectedEvents.length === 0) return;
    const csv = formatProvinceEventsCsv(inspectedProvince, inspectedEvents);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      csv,
      'text/csv;charset=utf-8;',
      `seismo-iran-${inspectedProvince}-events-${stamp}.csv`
    );
  };

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      JSON.stringify({ report, insights }, null, 2),
      'application/json;charset=utf-8;',
      `seismo-iran-provinces-${stamp}.json`
    );
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    setExportNotice(null);
    try {
      await downloadProvinceComparisonPdf({
        report,
        insights,
        rows: sortedTableRows,
        periodLabelFa,
        minMagLabelFa,
        groupLabelFa,
        charts: [
          { title: 'مقایسه فراوانی زمین‌لرزه‌ها به تفکیک استان', el: barChartRef.current },
          { title: 'روند زمانی فعالیت لرزه‌ای استان‌های منتخب در بازه زمانی', el: trendChartRef.current },
          { title: 'نسبت انرژی تابشی (log₁₀ J) و میانگین ژرفای کانونی استان‌ها', el: energyChartRef.current },
        ],
      });
    } catch (err) {
      setExportNotice(
        err instanceof Error ? `خطا در تولید فایل PDF: ${err.message}` : 'خطا در تولید فایل PDF گزارش'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    setExportNotice(null);
    try {
      await downloadProvinceComparisonDocx({
        report,
        insights,
        rows: sortedTableRows,
        periodLabelFa,
        minMagLabelFa,
        groupLabelFa,
        charts: [
          { title: 'مقایسه فراوانی زمین‌لرزه‌ها به تفکیک استان', el: barChartRef.current },
          { title: 'روند زمانی فعالیت لرزه‌ای استان‌های منتخب در بازه زمانی', el: trendChartRef.current },
          { title: 'نسبت انرژی تابشی (log₁₀ J) و میانگین ژرفای کانونی استان‌ها', el: energyChartRef.current },
        ],
      });
    } catch (err) {
      setExportNotice(
        err instanceof Error ? `خطا در تولید فایل Word: ${err.message}` : 'خطا در تولید فایل Word گزارش'
      );
    } finally {
      setExportingDocx(false);
    }
  };

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Institutional Print-Only Report Header */}
      <header className="print-only rounded-2xl border border-blue-200 bg-[#F4F8FF] p-5 space-y-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-extrabold text-[#0B1B36]">
              گزارش تحلیلی و آماری لرزه‌خیزی استان‌های ایران
            </h1>
            <p className="text-xs text-slate-700 mt-1">
              لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)
            </p>
          </div>
          <span className="font-mono-tech text-xs font-bold text-blue-700 whitespace-nowrap">
            لرزه‌نگار ایران | SEISMO IRAN
          </span>
        </div>
        <div className="pt-2 border-t border-blue-200/70 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
          <span>بازه مطالعه: {periodLabelFa} ({report.durationDays} روز)</span>
          <span aria-hidden="true">·</span>
          <span>فیلتر بزرگا: {minMagLabelFa}</span>
          <span aria-hidden="true">·</span>
          <span>گروه مقایسه: {groupLabelFa}</span>
          <span aria-hidden="true">·</span>
          <span>زمان صدور: {formatPersianDateTime(report.generatedAt)}</span>
        </div>
      </header>

      {/* Configuration & Export Toolbar */}
      <section className="no-print seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1B36] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-700" />
              <span>گزارش‌گیری پیشرفته و مقایسه آماری فعالیت لرزه‌ای استان‌های ایران</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              تحلیل تطبیقی نرخ لرزه‌خیزی، انرژی آزادشده، ژرفای کانونی و تغییرات نسبت به مبنای سالانه در ۳۱ استان کشور
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fromCache && cacheTs && (
              <span className="text-amber-700 text-xs font-medium bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                کش محلی ({formatPersianDateTime(cacheTs)})
              </span>
            )}
            <button
              type="button"
              onClick={() => loadComparisonData(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'در حال واکشی...' : 'بروزرسانی زنده'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf || exportingDocx || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
              title="تولید و دانلود فایل PDF گزارش تحلیلی و آماری به همراه نمودارها و جدول کامل"
            >
              <FileDown className={`w-3.5 h-3.5 ${exportingPdf ? 'animate-bounce' : ''}`} />
              <span>{exportingPdf ? 'در حال ساخت PDF...' : 'دانلود PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDocx}
              disabled={exportingPdf || exportingDocx || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-100/80 px-3.5 py-2 text-xs font-semibold text-blue-900 disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
              title="تولید و دانلود گزارش تحلیلی قابل ویرایش در قالب Word (.docx)"
            >
              <FileText className={`w-3.5 h-3.5 text-blue-700 ${exportingDocx ? 'animate-bounce' : ''}`} />
              <span>{exportingDocx ? 'در حال ساخت Word...' : 'دانلود Word'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#0B1B36] cursor-pointer whitespace-nowrap shrink-0"
              title="چاپ گزارش تحلیلی آماده قطع A4"
            >
              <Printer className="w-3.5 h-3.5 text-blue-700" />
              <span>چاپ گزارش</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
              title="دانلود جدول کامل ۳۱ استان در قالب اکسل فارسی (CSV)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
              <span>دانلود CSV</span>
            </button>
            {sortedTableRows.length < report.provinces.length && (
              <button
                type="button"
                onClick={() => handleExportCsv(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-teal-200 hover:bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 cursor-pointer whitespace-nowrap shrink-0"
                title="دانلود CSV فقط برای استان‌های فیلترشده جدول فعلی"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                <span>CSV منتخب ({sortedTableRows.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
              title="خروجی ساختاریافته JSON"
            >
              <Download className="w-3.5 h-3.5 text-sky-600" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Time Period + Min Mag + Province Group Presets */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">بازه زمانی مقایسه</label>
            <div className="grid grid-cols-5 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
              {(
                [
                  { id: '7d', label: '۷ روز' },
                  { id: '30d', label: '۳۰ روز' },
                  { id: '90d', label: '۹۰ روز' },
                  { id: '365d', label: '۱ سال' },
                  { id: 'custom', label: 'دلخواه' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPeriodMode(item.id)}
                  className={`py-1.5 text-xs rounded-lg cursor-pointer transition-colors ${
                    periodMode === item.id
                      ? 'bg-blue-700 text-white font-semibold'
                      : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">فیلتر حداقل بزرگا</label>
            <select
              value={minMag}
              onChange={(e) => setMinMag(Number(e.target.value))}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
            >
              <option value={0}>همه زمین‌لرزه‌های ثبت‌شده</option>
              <option value={2.5}>M ≥ 2.5</option>
              <option value={3.5}>M ≥ 3.5</option>
              <option value={4.0}>M ≥ 4.0</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">گروه مقایسه استانی</label>
            <select
              value={comparisonPreset}
              onChange={(e) => setComparisonPreset(e.target.value as typeof comparisonPreset)}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
            >
              <option value="top5">پُرلرزه‌ترین استان‌های بازه (Top 6)</option>
              <option value="active">همه استان‌های دارای رخداد در این بازه</option>
              <option value="zagros">مقایسه استان‌های زاگرس</option>
              <option value="alborz">مقایسه استان‌های البرز و تهران</option>
              <option value="east_south">مقایسه استان‌های شرق و جنوب</option>
              <option value="all">همه ۳۱ استان کشور</option>
              <option value="custom">انتخاب دستی استان‌ها ({customSelectedProvinces.length})</option>
            </select>
          </div>
        </div>

        {periodMode === 'custom' && (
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
              onClick={() => loadComparisonData(false)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white py-2 px-4 text-xs font-semibold cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>اجرای گزارش بازه دلخواه</span>
            </button>
          </div>
        )}

        {/* Interactive Custom Province Selector Chips */}
        <div className="pt-2 border-t border-blue-50 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>انتخاب سریع استان‌ها برای مقایسه هم‌زمان روی نمودارها:</span>
            {comparisonPreset === 'custom' && (
              <span className="text-blue-700 font-semibold">
                {customSelectedProvinces.length} استان انتخاب شده
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {report.provinces.map((p) => {
              const isSelected =
                comparisonPreset === 'custom'
                  ? customSelectedProvinces.includes(p.provinceFa)
                  : comparedProvinces.some((cp) => cp.provinceFa === p.provinceFa);
              return (
                <button
                  key={p.provinceFa}
                  type="button"
                  onClick={() => toggleCustomProvince(p.provinceFa)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-blue-100 hover:border-blue-300'
                  }`}
                >
                  {p.provinceFa}
                  {p.totalEvents > 0 && (
                    <span className={`mr-1 font-mono-tech ${isSelected ? 'text-sky-200' : 'text-blue-700'}`}>
                      ({p.totalEvents})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {(error || exportNotice) && (
        <div className="no-print seismic-panel rounded-2xl p-4 border-amber-200 bg-amber-50/90 flex items-center gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{exportNotice || error}</span>
        </div>
      )}

      {/* Executive Summary KPI Strip */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">کل رخدادهای ثبت‌شده کشور</span>
            <span className="font-mono-tech text-2xl font-bold text-[#0B1B36]">
              {report.totalIranEvents}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">در بازه {report.durationDays} روزه</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">استان‌های دارای رخداد</span>
            <span className="font-mono-tech text-2xl font-bold text-blue-700">
              {report.activeProvincesCount} از {report.provinces.length}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">پوشش استانی کاتالوگ</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">پُرلرزه‌ترین استان (تعداد)</span>
            <span className="text-base font-bold text-amber-700 block truncate mt-0.5">
              {report.topProvinceByCount || 'ثبت نشده'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">بیشترین فراوانی رخداد</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">بیشترین انرژی آزادشده</span>
            <span className="text-base font-bold text-teal-700 block truncate mt-0.5">
              {report.topProvinceByEnergy || 'ثبت نشده'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">بر پایه انرژی گوتنبرگ–ریشتر</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">نرخ ملی روزانه / مبنای ۳۶۵ر</span>
            <span className="font-mono-tech text-lg font-bold text-sky-700">
              {report.nationalDailyRate} / {report.baselineDailyRate ?? '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">رخداد در روز (کل فلات)</span>
          </div>
        </div>
      </section>

      {/* Automated Analytical Insights Summary (Included in Screen, Print & PDF) */}
      <section className="seismic-panel rounded-2xl p-5 bg-[#F8FBFF] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0B1B36]">
            خلاصه تحلیلی و یافته‌های کلیدی لرزه‌خیزی استان‌ها
          </h3>
          <span className="text-[11px] text-slate-500">
            {periodLabelFa} · {minMagLabelFa}
          </span>
        </div>
        <ol className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-decimal pr-5">
          <li>{insights.headlineSummaryFa}</li>
          <li>{insights.topActivityFindingFa}</li>
          <li>{insights.energyAndMagnitudeFindingFa}</li>
          <li>{insights.rateAnomalyFindingFa}</li>
          <li>{insights.depthRegimeFindingFa}</li>
        </ol>
      </section>

      {/* Statistical Comparison Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="seismic-panel rounded-2xl p-5">
          <div ref={barChartRef} className="w-full h-[330px]" />
        </section>
        <section className="seismic-panel rounded-2xl p-5">
          <div ref={trendChartRef} className="w-full h-[330px]" />
        </section>
      </div>

      <section className="seismic-panel rounded-2xl p-5">
        <div ref={energyChartRef} className="w-full h-[320px]" />
      </section>

      {/* Detailed Province Statistical Table + Drill-Down */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          className={`${inspectedProvince ? 'xl:col-span-8' : 'xl:col-span-12'} seismic-panel rounded-2xl overflow-hidden`}
        >
          <div className="px-6 py-4 border-b border-blue-100 bg-[#F8FBFF] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-700" />
                <span>جدول آماری تفصیلی فعالیت لرزه‌ای استان‌ها</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                برای مشاهده فهرست دقیق زمین‌لرزه‌های هر استان، روی ردیف استان کلیک کنید
              </p>
            </div>
            <span className="font-mono-tech text-xs text-blue-700 font-semibold">
              {sortedTableRows.length} استان
            </span>
          </div>

          <div className="overflow-x-auto max-h-[580px] print-unclip">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
                <tr>
                  <th className="py-3 px-4 font-semibold">استان</th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalEvents')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>تعداد کل</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">M≥3.5 / 4.5</th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('maxMagnitude')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>بیشینه M</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('meanDepthKm')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>میانگین ژرفا</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('releasedEnergyLog10J')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>انرژی (log₁₀J)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('dailyRate')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>نرخ روزانه</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('rateChangeRatio')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>نسبت به مبنا</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50">
                {sortedTableRows.map((row) => (
                  <tr
                    key={row.provinceFa}
                    onClick={() => setInspectedProvince(row.provinceFa)}
                    className={`hover:bg-[#F4F8FF] cursor-pointer transition-colors ${
                      inspectedProvince === row.provinceFa ? 'bg-sky-50' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-bold text-[#0B1B36] whitespace-nowrap">
                      {row.provinceFa}
                    </td>
                    <td className="py-3 px-3 font-mono-tech font-bold text-blue-700">
                      {row.totalEvents}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-slate-600">
                      {row.m35PlusCount} / {row.m45PlusCount}
                    </td>
                    <td className="py-3 px-3 font-mono-tech font-semibold text-amber-700">
                      {row.maxMagnitude !== null ? `M ${row.maxMagnitude.toFixed(1)}` : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-slate-700">
                      {row.meanDepthKm !== null ? `${row.meanDepthKm} km` : '—'}
                      {row.totalEvents > 0 && (
                        <span className="text-[10px] text-slate-400 mr-1">
                          ({row.shallowSharePct}% کم‌عمق)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-teal-700">
                      {row.releasedEnergyLog10J ?? '—'}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-slate-700">{row.dailyRate}</td>
                    <td className="py-3 px-3 font-mono-tech">
                      {row.rateChangeRatio !== null ? (
                        <span
                          className={`font-semibold ${
                            row.rateChangeRatio >= 1.5
                              ? 'text-amber-700'
                              : row.rateChangeRatio <= 0.7
                              ? 'text-teal-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {row.rateChangeRatio}×
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {inspectedProvince && (
          <aside className="no-print xl:col-span-4 seismic-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1B36]">
                  رخدادهای ثبت‌شده استان {inspectedProvince}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {inspectedEvents.length} رخداد در بازه انتخابی
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {inspectedEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportInspectedEventsCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer"
                    title="دانلود CSV رخدادهای این استان"
                  >
                    <FileSpreadsheet className="w-3 h-3 text-teal-600" />
                    <span>CSV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectedProvince(null)}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  بستن
                </button>
              </div>
            </div>

            <div className="divide-y divide-blue-50 max-h-[520px] overflow-y-auto">
              {inspectedEvents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  در این بازه زمانی رخدادی با بزرگای انتخابی در کاتالوگ USGS برای این استان ثبت نشده است.
                </div>
              ) : (
                inspectedEvents.map((ev) => {
                  const style = getMagnitudeStyle(ev.magnitude);
                  return (
                    <div key={ev.id} className="p-4 flex items-center justify-between gap-2 text-xs hover:bg-[#F4F8FF]">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-[#0B1B36] truncate">{ev.place}</div>
                        <div className="text-[11px] text-slate-500">
                          عمق {ev.depthKm} km · {formatPersianDateTime(ev.originTime)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono-tech font-bold text-sm ${style.textClass}`}>
                          {ev.magnitude.toFixed(1)}
                        </span>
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
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Scientific Note */}
      <div className="rounded-2xl border border-blue-200 bg-[#F4F8FF] p-4 flex items-start gap-3 text-xs text-slate-700">
        <BookOpen className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#0B1B36]">روش‌شناسی و محدودیت داده استانی:</strong>{' '}
          انتساب استان بر اساس نزدیک‌ترین مرکز مختصات جغرافیایی استان‌ها به رومرکز زمین‌لرزه در کاتالوگ USGS FDSNWS انجام می‌شود. به دلیل آستانه تکمیل کاتالوگ جهانی USGS (عمدتاً M ≥ 2.5 تا M ≥ 3.8)، نبود رخداد در جدول به معنای فقدان کامل خرده‌لرزه‌های محلی نیست و نسبت تغییر نرخ صرفاً بیانگر مقایسه آماری با نرخ روزانه ۳۶۵ روز اخیر است.
        </p>
      </div>
    </div>
  );
};
