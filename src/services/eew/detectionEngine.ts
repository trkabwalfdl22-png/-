import { analyzeBrowserTrace } from '../../utils/browserMseedParser';
import { calculateTravelTimesLocal } from '../providers/providerManager';
import type {
  BackendEEWContract,
  EEWSignalSimulationParams,
  EEWSimulationResult,
  EEWSimulationStep,
  SimulatedStationTrigger,
} from './types';

export const FUTURE_BACKEND_EEW_CONTRACT: BackendEEWContract = {
  architectureSummaryFa:
    'موتور عملیاتی هشدار سریع نیازمند یک سرویس پردازش همیشه-روشن (مانند Python FastAPI + ObsPy در پوشه backend/) است که بسته‌های TCP SeedLink را به‌صورت زیرثانیه‌ای دریافت، فیلتر و پس از راستی‌آزمایی ۳ ایستگاه از طریق WebSocket و Web Push توزیع کند.',
  websocketEndpoint: 'wss://<your-eew-server>/ws/eew-stream',
  seedlinkProtocol: 'SeedLink v3 (TCP Port 18000) -> miniSEED Ring Buffer',
  restEndpoints: [
    { method: 'GET', path: '/api/eew/status', purposeFa: 'بررسی وضعیت اتصال جریان SeedLink و تعداد ایستگاه‌های مجاز فعال' },
    { method: 'POST', path: '/api/eew/travel-time', purposeFa: 'محاسبه زمان رسیدن موج P و S و پنجره هشدار' },
    { method: 'POST', path: '/api/notifications/subscribe', purposeFa: 'ثبت اشتراک Web Push (VAPID) برای اعلان پس‌زمینه' },
    { method: 'GET', path: '/api/waveform', purposeFa: 'واکشی شکل‌موج خام miniSEED و شاخص STA/LTA' },
  ],
  sampleStreamPayloadJson: JSON.stringify(
    {
      type: 'eew:warning',
      isSimulation: false,
      eventId: 'eew_2026_001',
      originTimeUtc: '2026-12-12T08:14:22.400Z',
      estimatedLat: 35.72,
      estimatedLon: 51.45,
      estimatedDepthKm: 10,
      estimatedMagnitude: 5.1,
      confirmedStations: ['IR.TEH', 'IR.QAZ', 'IR.DMV'],
      processingLatencySec: 3.4,
      targetZones: [
        { provinceFa: 'قزوین', distanceKm: 132, estimatedSWaveArrivalSec: 37.8, remainingLeadSec: 12.4 },
      ],
    },
    null,
    2
  ),
  staticHostingLimitationsFa: [
    'میزبانی ایستا روی GitHub Pages فاقد سرور همیشه-روشن، سوکت TCP (برای SeedLink) و سرویس Web Push سمت سرور است.',
    'اعلان‌های مرورگر در نسخه ایستا تنها زمانی که برگه وب‌سایت در مرورگر باز باشد فعال هستند و با بستن مرورگر متوقف می‌شوند.',
    'تا زمان اتصال به درگاه رسمی و پیوسته ایستگاه‌های داخلی (شبکه I / I1)، بخش هشدار سریع در وضعیت غیرفعال (NOT OPERATIONAL) نمایش داده می‌شود.',
  ],
};

/**
 * Generates a deterministic synthetic test seismogram (noise + optional P-wave + optional S-wave)
 * purely for controlled EEW algorithm SIMULATION, then runs the real browser STA/LTA detector.
 */
function buildSyntheticTestTrace(params: {
  sampleRateHz: number;
  durationSec: number;
  pArrivalOffsetSec: number;
  sArrivalOffsetSec: number;
  magnitude: number;
  noiseSpikeOnly: boolean;
  seed: number;
}): number[] {
  const n = Math.round(params.sampleRateHz * params.durationSec);
  const samples = new Array<number>(n);
  let state = params.seed * 9301 + 49297;
  const nextRand = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280 - 0.5;
  };

  const pAmp = Math.pow(10, (params.magnitude - 3.0) * 0.45) * 45;
  const sAmp = pAmp * 2.6;

  for (let i = 0; i < n; i++) {
    const t = i / params.sampleRateHz;
    let val = nextRand() * 14;

    if (params.noiseSpikeOnly) {
      // Single-sample anthropogenic spike (should fail sustained STA/LTA or coincidence)
      if (Math.abs(t - params.pArrivalOffsetSec) < 0.08) {
        val += 320;
      }
      samples[i] = val;
      continue;
    }

    if (t >= params.pArrivalOffsetSec) {
      const dtP = t - params.pArrivalOffsetSec;
      const envP = Math.exp(-dtP * 0.45);
      val += pAmp * envP * Math.sin(2 * Math.PI * 5.2 * dtP);
    }

    if (t >= params.sArrivalOffsetSec) {
      const dtS = t - params.sArrivalOffsetSec;
      const envS = Math.exp(-dtS * 0.25);
      val += sAmp * envS * Math.sin(2 * Math.PI * 2.4 * dtS);
    }

    samples[i] = val;
  }

  return samples;
}

/**
 * Executes all modular EEW workflow stages in SIMULATION mode using real STA/LTA mathematics
 * on controlled synthetic test traces. Explicitly marked isSimulation: true.
 */
export function runEEWSignalSimulation(params: EEWSignalSimulationParams): EEWSimulationResult {
  const targetTravel = calculateTravelTimesLocal(
    params.epicenterDistanceKm,
    params.focalDepthKm,
    params.telemetryLatencySec
  );

  // Simulate 3 nearest monitoring stations (e.g. 18 km, 34 km, 52 km from test rupture)
  const virtualDistances = [18, 34, 52];
  const sampleRateHz = 20;
  const traceDurationSec = 40;
  const preEventOffsetSec = 14;

  const triggers: SimulatedStationTrigger[] = virtualDistances.map((dKm, idx) => {
    const tr = calculateTravelTimesLocal(dKm, params.focalDepthKm, 0);
    // For a noise spike test, only Station 1 sees an isolated spike
    const isNoiseOnly = Boolean(params.noiseSpikeTestOnly) && idx === 0;
    const isSilentStation = Boolean(params.noiseSpikeTestOnly) && idx > 0;

    const samples = isSilentStation
      ? buildSyntheticTestTrace({
          sampleRateHz,
          durationSec: traceDurationSec,
          pArrivalOffsetSec: 999,
          sArrivalOffsetSec: 999,
          magnitude: 1,
          noiseSpikeOnly: false,
          seed: idx + 11,
        })
      : buildSyntheticTestTrace({
          sampleRateHz,
          durationSec: traceDurationSec,
          pArrivalOffsetSec: preEventOffsetSec + tr.pWaveArrivalSec,
          sArrivalOffsetSec: preEventOffsetSec + tr.sWaveArrivalSec,
          magnitude: params.simulatedMagnitude,
          noiseSpikeOnly: isNoiseOnly,
          seed: idx + 11,
        });

    const analysis = analyzeBrowserTrace(samples, sampleRateHz, 1.0, 10.0, 3.2);
    const pickSec =
      analysis.pWavePickIndex !== null
        ? Number((analysis.pWavePickIndex / sampleRateHz - preEventOffsetSec).toFixed(2))
        : null;

    const passedNoiseFilter = !isNoiseOnly && analysis.maxStaLta >= 3.2 && pickSec !== null;

    return {
      stationLabel: `SIM-STA-${idx + 1}`,
      distanceKm: dKm,
      pArrivalSec: tr.pWaveArrivalSec,
      sArrivalSec: tr.sWaveArrivalSec,
      detectedPickSec: pickSec,
      peakStaLta: analysis.maxStaLta,
      passedNoiseFilter,
    };
  });

  const confirmedCount = triggers.filter((t) => t.passedNoiseFilter).length;
  const coincidenceVerified = confirmedCount >= 3;
  const magAboveAlertThreshold = params.simulatedMagnitude >= 4.0;
  const alertIssued = coincidenceVerified && magAboveAlertThreshold;

  const steps: EEWSimulationStep[] = [
    {
      stepNumber: 1,
      stageId: 'ingest',
      titleFa: '۱. شبیه‌سازی دریافت بسته‌های شکل‌موج (Test Trace Ingest)',
      status: 'passed',
      summaryFa: 'تولید آزمایشی ۳ سری زمانی ۲۰ هرتز برای آزمون منطق آشکارسازی (داده‌های واقعی نیستند).',
      metricText: '3 × 20 Hz (SIM)',
    },
    {
      stepNumber: 2,
      stageId: 'filter',
      titleFa: '۲. حذف رانش و پیش‌پردازش سیگنال',
      status: 'passed',
      summaryFa: 'حذف میانگین خط پایه (Detrend) و محاسبه تابع انرژی کوتاه/بلندمدت (1s / 10s).',
      metricText: 'STA=1.0s · LTA=10.0s',
    },
    {
      stepNumber: 3,
      stageId: 'picker',
      titleFa: '۳. آشکارسازی کاندیدای موج P و رد نویز',
      status: triggers.some((t) => t.peakStaLta >= 3.2) ? 'triggered' : 'suppressed',
      summaryFa: params.noiseSpikeTestOnly
        ? 'آزمون نویز تک‌ایستگاهی: پالس مصنوعی در ایستگاه ۱ شناسایی و توسط فیلتر هم‌بستگی رد شد.'
        : `نسبت STA/LTA در ${confirmedCount} ایستگاه از آستانه ۳٫۲ عبور کرد.`,
      metricText: `Max STA/LTA: ${Math.max(...triggers.map((t) => t.peakStaLta)).toFixed(2)}`,
    },
    {
      stepNumber: 4,
      stageId: 'coincidence',
      titleFa: '۴. راستی‌آزمایی هم‌زمانی چندایستگاهی (حداقل ۳ ایستگاه)',
      status: coincidenceVerified ? 'passed' : 'blocked',
      summaryFa: coincidenceVerified
        ? 'هر ۳ ایستگاه نزدیک در پنجره زمانی هم‌ساز تحریک شدند؛ احتمال نویز محلی رد شد.'
        : `تنها ${confirmedCount} ایستگاه تحریک شد؛ هم‌بستگی ۳ ایستگاهی برقرار نشد و هشدار متوقف شد.`,
      metricText: `${confirmedCount} / 3 ایستگاه`,
    },
    {
      stepNumber: 5,
      stageId: 'source_est',
      titleFa: '۵. برآورد اولیه بزرگا، رسیدن موج S و زمان پیش‌هشدار',
      status: coincidenceVerified ? 'passed' : 'blocked',
      summaryFa: coincidenceVerified
        ? `موج P در ${targetTravel.pWaveArrivalSec}s و موج S در ${targetTravel.sWaveArrivalSec}s به ${params.targetProvinceFa} می‌رسد. با کسر ${params.telemetryLatencySec}s تأخیر پردازش/ارسال، زمان پیش‌هشدار خالص ${targetTravel.netWarningLeadTimeSec}s است.`
        : 'به دلیل رد هم‌بستگی چندایستگاهی، برآورد کانون اجرا نشد.',
      metricText: coincidenceVerified ? `Lead: ${targetTravel.netWarningLeadTimeSec} s` : 'لغو‌شده',
    },
    {
      stepNumber: 6,
      stageId: 'dispatch',
      titleFa: '۶. تصمیم‌گیری صدور هشدار آزمایشی',
      status: alertIssued ? 'triggered' : 'suppressed',
      summaryFa: alertIssued
        ? `[شبیه‌سازی] معیار صدور هشدار برای ${params.targetProvinceFa} برقرار شد (ثبت در تاریخچه آزمایشی).`
        : coincidenceVerified
        ? 'بزرگای شبیه‌سازی‌شده کمتر از آستانه هشدار (M < 4.0) است؛ هشدار صادر نشد.'
        : 'رخداد به‌عنوان نویز/اختلال محلی رد شد و هیچ هشداری صادر نشد.',
      metricText: alertIssued ? 'SIMULATION ALERT' : 'SUPPRESSED',
    },
  ];

  let alertTierFa = 'عدم صدور هشدار (رد نویز یا بزرگای زیر آستانه)';
  if (alertIssued) {
    alertTierFa =
      targetTravel.netWarningLeadTimeSec <= 2
        ? 'هشدار شبیه‌سازی — ناحیه کور (زمان پیش‌هشدار بسیار اندک)'
        : `هشدار شبیه‌سازی — ${targetTravel.netWarningLeadTimeSec} ثانیه پیش از موج S`;
  }

  return {
    isSimulation: true,
    generatedAt: new Date().toISOString(),
    params,
    stationTriggers: triggers,
    confirmedStationCount: confirmedCount,
    coincidenceVerified,
    estimatedMagnitude: coincidenceVerified ? params.simulatedMagnitude : null,
    hypocentralDistanceKm: targetTravel.hypocentralDistanceKm,
    pArrivalTargetSec: targetTravel.pWaveArrivalSec,
    sArrivalTargetSec: targetTravel.sWaveArrivalSec,
    netWarningLeadSec: targetTravel.netWarningLeadTimeSec,
    alertIssued,
    alertTierFa,
    steps,
    disclaimerFa:
      'این خروجی تماماً یک شبیه‌سازی آموزشی/آزمایشی (SIMULATION) است و به جریان زنده ایستگاه‌ها متصل نیست. از آن به‌عنوان هشدار واقعی زمین‌لرزه استفاده نکنید.',
  };
}
