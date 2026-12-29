import { useState } from 'react';
import {
  Activity,
  Camera,
  Coins,
  FileText,
  Fuel,
  Gem,
  Pickaxe,
  Plane,
  Ship,
  Truck,
  Wrench,
} from 'lucide-react';
import { BRANDING } from '../config/branding';
import { MINERALS } from '../data/minerals';
import type {
  CollectedSample,
  DrillHole,
  FieldPhoto,
  FleetVehicleState,
  GeophysicalReading,
  MineEquipmentState,
  MineProject,
  PlayerSnapshot,
  StructuralMeasurement,
  VehicleKind,
} from '../types/game';

/* ======================== ۱. کاتالوگ کانی‌های طبیعی ======================== */
export function MineralCatalogView({ discoveredIds }: { discoveredIds: string[] }) {
  const foundSet = new Set(discoveredIds);
  return (
    <div dir="rtl" className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#aeb7bf]">
        <span>کانی‌های کشف‌شده در صحرا</span>
        <span className="font-mono-tech text-[#e0a854] font-bold">
          {foundSet.size} / {MINERALS.length}
        </span>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {MINERALS.map((m) => {
          const found = foundSet.has(m.id);
          return (
            <div
              key={m.id}
              className={`rounded-md border p-3 text-xs space-y-1 ${
                found
                  ? 'bg-[#192329] border-[#4fa287]/55'
                  : 'bg-[#141a1f] border-white/10 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#f2efe8] flex items-center gap-1.5">
                  <Gem className="w-3.5 h-3.5" style={{ color: `#${m.colorHex.toString(16).padStart(6, '0')}` }} />
                  {m.name}
                </span>
                <span className={`text-[10px] ${found ? 'text-[#6bd0b0]' : 'text-[#98a2aa]'}`}>
                  {found ? 'کشف شد' : 'کشف‌نشده'}
                </span>
              </div>
              <div className="text-[11px] text-[#98a2aa] font-mono-tech text-right">
                {m.formula} · Mohs {m.hardnessMohs}
              </div>
              <div className="text-[11px] text-[#b9c3cb] leading-relaxed">
                {found ? m.diagnosticNote : `زیستگاه محتمل: ${m.group} (${m.crystalHabit})`}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ======================== 2. ناوگان خودرو، قایق و پهپاد ======================== */
export function VehiclesPanel({
  fleet,
  fundsUsd,
  onEnter,
  onUnlock,
  onService,
  onRecallTruck,
}: {
  fleet: Record<VehicleKind, FleetVehicleState>;
  fundsUsd: number;
  onEnter: (kind: VehicleKind) => void;
  onUnlock: (kind: VehicleKind) => void;
  onService: (kind: VehicleKind) => void;
  onRecallTruck: () => void;
}) {
  const icons: Record<VehicleKind, typeof Truck> = {
    truck: Truck,
    boat: Ship,
    drone: Plane,
    airplane: Plane,
    helicopter: Plane,
  };
  const descriptions: Record<VehicleKind, string> = {
    truck: 'عبور سریع از مسیرهای خاکی و کوهستانی، دارای تعلیق، چراغ جلو، پرچم رسمی IKIU و محفظه حمل نمونه.',
    boat: 'پیمایش در طول رودخانه و دریاچه برای بررسی دیواره آبرفتی و برداشت نمونه رسوب بستر.',
    drone: 'پایش هوایی منطقه، تصویربرداری از ساختارها و اسکن ژئوفیزیکی از ارتفاع ایمن.',
    airplane: 'هواپیمای اکتشافی IKIU-Sky مستقر در فرودگاه قزوین برای پروازهای سریع قاره‌ای و باند خاکی.',
    helicopter: 'بالگرد تاکتیکی قزوین H-2 روی سکوی پایگاه اصلی با قابلیت نشست‌وبرخاست عمودی در کوهستان.',
  };

  return (
    <div dir="rtl" className="space-y-4">
      <div className="text-xs text-[#b4bdc4] leading-relaxed">
        موجودی فعلی عملیات: <span className="font-mono-tech text-[#6bd0b0] font-bold">${fundsUsd.toLocaleString()}</span>. هر وسیله و هواگرد را می‌توانید هدایت کنید، سوخت بزنید و تعمیر نمایید.
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        {(['truck', 'boat', 'helicopter', 'airplane', 'drone'] as VehicleKind[]).map((k) => {
          const v = fleet[k];
          if (!v) return null;
          const Icon = icons[k];
          return (
            <div key={k} className="bg-[#182026] border border-white/12 rounded-md p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[#e0a854] font-bold text-sm">
                  <Icon className="w-4 h-4" />
                  <span>{v.name}</span>
                </div>
                <p className="text-xs text-[#b0b9c1] leading-relaxed">{descriptions[k]}</p>
                <div className="space-y-1 text-[11px] pt-1">
                  <div className="flex justify-between">
                    <span className="text-[#98a2aa]">{k === 'drone' ? 'شارژ باتری' : 'سوخت'}</span>
                    <span className="font-mono-tech text-[#f2efe8]">{Math.round(v.fuelPct)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#98a2aa]">سلامت فنی</span>
                    <span className="font-mono-tech text-[#6bd0b0]">{Math.round(v.healthPct)}%</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {v.unlocked ? (
                  <>
                    <button
                      onClick={() => onEnter(k)}
                      className="w-full py-2 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-xs font-bold rounded cursor-pointer"
                    >
                      {k === 'drone'
                        ? 'پرواز با پهپاد'
                        : k === 'boat'
                          ? 'سوار شدن به قایق'
                          : k === 'airplane' || k === 'helicopter'
                            ? 'ورود به کابین و پرواز'
                            : 'رانندگی با خودرو'}
                    </button>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => onService(k)}
                        className="flex-1 py-1.5 bg-[#222d36] hover:bg-[#2d3b46] text-[#e6e2da] text-[11px] rounded flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Fuel className="w-3 h-3 text-[#e0a854]" />
                        {k === 'drone' ? 'شارژ ($40)' : 'سوخت/تعمیر ($80)'}
                      </button>
                      {k === 'truck' && (
                        <button
                          onClick={onRecallTruck}
                          className="py-1.5 px-2.5 bg-[#1b2926] hover:bg-[#243833] text-[#6bd0b0] text-[11px] rounded cursor-pointer"
                        >
                          فراخوانی
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <button
                    onClick={() => onUnlock(k)}
                    className="w-full py-2 bg-[#4fa287] hover:bg-[#5eb89b] text-[#0e1714] text-xs font-bold rounded cursor-pointer"
                  >
                    خرید و فعال‌سازی (<span className="font-mono-tech">${v.unlockCostUsd.toLocaleString()}</span>)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ======================== 3. اکتشاف ژئوفیزیک ======================== */
export function GeophysicsPanel({
  readings,
  player,
  onRunSurvey,
}: {
  readings: GeophysicalReading[];
  player: PlayerSnapshot;
  onRunSurvey: (method: GeophysicalReading['surveyMethod']) => void;
}) {
  return (
    <div dir="rtl" className="space-y-4">
      <div className="bg-[#182026] border border-white/10 rounded-md p-3.5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-[#e0a854] flex items-center gap-1.5">
            <Activity className="w-4 h-4" /> ایستگاه برداشت فعلی: <span className="font-mono-tech text-[#f2efe8]">{player.gps.lat} {player.gps.lon}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onRunSurvey('مغناطیس‌سنجی')}
              className="px-3 py-1.5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold rounded cursor-pointer"
            >
              برداشت مغناطیس‌سنجی
            </button>
            <button
              onClick={() => onRunSurvey('مقاومت الکتریکی و IP')}
              className="px-3 py-1.5 bg-[#4ea8bf] hover:bg-[#62bad0] text-[#0e1619] font-bold rounded cursor-pointer"
            >
              برداشت مقاومت / IP
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#a9b2ba] leading-relaxed">
          توجه علمی: تمام آنومالی‌های ژئوفیزیک به کانسار اقتصادی منجر نمی‌شوند (مثلاً جریان بازالتی جنوب آنومالی مغناطیسی قوی بدون <span className="ltr-tech">IP</span> دارد و پهنه پیریتی شمال آنومالی <span className="ltr-tech">IP</span> بدون مس دارد). نتایج را با ژئوشیمی و زمین‌شناسی تلفیق کنید.
        </p>
      </div>

      {readings.length === 0 ? (
        <div className="text-xs text-[#98a2aa] p-4 bg-[#192128] rounded border border-white/10">
          هنوز ایستگاه ژئوفیزیکی ثبت نشده است. با دکمه‌های بالا یا کلید ۷ (مغناطیس‌سنج) در نقاط مختلف پیمایش کنید.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-right text-[#98a2aa] border-b border-white/10">
                <th className="py-2 pl-3">روش</th>
                <th className="py-2 pl-3">مغناطیس (nT)</th>
                <th className="py-2 pl-3">مقاومت (Ω·m)</th>
                <th className="py-2 pl-3">IP (mV/V)</th>
                <th className="py-2">تفسیر مقدماتی</th>
              </tr>
            </thead>
            <tbody>
              {readings.map((r) => (
                <tr key={r.id} className="border-b border-white/5">
                  <td className="py-2 pl-3 text-[#f2efe8] whitespace-nowrap">{r.surveyMethod}</td>
                  <td className="py-2 pl-3 font-mono-tech text-[#e0a854]">{r.magNt}</td>
                  <td className="py-2 pl-3 font-mono-tech text-[#5fd0e8]">{r.resistivityOhmM}</td>
                  <td className="py-2 pl-3 font-mono-tech text-[#6bd0b0]">{r.ipChargeabilityMs}</td>
                  <td className="py-2 text-[#cfd5da]">{r.interpretation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ======================== 4. حفاری، لاگ مغزه و توسعه معدن ======================== */
export function DrillingAndMiningPanel({
  initialTab = 'drilling',
  player,
  fundsUsd,
  drillHoles,
  mine,
  onDrillBorehole,
  onActivateMine,
  onBuyMineEquip,
  onMineAction,
}: {
  initialTab?: 'drilling' | 'mining';
  player: PlayerSnapshot;
  fundsUsd: number;
  drillHoles: DrillHole[];
  mine: MineProject;
  onDrillBorehole: (depthM: number, azimuthDeg: number, dipDeg: number) => void;
  onActivateMine: (holeId: string) => void;
  onBuyMineEquip: (key: keyof MineEquipmentState, cost: number, label: string) => void;
  onMineAction: (action: 'excavate' | 'process' | 'sell') => void;
}) {
  const [tab, setTab] = useState<'drilling' | 'mining'>(initialTab);
  const [depthM, setDepthM] = useState(140);
  const [azimuthDeg, setAzimuthDeg] = useState(120);
  const [dipDeg, setDipDeg] = useState(65);
  const [selectedHoleId, setSelectedHoleId] = useState<string | null>(drillHoles[0]?.id ?? null);

  const drillCost = Math.round(600 + depthM * 8);
  const activeHole = drillHoles.find((h) => h.id === selectedHoleId) ?? drillHoles[0] ?? null;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex gap-1.5 bg-[#101519] p-1 rounded border border-white/10 w-fit">
        <button
          onClick={() => setTab('drilling')}
          className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
            tab === 'drilling' ? 'bg-[#c89143] text-[#11161a] font-bold' : 'text-[#b9c3cb]'
          }`}
        >
          حفاری و لاگ مغزه ({drillHoles.length})
        </button>
        <button
          onClick={() => setTab('mining')}
          className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
            tab === 'mining' ? 'bg-[#c89143] text-[#11161a] font-bold' : 'text-[#b9c3cb]'
          }`}
        >
          توسعه معدن و اقتصاد
        </button>
      </div>

      {tab === 'drilling' ? (
        <div className="space-y-4">
          <div className="bg-[#182026] border border-white/12 rounded-md p-4 space-y-3 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-bold text-[#e0a854]">
                طراحی گمانه اکتشافی در موقعیت فعلی (<span className="font-mono-tech text-[#f2efe8]">{player.gps.lat}</span>)
              </span>
              <span className="text-[#6bd0b0] font-mono-tech">موجودی: ${fundsUsd.toLocaleString()}</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[#b4bdc4] block">عمق هدف: <span className="font-mono-tech text-[#f2efe8]">{depthM}m</span></span>
                <input type="range" min={60} max={260} step={20} value={depthM} onChange={(e) => setDepthM(Number(e.target.value))} className="w-full accent-[#c89143]" />
              </label>
              <label className="space-y-1">
                <span className="text-[#b4bdc4] block">آزیموت: <span className="font-mono-tech text-[#f2efe8]">{azimuthDeg}°</span></span>
                <input type="range" min={0} max={355} step={5} value={azimuthDeg} onChange={(e) => setAzimuthDeg(Number(e.target.value))} className="w-full accent-[#c89143]" />
              </label>
              <label className="space-y-1">
                <span className="text-[#b4bdc4] block">شیب حفاری: <span className="font-mono-tech text-[#f2efe8]">{dipDeg}°</span></span>
                <input type="range" min={45} max={90} step={5} value={dipDeg} onChange={(e) => setDipDeg(Number(e.target.value))} className="w-full accent-[#c89143]" />
              </label>
            </div>
            <button
              onClick={() => onDrillBorehole(depthM, azimuthDeg, dipDeg)}
              className="px-4 py-2 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold rounded flex items-center gap-2 cursor-pointer"
            >
              <Pickaxe className="w-4 h-4" />
              اجرای حفاری و نصب دکل سه‌بعدی (<span className="font-mono-tech">${drillCost.toLocaleString()}</span>)
            </button>
          </div>

          {drillHoles.length > 0 && (
            <div className="grid md:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                {drillHoles.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => setSelectedHoleId(h.id)}
                    className={`w-full text-right p-2.5 rounded border text-xs cursor-pointer ${
                      activeHole?.id === h.id ? 'bg-[#222e38] border-[#c89143]' : 'bg-[#192128] border-white/10'
                    }`}
                  >
                    <div className="flex justify-between">
                      <span className="font-mono-tech font-bold text-[#e0a854]">{h.code}</span>
                      <span className={h.economicStatus === 'ذخیره قابل استخراج' ? 'text-[#6bd0b0]' : 'text-[#98a2aa]'}>
                        {h.economicStatus}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#cfd5da] mt-0.5">
                      عمق <span className="font-mono-tech">{h.depthM}m</span> · Cu <span className="font-mono-tech">{h.avgCuPct}%</span> · Au <span className="font-mono-tech">{h.avgAuPpm} g/t</span>
                    </div>
                  </button>
                ))}
              </div>
              {activeHole && (
                <div className="md:col-span-2 bg-[#182026] border border-white/10 rounded p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#f5f2eb]">لاگ مغزه چاه {activeHole.code}</div>
                      <div className="text-[11px] text-[#98a2aa]">
                        ذخیره تخمینی: <span className="font-mono-tech text-[#e0a854]">{activeHole.estimatedTons.toLocaleString()}</span> تن
                      </div>
                    </div>
                    {activeHole.economicStatus === 'ذخیره قابل استخراج' && !mine.active && (
                      <button
                        onClick={() => onActivateMine(activeHole.id)}
                        className="px-3 py-1.5 bg-[#4fa287] hover:bg-[#5eb89b] text-[#0e1613] font-bold rounded cursor-pointer"
                      >
                        تأسیس معدن روی این ذخیره
                      </button>
                    )}
                  </div>
                  {/* ستون چاه‌نگاری مغزه */}
                  <div className="space-y-1">
                    {activeHole.intervals.map((iv, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-[#12181d] rounded p-1.5">
                        <span className="w-16 font-mono-tech text-[10px] text-[#98a2aa] shrink-0">
                          {iv.fromM}–{iv.toM}m
                        </span>
                        <span className="w-3 h-5 rounded-sm shrink-0" style={{ backgroundColor: iv.colorHex }} />
                        <span className="flex-1 text-[#f0ede6] truncate">{iv.lithology}</span>
                        <span className={`font-mono-tech text-[10px] shrink-0 ${iv.mineralized ? 'text-[#6bd0b0] font-bold' : 'text-[#98a2aa]'}`}>
                          Cu {iv.cuPct}% · Au {iv.auPpm}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          {!mine.active ? (
            <div className="bg-[#192128] border border-white/10 rounded p-4 text-[#b4bdc4] leading-relaxed">
              هنوز هیچ ذخیره قابل استخراجی فعال نشده است. در تب «حفاری و لاگ مغزه» یک گمانه روی آنومالی اقتصادی (مثل تونل شرق، گوسان شمال یا رگه کوارتز غرب) حفر کنید و پس از تأیید ذخیره، معدن را راه‌اندازی نمایید.
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-4 gap-2.5">
                <StatCard label="دپوی کانسنگ خام" value={`${mine.oreStockpileTons} تن`} />
                <StatCard label="کنسانتره فرآوری‌شده" value={`${mine.concentrateTons} تن`} />
                <StatCard label="درآمد کل فروش" value={`$${mine.totalSoldUsd.toLocaleString()}`} color="text-[#6bd0b0]" />
                <StatCard label="سود خالص معدن" value={`$${(mine.totalSoldUsd - mine.totalExpensesUsd).toLocaleString()}`} color="text-[#e0a854]" />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onMineAction('excavate')}
                  className="px-4 py-2 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold rounded cursor-pointer"
                >
                  استخراج و بارگیری کانسنگ (هزینه $320)
                </button>
                <button
                  disabled={mine.oreStockpileTons < 10}
                  onClick={() => onMineAction('process')}
                  className="px-4 py-2 bg-[#4ea8bf] hover:bg-[#61bad0] disabled:opacity-40 text-[#0e1619] font-bold rounded cursor-pointer"
                >
                  خردایش و فرآوری کانسنگ (هزینه $180)
                </button>
                <button
                  disabled={mine.concentrateTons < 1}
                  onClick={() => onMineAction('sell')}
                  className="px-4 py-2 bg-[#4fa287] hover:bg-[#5eb89b] disabled:opacity-40 text-[#0e1613] font-bold rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Coins className="w-4 h-4" /> فروش کنسانتره مس-طلا
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {(
                  [
                    ['excavator', 'بیل مکانیکی', 2200],
                    ['bulldozer', 'بولدوزر باطله‌بردار', 1800],
                    ['haulTruck', 'کامیون حمل کانسنگ', 2600],
                    ['processor', 'واحد فرآوری و فلوتاسیون', 3400],
                  ] as const
                ).map(([key, label, cost]) => {
                  const owned = mine.equipment[key];
                  return (
                    <button
                      key={key}
                      disabled={owned}
                      onClick={() => onBuyMineEquip(key, cost, label)}
                      className={`p-3 rounded border text-right cursor-pointer ${
                        owned
                          ? 'bg-[#172620] border-[#4fa287]/60 text-[#6bd0b0]'
                          : 'bg-[#182026] border-white/12 hover:bg-[#222c35] text-[#f2efe8]'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5" /> {label}
                      </div>
                      <div className="text-[11px] mt-1 font-mono-tech">
                        {owned ? 'فعال در معدن' : `خرید: $${cost.toLocaleString()}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ======================== 5. گزارش علمی و گالری عکس صحرایی ======================== */
export function FieldReportPanel({
  samples,
  measurements,
  geophysicsReadings,
  drillHoles,
  discoveredMineralIds,
  photos,
  mine,
}: {
  samples: CollectedSample[];
  measurements: StructuralMeasurement[];
  geophysicsReadings: GeophysicalReading[];
  drillHoles: DrillHole[];
  discoveredMineralIds: string[];
  photos: FieldPhoto[];
  mine: MineProject;
}) {
  return (
    <div dir="rtl" className="space-y-4 text-xs">
      <div className="bg-[#182026] border border-white/12 rounded-md p-4 space-y-2">
        <div className="flex items-center gap-2 text-[#e0a854] font-bold text-sm">
          <FileText className="w-4 h-4" />
          خلاصه گزارش رسمی عملیات اکتشاف — {BRANDING.universityFa}
        </div>
        <div className="grid sm:grid-cols-3 gap-2.5 pt-2">
          <StatCard label="نمونه‌های ثبت‌شده" value={`${samples.length}`} />
          <StatCard label="کانی‌های کشف‌شده" value={`${discoveredMineralIds.length} / ${MINERALS.length}`} />
          <StatCard label="اندازه‌گیری ساختاری" value={`${measurements.length}`} />
          <StatCard label="ایستگاه ژئوفیزیک" value={`${geophysicsReadings.length}`} />
          <StatCard label="چاه‌های حفاری" value={`${drillHoles.length}`} />
          <StatCard label="درآمد معدن" value={`$${mine.totalSoldUsd.toLocaleString()}`} color="text-[#6bd0b0]" />
        </div>
        <p className="text-[#98a2aa] pt-2 leading-relaxed">{BRANDING.exactPersianAttribution}</p>
      </div>

      <div className="space-y-2">
        <div className="font-bold text-[#f2efe8] flex items-center gap-1.5">
          <Camera className="w-4 h-4 text-[#e0a854]" /> آلبوم عکس‌های زمین‌شناسی صحرا ({photos.length})
        </div>
        {photos.length === 0 ? (
          <div className="text-[#98a2aa] bg-[#192128] p-4 rounded border border-white/10">
            هنوز عکسی ثبت نشده است. دوربین زمین‌شناسی (کلید ۸) را انتخاب کنید و از برونزدها یا کانی‌ها عکاسی نمایید.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {photos.map((p) => (
              <div key={p.id} className="bg-[#182026] border border-white/10 rounded overflow-hidden">
                <img src={p.dataUrl} alt={p.title} className="w-full h-32 object-cover" />
                <div className="p-2.5 space-y-0.5">
                  <div className="font-bold text-[#f2efe8]">{p.title}</div>
                  <div className="font-mono-tech text-[10px] text-[#98a2aa]">
                    {p.gps.lat} · روز {p.day} {p.time}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, color = 'text-[#f2efe8]' }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-[#12181d] border border-white/10 rounded p-2.5">
      <div className="text-[10px] text-[#98a2aa]">{label}</div>
      <div className={`font-mono-tech text-sm font-bold mt-0.5 ${color}`}>{value}</div>
    </div>
  );
}
