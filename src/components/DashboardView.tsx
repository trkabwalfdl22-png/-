import React, { Suspense, lazy, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Box,
  CheckCircle2,
  Clock,
  Database,
  Map as MapIcon,
  Radio,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  DashboardSummary,
  DataFreshnessMode,
  DataSourceStatus,
  EarthquakeEvent,
  EEWEngineState,
  SeismicStation,
  StationWaveStatus,
} from '../types/seismic';
import { formatPersianDateTime, getMagnitudeStyle } from '../utils/formatters';
import { type NavTabId } from './Header';
import { ReportExportButtons } from './ReportExportButtons';
import { SeismicMap } from './SeismicMap';
import type { StructuredReportSpec } from '../services/reportExportEngine';

const SeismicMap3D = lazy(() =>
  import('./SeismicMap3D').then((m) => ({ default: m.SeismicMap3D }))
);

interface DashboardViewProps {
  summary: DashboardSummary | null;
  freshnessMode: DataFreshnessMode;
  eew: EEWEngineState | null;
  events: EarthquakeEvent[];
  stations: SeismicStation[];
  waveStatuses?: Record<string, StationWaveStatus>;
  onUpdateWaveStatuses?: (patch: Record<string, StationWaveStatus>) => void;
  selectedEvent: EarthquakeEvent | null;
  selectedStation: SeismicStation | null;
  onSelectEvent: (ev: EarthquakeEvent | null) => void;
  onSelectStation: (st: SeismicStation | null) => void;
  timeWindow: '1h' | '24h' | '7d' | '30d';
  onTimeWindowChange: (w: '1h' | '24h' | '7d' | '30d') => void;
  minMag: number;
  onMinMagChange: (m: number) => void;
  onNavigateTab: (tab: NavTabId, subTab?: 'hazard' | 'provinces' | 'omori' | 'waveform') => void;
  onPreloadTab?: (tab: NavTabId) => void;
  onAnalyzeStationWaveform: (station: SeismicStation) => void;
}

const FRESHNESS_BADGE: Record<DataFreshnessMode, { label: string; cls: string }> = {
  live: { label: 'داده زنده (Live)', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  delayed: { label: 'دارای تأخیر (Delayed)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  cached: { label: 'کش محلی (Cached)', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  simulated: { label: 'شبیه‌سازی (Simulated)', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
  unavailable: { label: 'ناموجود (Unavailable)', cls: 'bg-red-50 text-red-800 border-red-200' },
};

function SourceStatusBadge({ source }: { source: DataSourceStatus }) {
  if (source.status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
        <span>{source.statusLabelFa}</span>
      </span>
    );
  }
  if (source.status === 'restricted' || source.status === 'degraded') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
        <span>{source.statusLabelFa}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
      <AlertCircle className="w-3.5 h-3.5 text-red-600" />
      <span>{source.statusLabelFa}</span>
    </span>
  );
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  freshnessMode,
  eew,
  events,
  stations,
  waveStatuses = {},
  onUpdateWaveStatuses,
  selectedEvent,
  selectedStation,
  onSelectEvent,
  onSelectStation,
  timeWindow,
  onTimeWindowChange,
  minMag,
  onMinMagChange,
  onNavigateTab,
  onPreloadTab,
  onAnalyzeStationWaveform,
}) => {
  const [heroMapMode, setHeroMapMode] = useState<'2d' | '3d'>('2d');
  const largest = summary?.largestEarthquake;
  const latest = summary?.latestEarthquake || events[0] || null;
  const freshnessInfo = FRESHNESS_BADGE[freshnessMode];

  return (
    <div className="space-y-8 animate-view-enter">
      {/* 1. Refined Hero Introduction & Direct Module Access */}
      <section className="relative overflow-hidden rounded-3xl border border-blue-200/70 bg-gradient-to-l from-white via-[#F6FAFF] to-[#E8F2FF] p-6 sm:p-8 shadow-[0_14px_40px_-20px_rgba(29,78,216,0.22)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)
              </p>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-lg border ${freshnessInfo.cls}`}>
                {freshnessInfo.label}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1B36] leading-tight text-balance">
              لرزه‌نگار ایران — سامانه هوشمند پایش، تحلیل خطر و هشدار سریع لرزه‌ای
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              دسترسی مستقیم به نقشه تعاملی ۲بعدی و سه‌بعدی ایستگاه‌های لرزه‌نگاری، کاتالوگ برخط USGS، تحلیل آماری گوتنبرگ–ریشتر، شکل‌موج‌های واقعی miniSEED و شبیه‌ساز الگوریتم موج P/S.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onMouseEnter={() => onPreloadTab?.('map')}
                onFocus={() => onPreloadTab?.('map')}
                onClick={() => onNavigateTab('map')}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Box className="w-4 h-4" />
                <span>ورود به نقشه ۲بعدی و ۳بعدی</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => onPreloadTab?.('analysis')}
                onFocus={() => onPreloadTab?.('analysis')}
                onClick={() => onNavigateTab('analysis', 'hazard')}
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 px-5 py-2.5 text-xs font-semibold text-blue-800 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-sky-600" />
                <span>تحلیل علمی و ارزیابی خطر لرزه‌ای</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => onPreloadTab?.('analysis')}
                onFocus={() => onPreloadTab?.('analysis')}
                onClick={() => onNavigateTab('analysis', 'provinces')}
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 px-5 py-2.5 text-xs font-semibold text-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingUp className="w-4 h-4 text-teal-600" />
                <span>مقایسه آماری و گزارش استان‌ها</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => onPreloadTab?.('analysis')}
                onFocus={() => onPreloadTab?.('analysis')}
                onClick={() => onNavigateTab('analysis', 'omori')}
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 px-5 py-2.5 text-xs font-semibold text-[#0B1B36] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingDown className="w-4 h-4 text-blue-700" />
                <span>تخمین پس‌لرزه‌ها (قانون اموری)</span>
              </button>
              <ReportExportButtons
                compact
                pdfLabel="گزارش خلاصه PDF"
                wordLabel="گزارش خلاصه Word"
                buildSpec={(): StructuredReportSpec => ({
                  filenameBase: 'seismo-iran-national-summary',
                  titleFa: 'گزارش اجمالی پایش ملی فعالیت‌های لرزه‌ای ایران',
                  subtitleFa:
                    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                  metaLines: [
                    `وضعیت تازگی داده: ${freshnessInfo.label} · بازه فعال داشبورد: ${timeWindow} · حداقل بزرگا: M ≥ ${minMag.toFixed(1)}`,
                    `زمان آخرین بروزرسانی: ${summary?.lastSuccessfulUpdate ? formatPersianDateTime(summary.lastSuccessfulUpdate) : formatPersianDateTime(new Date().toISOString())}`,
                  ],
                  kpis: [
                    {
                      label: 'ایستگاه‌های عملیاتی / کل',
                      value: `${summary?.operationalStationsCount ?? stations.filter((s) => s.isOperational).length} / ${summary?.discoveredStationsCount ?? stations.length}`,
                      sub: 'شبکه‌های لرزه‌نگاری محدوده ایران',
                      tone: 'teal',
                    },
                    {
                      label: 'رخداد ۲۴ ساعته / بازه فعال',
                      value: `${summary?.earthquakesLast24hIran ?? 0} / ${events.length}`,
                      sub: 'رویدادهای کاتالوگ USGS',
                      tone: 'blue',
                    },
                    {
                      label: 'بزرگ‌ترین زمین‌لرزه اخیر',
                      value: largest ? `M ${largest.magnitude.toFixed(1)}` : '—',
                      sub: largest ? largest.provinceFa || largest.place : undefined,
                      tone: 'amber',
                    },
                    {
                      label: 'آخرین زمین‌لرزه ثبت‌شده',
                      value: latest ? `M ${latest.magnitude.toFixed(1)}` : '—',
                      sub: latest ? formatPersianDateTime(latest.originTime) : undefined,
                      tone: 'navy',
                    },
                  ],
                  sections: [
                    {
                      title: 'فهرست آخرین زمین‌لرزه‌های ثبت‌شده در کاتالوگ فعال',
                      table: {
                        headers: ['زمان وقوع', 'موقعیت', 'استان', 'بزرگا', 'عمق (km)'],
                        rtlCols: [0, 1, 2],
                        colWeights: [1.5, 2.3, 1.1, 0.8, 0.8],
                        rows: events.slice(0, 25).map((ev) => [
                          formatPersianDateTime(ev.originTime),
                          ev.place,
                          ev.provinceFa || 'فلات ایران',
                          `M ${ev.magnitude.toFixed(1)}`,
                          String(ev.depthKm),
                        ]),
                      },
                    },
                    ...(summary?.sources && summary.sources.length > 0
                      ? [
                          {
                            title: 'وضعیت سرویس‌ها و منابع رسمی داده',
                            table: {
                              headers: ['منبع داده', 'وضعیت', 'توضیحات'],
                              rtlCols: [0, 1, 2],
                              colWeights: [1.6, 1, 2.2],
                              rows: summary.sources.map((src) => [
                                src.nameFa,
                                src.statusLabelFa,
                                src.notesFa,
                              ]),
                            },
                          },
                        ]
                      : []),
                  ],
                  dataSourceFooterFa: 'USGS FDSNWS · EarthScope FDSN',
                })}
              />
            </div>
          </div>

          {/* Direct Quick-Access Grid to Core Platform Modules */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onMouseEnter={() => onPreloadTab?.('stations')}
              onFocus={() => onPreloadTab?.('stations')}
              onClick={() => onNavigateTab('stations')}
              className="text-right rounded-2xl bg-white/95 hover:bg-white border border-blue-100 hover:border-sky-300 p-4 transition-all shadow-xs cursor-pointer group"
            >
              <div className="flex items-center justify-between text-sky-700 mb-2">
                <Radio className="w-4 h-4" />
                <ArrowLeft className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="text-xs font-bold text-[#0B1B36]">مدیریت ایستگاه‌ها</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary?.discoveredStationsCount ?? '—'} ایستگاه ثبت‌شده FDSN
              </div>
            </button>

            <button
              type="button"
              onMouseEnter={() => onPreloadTab?.('analysis')}
              onFocus={() => onPreloadTab?.('analysis')}
              onClick={() => onNavigateTab('analysis', 'waveform')}
              className="text-right rounded-2xl bg-white/95 hover:bg-white border border-blue-100 hover:border-sky-300 p-4 transition-all shadow-xs cursor-pointer group"
            >
              <div className="flex items-center justify-between text-teal-600 mb-2">
                <Activity className="w-4 h-4" />
                <ArrowLeft className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="text-xs font-bold text-[#0B1B36]">تحلیل شکل‌موج و طیف</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                رکورد واقعی miniSEED و STA/LTA
              </div>
            </button>

            <button
              type="button"
              onMouseEnter={() => onPreloadTab?.('earthquakes')}
              onFocus={() => onPreloadTab?.('earthquakes')}
              onClick={() => onNavigateTab('earthquakes')}
              className="text-right rounded-2xl bg-white/95 hover:bg-white border border-blue-100 hover:border-sky-300 p-4 transition-all shadow-xs cursor-pointer group"
            >
              <div className="flex items-center justify-between text-blue-700 mb-2">
                <TrendingUp className="w-4 h-4" />
                <ArrowLeft className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="text-xs font-bold text-[#0B1B36]">کاتالوگ زمین‌لرزه‌ها</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                فیلتر عمق، بزرگا و سوابق تاریخی
              </div>
            </button>

            <button
              type="button"
              onMouseEnter={() => onPreloadTab?.('eew')}
              onFocus={() => onPreloadTab?.('eew')}
              onClick={() => onNavigateTab('eew')}
              className="text-right rounded-2xl bg-white/95 hover:bg-white border border-blue-100 hover:border-sky-300 p-4 transition-all shadow-xs cursor-pointer group"
            >
              <div className="flex items-center justify-between text-amber-600 mb-2">
                <ShieldAlert className="w-4 h-4" />
                <ArrowLeft className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="text-xs font-bold text-[#0B1B36]">چارچوب هشدار سریع</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                شبیه‌ساز موج P/S (وضعیت غیرفعال)
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Centerpiece Visual Anchor: Map of Iran (2D/3D) + Latest Events Feed */}
      <section aria-label="نقشه مرکزی ایران و آخرین زمین‌لرزه‌ها" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2 className="text-base font-bold text-[#0B1B36]">
                نقشه زنده پایش لرزه‌نگاری ایران
              </h2>
              <p className="text-xs text-slate-500">
                نمایش توزیع زمین‌لرزه‌ها، ایستگاه‌های FDSN و انتشار امواج P و S
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-white border border-blue-100 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setHeroMapMode('2d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  heroMapMode === '2d'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-blue-700'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>نقشه ۲بعدی</span>
              </button>
              <button
                type="button"
                onClick={() => setHeroMapMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  heroMapMode === '3d'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-blue-700'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>نمای ۳بعدی و امواج</span>
              </button>
            </div>
          </div>

          {heroMapMode === '2d' ? (
            <SeismicMap
              events={events}
              stations={stations}
              selectedEvent={selectedEvent}
              selectedStation={selectedStation}
              onSelectEvent={onSelectEvent}
              onSelectStation={onSelectStation}
              timeWindow={timeWindow}
              onTimeWindowChange={onTimeWindowChange}
              minMag={minMag}
              onMinMagChange={onMinMagChange}
              onAnalyzeStationWaveform={onAnalyzeStationWaveform}
              onSwitchTo3D={() => setHeroMapMode('3d')}
              compact
            />
          ) : (
            <Suspense
              fallback={
                <div className="seismic-panel rounded-2xl min-h-[460px] h-[64vh] sm:h-[580px] lg:h-[640px] flex items-center justify-center text-xs text-slate-500">
                  در حال بارگذاری موتور سه‌بعدی لرزه‌نگاری...
                </div>
              }
            >
              <SeismicMap3D
                stations={stations}
                events={events}
                waveStatuses={waveStatuses}
                onUpdateWaveStatuses={onUpdateWaveStatuses || (() => {})}
                selectedStation={selectedStation}
                selectedEvent={selectedEvent}
                onSelectStation={onSelectStation}
                onSelectEvent={onSelectEvent}
                onAnalyzeStationWaveform={onAnalyzeStationWaveform}
              />
            </Suspense>
          )}
        </div>

        {/* Latest Earthquakes Column */}
        <div className="xl:col-span-4 seismic-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-blue-100 bg-[#F8FBFF]">
            <div>
              <h2 className="text-sm font-bold text-[#0B1B36]">آخرین زمین‌لرزه‌های ثبت‌شده</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">کاتالوگ زنده USGS فلات ایران</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('earthquakes')}
              className="text-xs font-semibold text-blue-700 hover:text-sky-600 cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>

          <div className="divide-y divide-blue-50 flex-1 max-h-[560px] overflow-y-auto">
            {events.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-3">
                <p>در بازه زمانی انتخاب‌شده رخدادی با فیلتر فعلی ثبت نشده یا سرویس موقتاً در دسترس نیست.</p>
                <button
                  type="button"
                  onClick={() => onTimeWindowChange('30d')}
                  className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  مشاهده رخدادهای ۳۰ روز گذشته
                </button>
              </div>
            ) : (
              events.slice(0, 10).map((ev) => {
                const magStyle = getMagnitudeStyle(ev.magnitude);
                const isSelected = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      onSelectStation(null);
                      onSelectEvent(ev);
                    }}
                    className={`w-full text-right px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FF] transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/90' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-bold text-[#0B1B36] truncate">
                        {ev.place}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="text-sky-700 font-medium">{ev.provinceFa || 'محدوده ایران'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tech">عمق {ev.depthKm} km</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatPersianDateTime(ev.originTime)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-left">
                      <span className={`font-mono-tech text-lg font-bold ${magStyle.textClass}`}>
                        {ev.magnitude.toFixed(1)}
                      </span>
                      <span className="block text-[10px] text-slate-500 font-medium">{magStyle.labelFa}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* 3. Unified Scientific KPI Strip */}
      <section aria-label="شاخص‌های کلیدی پایش" className="seismic-panel rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>لرزه‌های ۲۴ ساعت اخیر</span>
              <Activity className="w-4 h-4 text-sky-600" />
            </div>
            <div className="font-mono-tech text-2xl font-bold text-[#0B1B36]">
              {summary?.earthquakesLast24hIran !== null && summary?.earthquakesLast24hIran !== undefined
                ? summary.earthquakesLast24hIran
                : 'ناموجود'}
            </div>
            <p className="text-[11px] text-slate-500">
              {summary?.earthquakesLast24hGlobalCount !== null && summary?.earthquakesLast24hGlobalCount !== undefined
                ? `از مجموع ${summary.earthquakesLast24hGlobalCount} رخداد جهانی`
                : 'خوراک USGS در دسترس نیست'}
            </p>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>آخرین رخداد (بزرگا و عمق)</span>
              <TrendingUp className="w-4 h-4 text-blue-700" />
            </div>
            <div className="font-mono-tech text-xl font-bold text-[#0B1B36]">
              {latest ? `M ${latest.magnitude.toFixed(1)} · ${latest.depthKm} km` : 'ثبت نشده'}
            </div>
            <p className="text-[11px] text-slate-500 truncate" title={latest?.place || ''}>
              {latest ? `${latest.provinceFa || 'ایران'} · ${formatPersianDateTime(latest.originTime)}` : 'در انتظار داده'}
            </p>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>بزرگ‌ترین رخداد ۲۴ ساعته</span>
              <TrendingUp className="w-4 h-4 text-amber-600" />
            </div>
            <div className="font-mono-tech text-2xl font-bold text-amber-700">
              {largest ? `M ${largest.magnitude.toFixed(1)}` : 'ثبت نشده'}
            </div>
            <p className="text-[11px] text-slate-500 truncate" title={largest?.place || ''}>
              {largest ? `${largest.provinceFa || ''} · عمق ${largest.depthKm} km` : 'در ۲۴ ساعت اخیر در محدوده'}
            </p>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>ایستگاه‌های FDSN</span>
              <Radio className="w-4 h-4 text-teal-600" />
            </div>
            <div className="font-mono-tech text-2xl font-bold text-teal-700">
              {summary?.discoveredStationsCount !== null && summary?.discoveredStationsCount !== undefined
                ? summary.discoveredStationsCount
                : 'ناموجود'}
            </div>
            <p className="text-[11px] text-slate-500">
              {summary?.operationalStationsCount ?? '—'} ایستگاه با بازه عملیاتی باز
            </p>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>منابع داده قابل دسترس</span>
              <Database className="w-4 h-4 text-sky-600" />
            </div>
            <div className="font-mono-tech text-2xl font-bold text-sky-700">
              {summary ? `${summary.accessibleSourcesCount} / ${summary.totalSourcesCount}` : '—'}
            </div>
            <p className="text-[11px] text-slate-500">پایش درگاه‌های FDSN و USGS</p>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>آخرین بروزرسانی موفق</span>
              <Clock className="w-4 h-4 text-blue-700" />
            </div>
            <div className="text-xs font-bold text-[#0B1B36] leading-snug">
              {summary?.lastSuccessfulUpdate
                ? formatPersianDateTime(summary.lastSuccessfulUpdate)
                : 'در انتظار اتصال'}
            </div>
            <p className="text-[11px] text-slate-500">
              موتور EEW: {eew?.mode === 'operational' ? 'فعال' : 'غیرفعال (آزمایشی)'}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Live Data Sources Integration Matrix */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-blue-100 bg-[#F8FBFF]">
          <div>
            <h2 className="text-sm font-bold text-[#0B1B36]">وضعیت زنده منابع داده لرزه‌نگاری</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              پایش خودکار، کشف فراداده و ثبت وضعیت واقعی اتصال هر سرویس بدون داده‌سازی
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('sources')}
            className="text-xs font-semibold text-blue-700 hover:text-sky-600 cursor-pointer"
          >
            مدیریت منابع داده و کش
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
              <tr>
                <th className="py-3.5 px-5 font-semibold">منبع داده</th>
                <th className="py-3.5 px-5 font-semibold">وضعیت واقعی</th>
                <th className="py-3.5 px-5 font-semibold">پاسخ / تأخیر</th>
                <th className="py-3.5 px-5 font-semibold">قالب‌های پشتیبانی‌شده</th>
                <th className="py-3.5 px-5 font-semibold">توضیحات فنی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50">
              {(summary?.sources || []).map((src) => (
                <tr key={src.id} className="hover:bg-[#F8FBFF] transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-[#0B1B36]">{src.nameFa}</div>
                    <div className="font-mono-tech text-[11px] text-slate-500 truncate max-w-xs" dir="ltr">
                      {src.endpoint}
                    </div>
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <SourceStatusBadge source={src} />
                  </td>
                  <td className="py-3.5 px-5 font-mono-tech text-slate-700 whitespace-nowrap">
                    {src.httpStatus ? `HTTP ${src.httpStatus}` : '—'}
                    {src.latencyMs ? ` · ${src.latencyMs} ms` : ''}
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 font-mono-tech text-[11px]">
                    {src.supportedFormats.join(' · ')}
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 max-w-md leading-relaxed">
                    {src.errorMessage ? (
                      <span className="text-amber-700 font-medium">{src.errorMessage}</span>
                    ) : (
                      <span>{src.notesFa}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
