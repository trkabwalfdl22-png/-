import React, { useMemo, useState } from 'react';
import { Box, Calendar, ExternalLink, MapPin, Search, TrendingDown, X } from 'lucide-react';
import { IRAN_PROVINCES } from '../data/iranGeo';
import { fetchEventsData } from '../services/publicSeismicClient';
import type { EarthquakeEvent } from '../types/seismic';
import { formatPersianDateTime, formatUtcTime, getMagnitudeStyle } from '../utils/formatters';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface EventExplorerProps {
  events: EarthquakeEvent[];
  loading: boolean;
  timeWindow: '1h' | '24h' | '7d' | '30d';
  onTimeWindowChange: (w: '1h' | '24h' | '7d' | '30d') => void;
  minMag: number;
  onMinMagChange: (m: number) => void;
  maxDepth: number;
  onMaxDepthChange: (d: number) => void;
  province: string;
  onProvinceChange: (p: string) => void;
  onFocusEventOnMap: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
  onAnalyzeOmori?: (event: EarthquakeEvent) => void;
}

export const EventExplorer: React.FC<EventExplorerProps> = ({
  events,
  loading,
  timeWindow,
  onTimeWindowChange,
  minMag,
  onMinMagChange,
  maxDepth,
  onMaxDepthChange,
  province,
  onProvinceChange,
  onFocusEventOnMap,
  onAnalyzeOmori,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'time_desc' | 'mag_desc' | 'depth_asc'>('time_desc');
  const [inspectedEvent, setInspectedEvent] = useState<EarthquakeEvent | null>(null);

  // Historical archive query mode
  const [archiveMode, setArchiveMode] = useState(false);
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() - 180 * 86_400_000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [archiveEvents, setArchiveEvents] = useState<EarthquakeEvent[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const runArchiveSearch = async () => {
    setArchiveLoading(true);
    setArchiveError(null);
    try {
      const res = await fetchEventsData({
        startIso: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
        endIso: new Date(`${endDate}T23:59:59.999Z`).toISOString(),
        minMag,
        maxDepth,
        province,
      });
      setArchiveEvents(res.events);
      if (res.error) setArchiveError(res.error);
    } finally {
      setArchiveLoading(false);
    }
  };

  const activeSourceEvents = archiveMode ? archiveEvents : events;

  const displayedEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeSourceEvents.filter((ev) => {
      if (archiveMode) {
        if (ev.magnitude < minMag || ev.depthKm > maxDepth) return false;
        if (province !== 'all' && ev.provinceFa !== province) return false;
      }
      if (!q) return true;
      return (
        ev.place.toLowerCase().includes(q) ||
        ev.id.toLowerCase().includes(q) ||
        ev.network.toLowerCase().includes(q) ||
        (ev.provinceFa || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'mag_desc') return b.magnitude - a.magnitude;
      if (sortBy === 'depth_asc') return a.depthKm - b.depthKm;
      return Date.parse(b.originTime) - Date.parse(a.originTime);
    });
  }, [activeSourceEvents, archiveMode, minMag, maxDepth, province, searchQuery, sortBy]);

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1B36]">کاتالوگ و پایگاه داده زمین‌لرزه‌های ایران</h2>
            <p className="text-xs text-slate-600 mt-1">
              بازیابی مستقیم رویدادهای واقعی از کاتالوگ USGS FDSNWS با جستجوی سوابق تاریخی، فیلتر عمق/بزرگا و بازبینی منبع
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setArchiveMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                archiveMode
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-[#F4F8FF] text-blue-800 border-blue-200 hover:bg-blue-50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{archiveMode ? 'بازگشت به کاتالوگ اخیر' : 'جستجو در سوابق تاریخی'}</span>
            </button>
            <ReportExportButtons
              compact
              disabled={loading || archiveLoading || displayedEvents.length === 0}
              buildSpec={(): StructuredReportSpec => {
                const maxEv =
                  displayedEvents.length > 0
                    ? displayedEvents.reduce((m, e) => (e.magnitude > m.magnitude ? e : m), displayedEvents[0])
                    : null;
                const avgDepth =
                  displayedEvents.length > 0
                    ? (
                        displayedEvents.reduce((s, e) => s + e.depthKm, 0) / displayedEvents.length
                      ).toFixed(1)
                    : '—';
                const windowLabel = archiveMode
                  ? `سوابق تاریخی ${startDate} تا ${endDate}`
                  : timeWindow === '1h'
                  ? '۱ ساعت اخیر'
                  : timeWindow === '24h'
                  ? '۲۴ ساعت اخیر'
                  : timeWindow === '7d'
                  ? '۷ روز اخیر'
                  : '۳۰ روز اخیر';

                return {
                  filenameBase: 'seismo-iran-earthquake-catalog',
                  titleFa: 'گزارش کاتالوگ زمین‌لرزه‌های فلات ایران',
                  subtitleFa:
                    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                  metaLines: [
                    `بازه مطالعه: ${windowLabel} · فیلتر بزرگا: M ≥ ${minMag.toFixed(1)} · حداکثر عمق: ${maxDepth} km · استان: ${province === 'all' ? 'همه استان‌ها' : province}`,
                    `تعداد رکوردهای فیلترشده: ${displayedEvents.length} رویداد · تاریخ صدور: ${formatPersianDateTime(new Date().toISOString())}`,
                  ],
                  kpis: [
                    {
                      label: 'تعداد رخدادها',
                      value: String(displayedEvents.length),
                      sub: windowLabel,
                      tone: 'navy',
                    },
                    {
                      label: 'بیشینه بزرگای فهرست',
                      value: maxEv ? `M ${maxEv.magnitude.toFixed(1)}` : '—',
                      sub: maxEv ? maxEv.provinceFa || maxEv.place : undefined,
                      tone: 'amber',
                    },
                    {
                      label: 'میانگین ژرفای کانونی',
                      value: avgDepth !== '—' ? `${avgDepth} km` : '—',
                      sub: 'میانگین حسابی کاتالوگ',
                      tone: 'teal',
                    },
                    {
                      label: 'منبع کاتالوگ',
                      value: 'USGS FDSNWS',
                      sub: 'داده‌های تاییدشده',
                      tone: 'blue',
                    },
                  ],
                  sections: [
                    {
                      title: `جدول رویدادهای لرزه‌ای (${Math.min(120, displayedEvents.length)} مورد اول)`,
                      table: {
                        headers: ['زمان وقوع (شمسی)', 'موقعیت جغرافیایی', 'استان', 'بزرگا', 'عمق (km)', 'مختصات'],
                        rtlCols: [0, 1, 2],
                        colWeights: [1.5, 2.2, 1.1, 0.8, 0.8, 1.3],
                        rows: displayedEvents.slice(0, 120).map((ev) => [
                          formatPersianDateTime(ev.originTime),
                          ev.place,
                          ev.provinceFa || 'فلات ایران',
                          `M ${ev.magnitude.toFixed(1)}`,
                          String(ev.depthKm),
                          `${ev.latitude.toFixed(2)}, ${ev.longitude.toFixed(2)}`,
                        ]),
                      },
                    },
                  ],
                  dataSourceFooterFa: 'کاتالوگ برخط USGS FDSNWS Event Service',
                };
              }}
            />
            <span className="font-mono-tech text-xs font-semibold text-blue-700 whitespace-nowrap">
              {loading || archiveLoading ? 'در حال دریافت...' : `${displayedEvents.length} زمین‌لرزه`}
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">جستجو (نام محل، استان، شناسه)</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="مثال: Kerman، قزوین، us7000..."
                className="w-full rounded-xl bg-white border border-blue-200 pr-9 pl-3 py-2 text-xs text-[#0B1B36] placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {!archiveMode ? (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">بازه زمانی اخیر</label>
              <div className="grid grid-cols-4 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
                {(['1h', '24h', '7d', '30d'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onTimeWindowChange(w)}
                    className={`py-1.5 text-[11px] rounded-lg cursor-pointer transition-colors ${
                      timeWindow === w
                        ? 'bg-blue-700 text-white font-semibold'
                        : 'text-slate-600 hover:text-blue-700'
                    }`}
                  >
                    {w === '1h' ? '۱س' : w === '24h' ? '۲۴س' : w === '7d' ? '۷ر' : '۳۰ر'}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex gap-1.5 items-end">
              <div className="flex-1">
                <label className="block text-[10px] text-slate-500 mb-1">از تاریخ</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-blue-200 px-2 py-1.5 text-[11px] font-mono-tech"
                />
              </div>
              <div className="flex-1">
                <label className="block text-[10px] text-slate-500 mb-1">تا تاریخ</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-blue-200 px-2 py-1.5 text-[11px] font-mono-tech"
                />
              </div>
              <button
                type="button"
                onClick={runArchiveSearch}
                className="rounded-lg bg-blue-700 text-white px-2.5 py-1.5 text-xs font-semibold hover:bg-blue-800 cursor-pointer"
              >
                واکشی
              </button>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">حداقل بزرگا</label>
            <select
              value={minMag}
              onChange={(e) => onMinMagChange(Number(e.target.value))}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <option value={0}>همه بزرگاها</option>
              <option value={2.5}>M ≥ 2.5</option>
              <option value={3.5}>M ≥ 3.5</option>
              <option value={4.0}>M ≥ 4.0</option>
              <option value={5.0}>M ≥ 5.0</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">حداکثر عمق</label>
            <select
              value={maxDepth}
              onChange={(e) => onMaxDepthChange(Number(e.target.value))}
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
            >
              <option value={700}>همه اعماق</option>
              <option value={15}>کم‌عمق (≤ ۱۵ km)</option>
              <option value={35}>پوسته‌ای (≤ ۳۵ km)</option>
              <option value={70}>تا ۷۰ km</option>
              <option value={150}>تا ۱۵۰ km</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">استان</label>
              <select
                value={province}
                onChange={(e) => onProvinceChange(e.target.value)}
                className="w-full rounded-xl bg-white border border-blue-200 px-2 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
              >
                <option value="all">همه</option>
                {IRAN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">مرتب‌سازی</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'time_desc' | 'mag_desc' | 'depth_asc')}
                className="w-full rounded-xl bg-white border border-blue-200 px-2 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
              >
                <option value="time_desc">جدیدترین</option>
                <option value="mag_desc">بزرگ‌ترین</option>
                <option value="depth_asc">کم‌عمق‌ترین</option>
              </select>
            </div>
          </div>
        </div>

        {archiveError && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
            {archiveError}
          </p>
        )}
      </div>

      {/* Table + Inspected Event Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={`${inspectedEvent ? 'xl:col-span-8' : 'xl:col-span-12'} seismic-panel rounded-2xl overflow-hidden`}>
          <div className="overflow-x-auto max-h-[640px]">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">بزرگا</th>
                  <th className="py-3.5 px-4 font-semibold">موقعیت مکانی و استان</th>
                  <th className="py-3.5 px-4 font-semibold">مختصات</th>
                  <th className="py-3.5 px-4 font-semibold">عمق</th>
                  <th className="py-3.5 px-4 font-semibold">زمان وقوع (تهران / UTC)</th>
                  <th className="py-3.5 px-4 font-semibold">منبع و شناسه</th>
                  <th className="py-3.5 px-4 font-semibold">نمایش نقشه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50">
                {loading || archiveLoading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      در حال بازیابی رخدادها از سرویس FDSNWS...
                    </td>
                  </tr>
                ) : displayedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      هیچ زمین‌لرزه‌ای با فیلترهای انتخابی یافت نشد.
                    </td>
                  </tr>
                ) : (
                  displayedEvents.map((ev) => {
                    const style = getMagnitudeStyle(ev.magnitude);
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => setInspectedEvent(ev)}
                        className={`hover:bg-[#F4F8FF] cursor-pointer transition-colors ${
                          inspectedEvent?.id === ev.id ? 'bg-sky-50' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`font-mono-tech text-base font-bold ${style.textClass}`}>
                            {ev.magnitude.toFixed(1)}
                          </span>
                          <span className="text-[10px] text-slate-500 block">{ev.magnitudeType}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#0B1B36]">{ev.place}</div>
                          <div className="text-[11px] text-sky-700 font-medium mt-0.5">
                            {ev.provinceFa || 'محدوده ایران'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tech text-slate-600 whitespace-nowrap">
                          {ev.latitude.toFixed(3)}°N, {ev.longitude.toFixed(3)}°E
                        </td>
                        <td className="py-3.5 px-4 font-mono-tech font-medium text-[#0B1B36] whitespace-nowrap">
                          {ev.depthKm} km
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#0B1B36]">{formatPersianDateTime(ev.originTime)}</div>
                          <div className="font-mono-tech text-[10px] text-slate-500">
                            {formatUtcTime(ev.originTime)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tech text-[11px] text-slate-600 whitespace-nowrap">
                          <div className="font-semibold text-blue-700">{ev.network}</div>
                          <div className="text-slate-400">{ev.id}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusEventOnMap(ev, '2d');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer"
                              title="نمایش در نقشه ۲بعدی"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>۲بعدی</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusEventOnMap(ev, '3d');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 cursor-pointer"
                              title="نمایش در نقشه سه‌بعدی و انتشار موج"
                            >
                              <Box className="w-3.5 h-3.5" />
                              <span>۳بعدی</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {inspectedEvent && (
          <aside className="xl:col-span-4 seismic-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold text-blue-700">جزئیات و اصالت رکورد</span>
                <h3 className="text-base font-bold text-[#0B1B36] mt-0.5">{inspectedEvent.place}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEvent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="بستن جزئیات"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="space-y-2 text-xs border-t border-blue-50 pt-3">
              <div className="flex justify-between">
                <dt className="text-slate-500">شناسه و شبکه:</dt>
                <dd className="font-mono-tech font-bold text-blue-800">
                  {inspectedEvent.id} ({inspectedEvent.network})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">بزرگا / نوع مقیاس:</dt>
                <dd className="font-mono-tech font-bold text-amber-700">
                  {inspectedEvent.magnitude.toFixed(2)} {inspectedEvent.magnitudeType}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">ژرفای کانونی:</dt>
                <dd className="font-mono-tech text-[#0B1B36]">{inspectedEvent.depthKm} km</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">منبع داده و وضعیت:</dt>
                <dd className="text-[#0B1B36] font-medium">
                  {inspectedEvent.sourceName} ({inspectedEvent.status})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">آخرین بازبینی منبع:</dt>
                <dd className="text-slate-600">{formatPersianDateTime(inspectedEvent.updatedTime)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">گپ آزیموتی / RMS:</dt>
                <dd className="font-mono-tech text-slate-700">
                  {inspectedEvent.uncertainty.azimuthalGapDeg ?? '—'}° /{' '}
                  {inspectedEvent.uncertainty.rmsSec ?? '—'} s
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">تعداد ایستگاه‌های مشارکت‌کننده:</dt>
                <dd className="font-mono-tech text-slate-700">
                  {inspectedEvent.uncertainty.stationCount ?? 'ثبت نشده'}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => onFocusEventOnMap(inspectedEvent, '2d')}
                className="rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 py-2 text-xs font-semibold text-blue-800 cursor-pointer"
              >
                تمرکز در نقشه ۲بعدی
              </button>
              <button
                type="button"
                onClick={() => onFocusEventOnMap(inspectedEvent, '3d')}
                className="rounded-xl bg-blue-700 hover:bg-blue-800 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                تمرکز در نقشه ۳بعدی
              </button>
            </div>

            {onAnalyzeOmori && inspectedEvent.magnitude >= 4.5 && (
              <button
                type="button"
                onClick={() => onAnalyzeOmori(inspectedEvent)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 py-2 px-3 text-xs font-semibold text-blue-800 cursor-pointer"
              >
                <TrendingDown className="w-3.5 h-3.5 text-blue-700" />
                <span>تخمین پس‌لرزه‌ها در شعاع ۱۰۰ km (قانون اموری)</span>
              </button>
            )}

            {inspectedEvent.url && (
              <a
                href={inspectedEvent.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline pt-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>مشاهده صفحه رسمی رویداد در USGS</span>
              </a>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
