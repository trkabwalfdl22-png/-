import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Box, Cpu, MapPin, Radio, Search } from 'lucide-react';
import { fetchStationInstrumentation } from '../services/publicSeismicClient';
import type { SeismicStation, StationChannelMetadata } from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface StationExplorerProps {
  stations: SeismicStation[];
  onFocusStationOnMap: (station: SeismicStation, mode?: '2d' | '3d') => void;
  onAnalyzeWaveform: (station: SeismicStation) => void;
}

export const StationExplorer: React.FC<StationExplorerProps> = ({
  stations,
  onFocusStationOnMap,
  onAnalyzeWaveform,
}) => {
  const [search, setSearch] = useState('');
  const [networkFilter, setNetworkFilter] = useState('all');
  const [operationalOnly, setOperationalOnly] = useState(false);
  const [regionFilter, setRegionFilter] = useState<'all' | 'north' | 'south'>('all');
  const [activeStation, setActiveStation] = useState<SeismicStation | null>(null);

  const [instChannels, setInstChannels] = useState<StationChannelMetadata[]>([]);
  const [instLoading, setInstLoading] = useState(false);
  const [instError, setInstError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeStation) {
      setInstChannels([]);
      setInstError(null);
      return;
    }
    let cancelled = false;
    setInstLoading(true);
    setInstError(null);
    fetchStationInstrumentation(activeStation.network, activeStation.code)
      .then((res) => {
        if (cancelled) return;
        setInstChannels(res.channels);
        if (res.error) setInstError(res.error);
      })
      .finally(() => {
        if (!cancelled) setInstLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeStation?.id]);

  const networks = useMemo(() => {
    const set = new Set<string>();
    stations.forEach((s) => set.add(s.network));
    return Array.from(set).sort();
  }, [stations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stations.filter((s) => {
      if (networkFilter !== 'all' && s.network !== networkFilter) return false;
      if (operationalOnly && !s.isOperational) return false;
      if (regionFilter === 'north' && s.latitude < 33) return false;
      if (regionFilter === 'south' && s.latitude >= 33) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.network.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [stations, search, networkFilter, operationalOnly, regionFilter]);

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="seismic-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1B36]">سامانه مدیریت ایستگاه‌های لرزه‌نگاری</h2>
            <p className="text-xs text-slate-600 mt-1">
              فراداده اصیل ایستگاه‌ها و کانال‌های ابزاردقیق (StationXML level=channel) از سرویس معتبر FDSN EarthScope بدون داده‌سازی
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ReportExportButtons
              compact
              disabled={filtered.length === 0}
              buildSpec={(): StructuredReportSpec => {
                const opCount = filtered.filter((s) => s.isOperational).length;
                const waveCount = filtered.filter((s) => s.dataAvailability === 'waveform_permitted').length;
                return {
                  filenameBase: 'seismo-iran-stations-directory',
                  titleFa: 'گزارش فهرست ایستگاه‌های لرزه‌نگاری محدوده ایران',
                  subtitleFa:
                    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                  metaLines: [
                    `فیلتر شبکه: ${networkFilter === 'all' ? 'همه شبکه‌ها' : networkFilter} · منطقه: ${regionFilter === 'all' ? 'سراسر ایران' : regionFilter === 'north' ? 'نیمه شمالی' : 'نیمه جنوبی'} · فقط عملیاتی: ${operationalOnly ? 'بله' : 'خیر'}`,
                    `تعداد ایستگاه‌های گزارش: ${filtered.length} از ${stations.length} · تاریخ صدور: ${formatPersianDateTime(new Date().toISOString())}`,
                  ],
                  kpis: [
                    {
                      label: 'ایستگاه‌های منتخب',
                      value: String(filtered.length),
                      sub: `از کل ${stations.length} ایستگاه`,
                      tone: 'navy',
                    },
                    {
                      label: 'ایستگاه‌های عملیاتی',
                      value: String(opCount),
                      sub: 'بازه زمانی باز',
                      tone: 'teal',
                    },
                    {
                      label: 'شکل‌موج باز (Open)',
                      value: String(waveCount),
                      sub: 'قابل دریافت از FDSN',
                      tone: 'blue',
                    },
                    {
                      label: 'تعداد شبکه‌ها',
                      value: String(new Set(filtered.map((s) => s.network)).size),
                      sub: 'شبکه‌های لرزه‌نگاری',
                      tone: 'sky',
                    },
                  ],
                  sections: [
                    {
                      title: `جدول مشخصات ایستگاه‌های لرزه‌نگاری (${Math.min(120, filtered.length)} ایستگاه)`,
                      table: {
                        headers: ['شناسه', 'نام ایستگاه', 'شبکه', 'مختصات', 'ارتفاع (m)', 'وضعیت', 'دسترسی شکل‌موج'],
                        rtlCols: [1, 5, 6],
                        colWeights: [1, 2.1, 0.7, 1.3, 0.8, 0.9, 1.1],
                        rows: filtered.slice(0, 120).map((st) => [
                          st.id,
                          st.name,
                          st.network,
                          `${st.latitude.toFixed(3)}, ${st.longitude.toFixed(3)}`,
                          String(st.elevationM),
                          st.isOperational ? 'عملیاتی' : 'بسته',
                          st.dataAvailability === 'waveform_permitted' ? 'مجاز (Open)' : 'محدود',
                        ]),
                      },
                    },
                    ...(activeStation && instChannels.length > 0
                      ? [
                          {
                            title: `مشخصات کانال‌های ابزاردقیق ایستگاه منتخب (${activeStation.id})`,
                            table: {
                              headers: ['مکان', 'کانال', 'نرخ نمونه‌برداری', 'سنسور', 'وضعیت'],
                              rtlCols: [3, 4],
                              colWeights: [0.7, 0.8, 1, 2, 0.9],
                              rows: instChannels.slice(0, 30).map((ch) => [
                                ch.location || '00',
                                ch.channel,
                                `${ch.sampleRateHz} Hz`,
                                ch.sensorDescription || '—',
                                ch.endTime ? 'آرشیوی / بسته' : 'فعال',
                              ]),
                            },
                          },
                        ]
                      : []),
                  ],
                  dataSourceFooterFa: 'EarthScope FDSN StationXML',
                };
              }}
            />
            <div className="text-xs font-mono-tech font-semibold text-blue-700 whitespace-nowrap">
              نمایش {filtered.length} از {stations.length} ایستگاه
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی نام یا کد ایستگاه (مثلاً UOSS)..."
              className="w-full rounded-xl bg-white border border-blue-200 pr-9 pl-3 py-2 text-xs text-[#0B1B36] placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>

          <select
            value={networkFilter}
            onChange={(e) => setNetworkFilter(e.target.value)}
            className="rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
          >
            <option value="all">همه شبکه‌ها ({networks.length})</option>
            {networks.map((n) => (
              <option key={n} value={n}>
                شبکه {n}
              </option>
            ))}
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'all' | 'north' | 'south')}
            className="rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
          >
            <option value="all">همه عرض‌های جغرافیایی (۲۴° تا ۴۰° شمالی)</option>
            <option value="north">نیمه شمالی (عرض ≥ ۳۳°N)</option>
            <option value="south">نیمه جنوبی (عرض &lt; ۳۳°N)</option>
          </select>

          <label className="flex items-center gap-2 rounded-xl bg-[#F4F8FF] border border-blue-200 px-3 py-2 text-xs font-medium text-[#0B1B36] cursor-pointer">
            <input
              type="checkbox"
              checked={operationalOnly}
              onChange={(e) => setOperationalOnly(e.target.checked)}
              className="accent-blue-700"
            />
            <span>فقط ایستگاه‌های با بازه عملیاتی باز</span>
          </label>
        </div>
      </div>

      {/* Table + Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={`${activeStation ? 'xl:col-span-7' : 'xl:col-span-12'} seismic-panel rounded-2xl overflow-hidden`}>
          <div className="overflow-x-auto max-h-[640px]">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">ایستگاه</th>
                  <th className="py-3.5 px-4 font-semibold">شبکه</th>
                  <th className="py-3.5 px-4 font-semibold">مختصات</th>
                  <th className="py-3.5 px-4 font-semibold">ارتفاع</th>
                  <th className="py-3.5 px-4 font-semibold">وضعیت عملیاتی</th>
                  <th className="py-3.5 px-4 font-semibold">دسترسی داده</th>
                  <th className="py-3.5 px-4 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      ایستگاهی با فیلترهای انتخاب‌شده یافت نشد.
                    </td>
                  </tr>
                ) : (
                  filtered.map((st) => (
                    <tr
                      key={st.id}
                      onClick={() => setActiveStation(st)}
                      className={`hover:bg-[#F4F8FF] cursor-pointer transition-colors ${
                        activeStation?.id === st.id ? 'bg-sky-50' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#0B1B36]">{st.name}</div>
                        <div className="font-mono-tech text-[11px] text-blue-700">{st.code}</div>
                      </td>
                      <td className="py-3 px-4 font-mono-tech font-medium text-slate-700">{st.network}</td>
                      <td className="py-3 px-4 font-mono-tech text-slate-600 whitespace-nowrap">
                        {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                      </td>
                      <td className="py-3 px-4 font-mono-tech text-slate-600 whitespace-nowrap">
                        {st.elevationM} m
                      </td>
                      <td className="py-3 px-4">
                        <span className={st.isOperational ? 'text-teal-700 font-semibold' : 'text-slate-500'}>
                          {st.isOperational ? 'عملیاتی (بازه باز)' : 'تاریخی / بسته‌شده'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px]">
                        <span className={st.dataAvailability === 'waveform_permitted' ? 'text-blue-700 font-medium' : 'text-amber-700'}>
                          {st.dataAvailability === 'waveform_permitted' ? 'فراداده + شکل‌موج' : 'فقط فراداده / محدود'}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFocusStationOnMap(st, '2d');
                            }}
                            className="p-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer"
                            title="نمایش در نقشه ۲بعدی"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFocusStationOnMap(st, '3d');
                            }}
                            className="p-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-sky-700 hover:bg-blue-100 cursor-pointer"
                            title="نمایش در نقشه سه‌بعدی"
                          >
                            <Box className="w-3.5 h-3.5" />
                          </button>
                          {st.dataAvailability === 'waveform_permitted' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAnalyzeWaveform(st);
                              }}
                              className="p-1.5 rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                              title="تحلیل شکل‌موج"
                            >
                              <Activity className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {activeStation && (
          <aside className="xl:col-span-5 seismic-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-teal-700">
              <span className="inline-flex items-center gap-1.5">
                <Radio className="w-4 h-4" />
                <span>مشخصات و ابزاردقیق ایستگاه</span>
              </span>
              <span className="font-mono-tech text-[11px] text-slate-500">{activeStation.sourceId}</span>
            </div>

            <div>
              <h3 className="text-lg font-bold text-[#0B1B36]">{activeStation.name}</h3>
              <p className="font-mono-tech text-xs font-semibold text-blue-700 mt-0.5">{activeStation.id}</p>
            </div>

            <dl className="space-y-2 text-xs border-t border-blue-50 pt-3">
              <div className="flex justify-between">
                <dt className="text-slate-500">عرض / طول جغرافیایی:</dt>
                <dd className="font-mono-tech font-medium text-[#0B1B36]">
                  {activeStation.latitude}°N, {activeStation.longitude}°E
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">ارتفاع از سطح دریا:</dt>
                <dd className="font-mono-tech font-medium text-[#0B1B36]">{activeStation.elevationM} متر</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">وضعیت عملیاتی (بازه زمانی):</dt>
                <dd className="text-[#0B1B36] font-medium">{activeStation.operationalStatusFa}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">بازه ثبت:</dt>
                <dd className="font-mono-tech text-slate-600">
                  {activeStation.startTime ? activeStation.startTime.slice(0, 10) : '؟'} تا{' '}
                  {activeStation.endTime ? activeStation.endTime.slice(0, 10) : 'فعال (باز)'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">دسترسی شکل‌موج پیوسته:</dt>
                <dd className="text-[#0B1B36] font-medium">{activeStation.availabilityLabelFa}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">آخرین تایید فراداده:</dt>
                <dd className="text-slate-600">{formatPersianDateTime(activeStation.lastConnectedAt)}</dd>
              </div>
            </dl>

            {/* Instrumentation Metadata Section (FDSN StationXML level=channel) */}
            <div className="border-t border-blue-100 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#0B1B36]">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-blue-700" />
                  <span>فراداده حسگرها و کانال‌ها (StationXML)</span>
                </span>
                {instLoading && <span className="text-[11px] text-sky-700">در حال واکشی...</span>}
              </div>

              {instError && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  {instError}
                </p>
              )}

              {!instLoading && instChannels.length === 0 && !instError ? (
                <p className="text-[11px] text-slate-500">فراداده کانال ابزاردقیق برای این ایستگاه در FDSN ثبت نشده است.</p>
              ) : instChannels.length > 0 ? (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-blue-100 bg-[#F8FBFF]">
                  <table className="w-full text-right text-[11px]">
                    <thead className="bg-blue-50/70 text-slate-600">
                      <tr>
                        <th className="py-1.5 px-2.5">کانال</th>
                        <th className="py-1.5 px-2.5">نرخ (Hz)</th>
                        <th className="py-1.5 px-2.5">حسگر ثبت‌شده</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-100/60">
                      {instChannels.slice(0, 16).map((ch, idx) => (
                        <tr key={`${ch.location}.${ch.channel}.${idx}`}>
                          <td className="py-1.5 px-2.5 font-mono-tech font-bold text-blue-800 whitespace-nowrap">
                            {ch.location || '--'}.{ch.channel}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono-tech text-slate-700 whitespace-nowrap">
                            {ch.sampleRateHz ?? '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-600">
                            {ch.sensorDescription || 'ذکر نشده در StationXML'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>

            <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onFocusStationOnMap(activeStation, '2d')}
                className="rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 py-2.5 text-xs font-semibold text-blue-800 cursor-pointer transition-colors"
              >
                نقشه ۲بعدی
              </button>
              <button
                type="button"
                onClick={() => onFocusStationOnMap(activeStation, '3d')}
                className="rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 py-2.5 text-xs font-semibold text-sky-800 cursor-pointer transition-colors"
              >
                نقشه سه‌بعدی
              </button>
              {activeStation.dataAvailability === 'waveform_permitted' && (
                <button
                  type="button"
                  onClick={() => onAnalyzeWaveform(activeStation)}
                  className="rounded-xl bg-blue-700 hover:bg-blue-800 py-2.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  تحلیل شکل‌موج
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
