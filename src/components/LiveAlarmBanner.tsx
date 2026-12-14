import React from 'react';
import {
  AlertOctagon,
  Box,
  Check,
  ShieldAlert,
  TrendingDown,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveSeismicAlarm, EarthquakeEvent } from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';

interface LiveAlarmBannerProps {
  alarm: ActiveSeismicAlarm;
  onAcknowledge: () => void;
  onSilenceOnly: () => void;
  onOpenEEWCenter: () => void;
  onFocusOnMap: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
  onAnalyzeOmori?: (event: EarthquakeEvent) => void;
}

export const LiveAlarmBanner: React.FC<LiveAlarmBannerProps> = ({
  alarm,
  onAcknowledge,
  onSilenceOnly,
  onOpenEEWCenter,
  onFocusOnMap,
  onAnalyzeOmori,
}) => {
  const { event, isTestSimulation, soundPlaying } = alarm;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="no-print rounded-2xl border-2 border-red-600 bg-red-50/95 px-4 py-3.5 sm:px-5 shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
            <AlertOctagon className="w-5 h-5" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-extrabold text-red-900">
                {isTestSimulation
                  ? 'آزمون آلارم بلادرنگ مرکز هشدار سریع (شبیه‌سازی)'
                  : 'هشدار فوری رویداد لرزه‌ای شدید (M > 5.0)'}
              </span>
              <span className="text-red-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tech tabular-nums font-extrabold text-red-700 text-sm">
                M {event.magnitude.toFixed(1)} {event.magnitudeType}
              </span>
              <span className="text-red-300" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-800">
                {soundPlaying ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>آژیر صوتی فعال</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>صدا متوقف</span>
                  </>
                )}
              </span>
            </div>

            <div className="text-xs text-[#0B1B36] font-semibold truncate">
              {event.place}
              <span className="font-normal text-slate-600">
                {' '}
                · {event.provinceFa || 'ایران'} · ژرفا{' '}
                <span className="font-mono-tech tabular-nums">{event.depthKm} km</span> ·{' '}
                {formatPersianDateTime(event.originTime)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {soundPlaying && (
            <button
              type="button"
              onClick={onSilenceOnly}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-300 hover:bg-red-100 px-3 py-2 text-xs font-semibold text-red-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>قطع صدا</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onFocusOnMap(event, '3d')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Box className="w-3.5 h-3.5" />
            <span>نقشه ۳بعدی</span>
          </button>

          {onAnalyzeOmori && !isTestSimulation && (
            <button
              type="button"
              onClick={() => onAnalyzeOmori(event)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 px-3 py-2 text-xs font-semibold text-[#0B1B36] cursor-pointer whitespace-nowrap shrink-0"
            >
              <TrendingDown className="w-3.5 h-3.5 text-blue-700" />
              <span>پس‌لرزه اموری</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenEEWCenter}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-50 px-3 py-2 text-xs font-semibold text-red-900 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>مرکز EEW</span>
          </button>

          <button
            type="button"
            onClick={onAcknowledge}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            <span>تأیید و بستن آلارم</span>
          </button>
        </div>
      </div>
    </div>
  );
};
