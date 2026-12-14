import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { clearAllCaches, listCacheEntries } from '../services/clientStorage';
import type {
  CacheEntrySummary,
  DataFreshnessMode,
  DataSourceStatus,
} from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';

interface DataSourcesViewProps {
  sources: DataSourceStatus[];
  freshnessMode: DataFreshnessMode;
  lastUpdate: string | null;
  isRefreshing: boolean;
  onRefreshSources: () => void;
}

const FRESHNESS_LABELS: Record<DataFreshnessMode, { labelFa: string; descFa: string; badgeClass: string }> = {
  live: {
    labelFa: 'زنده (Live HTTPS)',
    descFa: 'داده‌ها مستقیماً از سرویس‌های معتبر عمومی بازیابی شده‌اند.',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  delayed: {
    labelFa: 'دارای تأخیر جزئی (Delayed / Partial)',
    descFa: 'برخی درگاه‌ها در دسترس و برخی با تأخیر یا محدودیت پاسخ دادند.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  cached: {
    labelFa: 'کش محلی مرورگر (Cached)',
    descFa: 'داده‌ها از حافظه IndexedDB مرورگر با برچسب زمان ثبت بازیابی شده‌اند.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  simulated: {
    labelFa: 'شبیه‌سازی آزمایشی (Simulated)',
    descFa: 'داده آزمایشی کنترل‌شده برای آزمون الگوریتم.',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  unavailable: {
    labelFa: 'ناموجود (Unavailable)',
    descFa: 'اتصال به منابع خارجی برقرار نشد و داده کش‌شده‌ای موجود نیست.',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
};

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  sources,
  freshnessMode,
  lastUpdate,
  isRefreshing,
  onRefreshSources,
}) => {
  const [cacheEntries, setCacheEntries] = useState<CacheEntrySummary[]>([]);
  const [clearingCache, setClearingCache] = useState(false);

  const loadCacheEntries = async () => {
    const entries = await listCacheEntries();
    setCacheEntries(entries);
  };

  useEffect(() => {
    loadCacheEntries();
  }, [lastUpdate]);

  const handleClearCaches = async () => {
    setClearingCache(true);
    try {
      await clearAllCaches(true);
      await loadCacheEntries();
    } finally {
      setClearingCache(false);
    }
  };

  const freshnessMeta = FRESHNESS_LABELS[freshnessMode];

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header & Freshness Summary */}
      <section className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0B1B36] flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-700" />
              <span>مدیریت منابع داده، دسترسی‌ها و وضعیت آداپتورها</span>
            </h2>
            <p className="text-xs text-slate-600">
              پایش شفاف سلامت درگاه‌های عمومی لرزه‌نگاری، تفکیک منابع کاتالوگ از شکل‌موج پیوسته و مدیریت کش محلی مرورگر
            </p>
          </div>

          <button
            type="button"
            onClick={onRefreshSources}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'در حال بررسی درگاه‌ها...' : 'آزمون مجدد همه منابع'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-blue-100 text-xs">
          <div className="flex items-center gap-2.5">
            <span className={`px-3 py-1 rounded-lg border font-semibold ${freshnessMeta.badgeClass}`}>
              وضعیت تازگی داده: {freshnessMeta.labelFa}
            </span>
            <span className="text-slate-600">{freshnessMeta.descFa}</span>
          </div>
          <div className="font-mono-tech text-slate-500">
            آخرین بررسی: {lastUpdate ? formatPersianDateTime(lastUpdate) : 'در انتظار'}
          </div>
        </div>
      </section>

      {/* Provider Adapters Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sources.map((src) => (
          <article key={src.id} className="seismic-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1B36]">{src.nameFa}</h3>
                <p className="font-mono-tech text-[11px] text-slate-500 mt-0.5">{src.nameEn}</p>
              </div>
              {src.status === 'connected' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{src.statusLabelFa}</span>
                </span>
              ) : src.status === 'restricted' || src.status === 'degraded' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{src.statusLabelFa}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg shrink-0">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{src.statusLabelFa}</span>
                </span>
              )}
            </div>

            <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 px-3 py-2 font-mono-tech text-[11px] text-slate-700 overflow-x-auto" dir="ltr">
              {src.endpoint}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-slate-500 block">کد وضعیت / تأخیر</span>
                <strong className="font-mono-tech text-[#0B1B36]">
                  {src.httpStatus ? `HTTP ${src.httpStatus}` : '—'}
                  {src.latencyMs ? ` (${src.latencyMs}ms)` : ''}
                </strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-slate-500 block">قالب داده</span>
                <strong className="font-mono-tech text-blue-700">{src.supportedFormats.join(', ')}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-slate-500 block">احراز هویت</span>
                <strong className="text-[#0B1B36]">{src.requiresAuth ? 'نیاز به مجوز/توکن' : 'عمومی (باز)'}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-slate-500 block">دسترسی مرورگر</span>
                <strong className="text-[#0B1B36]">
                  {src.corsBrowserAccessible === false ? 'محدود / نیازمند سرور' : 'CORS مستقیم'}
                </strong>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">{src.notesFa}</p>
            {src.errorMessage && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                {src.errorMessage}
              </p>
            )}
          </article>
        ))}
      </div>

      {/* IndexedDB Cache Management Panel */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-blue-100 bg-[#F8FBFF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-700" />
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36]">بازرس حافظه کش محلی مرورگر (IndexedDB TTL Cache)</h3>
              <p className="text-[11px] text-slate-500">
                تمامی داده‌های کش‌شده دارای تاریخ انقضای مشخص هستند و با پاک‌سازی کش، لایه گسل‌های بارگذاری‌شده حفظ می‌شود.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearCaches}
            disabled={clearingCache || cacheEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 disabled:opacity-45 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>پاک‌سازی کش داده‌ها</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
              <tr>
                <th className="py-3 px-4 font-semibold">کلید داده</th>
                <th className="py-3 px-4 font-semibold">زمان ذخیره</th>
                <th className="py-3 px-4 font-semibold">انقضای TTL</th>
                <th className="py-3 px-4 font-semibold">وضعیت</th>
                <th className="py-3 px-4 font-semibold">حجم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50">
              {cacheEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    حافظه کش مرورگر خالی است.
                  </td>
                </tr>
              ) : (
                cacheEntries.map((entry) => (
                  <tr key={entry.key} className="hover:bg-[#F8FBFF]">
                    <td className="py-2.5 px-4 font-mono-tech font-semibold text-blue-800">{entry.key}</td>
                    <td className="py-2.5 px-4 text-slate-600">{formatPersianDateTime(entry.cachedAt)}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {entry.expiresAt ? formatPersianDateTime(entry.expiresAt) : 'بدون انقضا'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-semibold ${
                          entry.isExpired ? 'text-amber-700' : 'text-teal-700'
                        }`}
                      >
                        {entry.isExpired ? 'منقضی (Stale Fallback)' : 'معتبر (Fresh)'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tech text-slate-600">
                      {(entry.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
