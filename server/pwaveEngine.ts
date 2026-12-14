import type { DataSourceStatus, EEWEngineState } from '../src/types/seismic.ts';

export function buildEEWEngineState(sources: DataSourceStatus[]): EEWEngineState {
  const seedLink = sources.find((s) => s.id === 'EARTHSCOPE_SEEDLINK');
  const irI = sources.find((s) => s.id === 'IR_I');
  const irI1 = sources.find((s) => s.id === 'IR_I1');

  const hasContinuousDomesticStream =
    (irI?.status === 'connected' || irI1?.status === 'connected') &&
    seedLink?.status === 'connected';

  return {
    mode: hasContinuousDomesticStream ? 'operational' : 'experimental_disconnected',
    modeLabelFa: hasContinuousDomesticStream
      ? 'آماده پایش چندایستگاهی'
      : 'حالت آزمایشی / بدون جریان پیوسته مجاز (Disconnected)',
    reasonFa:
      'دریافت پیوسته و بدون تأخیر شکل‌موج از ایستگاه‌های داخلی شبکه لرزه‌نگاری کشوری (I) و شتاب‌نگاری (I1) نیازمند اتصال مستقیم SeedLink یا مجوز نهادی است. تا زمان برقراری جریان پیوسته مجاز، موتور هشدار سریع در وضعیت آزمایشی باقی می‌ماند و هیچ هشدار جعلی صادر نمی‌کند.',
    continuousStreamConnected: hasContinuousDomesticStream,
    authorizedStationsCount: 0,
    minimumStationsRequired: 3,
    parameters: {
      staWindowSec: 1.0,
      ltaWindowSec: 10.0,
      triggerThreshold: 3.2,
      detriggerThreshold: 1.5,
      assumedVpKmPerSec: 6.0,
      assumedVsKmPerSec: 3.5,
      mlIntegrationReady: true,
    },
    stages: [
      {
        id: 'ingest',
        titleFa: '۱. دریافت جریان پیوسته شکل‌موج مجاز',
        descriptionFa: 'اتصال به بسته‌های SeedLink / miniSEED از ایستگاه‌های لرزه‌نگاری و شتاب‌نگاری مجاز.',
        status: 'requires_stream',
      },
      {
        id: 'p_picker',
        titleFa: '۲. فیلتر نویز و آشکارسازی موج P',
        descriptionFa: 'فیلتر میان‌گذر (1–15 Hz)، حذف رانش، و محاسبه نسبت STA/LTA به‌همراه آستانه AIC.',
        status: 'ready',
      },
      {
        id: 'coincidence',
        titleFa: '۳. هم‌بستگی چندایستگاهی و رد نویز محیطی',
        descriptionFa: 'مقایسه زمان رسیدن موج P در حداقل ۳ ایستگاه هم‌جوار برای حذف لرزش‌های محلی و خطای ابزاردقیق.',
        status: 'standby',
      },
      {
        id: 'hypocenter_mag',
        titleFa: '۴. برآورد اولیه کانون و بزرگای موج P',
        descriptionFa: 'مکان‌یابی اولیه با اختلاف زمان رسیدن موج P و برآورد بزرگای اولیه از پارامترهای Pd و τc (به‌همراه مدل ML).',
        status: 'standby',
      },
      {
        id: 'swave_alert',
        titleFa: '۵. محاسبه زمان رسیدن موج S و مناطق هشدار',
        descriptionFa: 'محاسبه زمان رسیدن موج مخرب S، شدت لرزش احتمالی (PGA/MMI) و ارسال هشدار قبل از رسیدن موج S.',
        status: 'standby',
      },
    ],
    scientificDisclaimerFa:
      'تذکر علمی: سامانه‌های هشدار سریع زمین‌لرزه (EEW) پیش‌بینی پیش از گسیختگی انجام نمی‌دهند؛ این سامانه‌ها تنها پس از آغاز گسیختگی گسل، با ثبت امواج سریع‌تر P در ایستگاه‌های نزدیک کانون، ثانیه‌هایی پیش از رسیدن امواج مخرب S هشدار می‌دهند و پوشش تضمینی بدون شبکه متراکم مجاز ندارند.',
    lastEvaluatedAt: new Date().toISOString(),
  };
}

export function estimateArrivalTravelTimes(distanceKm: number, depthKm = 10) {
  const hypocentralDist = Math.hypot(distanceKm, depthKm);
  const vp = 6.0;
  const vs = 3.5;
  const pArrivalSec = hypocentralDist / vp;
  const sArrivalSec = hypocentralDist / vs;
  const warningLeadSec = Math.max(0, sArrivalSec - pArrivalSec);
  return {
    hypocentralDistanceKm: Number(hypocentralDist.toFixed(1)),
    pWaveArrivalSec: Number(pArrivalSec.toFixed(1)),
    sWaveArrivalSec: Number(sArrivalSec.toFixed(1)),
    theoreticalLeadTimeSec: Number(warningLeadSec.toFixed(1)),
  };
}
