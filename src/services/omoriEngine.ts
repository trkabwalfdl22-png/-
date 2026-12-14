import type {
  EarthquakeEvent,
  OmoriAftershockRecord,
  OmoriAnalysisReport,
  OmoriCumulativePoint,
  OmoriMagnitudeProbabilityRow,
  OmoriMainshockSpec,
  OmoriParameters,
  OmoriRateBin,
} from '../types/seismic';
import { formatPersianDateTime, haversineKm } from '../utils/formatters';

/**
 * Reasenberg & Jones (1989, 1994) generic crustal aftershock parameters:
 *   a = -1.67, b = 0.91, c = 0.05 day, p = 1.08
 *   K(Mc) = 10^(a + b * (Mm - Mc))
 */
export const REASENBERG_JONES_GENERIC: {
  readonly aRJ: number;
  readonly bValue: number;
  readonly cDays: number;
  readonly pExponent: number;
} = {
  aRJ: -1.67,
  bValue: 0.91,
  cDays: 0.05,
  pExponent: 1.08,
};

export function omoriRatePerDay(tDays: number, K: number, c: number, p: number): number {
  const denom = Math.pow(Math.max(1e-6, tDays + c), p);
  return denom > 0 ? K / denom : 0;
}

/**
 * Analytical integral of Modified Omori-Utsu law:
 *   N(t1, t2) = integral_{t1}^{t2} K * (t + c)^(-p) dt
 */
export function omoriIntegratedCount(
  t1Days: number,
  t2Days: number,
  K: number,
  c: number,
  p: number
): number {
  const start = Math.max(0, t1Days);
  const end = Math.max(start, t2Days);
  if (end <= start || K <= 0) return 0;

  if (Math.abs(p - 1.0) < 1e-4) {
    return K * Math.log((end + c) / (start + c));
  }
  const oneMinusP = 1 - p;
  return (K * (Math.pow(end + c, oneMinusP) - Math.pow(start + c, oneMinusP))) / oneMinusP;
}

/**
 * Non-homogeneous Poisson probability of >= 1 event in [t1, t2]:
 *   P(N >= 1) = 1 - exp(-N(t1, t2))
 */
export function poissonAtLeastOneProbPct(expectedCount: number): number {
  if (!Number.isFinite(expectedCount) || expectedCount <= 0) return 0;
  const p = 1 - Math.exp(-expectedCount);
  return Number((Math.min(1, Math.max(0, p)) * 100).toFixed(1));
}

export function scaleKByMagnitude(
  KBase: number,
  mBase: number,
  mTarget: number,
  bValue: number
): number {
  return KBase * Math.pow(10, -bValue * (mTarget - mBase));
}

export function genericReasenbergJonesK(
  mainshockMag: number,
  completenessMag: number,
  aRJ = REASENBERG_JONES_GENERIC.aRJ,
  bValue = REASENBERG_JONES_GENERIC.bValue
): number {
  return Math.pow(10, aRJ + bValue * (mainshockMag - completenessMag));
}

/**
 * Ogata (1983) Maximum Likelihood Estimation (MLE) for Modified Omori-Utsu law:
 *   lambda(t) = K / (t + c)^p on [T1, T2]
 * Given (c, p), K_mle = N / integral_{T1}^{T2} (t + c)^(-p) dt maximizes log-likelihood.
 * Performs a coarse 2D search followed by a localized refinement step (< 2 ms).
 */
export function fitOmoriParametersMLE(
  eventTimesDays: number[],
  tStartDays: number,
  tEndDays: number
): { K: number; c: number; p: number; logLikelihood: number } | null {
  const validTimes = eventTimesDays
    .filter((t) => Number.isFinite(t) && t >= tStartDays && t <= tEndDays)
    .sort((a, b) => a - b);

  const n = validTimes.length;
  if (n < 8 || tEndDays <= tStartDays) return null;

  const evalLogLik = (cVal: number, pVal: number): { K: number; ll: number } => {
    const unitIntegral = omoriIntegratedCount(tStartDays, tEndDays, 1.0, cVal, pVal);
    if (!Number.isFinite(unitIntegral) || unitIntegral <= 0) {
      return { K: 0, ll: -Infinity };
    }
    const K = n / unitIntegral;
    let sumLogTerm = 0;
    for (let i = 0; i < n; i++) {
      sumLogTerm += Math.log(validTimes[i] + cVal);
    }
    const ll = n * Math.log(K) - pVal * sumLogTerm - n;
    return { K, ll };
  };

  let best = { K: 1, c: 0.05, p: 1.08, logLikelihood: -Infinity };

  // Coarse grid over physically meaningful ranges: c in [0.005, 0.5], p in [0.65, 1.65]
  const cCandidates = [0.005, 0.01, 0.02, 0.035, 0.05, 0.08, 0.12, 0.2, 0.35, 0.5];
  for (const cVal of cCandidates) {
    for (let pVal = 0.65; pVal <= 1.65 + 1e-6; pVal += 0.05) {
      const res = evalLogLik(cVal, pVal);
      if (res.ll > best.logLikelihood) {
        best = { K: res.K, c: cVal, p: Number(pVal.toFixed(3)), logLikelihood: res.ll };
      }
    }
  }

  // Local refinement around best (c, p)
  const cMin = Math.max(0.002, best.c * 0.5);
  const cMax = Math.min(0.8, best.c * 1.6);
  const cStep = (cMax - cMin) / 10;
  const pMin = Math.max(0.55, best.p - 0.08);
  const pMax = Math.min(1.85, best.p + 0.08);
  for (let cVal = cMin; cVal <= cMax + 1e-9; cVal += cStep) {
    for (let pVal = pMin; pVal <= pMax + 1e-9; pVal += 0.01) {
      const res = evalLogLik(cVal, pVal);
      if (res.ll > best.logLikelihood) {
        best = {
          K: Number(res.K.toFixed(3)),
          c: Number(cVal.toFixed(4)),
          p: Number(pVal.toFixed(3)),
          logLikelihood: Number(res.ll.toFixed(2)),
        };
      }
    }
  }

  return best;
}

function estimateLocalCompletenessMag(events: EarthquakeEvent[]): number {
  if (events.length === 0) return 3.0;
  const bins = new Map<number, number>();
  for (const ev of events) {
    const b = Number((Math.floor(ev.magnitude * 5) / 5).toFixed(1));
    bins.set(b, (bins.get(b) || 0) + 1);
  }
  let bestBin = 3.0;
  let maxCount = -1;
  for (const [mag, count] of bins.entries()) {
    if (count > maxCount || (count === maxCount && mag > bestBin)) {
      maxCount = count;
      bestBin = mag;
    }
  }
  return Math.max(2.5, Math.min(4.5, bestBin));
}

export function buildOmoriAnalysisReport(params: {
  mainshock: OmoriMainshockSpec;
  surroundingEvents: EarthquakeEvent[];
  radiusKm?: number;
  targetCutOffMag?: number;
  observationWindowDays?: number;
  backgroundWindowDays?: number;
  manualOverrides?: {
    enabled: boolean;
    p?: number;
    c?: number;
    bValue?: number;
    aRJ?: number;
  };
}): OmoriAnalysisReport {
  const radiusKm = params.radiusKm ?? 100;
  const targetCutOffMag = params.targetCutOffMag ?? 3.5;
  const observationWindowDays = params.observationWindowDays ?? 90;
  const backgroundWindowDays = params.backgroundWindowDays ?? 30;
  const { mainshock, surroundingEvents } = params;

  const mainMs = Date.parse(mainshock.originTime);
  const nowMs = Date.now();
  const elapsedDaysNow = mainshock.isHypothetical
    ? 0
    : Math.max(0.02, (nowMs - mainMs) / 86_400_000);

  const effectiveObsDays = mainshock.isHypothetical
    ? 0
    : Math.min(observationWindowDays, elapsedDaysNow);

  const aftershocks: OmoriAftershockRecord[] = [];
  let backgroundBeforeCount = 0;

  for (const ev of surroundingEvents) {
    if (ev.id === mainshock.id) continue;
    const dist = haversineKm(mainshock.latitude, mainshock.longitude, ev.latitude, ev.longitude);
    if (dist > radiusKm) continue;

    const evMs = Date.parse(ev.originTime);
    if (!Number.isFinite(evMs)) continue;

    const diffDays = (evMs - mainMs) / 86_400_000;
    if (diffDays > 0.0001 && diffDays <= observationWindowDays) {
      aftershocks.push({
        event: ev,
        distanceKm: Number(dist.toFixed(1)),
        elapsedDays: Number(diffDays.toFixed(4)),
        elapsedHours: Number((diffDays * 24).toFixed(2)),
      });
    } else if (diffDays < -0.0001 && diffDays >= -backgroundWindowDays) {
      backgroundBeforeCount += 1;
    }
  }

  aftershocks.sort((a, b) => a.elapsedDays - b.elapsedDays);

  const backgroundDailyRateBefore = Number(
    (backgroundBeforeCount / Math.max(1, backgroundWindowDays)).toFixed(3)
  );

  // Determine completeness threshold for observed MLE calibration
  const obsEventsOnly = aftershocks.map((a) => a.event);
  const observedMc =
    obsEventsOnly.length >= 8 ? estimateLocalCompletenessMag(obsEventsOnly) : Math.min(3.5, targetCutOffMag);

  const aftershocksAboveTarget = aftershocks.filter((a) => a.event.magnitude >= targetCutOffMag);
  const observedMaxAftershockMag =
    aftershocks.length > 0
      ? Math.max(...aftershocks.map((a) => a.event.magnitude))
      : null;

  const bDefault = params.manualOverrides?.bValue ?? REASENBERG_JONES_GENERIC.bValue;
  const aRJDefault = params.manualOverrides?.aRJ ?? REASENBERG_JONES_GENERIC.aRJ;
  const cDefault = params.manualOverrides?.c ?? REASENBERG_JONES_GENERIC.cDays;
  const pDefault = params.manualOverrides?.p ?? REASENBERG_JONES_GENERIC.pExponent;

  let parameters: OmoriParameters;

  if (params.manualOverrides?.enabled) {
    const kTarget = genericReasenbergJonesK(mainshock.magnitude, targetCutOffMag, aRJDefault, bDefault);
    parameters = {
      K: Number(kTarget.toFixed(3)),
      c: cDefault,
      p: pDefault,
      bValue: bDefault,
      aRJ: aRJDefault,
      completenessMag: targetCutOffMag,
      calibrationMode: 'manual',
      calibrationNoteFa: `تنظیم دستی پارامترها توسط پژوهشگر برای آستانه بزرگای M ≥ ${targetCutOffMag.toFixed(1)} (به‌ازای a = ${aRJDefault}، b = ${bDefault}).`,
      logLikelihood: null,
    };
  } else {
    const mleEvents = aftershocks
      .filter((a) => a.event.magnitude >= observedMc - 1e-6)
      .map((a) => a.elapsedDays);

    const mleFit =
      !mainshock.isHypothetical && effectiveObsDays >= 0.25
        ? fitOmoriParametersMLE(mleEvents, 0.005, Math.max(0.5, effectiveObsDays))
        : null;

    if (mleFit) {
      // Scale K from observed Mc to user's selected targetCutOffMag
      const kScaled = scaleKByMagnitude(mleFit.K, observedMc, targetCutOffMag, bDefault);
      parameters = {
        K: Number(kScaled.toFixed(3)),
        c: mleFit.c,
        p: mleFit.p,
        bValue: bDefault,
        aRJ: Number((Math.log10(Math.max(1e-6, kScaled)) - bDefault * (mainshock.magnitude - targetCutOffMag)).toFixed(2)),
        completenessMag: observedMc,
        calibrationMode: 'mle_observed',
        calibrationNoteFa: `برازش حداکثر درست‌نمایی اوگاتا (Ogata 1983 MLE) بر روی ${mleEvents.length} پس‌لرزه واقعی ثبت‌شده (M ≥ ${observedMc.toFixed(1)}) در شعاع ${radiusKm} کیلومتری و بازنرمال‌سازی به آستانه M ≥ ${targetCutOffMag.toFixed(1)}.`,
        logLikelihood: mleFit.logLikelihood,
      };
    } else {
      const kGeneric = genericReasenbergJonesK(mainshock.magnitude, targetCutOffMag, aRJDefault, bDefault);
      parameters = {
        K: Number(kGeneric.toFixed(3)),
        c: cDefault,
        p: pDefault,
        bValue: bDefault,
        aRJ: aRJDefault,
        completenessMag: targetCutOffMag,
        calibrationMode: 'reasenberg_jones_prior',
        calibrationNoteFa: mainshock.isHypothetical
          ? `مدل‌سازی پیشینی رزنبرگ–جونز (Reasenberg–Jones 1989) برای سناریوی فرضی M ${mainshock.magnitude.toFixed(1)} در شعاع ${radiusKm} کیلومتری.`
          : `تعداد پس‌لرزه‌های ثبت‌شده در کاتالوگ جهانی (${aftershocks.length} رخداد) برای برازش پایدار MLE کمتر از ۸ است؛ محاسبه با پارامترهای پایه پوسته‌ای رزنبرگ–جونز (Reasenberg–Jones 1989) انجام شد.`,
        logLikelihood: null,
      };
    }
  }

  // Logarithmic time bins for Observed vs Modeled decay curve n(t)
  const binEdges = [0.02, 0.1, 0.25, 0.5, 1, 2, 4, 7, 14, 30, 60, 90];
  const maxBinEnd = mainshock.isHypothetical
    ? 30
    : Math.max(7, Math.min(90, Math.ceil(effectiveObsDays)));

  const rateBins: OmoriRateBin[] = [];
  for (let i = 0; i < binEdges.length - 1; i++) {
    const t0 = binEdges[i];
    const t1 = binEdges[i + 1];
    if (t0 >= maxBinEnd) break;
    const clampedEnd = Math.min(t1, maxBinEnd);
    const width = clampedEnd - t0;
    if (width <= 0.01) continue;

    const mid = Math.sqrt(t0 * clampedEnd);
    const obsCount = mainshock.isHypothetical
      ? 0
      : aftershocksAboveTarget.filter((a) => a.elapsedDays >= t0 && a.elapsedDays < clampedEnd).length;
    const obsRate = obsCount / width;
    const modRate = omoriRatePerDay(mid, parameters.K, parameters.c, parameters.p);

    // Exact Garwood / normal approximation 95% Poisson band on expected rate
    const expectedBinCount = Math.max(0.05, omoriIntegratedCount(t0, clampedEnd, parameters.K, parameters.c, parameters.p));
    const seCount = Math.sqrt(expectedBinCount);
    const lowerRate = Math.max(0.001, (expectedBinCount - 1.96 * seCount) / width);
    const upperRate = (expectedBinCount + 1.96 * seCount) / width;

    rateBins.push({
      tStartDays: Number(t0.toFixed(2)),
      tEndDays: Number(clampedEnd.toFixed(2)),
      tMidDays: Number(mid.toFixed(3)),
      observedCount: obsCount,
      observedRatePerDay: Number(obsRate.toFixed(3)),
      modeledRatePerDay: Number(modRate.toFixed(3)),
      rateLower95: Number(lowerRate.toFixed(3)),
      rateUpper95: Number(upperRate.toFixed(3)),
    });
  }

  // Cumulative aftershock curve N(t) from 0 up to min(90, effectiveObsDays + 30)
  const forecastHorizonDays = mainshock.isHypothetical
    ? 30
    : Math.min(90, Math.max(14, Math.ceil(effectiveObsDays) + 21));
  const numGridPts = 36;
  const cumulativeSeries: OmoriCumulativePoint[] = [];
  for (let i = 0; i <= numGridPts; i++) {
    const d = Number(((i / numGridPts) * forecastHorizonDays).toFixed(2));
    const modCum = omoriIntegratedCount(0, d, parameters.K, parameters.c, parameters.p);
    let obsCum: number | null = null;
    if (!mainshock.isHypothetical && d <= effectiveObsDays + 0.05) {
      obsCum = aftershocksAboveTarget.filter((a) => a.elapsedDays <= d).length;
    }
    cumulativeSeries.push({
      daysSinceMainshock: d,
      observedCumulative: obsCum,
      modeledCumulative: Number(modCum.toFixed(2)),
    });
  }

  // Future Forecast Probability Matrix from t_now (or t=0 for hypothetical)
  const tAnchor = mainshock.isHypothetical ? 0 : elapsedDaysNow;
  const targetMags = [
    { mag: 3.0, labelFa: 'خفیف تا محسوس (M ≥ 3.0)' },
    { mag: 4.0, labelFa: 'محسوس / خسارت جزئی (M ≥ 4.0)' },
    { mag: 5.0, labelFa: 'متوسط تا شدید (M ≥ 5.0)' },
    { mag: 6.0, labelFa: 'شدید و مخرب (M ≥ 6.0)' },
  ];

  const probabilityMatrix: OmoriMagnitudeProbabilityRow[] = targetMags.map((row) => {
    const kRow = scaleKByMagnitude(parameters.K, targetCutOffMag, row.mag, parameters.bValue);
    const n24h = omoriIntegratedCount(tAnchor, tAnchor + 1, kRow, parameters.c, parameters.p);
    const n7d = omoriIntegratedCount(tAnchor, tAnchor + 7, kRow, parameters.c, parameters.p);
    const n30d = omoriIntegratedCount(tAnchor, tAnchor + 30, kRow, parameters.c, parameters.p);
    const n90d = omoriIntegratedCount(tAnchor, tAnchor + 90, kRow, parameters.c, parameters.p);

    return {
      targetMag: row.mag,
      labelFa: row.labelFa,
      expectedCount24h: Number(n24h.toFixed(2)),
      prob24hPct: poissonAtLeastOneProbPct(n24h),
      expectedCount7d: Number(n7d.toFixed(2)),
      prob7dPct: poissonAtLeastOneProbPct(n7d),
      expectedCount30d: Number(n30d.toFixed(2)),
      prob30dPct: poissonAtLeastOneProbPct(n30d),
      expectedCount90d: Number(n90d.toFixed(2)),
      prob90dPct: poissonAtLeastOneProbPct(n90d),
    };
  });

  const currentModeledRatePerDay = Number(
    omoriRatePerDay(tAnchor, parameters.K, parameters.c, parameters.p).toFixed(3)
  );
  const rateAt24hPerDay = Number(
    omoriRatePerDay(1, parameters.K, parameters.c, parameters.p).toFixed(3)
  );
  const rateAt7dPerDay = Number(
    omoriRatePerDay(7, parameters.K, parameters.c, parameters.p).toFixed(3)
  );
  const rateAt30dPerDay = Number(
    omoriRatePerDay(30, parameters.K, parameters.c, parameters.p).toFixed(3)
  );

  const rateElevationRatioNow =
    backgroundDailyRateBefore > 0
      ? Number((currentModeledRatePerDay / backgroundDailyRateBefore).toFixed(1))
      : null;

  return {
    mainshock,
    radiusKm,
    targetCutOffMag,
    elapsedDaysNow: Number(elapsedDaysNow.toFixed(2)),
    observationWindowDays,
    observedAftershocksCount: aftershocks.length,
    observedAftershocksAboveTargetCount: aftershocksAboveTarget.length,
    observedMaxAftershockMag,
    bathExpectedMaxAftershockMag: Number(Math.max(2.0, mainshock.magnitude - 1.2).toFixed(1)),
    backgroundEventCountBefore: backgroundBeforeCount,
    backgroundDailyRateBefore,
    currentModeledRatePerDay,
    rateAt24hPerDay,
    rateAt7dPerDay,
    rateAt30dPerDay,
    rateElevationRatioNow,
    parameters,
    aftershocks,
    rateBins,
    cumulativeSeries,
    probabilityMatrix,
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const s = String(val);
  return s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

export function formatOmoriForecastCsv(report: OmoriAnalysisReport): string {
  const metaLines = [
    ['گزارش قانون اموری–اوتسو و احتمال پس‌لرزه‌ها — لرزه‌نگار ایران (SEISMO IRAN)', ''],
    ['زلزله اصلی', `${report.mainshock.place} (M ${report.mainshock.magnitude.toFixed(1)})`],
    ['شعاع پایش', `${report.radiusKm} km`],
    ['زمان وقوع زلزله اصلی', formatPersianDateTime(report.mainshock.originTime)],
    ['پارامترهای مدل', `K=${report.parameters.K} | c=${report.parameters.c} d | p=${report.parameters.p} | b=${report.parameters.bValue}`],
    ['نرخ لحظه‌ای کنونی (رخداد/روز)', report.currentModeledRatePerDay],
    ['تعداد پس‌لرزه‌های ثبت‌شده در شعاع ۱۰۰ کیلومتر', report.observedAftershocksCount],
  ]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');

  const matrixHeaders = [
    'آستانه بزرگا',
    'تعداد مورد انتظار ۲۴ ساعت آینده',
    'احتمال وقوع >= 1 در ۲۴ ساعت (%)',
    'تعداد مورد انتظار ۷ روز آینده',
    'احتمال وقوع >= 1 در ۷ روز (%)',
    'تعداد مورد انتظار ۳۰ روز آینده',
    'احتمال وقوع >= 1 در ۳۰ روز (%)',
    'تعداد مورد انتظار ۹۰ روز آینده',
    'احتمال وقوع >= 1 در ۹۰ روز (%)',
  ];

  const matrixRows = report.probabilityMatrix
    .map((row) =>
      [
        `M >= ${row.targetMag.toFixed(1)}`,
        row.expectedCount24h,
        row.prob24hPct,
        row.expectedCount7d,
        row.prob7dPct,
        row.expectedCount30d,
        row.prob30dPct,
        row.expectedCount90d,
        row.prob90dPct,
      ]
        .map(escapeCsvCell)
        .join(',')
    )
    .join('\n');

  const eventsHeaders = [
    'شناسه رویداد',
    'بزرگا',
    'ژرفا (km)',
    'فاصله تا رومرکز اصلی (km)',
    'زمان سپری‌شده (روز)',
    'موقعیت',
    'زمان وقوع (شمسی)',
  ];

  const eventRows = report.aftershocks
    .map((rec) =>
      [
        rec.event.id,
        rec.event.magnitude.toFixed(1),
        rec.event.depthKm,
        rec.distanceKm,
        rec.elapsedDays.toFixed(3),
        rec.event.place,
        formatPersianDateTime(rec.event.originTime),
      ]
        .map(escapeCsvCell)
        .join(',')
    )
    .join('\n');

  return `\uFEFF${metaLines}\n\n${matrixHeaders.join(',')}\n${matrixRows}\n\n${eventsHeaders.join(',')}\n${eventRows}`;
}
