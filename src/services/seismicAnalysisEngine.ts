import { IRAN_PROVINCES } from '../data/iranGeo';
import type {
  AnalysisRegionBBox,
  DepthBandCount,
  EarthquakeEvent,
  FaultGeoJson,
  FaultProximitySummary,
  GutenbergRichterBin,
  GutenbergRichterFit,
  HistoricalComparisonSummary,
  ProvinceAnalyticalInsights,
  ProvinceComparisonReport,
  ProvinceStatisticalSummary,
  ProvinceTemporalSeries,
  RegionalActivitySummary,
  SeismicAnalysisReport,
  SeismicStation,
  SpatialGridCell,
  TemporalBucket,
} from '../types/seismic';
import { formatPersianDateTime, haversineKm } from '../utils/formatters';

export const IRAN_ALL_BBOX: AnalysisRegionBBox = {
  id: 'iran_all',
  nameFa: 'سراسر فلات ایران',
  nameEn: 'Iranian Plateau (Full Domain)',
  minLat: 24.0,
  maxLat: 40.2,
  minLon: 43.5,
  maxLon: 64.0,
  faultSystemFa: 'کمربندهای کوهزایی زاگرس، البرز، کپه‌داغ، مکران و ایران مرکزی',
};

export const SEISMOTECTONIC_ZONES: Array<
  AnalysisRegionBBox & { provincesFa: string[]; faultSystemFa: string }
> = [
  {
    id: 'zagros_south_khuzestan',
    nameFa: 'زاگرس جنوبی، خوزستان و فارس',
    nameEn: 'South Zagros & Fars Fold Belt',
    provincesFa: ['فارس', 'خوزستان', 'بوشهر', 'کهگیلویه و بویراحمد'],
    minLat: 26.8,
    maxLat: 32.6,
    minLon: 48.0,
    maxLon: 55.6,
    faultSystemFa: 'جبهه کوهزایی زاگرس، گسل کازرون و گسل مونت‌نورد',
  },
  {
    id: 'zagros_north_central',
    nameFa: 'زاگرس شمالی و میانی (کرمانشاه – لرستان)',
    nameEn: 'North-Central Zagros',
    provincesFa: ['کرمانشاه', 'لرستان', 'ایلام', 'کردستان', 'همدان'],
    minLat: 32.3,
    maxLat: 36.2,
    minLon: 44.2,
    maxLon: 49.6,
    faultSystemFa: 'گسل جوان اصلی زاگرس (MRF) و کمربند چین‌خورده کرمانشاه',
  },
  {
    id: 'alborz_tehran',
    nameFa: 'البرز مرکزی و کلان‌شهر تهران',
    nameEn: 'Central Alborz & Tehran',
    provincesFa: ['تهران', 'البرز', 'قزوین', 'مازندران', 'گیلان'],
    minLat: 35.2,
    maxLat: 38.4,
    minLon: 48.6,
    maxLon: 54.6,
    faultSystemFa: 'گسل مشاء، گسل شمال تهران، رودبار و خزر',
  },
  {
    id: 'azerbaijan_nw',
    nameFa: 'آذربایجان و شمال‌غرب ایران',
    nameEn: 'NW Azerbaijan & Ardebil',
    provincesFa: ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'زنجان'],
    minLat: 36.2,
    maxLat: 39.9,
    minLon: 44.0,
    maxLon: 49.2,
    faultSystemFa: 'گسل شمال تبریز (NTF)، سلماس و تالش',
  },
  {
    id: 'khorasan_kopet',
    nameFa: 'کپه‌داغ و خراسان بزرگ',
    nameEn: 'Kopet Dagh & Khorasan',
    provincesFa: ['خراسان رضوی', 'خراسان شمالی', 'خراسان جنوبی'],
    minLat: 32.6,
    maxLat: 38.5,
    minLon: 55.2,
    maxLon: 61.8,
    faultSystemFa: 'گسل‌های عشق‌آباد، درونه، بینالود و دشت بیاض',
  },
  {
    id: 'kerman_se',
    nameFa: 'بلوک کرمان و گسل‌های شرق',
    nameEn: 'Kerman & Eastern Faults',
    provincesFa: ['کرمان'],
    minLat: 27.5,
    maxLat: 32.6,
    minLon: 55.2,
    maxLon: 59.8,
    faultSystemFa: 'گسل‌های نایبند، گلباف، کوهبنان و بم',
  },
  {
    id: 'makran_hormoz',
    nameFa: 'فرورانش مکران، هرمزگان و بلوچستان',
    nameEn: 'Makran Subduction & Hormoz',
    provincesFa: ['هرمزگان', 'سیستان و بلوچستان'],
    minLat: 24.2,
    maxLat: 29.2,
    minLon: 54.8,
    maxLon: 63.6,
    faultSystemFa: 'منطقه فرورانش مکران و قوس انتقالی زندان – میناب',
  },
  {
    id: 'central_iran',
    nameFa: 'بلوک ایران مرکزی (اصفهان – سمنان – یزد)',
    nameEn: 'Central Iranian Block',
    provincesFa: ['اصفهان', 'یزد', 'سمنان', 'قم', 'مرکزی', 'چهارمحال و بختیاری'],
    minLat: 31.2,
    maxLat: 35.6,
    minLon: 49.4,
    maxLon: 56.2,
    faultSystemFa: 'گسل‌های انار، دهشیر، قم–زفره و حاشیه کویر مرکزی',
  },
];

function medianOf(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Gutenberg-Richter seismic radiated energy: log10(E_s [J]) = 1.5*M + 4.8 */
export function radiatedEnergyJoules(mag: number): number {
  return Math.pow(10, 1.5 * mag + 4.8);
}

/**
 * Estimates Mc via Maximum Curvature (Wiemer & Wyss, 2000), then computes
 * Aki-Utsu (1965) Maximum Likelihood b-value and Shi & Bolt (1982) standard error
 * when the sample size N(M >= Mc) >= 25 and magnitude span >= 0.8.
 */
export function computeGutenbergRichter(events: EarthquakeEvent[], binWidth = 0.2): GutenbergRichterFit {
  const MIN_SAMPLE = 25;
  if (events.length === 0) {
    return {
      sufficientForBValue: false,
      completenessMagMc: null,
      eventsAboveMcCount: 0,
      minimumRequiredCount: MIN_SAMPLE,
      bValue: null,
      bStdErrorShiBolt: null,
      aValue: null,
      meanMagAboveMc: null,
      binWidth,
      bins: [],
      statusReasonFa: 'هیچ رخدادی در محدوده و بازه زمانی انتخابی برای تحلیل فراوانی–بزرگا وجود ندارد.',
    };
  }

  const mags = events.map((e) => e.magnitude).filter((m) => Number.isFinite(m));
  const minM = Math.floor(Math.min(...mags) / binWidth) * binWidth;
  const maxM = Math.ceil(Math.max(...mags) / binWidth) * binWidth;

  const binMap = new Map<number, number>();
  for (let m = minM; m <= maxM + 1e-6; m += binWidth) {
    const rounded = Number(m.toFixed(1));
    binMap.set(rounded, 0);
  }

  for (const m of mags) {
    const b = Number((Math.floor((m + 1e-6) / binWidth) * binWidth).toFixed(1));
    binMap.set(b, (binMap.get(b) || 0) + 1);
  }

  const sortedMagBins = Array.from(binMap.keys()).sort((a, b) => a - b);

  // Maximum Curvature (MAXC): bin with peak incremental count
  let mc = sortedMagBins[0];
  let maxInc = -1;
  for (const b of sortedMagBins) {
    const inc = binMap.get(b) || 0;
    if (inc > maxInc) {
      maxInc = inc;
      mc = b;
    }
  }

  const aboveMc = mags.filter((m) => m >= mc - 1e-6);
  const magSpan = aboveMc.length > 0 ? Math.max(...aboveMc) - mc : 0;

  let bValue: number | null = null;
  let bStdErrorShiBolt: number | null = null;
  let aValue: number | null = null;
  let meanMagAboveMc: number | null = null;
  let sufficient = false;
  let statusReasonFa = '';

  if (aboveMc.length < MIN_SAMPLE) {
    statusReasonFa = `تعداد رخدادهای با بزرگای M ≥ ${mc.toFixed(1)} برابر ${aboveMc.length} است که کمتر از حداقل آستانه آماری (${MIN_SAMPLE} رخداد) می‌باشد؛ برای برآورد پایدار پارامتر b، بازه زمانی یا محدوده جغرافیایی را گسترش دهید.`;
  } else if (magSpan < 0.8) {
    statusReasonFa = `گستره بزرگا بالای M_c (${magSpan.toFixed(1)} واحد) برای برازش خط گوتنبرگ–ریشتر کافی نیست (حداقل ۰٫۸ واحد بزرگا نیاز است).`;
  } else {
    const meanM = aboveMc.reduce((s, v) => s + v, 0) / aboveMc.length;
    const denom = meanM - (mc - binWidth / 2);
    if (denom <= 0.05) {
      statusReasonFa = 'اختلاف میانگین بزرگا و بزرگای تکمیل برای محاسبه پایدار MLE بسیار کوچک است.';
    } else {
      const b = Math.LOG10E / denom;
      const varianceSum = aboveMc.reduce((s, m) => s + Math.pow(m - meanM, 2), 0);
      const sigmaB = 2.3 * b * b * Math.sqrt(varianceSum / (aboveMc.length * (aboveMc.length - 1)));
      const a = Math.log10(aboveMc.length) + b * mc;

      sufficient = true;
      bValue = Number(b.toFixed(3));
      bStdErrorShiBolt = Number(sigmaB.toFixed(3));
      aValue = Number(a.toFixed(2));
      meanMagAboveMc = Number(meanM.toFixed(2));
      statusReasonFa = `برآورد حداکثر درست‌نمایی Aki-Utsu (1965) با ${aboveMc.length} رخداد بالای بزرگای تکمیل M_c = ${mc.toFixed(1)} انجام شد.`;
    }
  }

  const bins: GutenbergRichterBin[] = sortedMagBins.map((m) => {
    const incrementalCount = binMap.get(m) || 0;
    const cumulativeCount = mags.filter((val) => val >= m - 1e-6).length;
    const fittedCumulativeCount =
      sufficient && aValue !== null && bValue !== null && m >= mc - 1e-6
        ? Number(Math.pow(10, aValue - bValue * m).toFixed(2))
        : null;
    return {
      magnitude: m,
      incrementalCount,
      cumulativeCount,
      fittedCumulativeCount,
    };
  });

  return {
    sufficientForBValue: sufficient,
    completenessMagMc: mc,
    eventsAboveMcCount: aboveMc.length,
    minimumRequiredCount: MIN_SAMPLE,
    bValue,
    bStdErrorShiBolt,
    aValue,
    meanMagAboveMc,
    binWidth,
    bins,
    statusReasonFa,
  };
}

function pointToSegmentDistanceKm(
  lat: number,
  lon: number,
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const kx = 111.32 * cosLat;
  const ky = 110.57;

  const px = lon * kx;
  const py = lat * ky;
  const ax = lon1 * kx;
  const ay = lat1 * ky;
  const bx = lon2 * kx;
  const by = lat2 * ky;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return haversineKm(lat, lon, lat1, lon1);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function extractFaultSegments(geojson: FaultGeoJson): Array<[[number, number], [number, number]]> {
  const segments: Array<[[number, number], [number, number]]> = [];
  const pushLine = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length < 2) return;
    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      if (
        Array.isArray(a) &&
        Array.isArray(b) &&
        a.length >= 2 &&
        b.length >= 2 &&
        Number.isFinite(Number(a[0])) &&
        Number.isFinite(Number(a[1])) &&
        Number.isFinite(Number(b[0])) &&
        Number.isFinite(Number(b[1]))
      ) {
        segments.push([
          [Number(a[1]), Number(a[0])],
          [Number(b[1]), Number(b[0])],
        ]);
      }
    }
  };

  for (const feat of geojson.features || []) {
    const geom = feat?.geometry;
    if (!geom) continue;
    if (geom.type === 'LineString') {
      pushLine(geom.coordinates);
    } else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
      for (const line of geom.coordinates) pushLine(line);
    }
  }
  return segments;
}

export function computeFaultProximity(
  events: EarthquakeEvent[],
  faults: FaultGeoJson | null
): FaultProximitySummary {
  if (!faults || !Array.isArray(faults.features) || faults.features.length === 0) {
    return {
      faultDatasetLoaded: false,
      faultFeatureCount: 0,
      analyzedEventsCount: events.length,
      within10KmCount: 0,
      within25KmCount: 0,
      within50KmCount: 0,
      meanNearestDistKm: null,
      minNearestDistKm: null,
    };
  }

  const segments = extractFaultSegments(faults);
  if (segments.length === 0 || events.length === 0) {
    return {
      faultDatasetLoaded: true,
      faultFeatureCount: faults.features.length,
      analyzedEventsCount: events.length,
      within10KmCount: 0,
      within25KmCount: 0,
      within50KmCount: 0,
      meanNearestDistKm: null,
      minNearestDistKm: null,
    };
  }

  let within10 = 0;
  let within25 = 0;
  let within50 = 0;
  let distSum = 0;
  let minDist = Infinity;

  for (const ev of events) {
    let best = Infinity;
    for (const seg of segments) {
      const d = pointToSegmentDistanceKm(
        ev.latitude,
        ev.longitude,
        seg[0][0],
        seg[0][1],
        seg[1][0],
        seg[1][1]
      );
      if (d < best) best = d;
    }
    if (best <= 10) within10 += 1;
    if (best <= 25) within25 += 1;
    if (best <= 50) within50 += 1;
    distSum += best;
    if (best < minDist) minDist = best;
  }

  return {
    faultDatasetLoaded: true,
    faultFeatureCount: faults.features.length,
    analyzedEventsCount: events.length,
    within10KmCount: within10,
    within25KmCount: within25,
    within50KmCount: within50,
    meanNearestDistKm: Number((distSum / events.length).toFixed(1)),
    minNearestDistKm: Number(minDist.toFixed(1)),
  };
}

export function buildSeismicAnalysisReport(params: {
  events: EarthquakeEvent[];
  stations: SeismicStation[];
  region: AnalysisRegionBBox;
  startIso: string;
  endIso: string;
  faults: FaultGeoJson | null;
  historicalBaseline?: {
    events: EarthquakeEvent[];
    days: number;
    errorMessage?: string;
  } | null;
}): SeismicAnalysisReport {
  const { region, startIso, endIso, stations, faults } = params;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const durationDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000));

  const events = params.events.filter(
    (e) =>
      e.latitude >= region.minLat &&
      e.latitude <= region.maxLat &&
      e.longitude >= region.minLon &&
      e.longitude <= region.maxLon
  );

  const mags = events.map((e) => e.magnitude).sort((a, b) => a - b);
  const depths = events.map((e) => e.depthKm).sort((a, b) => a - b);

  let energySum = 0;
  for (const m of mags) energySum += radiatedEnergyJoules(m);

  // Depth Bands
  const bandCounts = { shallow: 0, crustal: 0, intermediate: 0, deep: 0 };
  for (const d of depths) {
    if (d < 15) bandCounts.shallow += 1;
    else if (d <= 35) bandCounts.crustal += 1;
    else if (d <= 70) bandCounts.intermediate += 1;
    else bandCounts.deep += 1;
  }
  const nTotal = events.length || 1;
  const depthBands: DepthBandCount[] = [
    {
      bandId: 'shallow',
      labelFa: 'کم‌عمق (Shallow)',
      rangeLabel: '< 15 km',
      count: bandCounts.shallow,
      sharePct: Number(((bandCounts.shallow / nTotal) * 100).toFixed(1)),
    },
    {
      bandId: 'crustal',
      labelFa: 'پوسته‌ای میانی (Crustal)',
      rangeLabel: '15 – 35 km',
      count: bandCounts.crustal,
      sharePct: Number(((bandCounts.crustal / nTotal) * 100).toFixed(1)),
    },
    {
      bandId: 'intermediate',
      labelFa: 'پوسته‌ای عمیق / گوشته بالایی',
      rangeLabel: '35 – 70 km',
      count: bandCounts.intermediate,
      sharePct: Number(((bandCounts.intermediate / nTotal) * 100).toFixed(1)),
    },
    {
      bandId: 'deep',
      labelFa: 'عمیق (فرورانش / لیثوسفری)',
      rangeLabel: '> 70 km',
      count: bandCounts.deep,
      sharePct: Number(((bandCounts.deep / nTotal) * 100).toFixed(1)),
    },
  ];

  // Temporal buckets (daily if <= 45d else weekly)
  const bucketDays = durationDays <= 45 ? 1 : 7;
  const bucketMs = bucketDays * 86_400_000;
  const numBuckets = Math.max(1, Math.ceil((endMs - startMs) / bucketMs));
  const temporalMap = Array.from({ length: numBuckets }, () => ({
    count: 0,
    maxMag: null as number | null,
    energy: 0,
  }));

  for (const ev of events) {
    const t = Date.parse(ev.originTime);
    const idx = Math.min(numBuckets - 1, Math.max(0, Math.floor((t - startMs) / bucketMs)));
    const b = temporalMap[idx];
    b.count += 1;
    b.energy += radiatedEnergyJoules(ev.magnitude);
    if (b.maxMag === null || ev.magnitude > b.maxMag) b.maxMag = ev.magnitude;
  }

  const temporalBuckets: TemporalBucket[] = temporalMap.map((b, i) => {
    const d = new Date(startMs + i * bucketMs);
    const label = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      month: 'short',
      day: 'numeric',
    }).format(d);
    return {
      dateLabel: label,
      count: b.count,
      maxMag: b.maxMag,
      energyLog10J: b.energy > 0 ? Number(Math.log10(b.energy).toFixed(2)) : null,
    };
  });

  // Spatial 0.6° x 0.6° grid density
  const cellDeg = 0.6;
  const cellMap = new Map<string, { lat: number; lon: number; count: number; maxMag: number; energy: number }>();
  for (const ev of events) {
    const latBin = Math.floor(ev.latitude / cellDeg) * cellDeg + cellDeg / 2;
    const lonBin = Math.floor(ev.longitude / cellDeg) * cellDeg + cellDeg / 2;
    const key = `${latBin.toFixed(2)}_${lonBin.toFixed(2)}`;
    const prev = cellMap.get(key);
    const en = radiatedEnergyJoules(ev.magnitude);
    if (!prev) {
      cellMap.set(key, {
        lat: Number(latBin.toFixed(2)),
        lon: Number(lonBin.toFixed(2)),
        count: 1,
        maxMag: ev.magnitude,
        energy: en,
      });
    } else {
      prev.count += 1;
      prev.energy += en;
      if (ev.magnitude > prev.maxMag) prev.maxMag = ev.magnitude;
    }
  }
  const spatialCells: SpatialGridCell[] = Array.from(cellMap.values())
    .map((c) => ({
      latCenter: c.lat,
      lonCenter: c.lon,
      count: c.count,
      maxMag: c.maxMag,
      energyLog10J: Number(Math.log10(c.energy).toFixed(2)),
    }))
    .sort((a, b) => b.count - a.count);

  // Regional comparisons across 8 Iran seismotectonic zones (using ALL active events in the window)
  const regionalComparisons: RegionalActivitySummary[] = SEISMOTECTONIC_ZONES.map((z) => {
    const zEvents = params.events.filter(
      (e) =>
        e.latitude >= z.minLat &&
        e.latitude <= z.maxLat &&
        e.longitude >= z.minLon &&
        e.longitude <= z.maxLon
    );
    const zStations = stations.filter(
      (s) =>
        s.latitude >= z.minLat &&
        s.latitude <= z.maxLat &&
        s.longitude >= z.minLon &&
        s.longitude <= z.maxLon
    );
    let zEnergy = 0;
    let zMax: number | null = null;
    let zDepthSum = 0;
    let m35 = 0;
    let m45 = 0;
    for (const ev of zEvents) {
      zEnergy += radiatedEnergyJoules(ev.magnitude);
      zDepthSum += ev.depthKm;
      if (zMax === null || ev.magnitude > zMax) zMax = ev.magnitude;
      if (ev.magnitude >= 3.5) m35 += 1;
      if (ev.magnitude >= 4.5) m45 += 1;
    }
    return {
      regionId: z.id,
      nameFa: z.nameFa,
      nameEn: z.nameEn,
      provincesFa: z.provincesFa,
      faultSystemFa: z.faultSystemFa,
      eventCount: zEvents.length,
      eventsM35Count: m35,
      eventsM45Count: m45,
      maxMagnitude: zMax,
      meanDepthKm: zEvents.length > 0 ? Number((zDepthSum / zEvents.length).toFixed(1)) : null,
      releasedEnergyLog10J: zEnergy > 0 ? Number(Math.log10(zEnergy).toFixed(2)) : null,
      dailyRate: Number((zEvents.length / durationDays).toFixed(3)),
      stationsTotal: zStations.length,
      stationsOperational: zStations.filter((s) => s.isOperational).length,
    };
  }).sort((a, b) => b.eventCount - a.eventCount);

  let historicalComparison: HistoricalComparisonSummary | null = null;
  if (params.historicalBaseline) {
    const hb = params.historicalBaseline;
    const baseEvents = hb.events.filter(
      (e) =>
        e.latitude >= region.minLat &&
        e.latitude <= region.maxLat &&
        e.longitude >= region.minLon &&
        e.longitude <= region.maxLon
    );
    const baseDaily = baseEvents.length / Math.max(1, hb.days);
    const activeDaily = events.length / durationDays;
    historicalComparison = {
      baselineDays: hb.days,
      baselineEventCount: baseEvents.length,
      baselineDailyRate: Number(baseDaily.toFixed(3)),
      activeDailyRate: Number(activeDaily.toFixed(3)),
      rateRatio: baseDaily > 0 ? Number((activeDaily / baseDaily).toFixed(2)) : null,
      baselineMaxMag:
        baseEvents.length > 0 ? Math.max(...baseEvents.map((e) => e.magnitude)) : null,
      activeMaxMag: mags.length > 0 ? mags[mags.length - 1] : null,
      baselineLoaded: !hb.errorMessage,
      errorMessage: hb.errorMessage || null,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    dataSourceNameFa: 'کاتالوگ رویدادهای USGS FDSNWS (GeoJSON)',
    region,
    startIso,
    endIso,
    durationDays,
    totalEvents: events.length,
    minMagnitude: mags.length > 0 ? mags[0] : null,
    maxMagnitude: mags.length > 0 ? mags[mags.length - 1] : null,
    meanMagnitude:
      mags.length > 0
        ? Number((mags.reduce((s, v) => s + v, 0) / mags.length).toFixed(2))
        : null,
    medianMagnitude:
      mags.length > 0 ? Number((medianOf(mags) ?? 0).toFixed(2)) : null,
    totalRadiatedEnergyLog10J:
      energySum > 0 ? Number(Math.log10(energySum).toFixed(2)) : null,
    meanDepthKm:
      depths.length > 0
        ? Number((depths.reduce((s, v) => s + v, 0) / depths.length).toFixed(1))
        : null,
    medianDepthKm:
      depths.length > 0 ? Number((medianOf(depths) ?? 0).toFixed(1)) : null,
    depthBands,
    gutenbergRichter: computeGutenbergRichter(events, 0.2),
    temporalBuckets,
    spatialCells,
    regionalComparisons,
    faultProximity: computeFaultProximity(events, faults),
    historicalComparison,
  };
}

export function buildProvinceComparisonReport(params: {
  events: EarthquakeEvent[];
  startIso: string;
  endIso: string;
  baselineEvents?: EarthquakeEvent[];
  baselineDays?: number;
  minMag?: number;
}): ProvinceComparisonReport {
  const startMs = Date.parse(params.startIso);
  const endMs = Date.parse(params.endIso);
  const durationDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000));
  const minMag = params.minMag ?? 0;

  const officialProvinces = IRAN_PROVINCES.filter((p) => p !== 'منطقه مرزی / پیرامونی');
  const activeEvents = params.events.filter((e) => {
    const t = Date.parse(e.originTime);
    return (
      e.magnitude >= minMag &&
      Number.isFinite(t) &&
      t >= startMs &&
      t <= endMs &&
      e.provinceFa !== 'منطقه مرزی / پیرامونی'
    );
  });

  const baselineDays = Math.max(1, params.baselineDays ?? 365);
  const baselineByProv = new Map<string, number>();
  if (params.baselineEvents) {
    for (const ev of params.baselineEvents) {
      if (ev.magnitude < minMag) continue;
      const prov = ev.provinceFa || 'سایر مناطق ایران';
      if (prov === 'منطقه مرزی / پیرامونی') continue;
      baselineByProv.set(prov, (baselineByProv.get(prov) || 0) + 1);
    }
  }

  const eventsByProv = new Map<string, EarthquakeEvent[]>();
  for (const p of officialProvinces) {
    eventsByProv.set(p, []);
  }
  for (const ev of activeEvents) {
    const prov = ev.provinceFa && officialProvinces.includes(ev.provinceFa)
      ? ev.provinceFa
      : 'سایر مناطق ایران';
    const arr = eventsByProv.get(prov);
    if (arr) arr.push(ev);
    else if (prov === 'سایر مناطق ایران') {
      eventsByProv.set(prov, [ev]);
    }
  }

  const provinces: ProvinceStatisticalSummary[] = Array.from(eventsByProv.entries()).map(
    ([provinceFa, pEvents]) => {
      const n = pEvents.length;
      let m25 = 0;
      let m35 = 0;
      let m45 = 0;
      let shallowCount = 0;
      let magSum = 0;
      let depthSum = 0;
      let energySum = 0;
      let maxMag: number | null = null;
      let latestMs = -Infinity;
      let latestIso: string | null = null;

      for (const ev of pEvents) {
        if (ev.magnitude >= 2.5) m25 += 1;
        if (ev.magnitude >= 3.5) m35 += 1;
        if (ev.magnitude >= 4.5) m45 += 1;
        if (ev.depthKm < 15) shallowCount += 1;
        magSum += ev.magnitude;
        depthSum += ev.depthKm;
        energySum += radiatedEnergyJoules(ev.magnitude);
        if (maxMag === null || ev.magnitude > maxMag) maxMag = ev.magnitude;
        const t = Date.parse(ev.originTime);
        if (t > latestMs) {
          latestMs = t;
          latestIso = ev.originTime;
        }
      }

      const dailyRate = Number((n / durationDays).toFixed(3));
      const baseCount = baselineByProv.get(provinceFa);
      const baselineDailyRate =
        params.baselineEvents !== undefined
          ? Number(((baseCount || 0) / baselineDays).toFixed(3))
          : null;
      const rateChangeRatio =
        baselineDailyRate !== null && baselineDailyRate > 0
          ? Number((dailyRate / baselineDailyRate).toFixed(2))
          : null;

      return {
        provinceFa,
        totalEvents: n,
        m25PlusCount: m25,
        m35PlusCount: m35,
        m45PlusCount: m45,
        maxMagnitude: maxMag,
        meanMagnitude: n > 0 ? Number((magSum / n).toFixed(2)) : null,
        meanDepthKm: n > 0 ? Number((depthSum / n).toFixed(1)) : null,
        shallowSharePct: n > 0 ? Number(((shallowCount / n) * 100).toFixed(1)) : 0,
        releasedEnergyLog10J: energySum > 0 ? Number(Math.log10(energySum).toFixed(2)) : null,
        dailyRate,
        baselineDailyRate,
        rateChangeRatio,
        latestEventTime: latestIso,
      };
    }
  );

  provinces.sort((a, b) => {
    if (b.totalEvents !== a.totalEvents) return b.totalEvents - a.totalEvents;
    return (b.maxMagnitude ?? -1) - (a.maxMagnitude ?? -1);
  });

  // Build temporal buckets across the active range (daily if <= 35d, weekly if <= 180d, monthly otherwise)
  const bucketDays = durationDays <= 35 ? 1 : durationDays <= 180 ? 7 : 30;
  const bucketMs = bucketDays * 86_400_000;
  const numBuckets = Math.max(1, Math.ceil((endMs - startMs) / bucketMs));

  const bucketLabels: string[] = Array.from({ length: numBuckets }, (_, i) => {
    const d = new Date(startMs + i * bucketMs);
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  });

  const temporalSeriesByProvince: ProvinceTemporalSeries[] = provinces.map((p) => {
    const counts = new Array<number>(numBuckets).fill(0);
    const pEvents = eventsByProv.get(p.provinceFa) || [];
    for (const ev of pEvents) {
      const t = Date.parse(ev.originTime);
      const idx = Math.min(numBuckets - 1, Math.max(0, Math.floor((t - startMs) / bucketMs)));
      counts[idx] += 1;
    }
    return { provinceFa: p.provinceFa, counts };
  });

  const activeProvinces = provinces.filter((p) => p.totalEvents > 0);
  const topByCount = activeProvinces[0]?.provinceFa || null;
  const topByEnergy =
    [...activeProvinces].sort(
      (a, b) => (b.releasedEnergyLog10J ?? -Infinity) - (a.releasedEnergyLog10J ?? -Infinity)
    )[0]?.provinceFa || null;

  const totalBaselineEvents = params.baselineEvents
    ? params.baselineEvents.filter((e) => e.magnitude >= minMag && e.provinceFa !== 'منطقه مرزی / پیرامونی').length
    : null;

  return {
    generatedAt: new Date().toISOString(),
    dataSourceNameFa: 'کاتالوگ رویدادهای USGS FDSNWS (GeoJSON)',
    startIso: params.startIso,
    endIso: params.endIso,
    durationDays,
    totalIranEvents: activeEvents.length,
    activeProvincesCount: activeProvinces.length,
    topProvinceByCount: topByCount,
    topProvinceByEnergy: topByEnergy,
    nationalDailyRate: Number((activeEvents.length / durationDays).toFixed(3)),
    baselineDailyRate:
      totalBaselineEvents !== null ? Number((totalBaselineEvents / baselineDays).toFixed(3)) : null,
    provinces,
    bucketLabels,
    temporalSeriesByProvince,
  };
}

export function buildProvinceAnalyticalInsights(
  report: ProvinceComparisonReport,
  comparedProvinces?: ProvinceStatisticalSummary[]
): ProvinceAnalyticalInsights {
  const active = report.provinces.filter((p) => p.totalEvents > 0);
  const scopeRows =
    comparedProvinces && comparedProvinces.length > 0 ? comparedProvinces : report.provinces;
  const scopeActive = scopeRows.filter((p) => p.totalEvents > 0);

  const headlineSummaryFa =
    report.totalIranEvents > 0
      ? `در بازه ${report.durationDays} روزه مورد بررسی، مجموع ${report.totalIranEvents} زمین‌لرزه در ${report.activeProvincesCount} استان از ${report.provinces.length} استان کشور ثبت شده است (نرخ میانگین ملی ${report.nationalDailyRate} رخداد در روز${
          report.baselineDailyRate !== null ? ` در مقایسه با مبنای سالانه ${report.baselineDailyRate} رخداد/روز` : ''
        }).`
      : `در بازه ${report.durationDays} روزه انتخابی با فیلتر بزرگای فعلی، زمین‌لرزه‌ای در کاتالوگ USGS FDSNWS برای استان‌های ایران ثبت نشده است.`;

  let topActivityFindingFa = 'در این بازه آماری هیچ استانی دارای رخداد ثبت‌شده نبوده است.';
  if (active.length > 0) {
    const top = active[0];
    const sharePct =
      report.totalIranEvents > 0
        ? ((top.totalEvents / report.totalIranEvents) * 100).toFixed(1)
        : '0.0';
    const second = active[1];
    topActivityFindingFa = `بیشترین فراوانی رخدادها در استان ${top.provinceFa} با ${top.totalEvents} زمین‌لرزه (${sharePct}٪ کل رخدادهای کشور و ${top.m35PlusCount} رخداد M ≥ 3.5)${
      second ? ` و پس از آن استان ${second.provinceFa} با ${second.totalEvents} رخداد` : ''
    } مشاهده شده است.`;
  }

  let energyAndMagnitudeFindingFa = 'داده بزرگا و انرژی آزادشده در این بازه ثبت نشده است.';
  if (active.length > 0) {
    const byEnergy = [...active].sort(
      (a, b) => (b.releasedEnergyLog10J ?? -Infinity) - (a.releasedEnergyLog10J ?? -Infinity)
    );
    const byMaxMag = [...active].sort(
      (a, b) => (b.maxMagnitude ?? -Infinity) - (a.maxMagnitude ?? -Infinity)
    );
    const topEn = byEnergy[0];
    const topMag = byMaxMag[0];
    const m45Total = active.reduce((s, p) => s + p.m45PlusCount, 0);
    energyAndMagnitudeFindingFa = `بیشترین انرژی لرزه‌ای تجمعی در استان ${topEn.provinceFa} (${topEn.releasedEnergyLog10J ?? '—'} log₁₀ J) و بزرگ‌ترین زمین‌لرزه ثبت‌شده با بزرگای M ${
      topMag.maxMagnitude !== null ? topMag.maxMagnitude.toFixed(1) : '—'
    } در استان ${topMag.provinceFa} رخ داده است؛ در مجموع ${m45Total} زمین‌لرزه با بزرگای M ≥ 4.5 در کشور ثبت گردید.`;
  }

  const elevatedProvinces = active
    .filter((p) => p.rateChangeRatio !== null && p.rateChangeRatio >= 1.5 && p.totalEvents >= 2)
    .sort((a, b) => (b.rateChangeRatio ?? 0) - (a.rateChangeRatio ?? 0))
    .map((p) => ({
      provinceFa: p.provinceFa,
      ratio: p.rateChangeRatio as number,
      totalEvents: p.totalEvents,
    }));

  const rateAnomalyFindingFa =
    elevatedProvinces.length > 0
      ? `افزایش معنادار نرخ روزانه لرزه‌خیزی نسبت به میانگین ۳۶۵ روز اخیر (نسبت ≥ ۱٫۵×) در ${elevatedProvinces
          .slice(0, 4)
          .map((p) => `${p.provinceFa} (${p.ratio}× / ${p.totalEvents} رخداد)`)
          .join('، ')} مشاهده می‌شود.`
      : 'در هیچ استانی افزایش شاخص نرخ روزانه لرزه‌خیزی (≥ ۱٫۵ برابر میانگین سالانه با حداقل ۲ رخداد) مشاهده نشده است.';

  let depthRegimeFindingFa = 'اطلاعات ژرفای کانونی برای تحلیل رژیم عمقی در دسترس نیست.';
  if (scopeActive.length > 0) {
    const weightedTotal = scopeActive.reduce((s, p) => s + p.totalEvents, 0);
    const weightedDepth = scopeActive.reduce(
      (s, p) => s + (p.meanDepthKm ?? 0) * p.totalEvents,
      0
    );
    const weightedShallow = scopeActive.reduce(
      (s, p) => s + (p.shallowSharePct / 100) * p.totalEvents,
      0
    );
    const meanDepth = weightedTotal > 0 ? (weightedDepth / weightedTotal).toFixed(1) : '—';
    const shallowPct = weightedTotal > 0 ? ((weightedShallow / weightedTotal) * 100).toFixed(1) : '0.0';
    depthRegimeFindingFa = `در محدوده استانی مورد مقایسه (${scopeActive.length} استان فعال)، میانگین وزنی ژرفای کانونی ${meanDepth} کیلومتر و سهم زمین‌لرزه‌های کم‌عمق پوسته‌ای (کمتر از ۱۵ کیلومتر) برابر ${shallowPct}٪ است.`;
  }

  return {
    headlineSummaryFa,
    topActivityFindingFa,
    energyAndMagnitudeFindingFa,
    rateAnomalyFindingFa,
    depthRegimeFindingFa,
    elevatedProvinces,
    methodologyNoteFa:
      'انتساب استان بر مبنای کمترین فاصله تا مرکز جغرافیایی استان‌ها در کاتالوگ USGS FDSNWS انجام شده است. به دلیل آستانه تکمیل شبکه جهانی (عمدتاً M ≥ 2.5 تا M ≥ 3.8)، نبود رخداد به معنای فقدان کامل خرده‌لرزه‌های محلی نیست و نسبت تغییر نرخ صرفاً مقایسه آماری با نرخ روزانه ۳۶۵ روز اخیر است.',
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const s = String(val);
  return s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

export function formatProvinceReportCsv(
  report: ProvinceComparisonReport,
  rowsSubset?: ProvinceStatisticalSummary[]
): string {
  const headers = [
    'رتبه',
    'استان',
    'تعداد کل رخدادها',
    'M >= 2.5',
    'M >= 3.5',
    'M >= 4.5',
    'بیشینه بزرگا',
    'میانگین بزرگا',
    'میانگین ژرفا (km)',
    'درصد کم‌عمق (<15km)',
    'انرژی تابشی (log10 J)',
    'نرخ روزانه بازه فعال',
    'نرخ روزانه مبنای ۳۶۵ روزه',
    'نسبت تغییر نرخ',
    'آخرین رخداد (شمسی)',
    'زمان آخرین رخداد (UTC)',
  ];

  const targetRows = rowsSubset && rowsSubset.length > 0 ? rowsSubset : report.provinces;

  const rows = targetRows.map((p, idx) =>
    [
      idx + 1,
      p.provinceFa,
      p.totalEvents,
      p.m25PlusCount,
      p.m35PlusCount,
      p.m45PlusCount,
      p.maxMagnitude ?? '',
      p.meanMagnitude ?? '',
      p.meanDepthKm ?? '',
      p.shallowSharePct,
      p.releasedEnergyLog10J ?? '',
      p.dailyRate,
      p.baselineDailyRate ?? '',
      p.rateChangeRatio ?? '',
      p.latestEventTime ? formatPersianDateTime(p.latestEventTime) : '',
      p.latestEventTime ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // UTF-8 BOM for clean Persian rendering in Microsoft Excel
  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}

export function formatProvinceEventsCsv(
  provinceFa: string,
  events: EarthquakeEvent[]
): string {
  const headers = [
    'شناسه رویداد',
    'استان',
    'موقعیت',
    'بزرگا',
    'نوع بزرگا',
    'ژرفا (km)',
    'عرض جغرافیایی',
    'طول جغرافیایی',
    'زمان وقوع (شمسی)',
    'زمان وقوع (UTC)',
    'منبع',
  ];

  const rows = events.map((ev) =>
    [
      ev.id,
      provinceFa,
      ev.place,
      ev.magnitude.toFixed(1),
      ev.magnitudeType,
      ev.depthKm,
      ev.latitude.toFixed(4),
      ev.longitude.toFixed(4),
      formatPersianDateTime(ev.originTime),
      ev.originTime,
      ev.sourceName,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}
