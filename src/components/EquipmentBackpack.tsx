import { useState } from 'react';
import {
  Activity,
  Camera,
  Compass,
  Crosshair,
  Hammer,
  MapPin,
  Search,
  Shovel,
  Waves,
  Zap,
  X,
} from 'lucide-react';
import { WEAPON_CATALOG } from '../data/equipment';
import type { SupplyItem, ToolId, WeaponId, WeaponInventoryItem } from '../types/game';

interface EquipmentBackpackProps {
  activeTool: ToolId;
  activeWeapon: WeaponId;
  combatMode: boolean;
  weapons: Record<WeaponId, WeaponInventoryItem>;
  supplies: SupplyItem[];
  onSelectTool: (tool: ToolId) => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onUseSupply: (supplyId: string) => void;
  onDeployDrone: () => void;
  onClose: () => void;
}

type CategoryId = 'geology' | 'sampling' | 'survey' | 'navigation' | 'scientific' | 'weapons' | 'survival';

interface ToolMeta {
  id: ToolId;
  name: string;
  desc: string;
  keyLabel: string;
  icon: typeof Hammer;
  category: CategoryId;
}

export const TOOL_CATALOG: ToolMeta[] = [
  {
    id: 'hammer',
    name: 'چکش زمین‌شناسی',
    desc: 'ضربه فیزیکی به رخنمون، خرد کردن لایه و جدا کردن نمونه واقعی سنگ',
    keyLabel: '1',
    icon: Hammer,
    category: 'geology',
  },
  {
    id: 'compass',
    name: 'قطب‌نما-شیب‌سنج برانتون',
    desc: 'تراز سطح زمین‌شناسی و اندازه‌گیری دقیق امتداد و شیب (Strike & Dip)',
    keyLabel: '2',
    icon: Compass,
    category: 'geology',
  },
  {
    id: 'soil',
    name: 'اوگر نمونه‌برداری خاک',
    desc: 'برداشت خاک سطحی با موقعیت GPS برای بررسی هاله‌های ژئوشیمیایی پنهان',
    keyLabel: '5',
    icon: Shovel,
    category: 'sampling',
  },
  {
    id: 'sediment',
    name: 'الک رسوب آبراهه',
    desc: 'نمونه‌برداری رسوب بستر رودخانه و دریاچه (پیاده یا از روی قایق)',
    keyLabel: '6',
    icon: Waves,
    category: 'sampling',
  },
  {
    id: 'magnetometer',
    name: 'مگنتومتر صحرایی',
    desc: 'اندازه‌گیری شدت آنومالی مغناطیسی زیرسطحی و ثبت در نقشه ژئوفیزیک',
    keyLabel: '7',
    icon: Activity,
    category: 'survey',
  },
  {
    id: 'gps',
    name: 'گیرنده GPS دستی',
    desc: 'نمایش مختصات لحظه‌ای، ارتفاع و ثبت نقاط مسیر (Waypoint) روی نقشه',
    keyLabel: '9',
    icon: MapPin,
    category: 'navigation',
  },
  {
    id: 'lens',
    name: 'ذره‌بین زمین‌شناسی ۱۰×',
    desc: 'معاینه دقیق بافت، بلورها و آثار کانی‌سازی ریزدانه روی سطح سنگ',
    keyLabel: '4',
    icon: Search,
    category: 'scientific',
  },
  {
    id: 'xrf',
    name: 'آنالایزر XRF پرتابل',
    desc: 'طیف‌سنجی عنصری سریع نمونه سنگی و ثبت گزارش ژئوشیمی (شبیه‌سازی‌شده)',
    keyLabel: '3',
    icon: Zap,
    category: 'scientific',
  },
  {
    id: 'camera',
    name: 'دوربین زمین‌شناسی',
    desc: 'ثبت تصویر واقعی از رخنمون‌ها و پیوست به گزارش و دفترچه صحرایی',
    keyLabel: '8',
    icon: Camera,
    category: 'scientific',
  },
];

const CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: 'geology', label: 'ابزارهای زمین‌شناسی' },
  { id: 'sampling', label: 'تجهیزات نمونه‌برداری' },
  { id: 'survey', label: 'پیمایش و ژئوفیزیک' },
  { id: 'navigation', label: 'ناوبری و GPS' },
  { id: 'scientific', label: 'ابزارهای علمی' },
  { id: 'weapons', label: 'سلاح‌ها و مهمات' },
  { id: 'survival', label: 'ملزومات بقا' },
];

export function EquipmentBackpack({
  activeTool,
  activeWeapon,
  combatMode,
  weapons,
  supplies,
  onSelectTool,
  onSelectWeapon,
  onUseSupply,
  onDeployDrone,
  onClose,
}: EquipmentBackpackProps) {
  const [cat, setCat] = useState<CategoryId>('geology');
  const filteredTools = TOOL_CATALOG.filter((t) => t.category === cat);

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#0a0e12]/80">
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col bg-[#141a1f] border border-white/15 rounded-lg overflow-hidden text-[#ece9e1]">
        {/* سربرگ */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#10161b]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#f5f2eb]">کوله‌پشتی تجهیزات صحرایی</h2>
            <p className="text-[11px] text-[#98a2aa] mt-0.5">
              ابزار مورد نیاز را برای تعامل فیزیکی در صحرا تجهیز کنید
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded hover:bg-white/10 text-[#b6bfc7] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* تب‌های دسته‌بندی ۶ گانه */}
        <div className="flex flex-wrap gap-1.5 px-4 py-3 border-b border-white/10 bg-[#11171c]">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                cat === c.id
                  ? 'bg-[#c89143] text-[#11161a] font-bold'
                  : 'bg-[#1b232a] text-[#c5ced4] hover:bg-[#24303a]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* محتوای دسته */}
        <div className="flex-1 overflow-y-auto geo-scroll p-4 sm:p-5 space-y-3">
          {cat === 'weapons' ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {WEAPON_CATALOG.map((w) => {
                const inv = weapons[w.id];
                const isEquipped = combatMode && activeWeapon === w.id;
                return (
                  <div
                    key={w.id}
                    className={`rounded-md border p-4 flex flex-col justify-between gap-2.5 ${
                      isEquipped
                        ? 'bg-[#2a1d1f] border-[#e06154]'
                        : 'bg-[#192128] border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#f5f2eb]">{w.name}</span>
                        <span className="font-mono-tech text-[11px] text-[#e0a854]">
                          {inv?.unlocked ? `${inv.magAmmo} / ${inv.reserveAmmo}` : 'قفل'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#b1bbc2] mt-1 leading-relaxed">{w.description}</p>
                      <div className="text-[10px] text-[#98a2aa] mt-1.5 font-mono-tech">
                        آسیب: {w.damage * w.pellets} · برد: {w.rangeM}m · خشاب: {w.magSize}
                      </div>
                    </div>
                    {inv?.unlocked ? (
                      <button
                        onClick={() => {
                          onSelectWeapon(w.id);
                          onClose();
                        }}
                        className={`w-full py-1.5 rounded text-xs font-bold cursor-pointer ${
                          isEquipped
                            ? 'bg-[#e06154] text-white'
                            : 'bg-[#c89143] hover:bg-[#e0a854] text-[#11161a]'
                        }`}
                      >
                        {isEquipped ? 'در حال استفاده (آماده شلیک)' : 'تجهیز سلاح [X]'}
                      </button>
                    ) : (
                      <div className="text-[11px] text-[#e0a854]">برای خرید به فروشگاه مراجعه کنید</div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : cat === 'survival' ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {supplies.map((sup) => (
                <div
                  key={sup.id}
                  className="bg-[#192128] border border-white/10 rounded-md p-3.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#f2efe8]">{sup.name}</span>
                      <span className="font-mono-tech text-[#e0a854]">
                        {sup.quantity} {sup.unit}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#a9b2ba] mt-1 leading-relaxed">{sup.description}</p>
                  </div>
                  {sup.effect && sup.quantity > 0 && (
                    <button
                      onClick={() => {
                        onUseSupply(sup.id);
                      }}
                      className="mt-1 px-3 py-1.5 bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613] text-xs font-bold rounded cursor-pointer self-start"
                    >
                      مصرف
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {filteredTools.map((tool) => {
                const Icon = tool.icon;
                const isEquipped = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    onClick={() => {
                      onSelectTool(tool.id);
                      onClose();
                    }}
                    className={`text-right p-4 rounded-md border transition-colors cursor-pointer flex items-start gap-3 ${
                      isEquipped
                        ? 'bg-[#222e38] border-[#c89143]'
                        : 'bg-[#192128] border-white/10 hover:bg-[#1f2931]'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded flex items-center justify-center shrink-0 ${
                        isEquipped ? 'bg-[#c89143] text-[#11161a]' : 'bg-[#10161b] text-[#e0a854]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#f5f2eb]">{tool.name}</span>
                        <span className="font-mono-tech text-[10px] text-[#98a2aa]">[{tool.keyLabel}]</span>
                      </div>
                      <p className="text-[11px] text-[#b1bbc2] mt-1 leading-relaxed">{tool.desc}</p>
                      <div className="text-[11px] mt-2 font-semibold text-[#e0a854]">
                        {isEquipped ? 'در حال استفاده' : 'انتخاب و تجهیز'}
                      </div>
                    </div>
                  </button>
                );
              })}

              {cat === 'survey' && (
                <button
                  onClick={() => {
                    onDeployDrone();
                    onClose();
                  }}
                  className="text-right p-4 rounded-md border border-white/10 bg-[#192128] hover:bg-[#1f2931] transition-colors cursor-pointer flex items-start gap-3"
                >
                  <div className="w-10 h-10 rounded flex items-center justify-center shrink-0 bg-[#10161b] text-[#4ea8bf]">
                    <Crosshair className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-[#f5f2eb]">پهپاد نقشه‌برداری هوایی</div>
                    <p className="text-[11px] text-[#b1bbc2] mt-1 leading-relaxed">
                      پرواز بر فراز منطقه، مشاهده ساختارهای وسیع و اسکن ژئوفیزیک هوایی
                    </p>
                    <div className="text-[11px] mt-2 font-semibold text-[#4ea8bf]">راه‌اندازی پرواز پهپاد</div>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
