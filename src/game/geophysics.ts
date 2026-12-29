import { getRegionAt } from './terrain';
import { worldToGPS } from '../data/geology';
import type { CoreInterval, GeophysicalReading } from '../types/game';

export interface HiddenTargetZone {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  magPeakNt: number;
  resLowOhmM: number;
  ipPeakMs: number;
  isEconomic: boolean; // Decoy false anomalies make exploration realistic!
  cuPotentialPct: number;
  auPotentialPpm: number;
  tonsPotential: number;
  note: string;
}

/**
 * Deterministic subsurface geophysical targets:
 * Includes genuine Cu-Au porphyry/skarn targets AND non-economic false anomalies
 * (magnetite basalt / barren pyrite) so players must combine geology, geochem, and drilling.
 */
export const HIDDEN_TARGETS: HiddenTargetZone[] = [
  {
    id: 'tgt_skarn_east',
    name: 'توده اسکارن عمیق تونل شرق',
    x: 66,
    z: -42,
    radius: 24,
    magPeakNt: 880,
    resLowOhmM: 42,
    ipPeakMs: 56,
    isEconomic: true,
    cuPotentialPct: 2.35,
    auPotentialPpm: 1.95,
    tonsPotential: 48000,
    note: 'تطابق قوی آنومالی مغناطیسی، مقاومت پایین و IP بالا؛ نشانه توده سولفیدی اسکارنی.',
  },
  {
    id: 'tgt_gossan_north',
    name: 'سیستم سولفیدی زیر کلاهک گوسان',
    x: -2,
    z: -58,
    radius: 22,
    magPeakNt: 540,
    resLowOhmM: 58,
    ipPeakMs: 49,
    isEconomic: true,
    cuPotentialPct: 1.48,
    auPotentialPpm: 1.62,
    tonsPotential: 32000,
    note: 'آنومالی قطبش القایی قوی زیر کلاهک اکسیدشده؛ مستعد طلا و مس سوپرژن.',
  },
  {
    id: 'tgt_quartz_west',
    name: 'رگه کوارتز-طلا خط‌الراس غرب',
    x: -54,
    z: 6,
    radius: 17,
    magPeakNt: 160,
    resLowOhmM: 520,
    ipPeakMs: 28,
    isEconomic: true,
    cuPotentialPct: 0.45,
    auPotentialPpm: 2.25,
    tonsPotential: 19500,
    note: 'مقاومت الکتریکی بسیار بالا (سیلیسی شدن) همراه با آنومالی IP متوسط.',
  },
  {
    id: 'tgt_decoy_basalt',
    name: 'جریان بازالت پرمگنتیت جنوب (کاذب)',
    x: -24,
    z: 58,
    radius: 20,
    magPeakNt: 920,
    resLowOhmM: 640,
    ipPeakMs: 8,
    isEconomic: false,
    cuPotentialPct: 0.04,
    auPotentialPpm: 0.02,
    tonsPotential: 0,
    note: 'آنومالی مغناطیسی بالا اما IP بسیار پایین؛ ناشی از مگنتیت سنگی، بدون کانی‌سازی اقتصادی.',
  },
  {
    id: 'tgt_decoy_pyrite',
    name: 'پهنه پیریت-آلونیت بدون مس (کاذب)',
    x: 24,
    z: -66,
    radius: 18,
    magPeakNt: 95,
    resLowOhmM: 62,
    ipPeakMs: 44,
    isEconomic: false,
    cuPotentialPct: 0.14,
    auPotentialPpm: 0.28,
    tonsPotential: 0,
    note: 'IP بالا به‌دلیل پیریت پراکنده، اما عیار مس و طلا زیر حد اقتصادی است.',
  },
  {
    id: 'tgt_active_porphyry',
    name: 'استوک‌ورک پورفیری مس-مولیبدن قزوین',
    x: -372,
    z: -252,
    radius: 36,
    magPeakNt: 760,
    resLowOhmM: 48,
    ipPeakMs: 52,
    isEconomic: true,
    cuPotentialPct: 2.15,
    auPotentialPpm: 1.45,
    tonsPotential: 86000,
    note: 'توده پورفیری وسیع در عمق معدن فعال قزوین با همپوشانی کامل آنومالی IP، مغناطیس و مس.',
  },
  {
    id: 'tgt_east_skarn',
    name: 'کانسار اسکارن سرب-روی-نقره شرق',
    x: 342,
    z: -274,
    radius: 28,
    magPeakNt: 620,
    resLowOhmM: 44,
    ipPeakMs: 47,
    isEconomic: true,
    cuPotentialPct: 1.15,
    auPotentialPpm: 0.85,
    tonsPotential: 54000,
    note: 'آنومالی چندفلزی عیار بالا در امتداد بخش معدنی متروکه شرق.',
  },
  {
    id: 'tgt_hidden_gold',
    name: 'رگه پنهان طلای اپی‌ترمال غرب',
    x: -474,
    z: 186,
    radius: 24,
    magPeakNt: 185,
    resLowOhmM: 580,
    ipPeakMs: 34,
    isEconomic: true,
    cuPotentialPct: 0.72,
    auPotentialPpm: 4.15,
    tonsPotential: 31000,
    note: 'ساختار سیلیسی با مقاومت بسیار بالا و عیار استثنایی طلا در صخره غربی.',
  },
];

function pseudoNoise(x: number, z: number): number {
  const s = Math.sin(x * 0.17 + z * 0.13) * 43758.5453;
  return (s - Math.floor(s)) - 0.5;
}

export function sampleGeophysicsAt(
  x: number,
  z: number,
  y: number,
  day: number,
  timeStr: string,
  method: GeophysicalReading['surveyMethod']
): GeophysicalReading {
  let mag = 46820 + pseudoNoise(x, z) * 48; // Regional geomagnetic background (nT)
  let res = 320 + pseudoNoise(x * 0.5, z * 0.5) * 65; // Ohm-m
  let ip = 5.5 + Math.abs(pseudoNoise(z, x)) * 3.5; // mV/V

  let bestZone: HiddenTargetZone | null = null;
  let bestInfluence = 0;

  for (const t of HIDDEN_TARGETS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.radius * 1.4) {
      const influence = Math.exp(-(d * d) / (2 * (t.radius * 0.55) ** 2));
      mag += t.magPeakNt * influence;
      res = res * (1 - influence * 0.72) + t.resLowOhmM * (influence * 0.72);
      ip += t.ipPeakMs * influence;
      if (influence > bestInfluence) {
        bestInfluence = influence;
        bestZone = t;
      }
    }
  }

  let interpretation = 'مقادیر در محدوده زمینه منطقه‌ای (بدون آنومالی بارز)';
  if (bestZone && bestInfluence > 0.35) {
    if (ip >= 32 && mag >= 47150 && res <= 180) {
      interpretation = 'آنومالی ترکیبی بسیار قوی (محتمل سولفید اسکارن/پورفیری — گزینه مناسب حفاری)';
    } else if (mag >= 47300 && ip < 15) {
      interpretation = 'آنومالی مغناطیسی بالا با IP پایین (احتمال سنگ مافیک/بازالت مگنتیت‌دار، احتمالاً غیراقتصادی)';
    } else if (ip >= 30 && mag < 47050) {
      interpretation = 'آنومالی IP بدون مغناطیس‌سنجی (احتمال پیریت پراکنده یا زون رسی؛ نیازمند تطبیق ژئوشیمی)';
    } else if (res >= 420 && ip >= 18) {
      interpretation = 'مقاومت بالا با IP متوسط (احتمال رگه کوارتز-سیلیسی)';
    }
  }

  return {
    id: `GP-${Date.now().toString(36).slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
    x: Math.round(x * 10) / 10,
    z: Math.round(z * 10) / 10,
    gps: worldToGPS(x, y, z),
    region: getRegionAt(x, z),
    magNt: Math.round(mag),
    resistivityOhmM: Math.round(Math.max(18, res)),
    ipChargeabilityMs: Math.round(ip * 10) / 10,
    interpretation,
    surveyMethod: method,
    recordedAtDay: day,
    recordedAtTime: timeStr,
  };
}

/** Generate realistic down-hole lithology & assay core log for a planned borehole */
export function simulateDrillCore(
  x: number,
  z: number,
  depthM: number
): {
  intervals: CoreInterval[];
  avgCuPct: number;
  avgAuPpm: number;
  estimatedTons: number;
  economicStatus: 'غیراقتصادی' | 'حاشیه‌ای' | 'ذخیره قابل استخراج';
} {
  let match: HiddenTargetZone | null = null;
  let bestInf = 0;
  for (const t of HIDDEN_TARGETS) {
    const d = Math.hypot(x - t.x, z - t.z);
    const inf = Math.exp(-(d * d) / (2 * (t.radius * 0.65) ** 2));
    if (inf > bestInf) {
      bestInf = inf;
      match = t;
    }
  }

  const step = Math.max(15, Math.round(depthM / 7));
  const intervals: CoreInterval[] = [];
  let sumCu = 0;
  let sumAu = 0;

  for (let from = 0; from < depthM; from += step) {
    const to = Math.min(depthM, from + step);
    const mid = (from + to) / 2;
    const isSurface = mid < 24;
    const inOreBand = Boolean(match && bestInf > 0.25 && mid >= 30 && mid <= depthM * 0.88);
    const noise = 0.8 + Math.abs(pseudoNoise(x + mid, z - mid)) * 0.45;

    let cu = 0.03 * noise;
    let au = 0.02 * noise;
    let lith = 'آندزیت و توف درزه‌دار';
    let colorHex = '#666b70';
    let alt = 'پروپیلیتیک ضعیف';
    let mineralized = false;

    if (isSurface) {
      lith = 'روباره و خاک هوا‌زده سطحی';
      colorHex = '#8a785c';
      alt = 'اکسیداسیون سطحی';
    } else if (inOreBand && match) {
      cu = match.cuPotentialPct * bestInf * noise;
      au = match.auPotentialPpm * bestInf * noise;
      if (match.isEconomic) {
        mineralized = true;
        if (match.id === 'tgt_quartz_west') {
          lith = 'رگه کوارتز-سولفیدی با طلای آزاد';
          colorHex = '#d4c39a';
          alt = 'سیلیسی و سریسیتی شدید';
        } else {
          lith = 'اسکارن / برش سولفیدی کالکوپیریت‌دار';
          colorHex = '#3b8c71';
          alt = 'دگرسانی فیلیک و اسکارنی قوی';
        }
      } else if (match.id === 'tgt_decoy_basalt') {
        lith = 'بازالت مافیک با مگنتیت پراکنده';
        colorHex = '#3a3e44';
        alt = 'بدون دگرسانی گرمابی';
      } else {
        lith = 'توف پیریتی-آلونیتی (بدون مس)';
        colorHex = '#a89a56';
        alt = 'آرژیلیک پیشرفته';
      }
    } else if (mid > depthM * 0.78) {
      lith = 'گرانودیوریت بستر (نفوذی)';
      colorHex = '#8e8d88';
      alt = 'سالم تا کلریتی ضعیف';
    }

    const rCu = Math.round(cu * 100) / 100;
    const rAu = Math.round(au * 100) / 100;
    sumCu += rCu;
    sumAu += rAu;
    intervals.push({
      fromM: from,
      toM: to,
      lithology: lith,
      colorHex,
      alteration: alt,
      cuPct: rCu,
      auPpm: rAu,
      mineralized,
    });
  }

  const avgCuPct = Math.round((sumCu / Math.max(1, intervals.length)) * 100) / 100;
  const avgAuPpm = Math.round((sumAu / Math.max(1, intervals.length)) * 100) / 100;
  const economic =
    Boolean(match?.isEconomic && bestInf > 0.28 && depthM >= 80 && (avgCuPct >= 0.45 || avgAuPpm >= 0.55));
  const marginal = !economic && (avgCuPct >= 0.2 || avgAuPpm >= 0.25);
  const estimatedTons = economic && match ? Math.round(match.tonsPotential * bestInf * (depthM / 150)) : 0;

  return {
    intervals,
    avgCuPct,
    avgAuPpm,
    estimatedTons,
    economicStatus: economic ? 'ذخیره قابل استخراج' : marginal ? 'حاشیه‌ای' : 'غیراقتصادی',
  };
}
