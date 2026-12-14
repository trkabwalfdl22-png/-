import React, { useEffect, useState } from 'react';
import { Activity, Menu, RefreshCw, Wifi, WifiOff, X } from 'lucide-react';

export type NavTabId =
  | 'dashboard'
  | 'map'
  | 'stations'
  | 'earthquakes'
  | 'cities'
  | 'analysis'
  | 'eew'
  | 'sources'
  | 'about';

export const NAV_ITEMS: Array<{ id: NavTabId; labelFa: string }> = [
  { id: 'dashboard', labelFa: 'صفحه اصلی' },
  { id: 'map', labelFa: 'نقشه ۲بعدی و ۳بعدی' },
  { id: 'stations', labelFa: 'ایستگاه‌ها' },
  { id: 'earthquakes', labelFa: 'کاتالوگ زلزله' },
  { id: 'cities', labelFa: 'شهرها و خطر لرزه‌ای' },
  { id: 'analysis', labelFa: 'تحلیل لرزه‌ای' },
  { id: 'eew', labelFa: 'هشدار سریع' },
  { id: 'sources', labelFa: 'منابع داده' },
  { id: 'about', labelFa: 'درباره سامانه' },
];

interface LogoSlotProps {
  src: string;
  alt: string;
  placeholderLines: [string, string];
}

const IKIU_LOGO_SRC = './assets/aistudio/file_00000000ade48243ae2da240a61a948d_06e1e4e2.png';
const ASSOCIATION_LOGO_SRC = './assets/aistudio/file_00000000328081f4a41ba5a0888c08e9_72f02371.webp';

const OfficialLogoSlot: React.FC<LogoSlotProps> = ({ src, alt, placeholderLines }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-blue-200/80 flex items-center justify-center overflow-hidden shrink-0 shadow-xs ${
        !imgError ? 'bg-white' : 'bg-[#F4F8FF]'
      }`}
      title={alt}
    >
      {!imgError ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain p-0.5"
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-center px-1 select-none">
          <span className="text-[9px] font-bold text-blue-800 leading-tight">
            {placeholderLines[0]}
          </span>
          <span className="text-[8px] text-slate-500 leading-tight">
            {placeholderLines[1]}
          </span>
        </div>
      )}
    </div>
  );
};

interface HeaderProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onPreloadTab?: (tab: NavTabId) => void;
  wsConnected: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onPreloadTab,
  wsConnected,
  isRefreshing,
  onRefresh,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);

  const tehranTime = new Intl.DateTimeFormat('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Tehran',
  }).format(now);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-blue-100 bg-white/95 backdrop-blur-md shadow-[0_4px_20px_-12px_rgba(29,78,216,0.12)]">
      <div className="max-w-[1600px] mx-auto px-4 lg:px-8">
        {/* Top institutional & status bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-blue-50">
          {/* Logos + SEISMO IRAN Brand Identity */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-3 min-w-0 text-right cursor-pointer group"
          >
            <div className="flex items-center gap-2 shrink-0">
              <OfficialLogoSlot
                src={IKIU_LOGO_SRC}
                alt="لوگوی رسمی دانشگاه بین‌المللی امام خمینی (ره)"
                placeholderLines={['دانشگاه', 'IKIU']}
              />
              <OfficialLogoSlot
                src={ASSOCIATION_LOGO_SRC}
                alt="لوگوی رسمی انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)"
                placeholderLines={['انجمن علمی', 'زمین‌شناسی']}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-base sm:text-lg font-extrabold text-[#0B1B36] group-hover:text-blue-800 transition-colors whitespace-nowrap">
                  لرزه‌نگار ایران
                </span>
                <span className="text-slate-300 font-light" aria-hidden="true">|</span>
                <span
                  className="font-mono-tech text-sm sm:text-base font-bold tracking-wider text-blue-700 group-hover:text-sky-600 transition-colors whitespace-nowrap"
                  dir="ltr"
                >
                  SEISMO IRAN
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                سامانه هوشمند پایش و تحلیل لرزه‌ای · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)
              </p>
            </div>
          </button>

          {/* Telemetry Connection + Date/Time + Refresh + Mobile Toggle */}
          <div className="flex items-center gap-3 shrink-0 mr-auto">
            <div className="hidden md:flex items-center gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-1.5">
                {wsConnected ? (
                  <Wifi className="w-3.5 h-3.5 text-teal-600" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span className={wsConnected ? 'text-teal-700 font-medium' : 'text-amber-700 font-medium'}>
                  {wsConnected ? 'اتصال زنده برقرار' : 'حالت کش محلی'}
                </span>
              </div>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <div className="flex items-center gap-1.5 font-mono-tech text-slate-600">
                <span>{persianDate}</span>
                <span className="text-slate-300">/</span>
                <span className="text-blue-700 font-semibold">{tehranTime} IRST</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="بروزرسانی داده‌ها از منابع رسمی"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">بروزرسانی زنده</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl border border-blue-200 bg-[#F4F8FF] text-blue-900 hover:bg-blue-50 cursor-pointer"
              aria-label="منوی ناوبری"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Desktop Navigation Bar — Permanently visible single-line links */}
        <nav className="hidden lg:flex items-center justify-between gap-4 py-1.5" aria-label="منوی اصلی">
          <div className="flex items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => onPreloadTab?.(item.id)}
                  onFocus={() => onPreloadTab?.(item.id)}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-blue-700 bg-blue-50/90'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-slate-50'
                  }`}
                >
                  {item.labelFa}
                  {isActive && (
                    <span className="absolute inset-x-3 -bottom-1.5 h-[2.5px] bg-blue-700 rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-slate-500 font-mono-tech shrink-0">
            <Activity className="w-3.5 h-3.5 text-sky-600" />
            <span>24°–40.2°N · 43.5°–64°E</span>
          </div>
        </nav>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav className="lg:hidden py-3 border-t border-blue-100 space-y-2" aria-label="منوی موبایل">
            <div className="flex items-center justify-between px-1 pb-2 text-[11px] text-slate-500 border-b border-blue-50">
              <span className={wsConnected ? 'text-teal-700 font-medium' : 'text-amber-700 font-medium'}>
                {wsConnected ? 'اتصال زنده برقرار' : 'حالت همگام‌سازی'}
              </span>
              <span className="font-mono-tech">{persianDate} · {tehranTime}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => onPreloadTab?.(item.id)}
                    onFocus={() => onPreloadTab?.(item.id)}
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`px-3 py-2.5 text-xs font-semibold rounded-xl text-right transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-700 text-white shadow-sm'
                        : 'text-slate-700 bg-[#F4F8FF] border border-blue-100 hover:bg-blue-50'
                    }`}
                  >
                    {item.labelFa}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
};
