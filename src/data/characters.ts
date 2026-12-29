import type {
  CharacterCustomization,
  CharacterPresetId,
  HairStyleId,
  OutfitStyle,
} from '../types/game';

export interface CharacterPresetDefinition {
  id: CharacterPresetId;
  name: string;
  role: string;
  bio: string;
  traitLabel: string;
  defaultCustomization: CharacterCustomization;
}

export const CHARACTER_PRESETS: CharacterPresetDefinition[] = [
  {
    id: 'char_kian',
    name: 'کیان سهرابی',
    role: 'فرمانده عملیات و زمین‌شناس اکتشافی',
    bio: 'پژوهشگر باتجربه ارتفاعات قزوین با تخصص نقشه‌برداری ساختاری و هدایت تیم‌های صحرایی.',
    traitLabel: '+۱۰٪ دوام استقامت و سرعت اسکن',
    defaultCustomization: {
      presetId: 'char_kian',
      displayName: 'کیان سهرابی',
      outfitStyle: 'exploration',
      hairStyle: 'short_classic',
      outfitColorHex: '#3c5a6d',
      accentColorHex: '#d49a45',
      skinToneHex: '#d9b191',
      heightScale: 1.0,
      shoulderScale: 1.02,
      showBackpack: true,
      showHelmet: false,
    },
  },
  {
    id: 'char_mahsa',
    name: 'مهسا راد',
    role: 'متخصص ژئوفیزیک و پرواز اکتشافی',
    bio: 'کارشناس ارشد سنجش از دور، مغناطیس‌سنجی هوایی و شناسایی آنومالی‌های پنهان در دره‌ها.',
    traitLabel: '+۱۵٪ برد و دقت داده‌های ژئوفیزیک',
    defaultCustomization: {
      presetId: 'char_mahsa',
      displayName: 'مهسا راد',
      outfitStyle: 'exploration',
      hairStyle: 'ponytail',
      outfitColorHex: '#2e6358',
      accentColorHex: '#e0a854',
      skinToneHex: '#e3bfa3',
      heightScale: 0.98,
      shoulderScale: 0.92,
      showBackpack: true,
      showHelmet: false,
    },
  },
  {
    id: 'char_arash',
    name: 'آرش کاظمی',
    role: 'مهندس معدن و عملیات تاکتیکی',
    bio: 'مهندس حفاری و ایمنی معادن زیرزمینی، مسلط به ناوگان سنگین و نفوذ به مناطق محافظت‌شده.',
    traitLabel: '+۱۵٪ مقاومت زره و بازده حفاری',
    defaultCustomization: {
      presetId: 'char_arash',
      displayName: 'آرش کاظمی',
      outfitStyle: 'specialized',
      hairStyle: 'short_classic',
      outfitColorHex: '#4f463d',
      accentColorHex: '#e28432',
      skinToneHex: '#c99974',
      heightScale: 1.04,
      shoulderScale: 1.1,
      showBackpack: true,
      showHelmet: true,
    },
  },
  {
    id: 'char_sara',
    name: 'سارا فرهمند',
    role: 'کانی‌شناس و پژوهشگر آزمایشگاه',
    bio: 'محقق بلورشناسی و ژئوشیمی کانسارهای نادر با تسلط کامل بر ارزیابی کانی‌های قیمتی.',
    traitLabel: '+۱۵٪ ارزش فروش کانی‌ها و گوهرها',
    defaultCustomization: {
      presetId: 'char_sara',
      displayName: 'سارا فرهمند',
      outfitStyle: 'casual',
      hairStyle: 'wavy',
      outfitColorHex: '#594263',
      accentColorHex: '#6bd0b0',
      skinToneHex: '#e6c6ad',
      heightScale: 0.96,
      shoulderScale: 0.9,
      showBackpack: true,
      showHelmet: false,
    },
  },
];

export const OUTFIT_CATALOG: Array<{
  style: OutfitStyle;
  id: string;
  label: string;
  description: string;
  unlockCostGems: number;
  unlockCostCredits: number;
}> = [
  {
    style: 'exploration',
    id: 'outfit_exploration',
    label: 'لباس اکتشافی صحرایی',
    description: 'کت چندجیبه مقاوم در برابر باد، حمایل تجهیزات و پوتین کوهستان.',
    unlockCostGems: 0,
    unlockCostCredits: 0,
  },
  {
    style: 'casual',
    id: 'outfit_casual',
    label: 'پوشش روزمره کمپ و شهر',
    description: 'لباس سبک و راحت مناسب پیمایش سکونتگاه‌ها، فرودگاه و گشت‌وگذار آزاد.',
    unlockCostGems: 0,
    unlockCostCredits: 0,
  },
  {
    style: 'specialized',
    id: 'outfit_specialized',
    label: 'تجهیزات ویژه و زره عملیات',
    description: 'ست تخصصی معدن و مأموریت‌های پرخطر با جلیقه ضربه‌گیر و ماژول ایمنی.',
    unlockCostGems: 2,
    unlockCostCredits: 2500,
  },
];

export const HAIRSTYLE_LABELS: Record<HairStyleId, string> = {
  short_classic: 'کوتاه کلاسیک',
  ponytail: 'موی بسته کوهستان',
  wavy: 'حالت‌دار متوسط',
  helmet_visor: 'کلاه تاکتیکی با نقاب',
};

export const OUTFIT_COLOR_SWATCHES: Array<{ hex: string; name: string }> = [
  { hex: '#3c5a6d', name: 'آبی قزوین' },
  { hex: '#2e6358', name: 'سبز صحرایی' },
  { hex: '#5f4b3b', name: 'خاکی کویر' },
  { hex: '#494e56', name: 'ذغالی معدن' },
  { hex: '#594263', name: 'ارغوانی کریستال' },
  { hex: '#7c342b', name: 'زرشکی عملیات' },
];

export const SKIN_TONE_SWATCHES = ['#ebd0b8', '#e3bfa3', '#d9b191', '#c99974', '#a87854'];

export function getDefaultCharacter(): CharacterCustomization {
  return { ...CHARACTER_PRESETS[0].defaultCustomization };
}
