import type {
  CharacterCustomization,
  EquipmentLoadout,
  MineralResources,
  WeaponSkinId,
} from '../types/game';

export interface UpgradeTierMeta {
  tier: number;
  name: string;
  description: string;
  effectText: string;
  costCredits: number;
  costGems: number;
  costResources: Partial<MineralResources>;
}

export const HAMMER_TIERS: UpgradeTierMeta[] = [
  {
    tier: 1,
    name: 'چکش زمین‌شناسی استاندارد',
    description: 'چکش فولادی یکپارچه برای برداشت نمونه‌های سطحی.',
    effectText: 'سرعت و ارزش پایه نمونه‌برداری',
    costCredits: 0,
    costGems: 0,
    costResources: {},
  },
  {
    tier: 2,
    name: 'چکش کربن-تیتانیوم پیشرفته',
    description: 'تیغه آلیاژی تقویت‌شده برای شکست تمیزتر کانسنگ‌ها.',
    effectText: '+۲۰٪ ارزش تخمینی نمونه‌ها و کانی‌ها',
    costCredits: 1800,
    costGems: 1,
    costResources: { iron: 5, copper: 3 },
  },
  {
    tier: 3,
    name: 'چکش ضربه‌گیر اولتراسونیک',
    description: 'تجهیز حرفه‌ای مغزه‌گیری سریع از رگه‌های سخت و بلورهای نادر.',
    effectText: '+۴۵٪ ارزش نمونه‌ها + برداشت سریع‌تر',
    costCredits: 4200,
    costGems: 3,
    costResources: { iron: 8, gold: 4, silicate: 6 },
  },
];

export const SCANNER_TIERS: UpgradeTierMeta[] = [
  {
    tier: 1,
    name: 'اسکنر پرتابل XRF پایه',
    description: 'تحلیل استاندارد عناصر اصلی کانسنگ در صحرا.',
    effectText: 'زمان اسکن ۱.۵ ثانیه',
    costCredits: 0,
    costGems: 0,
    costResources: {},
  },
  {
    tier: 2,
    name: 'طیف‌سنج دوگانه XRF + مادون‌قرمز',
    description: 'کالیبراسیون خودکار برای عناصر نادر و ردیاب طلا.',
    effectText: 'اسکن ۴۰٪ سریع‌تر + پاداش کشف آنومالی',
    costCredits: 2200,
    costGems: 1,
    costResources: { copper: 5, silicate: 5 },
  },
  {
    tier: 3,
    name: 'اسکنر کوانتومی طیف کامل',
    description: 'دقیق‌ترین تحلیلگر صحرایی برای تشخیص کانسارهای پنهان.',
    effectText: 'اسکن ۶۵٪ سریع‌تر + +۳۵٪ اعتبار پژوهشی',
    costCredits: 5200,
    costGems: 4,
    costResources: { gold: 5, copper: 8, silicate: 8 },
  },
];

export const ARMOR_TIERS: UpgradeTierMeta[] = [
  {
    tier: 1,
    name: 'پوشش صحرایی استاندارد',
    description: 'محافظت پایه در برابر آفتاب، باد و پیمایش روزانه.',
    effectText: 'مقاومت استاندارد محیطی',
    costCredits: 0,
    costGems: 0,
    costResources: {},
  },
  {
    tier: 2,
    name: 'جلیقه محافظ کولار و تنظیم حرارت',
    description: 'کاهش چشمگیر آسیب ناشی از حوادث و کاهش افت آب بدن.',
    effectText: '-۳۵٪ آسیب و خستگی در محیط‌های خشن',
    costCredits: 2000,
    costGems: 1,
    costResources: { iron: 6, sulfur: 3 },
  },
  {
    tier: 3,
    name: 'زره تخصصی اگزو-زمین‌شناسی',
    description: 'سیستم تقویتی کامل برای عملیات معدنی و مقابله با نیروهای متخاصم.',
    effectText: '-۶۰٪ آسیب دریافتی و دوام بالا در مأموریت‌های خطرناک',
    costCredits: 4800,
    costGems: 4,
    costResources: { iron: 10, copper: 6, gold: 4 },
  },
];

export const PULSE_BLASTER_TIERS: UpgradeTierMeta[] = [
  {
    tier: 0,
    name: 'بدون سلاح دفاعی',
    description: 'در مناطق محافظت‌شده ناچار به مخفی‌کاری یا فرار هستید.',
    effectText: 'قفل‌شده — از فروشگاه تهیه کنید',
    costCredits: 0,
    costGems: 0,
    costResources: {},
  },
  {
    tier: 1,
    name: 'پالس‌زن صوتی دفاعی Mk-I',
    description: 'ابزار دفاعی غیرکشنده برای از کار انداختن موقت نگهبانان رقیب در برد نزدیک.',
    effectText: 'برد ۱۸ متر · گیج کردن نگهبان (کلید Q)',
    costCredits: 2400,
    costGems: 1,
    costResources: { copper: 4, sulfur: 3 },
  },
  {
    tier: 2,
    name: 'تفنگ پالس الکترومغناطیسی Mk-II',
    description: 'موج متمرکز با برد بالاتر و بازنشانی سریع برای عملیات نفوذ.',
    effectText: 'برد ۳۰ متر · دوام گیج‌کنندگی طولانی‌تر',
    costCredits: 4500,
    costGems: 3,
    costResources: { copper: 8, iron: 6, silicate: 5 },
  },
  {
    tier: 3,
    name: 'فرستنده پالس موج‌شوک Mk-III',
    description: 'بالاترین رده دفاعی با قدرت شکست موقت حلقه امنیتی مراکز رقیب.',
    effectText: 'برد ۴۲ متر · گیج‌کنندگی فوری + پاداش اعتبار',
    costCredits: 7500,
    costGems: 5,
    costResources: { gold: 6, copper: 10, iron: 8 },
  },
];

export const WEAPON_SKIN_CATALOG: Array<{
  id: WeaponSkinId;
  label: string;
  hex: string;
}> = [
  { id: 'desert_tan', label: 'خاکی کوهستان', hex: '#c89143' },
  { id: 'ikiu_teal', label: 'فیروزه‌ای IKIU', hex: '#4fa287' },
  { id: 'obsidian_gold', label: 'ابسیدین و طلا', hex: '#e0b84c' },
  { id: 'crimson_ops', label: 'عملیاتی زرشکی', hex: '#d9534f' },
];

export function computeEquipmentStats(
  loadout: EquipmentLoadout,
  character: CharacterCustomization
): {
  sampleValueMultiplier: number;
  scanDurationMs: number;
  damageMultiplier: number;
  staminaDrainMultiplier: number;
  pulseRangeM: number;
} {
  let valueMult = loadout.hammerTier === 3 ? 1.45 : loadout.hammerTier === 2 ? 1.2 : 1.0;
  let scanMs = loadout.scannerTier === 3 ? 520 : loadout.scannerTier === 2 ? 900 : 1450;
  let damageMult = loadout.armorTier === 3 ? 0.4 : loadout.armorTier === 2 ? 0.65 : 1.0;
  let staminaMult = loadout.armorTier === 3 ? 0.72 : loadout.armorTier === 2 ? 0.85 : 1.0;

  if (character.presetId === 'char_sara') valueMult += 0.15;
  if (character.presetId === 'char_kian') {
    staminaMult *= 0.9;
    scanMs = Math.round(scanMs * 0.9);
  }
  if (character.presetId === 'char_mahsa') scanMs = Math.round(scanMs * 0.85);
  if (character.presetId === 'char_arash') damageMult *= 0.85;

  const pulseRangeM =
    loadout.pulseBlasterTier === 3
      ? 42
      : loadout.pulseBlasterTier === 2
        ? 30
        : loadout.pulseBlasterTier === 1
          ? 18
          : 0;

  return {
    sampleValueMultiplier: valueMult,
    scanDurationMs: scanMs,
    damageMultiplier: damageMult,
    staminaDrainMultiplier: staminaMult,
    pulseRangeM,
  };
}

export interface WeaponDef {
  id: 'pistol' | 'carbine' | 'scattergun' | 'pulse' | 'rpg';
  name: string;
  shortName: string;
  description: string;
  damage: number;
  fireRateMs: number;
  rangeM: number;
  magSize: number;
  reloadMs: number;
  pellets: number;
  spreadRad: number;
  autoFire: boolean;
  adsFov: number;
  unlockCostCredits: number;
  ammoPackPrice: number;
  ammoPackCount: number;
  tracerHex: string;
}

export const WEAPON_CATALOG: WeaponDef[] = [
  {
    id: 'carbine',
    name: 'کلاشینکف تاکتیکی AK-47',
    shortName: 'کلاشینکف AK-47',
    description: 'تفنگ تهاجمی خودکار ۷.۶۲ میلی‌متری با رگبار پیوسته، سایت هولوگرافیک و قدرت کوبنده در نبردهای سنگین.',
    damage: 36,
    fireRateMs: 105,
    rangeM: 140,
    magSize: 30,
    reloadMs: 1550,
    pellets: 1,
    spreadRad: 0.016,
    autoFire: true,
    adsFov: 43,
    unlockCostCredits: 0,
    ammoPackPrice: 150,
    ammoPackCount: 60,
    tracerHex: '#ffbe4d',
  },
  {
    id: 'scattergun',
    name: 'شاتگان سنگین رزم SG-12',
    shortName: 'شاتگان SG-12',
    description: 'شلیک همزمان ۸ ساچمه سنگین با توان تخریب فوق‌العاده در پاکسازی داخل پایگاه‌ها و درگیری نزدیک.',
    damage: 19,
    fireRateMs: 620,
    rangeM: 48,
    magSize: 8,
    reloadMs: 1750,
    pellets: 8,
    spreadRad: 0.068,
    autoFire: false,
    adsFov: 52,
    unlockCostCredits: 0,
    ammoPackPrice: 140,
    ammoPackCount: 24,
    tracerHex: '#ff6d4d',
  },
  {
    id: 'pistol',
    name: 'کلت تاکتیکی K-9',
    shortName: 'کلت K-9',
    description: 'سلاح کمری سبک با نشانه‌گیری آنی و دقت نقطه برای نبردهای چابک.',
    damage: 34,
    fireRateMs: 210,
    rangeM: 80,
    magSize: 15,
    reloadMs: 1150,
    pellets: 1,
    spreadRad: 0.01,
    autoFire: false,
    adsFov: 54,
    unlockCostCredits: 0,
    ammoPackPrice: 100,
    ammoPackCount: 30,
    tracerHex: '#ffd166',
  },
  {
    id: 'pulse',
    name: 'تیربار سنگین قزوین MG-88',
    shortName: 'تیربار MG-88',
    description: 'تیربار سنگین پشتیبانی با نوار مهمات ۶۰ تیری، سایت اپتیکال دقیق و نرخ آتش مرگبار برای فتح قلعه‌های رقیب.',
    damage: 38,
    fireRateMs: 90,
    rangeM: 155,
    magSize: 60,
    reloadMs: 2100,
    pellets: 1,
    spreadRad: 0.018,
    autoFire: true,
    adsFov: 40,
    unlockCostCredits: 2200,
    ammoPackPrice: 220,
    ammoPackCount: 120,
    tracerHex: '#5fd0e8',
  },
  {
    id: 'rpg',
    name: 'راکت‌انداز ضدزره RPG-7',
    shortName: 'آرپی‌جی ۷',
    description: 'سلاح سنگین ضدزره با کلاهک انفجاری برای نابودی دایناسورهای زرهی اردوگاه‌ها و تبدیل آن‌ها به استخوان فسیلی.',
    damage: 360,
    fireRateMs: 900,
    rangeM: 185,
    magSize: 1,
    reloadMs: 1850,
    pellets: 1,
    spreadRad: 0.008,
    autoFire: false,
    adsFov: 44,
    unlockCostCredits: 0,
    ammoPackPrice: 280,
    ammoPackCount: 5,
    tracerHex: '#ff8a2b',
  },
];

export function getWeaponDef(id: 'pistol' | 'carbine' | 'scattergun' | 'pulse' | 'rpg'): WeaponDef {
  return WEAPON_CATALOG.find((w) => w.id === id) ?? WEAPON_CATALOG[0];
}

