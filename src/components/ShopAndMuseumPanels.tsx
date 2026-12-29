import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Gem,
  Hammer,
  Package,
  Radio,
  Shield,
  Sparkles,
  Store,
  X,
  Zap,
} from 'lucide-react';
import {
  ARMOR_TIERS,
  HAMMER_TIERS,
  PULSE_BLASTER_TIERS,
  SCANNER_TIERS,
  type UpgradeTierMeta,
  WEAPON_CATALOG,
  WEAPON_SKIN_CATALOG,
} from '../data/equipment';
import { MINERALS, RARITY_COLORS, RESOURCE_LABELS } from '../data/minerals';
import type {
  CollectedSample,
  EquipmentLoadout,
  MineralRarity,
  MineralResources,
  PlayerProgression,
  RewardEvent,
  SupplyItem,
  WeaponId,
  WeaponInventoryItem,
  WeaponSkinId,
} from '../types/game';

/* ======================== فروشگاه تجهیزات و ارتقاء ======================== */
interface ShopPanelProps {
  credits: number;
  rareGems: number;
  resources: MineralResources;
  loadout: EquipmentLoadout;
  weapons: Record<WeaponId, WeaponInventoryItem>;
  supplies: SupplyItem[];
  onUpgradeEquipment: (
    slot: 'hammerTier' | 'scannerTier' | 'armorTier' | 'pulseBlasterTier',
    meta: UpgradeTierMeta
  ) => void;
  onSelectWeaponSkin: (skin: WeaponSkinId) => void;
  onBuyWeapon: (weaponId: WeaponId) => void;
  onBuyAmmo: (weaponId: WeaponId) => void;
  onBuySupply: (supplyId: string, priceCredits: number) => void;
}

export function ShopPanel({
  credits,
  rareGems,
  resources,
  loadout,
  weapons,
  supplies,
  onUpgradeEquipment,
  onSelectWeaponSkin,
  onBuyWeapon,
  onBuyAmmo,
  onBuySupply,
}: ShopPanelProps) {
  const [tab, setTab] = useState<'gear' | 'defense' | 'supplies'>('gear');

  const canAfford = (m: UpgradeTierMeta) => {
    if (credits < m.costCredits || rareGems < m.costGems) return false;
    for (const [k, v] of Object.entries(m.costResources)) {
      if ((resources[k as keyof MineralResources] ?? 0) < (v ?? 0)) return false;
    }
    return true;
  };

  const renderTierCard = (
    title: string,
    icon: React.ReactNode,
    slot: 'hammerTier' | 'scannerTier' | 'armorTier' | 'pulseBlasterTier',
    currentTier: number,
    tiers: UpgradeTierMeta[]
  ) => {
    const current = tiers.find((t) => t.tier === currentTier) ?? tiers[0];
    const next = tiers.find((t) => t.tier === currentTier + 1);
    const affordable = next ? canAfford(next) : false;

    return (
      <div className="rounded-md border border-white/12 bg-[#182026] p-3.5 space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-[#c89143]/15 text-[#e0a854] flex items-center justify-center shrink-0">
              {icon}
            </div>
            <div>
              <div className="font-bold text-[#f5f2eb]">{title}</div>
              <div className="text-[11px] text-[#6bd0b0]">{current.name}</div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-white/8 text-[10px] font-mono-tech text-[#e0a854]">
            سطح {currentTier}
          </span>
        </div>

        <p className="text-[11px] text-[#aeb7bf]">{current.effectText}</p>

        {next ? (
          <div className="rounded border border-white/10 bg-[#12181d] p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#e0a854]">ارتقاء به: {next.name}</span>
            </div>
            <p className="text-[10px] text-[#cfd5da]">{next.effectText}</p>
            <div className="flex flex-wrap gap-2 text-[10px] text-[#98a2aa]">
              <span className="font-mono-tech text-[#6bd0b0]">{next.costCredits.toLocaleString()} اعتبار</span>
              {next.costGems > 0 && (
                <span className="font-mono-tech text-[#c58af9]">{next.costGems} گوهر نادر</span>
              )}
              {Object.entries(next.costResources).map(([rk, rv]) => (
                <span key={rk} className="text-[#e6c58a]">
                  {rv} {RESOURCE_LABELS[rk as keyof MineralResources]}
                </span>
              ))}
            </div>
            <button
              disabled={!affordable}
              onClick={() => onUpgradeEquipment(slot, next)}
              className={`w-full py-2 rounded font-bold text-[11px] cursor-pointer ${
                affordable
                  ? 'bg-[#c89143] hover:bg-[#e0a854] text-[#11161a]'
                  : 'bg-white/8 text-white/35 cursor-not-allowed'
              }`}
            >
              {affordable ? 'خرید و ارتقاء تجهیز' : 'اعتبار یا منابع معدنی ناکافی است'}
            </button>
          </div>
        ) : (
          <div className="text-[11px] text-[#6bd0b0] font-semibold flex items-center gap-1.5 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            حداکثر سطح ارتقاء فعال است
          </div>
        )}
      </div>
    );
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* Currency & Resource Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px] bg-[#10161b] border border-white/10 rounded-md p-2.5">
        <div className="flex items-center gap-1.5 text-[#6bd0b0] font-bold">
          <Coins className="w-3.5 h-3.5" />
          <span className="font-mono-tech">{credits.toLocaleString()}</span> اعتبار
        </div>
        <div className="flex items-center gap-1.5 text-[#c58af9] font-bold">
          <Gem className="w-3.5 h-3.5" />
          <span className="font-mono-tech">{rareGems}</span> گوهر نادر
        </div>
        {(Object.keys(RESOURCE_LABELS) as Array<keyof MineralResources>).slice(0, 4).map((rk) => (
          <div key={rk} className="text-[#d4dce2] truncate">
            {RESOURCE_LABELS[rk]}: <span className="font-mono-tech text-[#e0a854]">{resources[rk]}</span>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab('gear')}
          className={`px-3.5 py-2 rounded text-xs font-semibold cursor-pointer ${
            tab === 'gear' ? 'bg-[#c89143] text-[#11161a]' : 'bg-[#182026] text-[#d6dce0]'
          }`}
        >
          تجهیزات اکتشاف و زره
        </button>
        <button
          onClick={() => setTab('defense')}
          className={`px-3.5 py-2 rounded text-xs font-semibold cursor-pointer ${
            tab === 'defense' ? 'bg-[#c89143] text-[#11161a]' : 'bg-[#182026] text-[#d6dce0]'
          }`}
        >
          سلاح پالس دفاعی و ظاهر
        </button>
        <button
          onClick={() => setTab('supplies')}
          className={`px-3.5 py-2 rounded text-xs font-semibold cursor-pointer ${
            tab === 'supplies' ? 'bg-[#c89143] text-[#11161a]' : 'bg-[#182026] text-[#d6dce0]'
          }`}
        >
          تدارکات و بقای صحرایی
        </button>
      </div>

      {tab === 'gear' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {renderTierCard(
            'چکش زمین‌شناسی',
            <Hammer className="w-4 h-4" />,
            'hammerTier',
            loadout.hammerTier,
            HAMMER_TIERS
          )}
          {renderTierCard(
            'طیف‌سنج XRF',
            <Radio className="w-4 h-4" />,
            'scannerTier',
            loadout.scannerTier,
            SCANNER_TIERS
          )}
          {renderTierCard(
            'زره و لباس محافظ',
            <Shield className="w-4 h-4" />,
            'armorTier',
            loadout.armorTier,
            ARMOR_TIERS
          )}
        </div>
      )}

      {tab === 'defense' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {WEAPON_CATALOG.map((w) => {
              const inv = weapons[w.id];
              const canBuyGun = credits >= w.unlockCostCredits;
              const canBuyAmmo = credits >= w.ammoPackPrice;
              return (
                <div key={w.id} className="rounded-md border border-white/12 bg-[#182026] p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[#f5f2eb]">{w.name}</span>
                      <span className="font-mono-tech text-[10px] text-[#e0a854]">
                        {inv?.unlocked ? `${inv.magAmmo}/${inv.reserveAmmo}` : `$${w.unlockCostCredits}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#aeb7bf] mt-1 leading-relaxed">{w.description}</p>
                    <div className="text-[10px] text-[#6bd0b0] mt-1.5 font-mono-tech">
                      آسیب {w.damage * w.pellets} · برد {w.rangeM}m
                    </div>
                  </div>
                  {inv?.unlocked ? (
                    <button
                      disabled={!canBuyAmmo}
                      onClick={() => onBuyAmmo(w.id)}
                      className={`w-full py-2 rounded font-bold text-[11px] cursor-pointer ${
                        canBuyAmmo
                          ? 'bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613]'
                          : 'bg-white/8 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      خرید مهمات +{w.ammoPackCount} (${w.ammoPackPrice})
                    </button>
                  ) : (
                    <button
                      disabled={!canBuyGun}
                      onClick={() => onBuyWeapon(w.id)}
                      className={`w-full py-2 rounded font-bold text-[11px] cursor-pointer ${
                        canBuyGun
                          ? 'bg-[#c89143] hover:bg-[#e0a854] text-[#11161a]'
                          : 'bg-white/8 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      خرید سلاح (${w.unlockCostCredits.toLocaleString()})
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {renderTierCard(
              'ابزار پالس دفاعی عملیات',
              <Zap className="w-4 h-4" />,
              'pulseBlasterTier',
              loadout.pulseBlasterTier,
              PULSE_BLASTER_TIERS
            )}
            <div className="rounded-md border border-white/12 bg-[#182026] p-3.5 space-y-3 text-xs">
              <div className="font-bold text-[#e0a854] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                شخصی‌سازی رنگ و پوشش تجهیزات
              </div>
              <p className="text-[11px] text-[#aeb7bf]">
                پوسته ظاهری تجهیزات صحرایی خود را انتخاب کنید. کلید{' '}
                <span className="font-mono-tech text-[#e0a854]">X</span> سلاح گرم را آماده می‌کند و کلید{' '}
                <span className="font-mono-tech text-[#e0a854]">Q</span> پالس دفاعی را فعال می‌سازد.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {WEAPON_SKIN_CATALOG.map((sk) => (
                  <button
                    key={sk.id}
                    onClick={() => onSelectWeaponSkin(sk.id)}
                    className={`px-3 py-2 rounded border text-right flex items-center gap-2 cursor-pointer ${
                      loadout.activeWeaponSkin === sk.id
                        ? 'bg-[#222e38] border-[#c89143] font-bold text-[#f5f2eb]'
                        : 'bg-[#12181d] border-white/10 text-[#cfd5da]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: sk.hex }} />
                    <span>{sk.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'supplies' && (
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          {[
            { id: 'water_bottle', name: 'قمقمه آب تصفیه‌شده', price: 140, desc: '+۱ واحد آب آشامیدنی' },
            { id: 'ration_pack', name: 'جیره پرکالری کوهستان', price: 180, desc: '+۱ بسته جیره غذایی' },
            { id: 'first_aid', name: 'کیف کمک‌های اولیه', price: 320, desc: '+۱ کیف احیا و پانسمان' },
          ].map((item) => {
            const curQty = supplies.find((s) => s.id === item.id)?.quantity ?? 0;
            return (
              <div key={item.id} className="rounded-md border border-white/12 bg-[#182026] p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#f2efe8]">{item.name}</span>
                    <span className="text-[10px] font-mono-tech text-[#e0a854]">موجودی: {curQty}</span>
                  </div>
                  <p className="text-[11px] text-[#9aa5ae] mt-1">{item.desc}</p>
                </div>
                <button
                  disabled={credits < item.price}
                  onClick={() => onBuySupply(item.id, item.price)}
                  className={`w-full py-2 rounded font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer ${
                    credits >= item.price
                      ? 'bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613]'
                      : 'bg-white/8 text-white/35 cursor-not-allowed'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  خرید ({item.price} اعتبار)
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ======================== موزه شخصی و کلکسیون کانی‌ها ======================== */
interface MineralMuseumProps {
  discoveredMineralIds: string[];
  samples: CollectedSample[];
  progression: PlayerProgression;
  credits: number;
  rareGems: number;
  resources: MineralResources;
  onToggleShowcase: (mineralId: string) => void;
  onExtractResources: (mineralId: string) => void;
  onSellMineralBonus: (mineralId: string) => void;
}

export function MineralMuseumPanel({
  discoveredMineralIds,
  samples,
  progression,
  credits,
  rareGems,
  resources,
  onToggleShowcase,
  onExtractResources,
  onSellMineralBonus,
}: MineralMuseumProps) {
  const [rarityFilter, setRarityFilter] = useState<'همه' | MineralRarity>('همه');
  const foundSet = new Set(discoveredMineralIds);
  const showcaseSet = new Set(progression.museumShowcaseIds);
  const refinedSet = new Set(progression.refinedMineralIds);

  const rarities: Array<'همه' | MineralRarity> = [
    'همه',
    'معمولی',
    'نامعمول',
    'نادر',
    'حماسی',
    'افسانه‌ای',
  ];

  const list = MINERALS.filter((m) => rarityFilter === 'همه' || m.rarity === rarityFilter);

  return (
    <div dir="rtl" className="space-y-4">
      {/* Museum Summary Header */}
      <div className="grid sm:grid-cols-4 gap-2.5 bg-[#10161b] border border-white/10 rounded-md p-3 text-xs">
        <div>
          <div className="text-[10px] text-[#9aa5ae]">کلکسیون کشف‌شده</div>
          <div className="text-base font-bold font-mono-tech text-[#e0a854]">
            {foundSet.size} / {MINERALS.length}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#9aa5ae]">نمونه‌های در ویترین موزه</div>
          <div className="text-base font-bold font-mono-tech text-[#6bd0b0]">
            {showcaseSet.size}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#9aa5ae]">گوهرهای نادر کلکسیون</div>
          <div className="text-base font-bold font-mono-tech text-[#c58af9]">
            {rareGems}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#9aa5ae]">اعتبار کل · طلای تصفیه‌شده</div>
          <div className="text-sm font-bold font-mono-tech text-[#f2efe8]">
            {credits.toLocaleString()} · <span className="text-[#e0a854]">{resources.gold} Au</span>
          </div>
        </div>
      </div>

      {/* Showcase Strip */}
      {showcaseSet.size > 0 && (
        <div className="rounded-md border border-[#c89143]/50 bg-[#171f26] p-3 space-y-2">
          <div className="text-xs font-bold text-[#e0a854] flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            ویترین افتخارات موزه شخصی شما
          </div>
          <div className="flex flex-wrap gap-2">
            {MINERALS.filter((m) => showcaseSet.has(m.id)).map((m) => (
              <div
                key={m.id}
                className={`px-3 py-1.5 rounded border text-xs flex items-center gap-2 ${RARITY_COLORS[m.rarity].bg} ${RARITY_COLORS[m.rarity].border}`}
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/40"
                  style={{ backgroundColor: `#${m.colorHex.toString(16).padStart(6, '0')}` }}
                />
                <span className="font-bold text-[#f5f2eb]">{m.name}</span>
                <span className={`text-[10px] ${RARITY_COLORS[m.rarity].text}`}>({m.rarity})</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rarity Filters */}
      <div className="flex flex-wrap gap-1.5">
        {rarities.map((r) => (
          <button
            key={r}
            onClick={() => setRarityFilter(r)}
            className={`px-3 py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
              rarityFilter === r ? 'bg-[#c89143] text-[#11161a]' : 'bg-[#182026] text-[#d6dce0]'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Grid of 28 Minerals */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {list.map((m) => {
          const found = foundSet.has(m.id);
          const displayed = showcaseSet.has(m.id);
          const extracted = refinedSet.has(m.id);
          const style = RARITY_COLORS[m.rarity];
          const sampleEntry = samples.find((s) => s.mineralId === m.id);

          return (
            <div
              key={m.id}
              className={`rounded-md border p-3 text-xs flex flex-col justify-between gap-2 ${
                found ? `${style.bg} ${style.border}` : 'bg-[#13181d] border-white/8 opacity-72'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#f5f2eb] flex items-center gap-1.5 truncate">
                    <Gem
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: `#${m.colorHex.toString(16).padStart(6, '0')}` }}
                    />
                    {m.name}
                  </span>
                  <span className={`text-[10px] font-bold shrink-0 ${style.text}`}>{m.rarity}</span>
                </div>
                <div className="text-[10px] text-[#9aa5ae] flex items-center justify-between">
                  <span className="font-mono-tech" dir="ltr">{m.formula}</span>
                  <span>{m.group} · سختی {m.hardnessMohs}</span>
                </div>
                <p className="text-[11px] text-[#cfd5da] leading-relaxed">
                  {found ? m.diagnosticNote : `محل احتمالی: ${m.habitatHint}`}
                </p>
              </div>

              {found ? (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#6bd0b0] font-mono-tech">
                      ارزش: {m.marketValueUsd} اعتبار
                    </span>
                    <span className="text-[#e6c58a]">
                      منبع: +{m.resourceAmount} {RESOURCE_LABELS[m.resourceKey]}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => onToggleShowcase(m.id)}
                      className={`flex-1 py-1.5 px-2 rounded text-[10px] font-bold cursor-pointer ${
                        displayed
                          ? 'bg-[#c89143] text-[#11161a]'
                          : 'bg-white/10 hover:bg-white/18 text-[#f2efe8]'
                      }`}
                    >
                      {displayed ? 'در ویترین موزه' : 'نمایش در موزه'}
                    </button>
                    <button
                      disabled={extracted}
                      onClick={() => onExtractResources(m.id)}
                      className={`flex-1 py-1.5 px-2 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        extracted
                          ? 'bg-white/5 text-white/35 cursor-not-allowed'
                          : 'bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613]'
                      }`}
                    >
                      <Package className="w-3 h-3" />
                      {extracted ? 'تصفیه‌شده' : 'استخراج منبع'}
                    </button>
                    {sampleEntry && !sampleEntry.sold && (
                      <button
                        onClick={() => onSellMineralBonus(m.id)}
                        className="w-full py-1 px-2 rounded bg-[#1d2d27] hover:bg-[#273d35] text-[#6bd0b0] text-[10px] font-semibold cursor-pointer"
                      >
                        فروش نمونه در بازار ({sampleEntry.estimatedValueUsd ?? m.marketValueUsd} اعتبار)
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-[#7c8790] pt-1 border-t border-white/8">
                  برای ثبت در موزه این کانی را در جهان پیدا و برداشت کنید.
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ======================== صفحه نمایش پاداش و ارتقاء ======================== */
export function RewardModal({
  reward,
  level,
  onClose,
}: {
  reward: RewardEvent | null;
  level: number;
  onClose: () => void;
}) {
  if (!reward) return null;
  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070a0d]/82">
      <div className="w-full max-w-md rounded-lg border border-[#c89143] bg-[#141a1f] p-5 text-[#f2efe8] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-md bg-[#c89143]/20 text-[#e0a854] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#ffd07a]">{reward.title}</h3>
              <p className="text-xs text-[#cfd5da] mt-0.5">{reward.subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-white/8 hover:bg-white/16 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded border border-white/10 bg-[#182026] p-2.5">
            <div className="text-[10px] text-[#9aa5ae]">اعتبار</div>
            <div className="text-sm font-bold font-mono-tech text-[#6bd0b0] mt-0.5">
              +{(reward.credits ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded border border-white/10 bg-[#182026] p-2.5">
            <div className="text-[10px] text-[#9aa5ae]">گوهر نادر</div>
            <div className="text-sm font-bold font-mono-tech text-[#c58af9] mt-0.5">
              +{reward.rareGems ?? 0}
            </div>
          </div>
          <div className="rounded border border-white/10 bg-[#182026] p-2.5">
            <div className="text-[10px] text-[#9aa5ae]">تجربه (سطح {level})</div>
            <div className="text-sm font-bold font-mono-tech text-[#e0a854] mt-0.5">
              +{reward.xp ?? 0} XP
            </div>
          </div>
        </div>

        {reward.resources && Object.keys(reward.resources).length > 0 && (
          <div className="rounded border border-white/10 bg-[#11171c] p-2.5 text-xs space-y-1">
            <div className="text-[11px] font-semibold text-[#e0a854]">منابع معدنی به‌دست‌آمده:</div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(reward.resources).map(([rk, val]) => (
                <span key={rk} className="px-2 py-0.5 rounded bg-white/8 text-[11px]">
                  +{val} {RESOURCE_LABELS[rk as keyof MineralResources]}
                </span>
              ))}
            </div>
          </div>
        )}

        {reward.unlockedItemLabel && (
          <div className="rounded border border-[#4fa287]/60 bg-[#162822] p-2.5 text-xs text-[#6bd0b0] font-semibold">
            آیتم جدید بازگشایی شد: {reward.unlockedItemLabel}
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold text-xs cursor-pointer"
        >
          دریافت و ادامه اکتشاف
        </button>
      </div>
    </div>
  );
}
