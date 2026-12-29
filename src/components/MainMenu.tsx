import { Car, Gem, ShoppingBag, UserCircle2 } from 'lucide-react';
import { BRANDING } from '../config/branding';
import type { OverlayPanel } from '../types/game';
import { OfficialLogoPair } from './OfficialLogo';

interface MainMenuProps {
  hasSave: boolean;
  characterName: string;
  level: number;
  credits: number;
  rareGems: number;
  onNewExpedition: () => void;
  onContinue: () => void;
  onOpenPanel: (panel: OverlayPanel) => void;
  onChangeCharacterName?: (name: string) => void;
}

export function MainMenu({
  hasSave,
  characterName,
  level,
  credits,
  rareGems,
  onNewExpedition,
  onContinue,
  onOpenPanel,
  onChangeCharacterName,
}: MainMenuProps) {
  return (
    <div dir="rtl" className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 pointer-events-none overflow-y-auto">
      {/* سایه‌روشن ملایم سمت راست برای خوانایی کامل متن فارسی روی صحنه سه‌بعدی زنده */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(265deg, rgba(11,15,19,0.92) 0%, rgba(11,15,19,0.58) 46%, rgba(11,15,19,0.14) 100%)',
        }}
      />

      {/* ردیف بالای برندینگ رسمی */}
      <div className="relative z-10 flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-3.5">
          <OfficialLogoPair size="sm" showUniversityPlaceholder={true} />
          <div className="hidden sm:flex flex-col">
            <span className="text-xs font-semibold text-[#f2efe8]">
              {BRANDING.organizationFa}
            </span>
            <span className="text-[11px] text-[#b9c3cb]">
              {BRANDING.universityFa}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] bg-[#141b22]/90 border border-white/12 rounded-md px-3 py-1.5">
          <span className="text-[#f2efe8] font-semibold">{characterName}</span>
          <span className="text-white/25">·</span>
          <span className="text-[#e0a854]">سطح {level}</span>
          <span className="text-white/25">·</span>
          <span className="font-mono-tech text-[#6bd0b0]">{credits.toLocaleString()}</span>
          <span className="text-white/25">·</span>
          <span className="font-mono-tech text-[#c58af9]">{rareGems} گوهر</span>
        </div>
      </div>

      {/* بخش اصلی عنوان و دکمه‌ها در سمت راست */}
      <div className="relative z-10 max-w-md my-auto py-4 pointer-events-auto">
        <p className="text-xs font-semibold text-[#e0a854] mb-1.5">
          ماجراجویی جهان‌باز اکتشاف، بقا و معدن
        </p>
        <div className="flex items-baseline gap-3 flex-wrap">
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-[#f5f2eb] leading-[1.08]">
            {BRANDING.gameTitle}
          </h1>
          <span className="font-mono-tech text-xs sm:text-sm tracking-widest text-[#c89143] font-bold">
            {BRANDING.gameTitleEn}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-[#d8dce0] mt-2 mb-4">
          {BRANDING.subtitle}
        </p>

        {/* عبارت دقیق فارسی سازنده */}
        <p className="font-persian text-xs sm:text-sm font-semibold text-[#f0ede6] mb-5 pb-3.5 border-b border-white/15 leading-relaxed">
          {BRANDING.exactPersianAttribution}
        </p>

        <div className="flex flex-col gap-2 max-w-sm">
          {onChangeCharacterName && (
            <label className="flex items-center gap-2 bg-[#141b22]/92 border border-white/15 focus-within:border-[#c89143] rounded px-3 py-2 text-xs">
              <span className="text-[#e0a854] font-semibold shrink-0">نام بازیکن:</span>
              <input
                type="text"
                maxLength={24}
                value={characterName}
                onChange={(e) => onChangeCharacterName(e.target.value)}
                placeholder="نام دلخواه خود را بنویسید..."
                className="w-full bg-transparent text-[#f5f2eb] font-semibold focus:outline-none placeholder:text-[#7c8791]"
              />
            </label>
          )}
          <button
            onClick={onNewExpedition}
            className="w-full py-3 px-5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold text-sm rounded transition-colors cursor-pointer flex items-center justify-between"
          >
            <span>شروع بازی</span>
            <span className="text-xs opacity-80">اکتشاف جدید</span>
          </button>

          {hasSave && (
            <button
              onClick={onContinue}
              className="w-full py-2.5 px-5 bg-[#1b242c] hover:bg-[#26323d] text-[#f2efe8] font-semibold text-sm rounded border border-white/15 transition-colors cursor-pointer text-right"
            >
              ادامه بازی
            </button>
          )}

          {/* دسترسی مستقیم به بخش‌های اصلی بازی */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => onOpenPanel('character')}
              className="py-2.5 px-3 bg-[#172129]/95 hover:bg-[#22303b] text-[#f2efe8] text-xs font-semibold rounded border border-[#c89143]/40 transition-colors cursor-pointer flex items-center gap-2"
            >
              <UserCircle2 className="w-4 h-4 text-[#e0a854] shrink-0" />
              <span>انتخاب شخصیت</span>
            </button>
            <button
              onClick={() => onOpenPanel('shop')}
              className="py-2.5 px-3 bg-[#172129]/95 hover:bg-[#22303b] text-[#f2efe8] text-xs font-semibold rounded border border-white/14 transition-colors cursor-pointer flex items-center gap-2"
            >
              <ShoppingBag className="w-4 h-4 text-[#6bd0b0] shrink-0" />
              <span>فروشگاه</span>
            </button>
            <button
              onClick={() => onOpenPanel('vehicles')}
              className="py-2.5 px-3 bg-[#172129]/95 hover:bg-[#22303b] text-[#f2efe8] text-xs font-semibold rounded border border-white/14 transition-colors cursor-pointer flex items-center gap-2"
            >
              <Car className="w-4 h-4 text-[#e0a854] shrink-0" />
              <span>گاراژ و ناوگان</span>
            </button>
            <button
              onClick={() => onOpenPanel('museum')}
              className="py-2.5 px-3 bg-[#172129]/95 hover:bg-[#22303b] text-[#f2efe8] text-xs font-semibold rounded border border-white/14 transition-colors cursor-pointer flex items-center gap-2"
            >
              <Gem className="w-4 h-4 text-[#c58af9] shrink-0" />
              <span>کلکسیون کانی‌ها</span>
            </button>
          </div>

          {/* تنظیمات و اطلاعات */}
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            <button
              onClick={() => onOpenPanel('settings')}
              className="py-2 px-2 bg-[#141a20]/90 hover:bg-[#202a33] text-[#dde2e6] text-[11px] font-medium rounded border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
            >
              تنظیمات
            </button>
            <button
              onClick={() => onOpenPanel('save_load')}
              className="py-2 px-2 bg-[#141a20]/90 hover:bg-[#202a33] text-[#dde2e6] text-[11px] font-medium rounded border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
            >
              بارگذاری
            </button>
            <button
              onClick={() => onOpenPanel('about')}
              className="py-2 px-2 bg-[#141a20]/90 hover:bg-[#202a33] text-[#dde2e6] text-[11px] font-medium rounded border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
            >
              درباره بازی
            </button>
            <button
              onClick={() => onOpenPanel('credits')}
              className="py-2 px-2 bg-[#141a20]/90 hover:bg-[#202a33] text-[#dde2e6] text-[11px] font-medium rounded border border-white/12 transition-colors cursor-pointer whitespace-nowrap"
            >
              سازندگان
            </button>
          </div>
        </div>
      </div>

      {/* پاورقی فارسی و راهنمای کلیدها */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#aeb7bf] pointer-events-auto">
        <span className="font-persian text-[#d7dce0]">
          {BRANDING.exactPersianAttribution}
        </span>
        <span className="hidden sm:inline">
          حرکت با <span className="ltr-tech font-mono-tech">WASD</span> · تعامل با{' '}
          <span className="ltr-tech font-mono-tech">E</span> · پالس دفاعی{' '}
          <span className="ltr-tech font-mono-tech">Q</span> · کوله‌پشتی{' '}
          <span className="ltr-tech font-mono-tech">Tab</span>
        </span>
      </div>
    </div>
  );
}
