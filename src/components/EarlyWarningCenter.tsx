import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Cpu,
  History,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Siren,
  Trash2,
  TrendingDown,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { IRAN_PROVINCES } from '../data/iranGeo';
import {
  buildAlarmSpeechSummary,
  clearAcknowledgedAlarmIds,
  playAlarmCycle,
} from '../services/eew/alarmEngine';
import {
  FUTURE_BACKEND_EEW_CONTRACT,
  runEEWSignalSimulation,
} from '../services/eew/detectionEngine';
import {
  clearNotificationHistory,
  playAlertAudioTone,
  readAlertPreferences,
  readNotificationHistory,
  recordSimulationNotification,
  saveAlertPreferences,
} from '../services/eew/notificationService';
import type { EEWSimulationResult } from '../services/eew/types';
import { calculateTravelTimesLocal } from '../services/publicSeismicClient';
import type {
  ActiveSeismicAlarm,
  AlarmSoundProfile,
  AudioEngineState,
  EarthquakeEvent,
  EEWEngineState,
  NotificationHistoryRecord,
  RealTimeAlarmConfig,
} from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface EarlyWarningCenterProps {
  eew: EEWEngineState | null;
  alarmConfig: RealTimeAlarmConfig;
  onUpdateAlarmConfig: (next: RealTimeAlarmConfig) => void;
  activeAlarm: ActiveSeismicAlarm | null;
  onAcknowledgeAlarm: () => void;
  onSilenceAlarm: () => void;
  onTriggerTestAlarm: () => void;
  onPollLiveNow: () => Promise<void>;
  isPollingLive: boolean;
  lastLivePollAt: string | null;
  recentHighMagEvents: EarthquakeEvent[];
  audioState: AudioEngineState;
  onUnlockAudio: () => Promise<void>;
  historyRevision: number;
  onFocusEventOnMap?: (event: EarthquakeEvent, mode?: '2d' | '3d') => void;
  onAnalyzeOmori?: (event: EarthquakeEvent) => void;
}

export const EarlyWarningCenter: React.FC<EarlyWarningCenterProps> = ({
  eew,
  alarmConfig,
  onUpdateAlarmConfig,
  activeAlarm,
  onAcknowledgeAlarm,
  onSilenceAlarm,
  onTriggerTestAlarm,
  onPollLiveNow,
  isPollingLive,
  lastLivePollAt,
  recentHighMagEvents,
  audioState,
  onUnlockAudio,
  historyRevision,
  onFocusEventOnMap,
  onAnalyzeOmori,
}) => {
  // 1. Travel-time physics calculator
  const [distanceKm, setDistanceKm] = useState(85);
  const [depthKm, setDepthKm] = useState(12);
  const [latencySec, setLatencySec] = useState(3.5);
  const [travelResult, setTravelResult] = useState(() => calculateTravelTimesLocal(85, 12, 3.5));

  useEffect(() => {
    setTravelResult(calculateTravelTimesLocal(distanceKm, depthKm, latencySec));
  }, [distanceKm, depthKm, latencySec]);

  // 2. Controlled EEW Simulation Lab
  const [simMag, setSimMag] = useState(5.2);
  const [simDistKm, setSimDistKm] = useState(95);
  const [simDepthKm, setSimDepthKm] = useState(12);
  const [simLatencySec, setSimLatencySec] = useState(3.5);
  const [simNoiseSpikeTest, setSimNoiseSpikeTest] = useState(false);
  const [simResult, setSimResult] = useState<EEWSimulationResult | null>(null);

  // 3. Notification Preferences & History
  const [prefs, setPrefs] = useState(() => readAlertPreferences());
  const [history, setHistory] = useState<NotificationHistoryRecord[]>(() =>
    readNotificationHistory()
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [alarmPreviewFeedback, setAlarmPreviewFeedback] = useState<string | null>(null);

  useEffect(() => {
    setHistory(readNotificationHistory());
  }, [historyRevision]);

  const handleRunSimulation = () => {
    const res = runEEWSignalSimulation({
      scenarioNameFa: simNoiseSpikeTest
        ? 'آزمون رد پالس نویز تک‌ایستگاهی'
        : `شبیه‌سازی موج P/S (M ${simMag.toFixed(1)} · ${prefs.provinceFa})`,
      simulatedMagnitude: simMag,
      epicenterDistanceKm: simDistKm,
      focalDepthKm: simDepthKm,
      targetProvinceFa: prefs.provinceFa,
      telemetryLatencySec: simLatencySec,
      noiseSpikeTestOnly: simNoiseSpikeTest,
    });
    setSimResult(res);

    if (res.alertIssued) {
      const updated = recordSimulationNotification({
        provinceFa: prefs.provinceFa,
        magnitude: res.estimatedMagnitude ?? simMag,
        netLeadSec: res.netWarningLeadSec,
        sendBrowserNotification: prefs.enabled,
      });
      setHistory(updated);
      if (prefs.soundEnabled) {
        playAlertAudioTone('simulation');
      }
    }
  };

  const requestAndSavePreferences = async () => {
    let perm: NotificationPermission | 'unsupported' =
      typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

    if (typeof Notification !== 'undefined' && perm !== 'granted') {
      perm = await Notification.requestPermission();
    }

    const updated = {
      ...prefs,
      enabled: perm === 'granted' ? true : prefs.enabled,
      browserPermission: perm,
      updatedAt: new Date().toISOString(),
    };
    setPrefs(updated);
    saveAlertPreferences(updated);

    if (perm === 'granted') {
      setSaveMessage(
        `مجوز اعلان مرورگر تایید شد و پایش کاتالوگ برای ${updated.provinceFa} (M ≥ ${updated.minMagnitude}) ذخیره گردید. توجه: در نبود سرور و جریان پیوسته، تنها رخدادهای کاتالوگ هنگام باز بودن وب‌سایت اعلان می‌شوند.`
      );
    } else if (perm === 'unsupported') {
      setSaveMessage('این مرورگر از Web Notifications API پشتیبانی نمی‌کند؛ تنظیمات در تاریخچه محلی ذخیره شد.');
    } else {
      setSaveMessage('مجوز اعلان دسکتاپ توسط کاربر رد شد؛ پیام‌ها در جدول تاریخچه داخلی ثبت می‌شوند.');
    }
  };

  const handleTestTone = () => {
    const ok = playAlertAudioTone('simulation');
    if (!ok) {
      setSaveMessage('پخش صدای آزمایشی توسط سیاست مرورگر مسدود شد.');
    }
  };

  const handleClearHistory = () => {
    clearNotificationHistory();
    setHistory([]);
  };

  const handlePreviewAlarmSiren = async () => {
    await onUnlockAudio();
    const sampleSpeech =
      alarmConfig.soundProfile === 'voice_plus_siren'
        ? buildAlarmSpeechSummary({
            id: 'preview',
            magnitude: 5.4,
            magnitudeType: 'Mw',
            latitude: 35.7,
            longitude: 51.4,
            depthKm: 10,
            originTime: new Date().toISOString(),
            updatedTime: null,
            place: 'تهران',
            provinceFa: 'تهران',
            network: 'TEST',
            sourceId: 'TEST',
            sourceName: 'Preview',
            status: 'automatic',
            url: null,
            felt: null,
            cdi: null,
            mmi: null,
            tsunami: 0,
            uncertainty: {
              horizontalErrorKm: null,
              depthErrorKm: null,
              magError: null,
              rmsSec: null,
              azimuthalGapDeg: null,
              stationCount: null,
            },
          })
        : undefined;
    const ok = playAlarmCycle(alarmConfig.soundProfile, alarmConfig.volume, sampleSpeech);
    setAlarmPreviewFeedback(
      ok
        ? 'آژیر آزمایشی پخش شد و موتور صوتی مرورگر برای آلارم بلادرنگ آماده است.'
        : 'مرورگر دسترسی پخش صوت را محدود کرده است؛ با کلیک مجدد روی دکمه قفل‌گشایی صدا، موتور صوتی فعال می‌شود.'
    );
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Honest Operational Status Banner */}
      <section className="seismic-panel rounded-2xl p-6 border-amber-300 bg-amber-50/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-700" />
            <div>
              <h2 className="text-base font-bold text-[#0B1B36]">
                چارچوب نرم‌افزاری هشدار سریع زمین‌لرزه (EEW Framework)
              </h2>
              <p className="text-xs text-red-700 font-bold mt-0.5">
                وضعیت عملیاتی: {eew?.modeLabelFa || 'NOT OPERATIONAL (غیرفعال — فاقد جریان پیوسته SeedLink)'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-tech text-xs font-semibold text-slate-700 bg-white border border-amber-200 rounded-lg px-3 py-1">
              شرط فعال‌سازی: جریان پیوسته + ≥ {eew?.minimumStationsRequired || 3} ایستگاه
            </span>
            <ReportExportButtons
              compact
              buildSpec={(): StructuredReportSpec => ({
                filenameBase: 'seismo-iran-eew-report',
                titleFa: 'گزارش وضعیت هشدار سریع (EEW)، آلارم بلادرنگ و شبیه‌ساز موج P/S',
                subtitleFa:
                  'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                metaLines: [
                  `وضعیت عملیاتی: ${eew?.modeLabelFa || 'چارچوب نرم‌افزاری / شبیه‌ساز'} · آستانه آلارم بلادرنگ: M > ${alarmConfig.thresholdMag.toFixed(1)}`,
                  `آخرین پایش زنده: ${lastLivePollAt ? formatPersianDateTime(lastLivePollAt) : 'ثبت نشده'} · تاریخ گزارش: ${formatPersianDateTime(new Date().toISOString())}`,
                ],
                kpis: [
                  {
                    label: 'وضعیت پایش M > threshold',
                    value: alarmConfig.enabled ? 'فعال (Armed)' : 'متوقف',
                    sub: `بازه پایش هر ${alarmConfig.pollIntervalSec} ثانیه`,
                    tone: alarmConfig.enabled ? 'teal' : 'amber',
                  },
                  {
                    label: 'رویدادهای شاخص اخیر',
                    value: String(recentHighMagEvents.length),
                    sub: `M > ${alarmConfig.thresholdMag.toFixed(1)}`,
                    tone: 'rose',
                  },
                  {
                    label: 'ماشین‌حساب موج P/S',
                    value: `+${travelResult.netWarningLeadTimeSec.toFixed(1)} s`,
                    sub: `فاصله ${distanceKm}km · عمق ${depthKm}km`,
                    tone: 'blue',
                  },
                  {
                    label: 'سابقه آلارم و اعلان‌ها',
                    value: String(history.length),
                    sub: 'رکورد ثبت‌شده مرورگر',
                    tone: 'navy',
                  },
                ],
                sections: [
                  {
                    title: 'وضعیت چارچوب هشدار سریع و نتیجه محاسبه فیزیک موج P/S',
                    paragraphs: [
                      eew?.reasonFa ||
                        'سرویس عمومی فاقد جریان پیوسته SeedLink بلادرنگ است؛ لذا هشدار سریع رسمی در وضعیت غیرعملیاتی و آزمایشگاهی قرار دارد.',
                    ],
                    bullets: [
                      `نتیجه ماشین‌حساب موج P و S: فاصله سطحی ${distanceKm} km، ژرفا ${depthKm} km، تاخیر پردازش ${latencySec} s -> زمان رسیدن موج P: ${travelResult.pWaveArrivalSec.toFixed(2)} s، موج S: ${travelResult.sWaveArrivalSec.toFixed(2)} s، فرصت خالص هشدار: ${travelResult.netWarningLeadTimeSec.toFixed(2)} s.`,
                      simResult
                        ? `آخرین شبیه‌سازی کنترل‌شده: ${simResult.params.scenarioNameFa} · نتیجه: ${simResult.alertIssued ? 'صدور هشدار (Alert Issued)' : 'عدم صدور هشدار'} · سطح: ${simResult.alertTierFa} (فرصت خالص: ${simResult.netWarningLeadSec.toFixed(1)} s)`
                        : 'هنوز سناریوی شبیه‌سازی کنترل‌شده در این نشست اجرا نشده است.',
                    ],
                  },
                  ...(recentHighMagEvents.length > 0
                    ? [
                        {
                          title: `رویدادهای بزرگ شناسایی‌شده (M > ${alarmConfig.thresholdMag.toFixed(1)})`,
                          table: {
                            headers: ['زمان وقوع', 'موقعیت', 'استان', 'بزرگا', 'ژرفا (km)'],
                            rtlCols: [0, 1, 2],
                            colWeights: [1.5, 2.2, 1.1, 0.8, 0.8],
                            rows: recentHighMagEvents.slice(0, 30).map((ev) => [
                              formatPersianDateTime(ev.originTime),
                              ev.place,
                              ev.provinceFa || 'ایران',
                              `M ${ev.magnitude.toFixed(1)}`,
                              String(ev.depthKm),
                            ]),
                          },
                        },
                      ]
                    : []),
                  ...(history.length > 0
                    ? [
                        {
                          title: 'تاریخچه اعلان‌ها و هشدارهای ثبت‌شده',
                          table: {
                            headers: ['زمان ثبت', 'نوع', 'عنوان', 'استان', 'بزرگا'],
                            rtlCols: [0, 1, 2, 3],
                            colWeights: [1.4, 1, 2.1, 1, 0.7],
                            rows: history.slice(0, 30).map((h) => [
                              formatPersianDateTime(h.createdAt),
                              h.isSimulation ? 'شبیه‌سازی' : 'رویداد کاتالوگ/زنده',
                              h.titleFa,
                              h.provinceFa || 'ایران',
                              h.magnitude !== null ? `M ${h.magnitude.toFixed(1)}` : '—',
                            ]),
                          },
                        },
                      ]
                    : []),
                ],
                methodologyNoteFa:
                  eew?.scientificDisclaimerFa ||
                  'این بخش بر پایه مدل زمان سیر امواج پوسته‌ای و پایش کاتالوگ/فید USGS طراحی شده و جایگزین شبکه ملی هشدار سریع متصل به SeedLink نیست.',
                dataSourceFooterFa: 'USGS Real-time Feed · EEW Simulation & Alarm Log',
              })}
            />
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{eew?.reasonFa}</p>

        <div className="pt-3 border-t border-amber-200/80 flex items-start gap-2 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{eew?.scientificDisclaimerFa}</p>
        </div>
      </section>

      {/* Real-Time M > 5.0 Audio Warning & Alarm Console */}
      <section className="seismic-panel rounded-2xl p-6 space-y-5 border-red-200/80">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-red-700">
                <Siren className="w-4 h-4" />
                <span>سیستم آلارم بلادرنگ و هشدار صوتی رویدادهای شدید</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-semibold ${
                  alarmConfig.enabled ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                {alarmConfig.enabled
                  ? `پایش فعال (M > ${alarmConfig.thresholdMag.toFixed(1)})`
                  : 'پایش بلادرنگ متوقف'}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-semibold ${
                  audioState === 'ready'
                    ? 'text-blue-700'
                    : audioState === 'needs_unlock'
                    ? 'text-amber-700'
                    : 'text-red-700'
                }`}
              >
                {audioState === 'ready'
                  ? 'موتور صوتی مرورگر آماده'
                  : audioState === 'needs_unlock'
                  ? 'نیازمند کلیک کاربر برای قفل‌گشایی صدا'
                  : 'فاقد پشتیبانی Web Audio'}
              </span>
            </div>
            <h3 className="text-base font-bold text-[#0B1B36]">
              پایش پیوسته فید زنده و آژیر خودکار برای زمین‌لرزه‌های بزرگ‌تر از {alarmConfig.thresholdMag.toFixed(1)} ریشتر
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              با دریافت هر رویداد جدید با بزرگای بیش از{' '}
              <span className="font-mono-tech tabular-nums font-bold text-[#0B1B36]">
                {alarmConfig.thresholdMag.toFixed(1)}
              </span>{' '}
              ریشتر از فید زنده USGS یا سوکت تله‌متری، آژیر صوتی اضطراری و بنر هشدار بلادرنگ در تمام صفحات فعال می‌شود (مکمل اطلاع‌رسانی رویداد و مستقل از جریان SeedLink).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {audioState === 'needs_unlock' && (
              <button
                type="button"
                onClick={() => void onUnlockAudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>قفل‌گشایی و آماده‌سازی صدا</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void onPollLiveNow()}
              disabled={isPollingLive}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] border border-blue-200 hover:bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPollingLive ? 'animate-spin' : ''}`} />
              <span>{isPollingLive ? 'در حال پایش...' : 'بررسی لحظه‌ای فید زنده'}</span>
            </button>
            <button
              type="button"
              onClick={onTriggerTestAlarm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>آزمون آلارم بلادرنگ (M 5.6)</span>
            </button>
          </div>
        </div>

        {/* Active Alarm Status Strip inside EEW Center */}
        {activeAlarm && (
          <div className="rounded-xl border-2 border-red-600 bg-red-50/90 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-extrabold text-red-900 flex items-center gap-2">
                <Siren className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  {activeAlarm.isTestSimulation
                    ? 'آلارم آزمایشی در حال اجرا'
                    : 'آلارم فعال رویداد لرزه‌ای شدید'}
                </span>
                <span className="font-mono-tech tabular-nums text-red-700">
                  M {activeAlarm.event.magnitude.toFixed(1)}
                </span>
              </div>
              <div className="text-xs text-[#0B1B36] font-medium">
                {activeAlarm.event.place} · {activeAlarm.event.provinceFa || 'ایران'} · ژرفا{' '}
                <span className="font-mono-tech tabular-nums">{activeAlarm.event.depthKm} km</span> ·{' '}
                {formatPersianDateTime(activeAlarm.event.originTime)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeAlarm.soundPlaying && (
                <button
                  type="button"
                  onClick={onSilenceAlarm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-300 hover:bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>قطع آژیر</span>
                </button>
              )}
              <button
                type="button"
                onClick={onAcknowledgeAlarm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>تأیید و خاموش کردن آلارم</span>
              </button>
            </div>
          </div>
        )}

        {/* Real-Time Alarm Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#F8FBFF] border border-blue-100 rounded-xl p-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              وضعیت پایش خودکار
            </label>
            <button
              type="button"
              onClick={() =>
                onUpdateAlarmConfig({ ...alarmConfig, enabled: !alarmConfig.enabled })
              }
              className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                alarmConfig.enabled
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-600 border-blue-200 hover:bg-blue-50'
              }`}
            >
              {alarmConfig.enabled ? 'پایش بلادرنگ روشن است' : 'پایش بلادرنگ خاموش'}
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              آستانه بزرگای آلارم
            </label>
            <select
              value={alarmConfig.thresholdMag}
              onChange={(e) =>
                onUpdateAlarmConfig({
                  ...alarmConfig,
                  thresholdMag: Number(e.target.value),
                })
              }
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech tabular-nums text-[#0B1B36]"
            >
              <option value={4.5}>M &gt; 4.5 ریشتر</option>
              <option value={5.0}>M &gt; 5.0 ریشتر (پیش‌فرض)</option>
              <option value={5.5}>M &gt; 5.5 ریشتر</option>
              <option value={6.0}>M &gt; 6.0 ریشتر</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              بازه پایش زنده (Polling)
            </label>
            <select
              value={alarmConfig.pollIntervalSec}
              onChange={(e) =>
                onUpdateAlarmConfig({
                  ...alarmConfig,
                  pollIntervalSec: Number(e.target.value) as 15 | 30 | 60,
                })
              }
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech tabular-nums text-[#0B1B36]"
            >
              <option value={15}>هر ۱۵ ثانیه</option>
              <option value={30}>هر ۳۰ ثانیه (پیش‌فرض)</option>
              <option value={60}>هر ۶۰ ثانیه</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              الگوی آژیر صوتی
            </label>
            <select
              value={alarmConfig.soundProfile}
              onChange={(e) =>
                onUpdateAlarmConfig({
                  ...alarmConfig,
                  soundProfile: e.target.value as AlarmSoundProfile,
                })
              }
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
            >
              <option value="eew_siren">آژیر دو تُنی اضطراری EEW</option>
              <option value="pulse_beacon">بوق پالسی مرکز پایش</option>
              <option value="voice_plus_siren">آژیر + اعلام صوتی فارسی</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              محدوده استان پایش
            </label>
            <select
              value={alarmConfig.provinceFilter}
              onChange={(e) =>
                onUpdateAlarmConfig({
                  ...alarmConfig,
                  provinceFilter: e.target.value,
                })
              }
              className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
            >
              <option value="همه استان‌ها">همه استان‌های ایران</option>
              {IRAN_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Volume, Loop, Preview & Last Poll Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2.5 min-w-[200px]">
              <Volume2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span className="text-slate-600 whitespace-nowrap">
                بلندی صدا:{' '}
                <strong className="font-mono-tech tabular-nums text-[#0B1B36]">
                  {Math.round(alarmConfig.volume * 100)}٪
                </strong>
              </span>
              <input
                type="range"
                min={0.15}
                max={1.0}
                step={0.05}
                value={alarmConfig.volume}
                onChange={(e) =>
                  onUpdateAlarmConfig({
                    ...alarmConfig,
                    volume: Number(e.target.value),
                  })
                }
                className="w-24 accent-blue-700"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alarmConfig.loopUntilAcknowledged}
                onChange={(e) =>
                  onUpdateAlarmConfig({
                    ...alarmConfig,
                    loopUntilAcknowledged: e.target.checked,
                  })
                }
                className="accent-red-600"
              />
              <span>تکرار پیوسته آژیر تا زمان تأیید کاربر</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alarmConfig.browserNotification}
                onChange={(e) =>
                  onUpdateAlarmConfig({
                    ...alarmConfig,
                    browserNotification: e.target.checked,
                  })
                }
                className="accent-blue-700"
              />
              <span>اعلان دسکتاپ مرورگر</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePreviewAlarmSiren()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-600" />
              <span>پیش‌نمایش صدای آژیر</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearAcknowledgedAlarmIds();
                setAlarmPreviewFeedback('فهرست رویدادهای تأییدشده پاک‌سازی شد.');
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>بازنشانی تأییدیه‌ها</span>
            </button>
            <span className="font-mono-tech tabular-nums text-[11px] text-slate-500">
              آخرین بررسی زنده: {lastLivePollAt ? formatPersianDateTime(lastLivePollAt) : 'در انتظار'}
            </span>
          </div>
        </div>

        {alarmPreviewFeedback && (
          <p className="text-xs text-blue-900 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {alarmPreviewFeedback}
          </p>
        )}

        {/* Recent M > threshold events observed in feed */}
        <div className="rounded-xl border border-blue-100 bg-[#F8FBFF] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-blue-100 flex items-center justify-between text-xs">
            <span className="font-bold text-[#0B1B36]">
              رویدادهای با بزرگای بیش از {alarmConfig.thresholdMag.toFixed(1)} ریشتر در پایش اخیر
            </span>
            <span className="font-mono-tech tabular-nums text-slate-500">
              {recentHighMagEvents.length} رویداد
            </span>
          </div>

          {recentHighMagEvents.length === 0 ? (
            <div className="px-4 py-4 text-xs text-slate-500">
              در فید زنده ۲۴ ساعت / کاتالوگ بارگذاری‌شده فعلی، رویدادی با بزرگای بیشتر از{' '}
              <span className="font-mono-tech tabular-nums font-semibold">
                {alarmConfig.thresholdMag.toFixed(1)}
              </span>{' '}
              ثبت نشده است. با دکمه «آزمون آلارم بلادرنگ» می‌توانید عملکرد آژیر و هشدار را بررسی کنید.
            </div>
          ) : (
            <div className="divide-y divide-blue-100 max-h-56 overflow-y-auto bg-white">
              {recentHighMagEvents.slice(0, 12).map((ev) => (
                <div
                  key={ev.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#F8FBFF]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech tabular-nums font-extrabold text-red-700">
                        M {ev.magnitude.toFixed(1)}
                      </span>
                      <span className="font-bold text-[#0B1B36] truncate">{ev.place}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ev.provinceFa || 'ایران'} · ژرفا{' '}
                      <span className="font-mono-tech tabular-nums">{ev.depthKm} km</span> ·{' '}
                      {formatPersianDateTime(ev.originTime)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onAnalyzeOmori && (
                      <button
                        type="button"
                        onClick={() => onAnalyzeOmori(ev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-[11px] font-semibold text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <TrendingDown className="w-3 h-3" />
                        <span>اموری ۱۰۰ km</span>
                      </button>
                    )}
                    {onFocusEventOnMap && (
                      <button
                        type="button"
                        onClick={() => onFocusEventOnMap(ev, '3d')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F8FF] border border-blue-200 hover:bg-blue-100 text-[11px] font-semibold text-blue-700 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>نقشه ۳بعدی</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5-Stage Pipeline Architecture */}
      <section className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-700" />
            <span>جریان کاری ۵ مرحله‌ای آشکارسازی موج P و تخمین موج S</span>
          </h3>
          <span className="font-mono-tech text-[11px] font-semibold text-blue-700">
            STA={eew?.parameters.staWindowSec ?? 1.0}s · LTA={eew?.parameters.ltaWindowSec ?? 10.0}s · Vp={eew?.parameters.assumedVpKmPerSec ?? 6.0} km/s · Vs={eew?.parameters.assumedVsKmPerSec ?? 3.5} km/s
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-blue-100 rounded-xl border border-blue-100 bg-[#F8FBFF]">
          {(eew?.stages || []).map((st) => (
            <div key={st.id} className="p-4 space-y-2">
              <div className="text-xs font-bold text-[#0B1B36]">{st.titleFa}</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{st.descriptionFa}</p>
              <div className="text-[10px] font-mono-tech font-semibold pt-1">
                {st.status === 'ready' && <span className="text-teal-700">● منطق STA/LTA آماده</span>}
                {st.status === 'requires_stream' && <span className="text-amber-700">▲ نیازمند SeedLink سرور</span>}
                {st.status === 'standby' && <span className="text-slate-500">○ در انتظار جریان زنده</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive EEW Signal SIMULATION Lab */}
      <section className="seismic-panel rounded-2xl p-6 space-y-4 border-sky-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-mono-tech text-[11px] font-bold">
                SIMULATION MODE
              </span>
              <h3 className="text-sm font-bold text-[#0B1B36]">
                آزمایشگاه شبیه‌سازی خط لوله آشکارسازی STA/LTA و هم‌زمانی چندایستگاهی
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              اجرای واقعی الگوریتم STA/LTA و آزمون رد نویز تک‌ایستگاهی روی سیگنال‌های مصنوعی کنترل‌شده (صرفاً جهت آزمون نرم‌افزاری؛ هشدار واقعی نیست)
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunSimulation}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>اجرای سناریوی شبیه‌سازی EEW</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#F8FBFF] border border-blue-100 rounded-xl p-4">
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              بزرگای شبیه‌سازی: <strong className="font-mono-tech text-blue-700">M {simMag.toFixed(1)}</strong>
            </label>
            <input
              type="range"
              min={3.0}
              max={7.5}
              step={0.1}
              value={simMag}
              onChange={(e) => setSimMag(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              فاصله رومرکز تا شهر هدف: <strong className="font-mono-tech text-blue-700">{simDistKm} km</strong>
            </label>
            <input
              type="range"
              min={15}
              max={350}
              step={5}
              value={simDistKm}
              onChange={(e) => setSimDistKm(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              عمق کانونی: <strong className="font-mono-tech text-blue-700">{simDepthKm} km</strong>
            </label>
            <input
              type="range"
              min={5}
              max={60}
              step={1}
              value={simDepthKm}
              onChange={(e) => setSimDepthKm(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              تأخیر پردازش/مخابرات: <strong className="font-mono-tech text-blue-700">{simLatencySec.toFixed(1)} s</strong>
            </label>
            <input
              type="range"
              min={1.0}
              max={10.0}
              step={0.5}
              value={simLatencySec}
              onChange={(e) => setSimLatencySec(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <label className="flex items-center gap-2 rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36] cursor-pointer">
            <input
              type="checkbox"
              checked={simNoiseSpikeTest}
              onChange={(e) => setSimNoiseSpikeTest(e.target.checked)}
              className="accent-amber-600"
            />
            <span>آزمون رد پالس نویز تک‌ایستگاهی</span>
          </label>
        </div>

        {simResult && (
          <div className="space-y-4 pt-2">
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-950">
                [شبیه‌سازی آزمایشی] نتیجه: {simResult.alertTierFa}
              </span>
              <span className="font-mono-tech text-amber-900">
                ایستگاه‌های تاییدشده: {simResult.confirmedStationCount}/3 · زمان پیش‌هشدار خالص: {simResult.netWarningLeadSec} s
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {simResult.stationTriggers.map((st) => (
                <div key={st.stationLabel} className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech font-bold text-blue-800">{st.stationLabel}</span>
                    <span className={`font-semibold ${st.passedNoiseFilter ? 'text-teal-700' : 'text-red-700'}`}>
                      {st.passedNoiseFilter ? '✓ تحریک معتبر' : '✕ ردشده / بدون موج'}
                    </span>
                  </div>
                  <div className="text-slate-600 font-mono-tech text-[11px]">
                    فاصله: {st.distanceKm} km · Peak STA/LTA: {st.peakStaLta}
                  </div>
                  <div className="text-slate-500 font-mono-tech text-[11px]">
                    P نظری: {st.pArrivalSec}s · S نظری: {st.sArrivalSec}s · Pick: {st.detectedPickSec ?? '—'}s
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {simResult.steps.map((s) => (
                <div key={s.stepNumber} className="rounded-xl border border-blue-100 bg-white p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B36]">{s.titleFa}</span>
                    {s.status === 'passed' || s.status === 'triggered' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{s.summaryFa}</p>
                  <div className="font-mono-tech text-[10px] text-blue-700 font-semibold">{s.metricText}</div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500">{simResult.disclaimerFa}</p>
          </div>
        )}
      </section>

      {/* Travel Time Calculator + Notification Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="seismic-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-[#0B1B36]">محاسبه‌گر فیزیکی زمان رسیدن موج P و S</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            محاسبه اختلاف زمانی بین موج اولیه P (۶٫۰ km/s) و موج برشی S (۳٫۵ km/s) با احتساب کسر تأخیر پردازش و شبکه (Processing Latency).
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">فاصله رومرکزی (km)</label>
              <input
                type="number"
                min={0}
                max={1500}
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value))}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech text-[#0B1B36]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">عمق کانونی (km)</label>
              <input
                type="number"
                min={1}
                max={300}
                value={depthKm}
                onChange={(e) => setDepthKm(Number(e.target.value))}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech text-[#0B1B36]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">تأخیر پردازش (s)</label>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={latencySec}
                onChange={(e) => setLatencySec(Number(e.target.value))}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech text-[#0B1B36]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-blue-100">
            <div>
              <span className="text-[10px] text-slate-500 block">فاصله کانونی</span>
              <span className="font-mono-tech text-sm font-bold text-[#0B1B36]">
                {travelResult.hypocentralDistanceKm} km
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">رسیدن موج P</span>
              <span className="font-mono-tech text-sm font-bold text-sky-700">
                {travelResult.pWaveArrivalSec} s
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">رسیدن موج S</span>
              <span className="font-mono-tech text-sm font-bold text-amber-700">
                {travelResult.sWaveArrivalSec} s
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">اختلاف نظری S-P</span>
              <span className="font-mono-tech text-sm font-bold text-blue-700">
                {travelResult.theoreticalLeadTimeSec} s
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">پیش‌هشدار خالص</span>
              <span className="font-mono-tech text-sm font-bold text-teal-700">
                {travelResult.netWarningLeadTimeSec} s
              </span>
            </div>
          </div>
        </section>

        <section className="seismic-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
              <BellRing className="w-4 h-4 text-blue-700" />
              <span>تنظیمات اعلان کاتالوگ مرورگر و آستانه منطقه</span>
            </h3>
            <span className="text-[11px] font-mono-tech text-slate-500">
              Permission: {prefs.browserPermission}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">منطقه پایش</label>
              <select
                value={prefs.provinceFa}
                onChange={(e) => setPrefs((p) => ({ ...p, provinceFa: e.target.value }))}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs text-[#0B1B36]"
              >
                <option value="همه استان‌ها">همه استان‌های ایران</option>
                {IRAN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">حداقل بزرگا برای اعلان</label>
              <select
                value={prefs.minMagnitude}
                onChange={(e) => setPrefs((p) => ({ ...p, minMagnitude: Number(e.target.value) }))}
                className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-mono-tech text-[#0B1B36]"
              >
                <option value={3.5}>M ≥ 3.5</option>
                <option value={4.0}>M ≥ 4.0</option>
                <option value={4.5}>M ≥ 4.5</option>
                <option value={5.0}>M ≥ 5.0</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.soundEnabled}
              onChange={(e) => {
                const next = { ...prefs, soundEnabled: e.target.checked };
                setPrefs(next);
                saveAlertPreferences(next);
              }}
              className="accent-blue-700"
            />
            <span>پخش آژیر صوتی مرورگر (Web Audio API) هنگام رخداد جدید یا شبیه‌سازی</span>
          </label>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={requestAndSavePreferences}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>فعال‌سازی و ذخیره تنظیمات اعلان</span>
            </button>
            <button
              type="button"
              onClick={handleTestTone}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F4F8FF] border border-blue-200 px-4 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-600" />
              <span>آزمایش صدای هشدار</span>
            </button>
          </div>

          {saveMessage && (
            <p className="text-xs text-blue-900 bg-sky-50 border border-sky-200 rounded-xl p-3 leading-relaxed">
              {saveMessage}
            </p>
          )}
        </section>
      </div>

      {/* Notification History + Backend Contract */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 seismic-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
              <History className="w-4 h-4 text-blue-700" />
              <span>تاریخچه اعلان‌ها و آزمایش‌های شبیه‌سازی</span>
            </h3>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>پاک کردن</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-blue-50 max-h-[300px] overflow-y-auto">
            {history.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                هنوز هیچ اعلان کاتالوگ یا آزمایش شبیه‌سازی در مرورگر ثبت نشده است.
              </div>
            ) : (
              history.map((item) => (
                <div key={item.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B36]">{item.titleFa}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        item.isSimulation
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {item.isSimulation ? 'شبیه‌سازی EEW' : 'اعلان کاتالوگ'}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{item.messageFa}</p>
                  <div className="text-[10px] font-mono-tech text-slate-400">
                    {formatPersianDateTime(item.createdAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 seismic-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <Server className="w-4 h-4 text-teal-600" />
            <span>قرارداد اتصال آینده به سرور عملیاتی (Backend EEW Contract)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {FUTURE_BACKEND_EEW_CONTRACT.architectureSummaryFa}
          </p>
          <div className="rounded-xl bg-[#F8FBFF] border border-blue-100 p-3 font-mono-tech text-[11px] text-slate-700 space-y-1" dir="ltr">
            <div>WS: {FUTURE_BACKEND_EEW_CONTRACT.websocketEndpoint}</div>
            <div>Stream: {FUTURE_BACKEND_EEW_CONTRACT.seedlinkProtocol}</div>
          </div>
          <ul className="space-y-1 text-[11px] text-slate-600 list-disc pr-4">
            {FUTURE_BACKEND_EEW_CONTRACT.staticHostingLimitationsFa.map((lim, i) => (
              <li key={i}>{lim}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
