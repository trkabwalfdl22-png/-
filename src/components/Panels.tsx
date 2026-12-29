import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { BRANDING } from '../config/branding';
import type { UpgradeTierMeta } from '../data/equipment';
import { OUTCROPS } from '../data/geology';
import { MINERALS } from '../data/minerals';
import type {
  CollectedSample,
  DrillHole,
  EquipmentLoadout,
  FieldPhoto,
  FleetVehicleState,
  GameSettings,
  GeophysicalReading,
  LabWorkstationId,
  MapWaypoint,
  MineEquipmentState,
  MineProject,
  MineralResources,
  Mission,
  NotebookEntry,
  OverlayPanel,
  PlayerProgression,
  PlayerSnapshot,
  SamplePrepStage,
  StructuralMeasurement,
  SupplyItem,
  VehicleKind,
  WeaponId,
  WeaponInventoryItem,
  WeaponSkinId,
  XRFReading,
} from '../types/game';
import { GeoMap } from './GeoMap';
import { LabStation } from './LabStation';
import { OfficialLogoPair } from './OfficialLogo';
import {
  DrillingAndMiningPanel,
  FieldReportPanel,
  GeophysicsPanel,
  MineralCatalogView,
  VehiclesPanel,
} from './OperationsPanels';
import { MineralMuseumPanel, ShopPanel } from './ShopAndMuseumPanels';

interface PanelsProps {
  panel: OverlayPanel;
  paused: boolean;
  onClose: () => void;
  onResume: () => void;
  onOpenPanel: (p: OverlayPanel) => void;
  onReturnToMenu: () => void;
  onResetCamera: () => void;
  player: PlayerSnapshot;
  day: number;
  timeHours: number;
  fundsUsd: number;
  supplies: SupplyItem[];
  onUseSupply: (id: string) => void;
  samples: CollectedSample[];
  measurements: StructuralMeasurement[];
  xrfReadings: XRFReading[];
  geophysicsReadings: GeophysicalReading[];
  fieldPhotos: FieldPhoto[];
  discoveredMineralIds: string[];
  discoveredLocationIds: string[];
  waypoints: MapWaypoint[];
  initialLabStation?: LabWorkstationId;
  drillHoles: DrillHole[];
  mine: MineProject;
  fleet: Record<VehicleKind, FleetVehicleState>;
  notebook: NotebookEntry[];
  inspectedOutcropIds: string[];
  missions: Mission[];
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onRegisterSample: (sampleId: string) => void;
  onPrepSample: (sampleId: string, stage: SamplePrepStage) => void;
  onAnalyzeSample: (sampleId: string) => void;
  onMagneticTest: (sampleId: string) => void;
  onInspectMicroscope: (sampleId: string) => void;
  onSellSample: (sampleId: string) => void;
  onUpdateSampleNote: (sampleId: string, note: string) => void;
  onAddNotebookNote: (title: string, content: string) => void;
  onFastTravel: (x: number, z: number, label: string) => void;
  onAddWaypointHere: () => void;
  onDeleteWaypoint: (id: string) => void;
  onEnterVehicle: (kind: VehicleKind) => void;
  onUnlockVehicle: (kind: VehicleKind) => void;
  onServiceVehicle: (kind: VehicleKind) => void;
  onRecallTruck: () => void;
  onRunGeophysics: (method: GeophysicalReading['surveyMethod']) => void;
  onDrillBorehole: (depthM: number, azimuthDeg: number, dipDeg: number) => void;
  onActivateMine: (holeId: string) => void;
  onBuyMineEquip: (key: keyof MineEquipmentState, cost: number, label: string) => void;
  onMineAction: (action: 'excavate' | 'process' | 'sell') => void;
  onSaveManual: () => void;
  onLoadSlot: (slot: 'manual' | 'auto') => void;
  onResetSaves: () => void;
  manualSaveDate: string | null;
  autoSaveDate: string | null;
  rareGems: number;
  mineralResources: MineralResources;
  loadout: EquipmentLoadout;
  weapons: Record<WeaponId, WeaponInventoryItem>;
  progression: PlayerProgression;
  onUpgradeEquipment: (
    slot: 'hammerTier' | 'scannerTier' | 'armorTier' | 'pulseBlasterTier',
    meta: UpgradeTierMeta
  ) => void;
  onSelectWeaponSkin: (skin: WeaponSkinId) => void;
  onBuyWeapon: (weaponId: WeaponId) => void;
  onBuyAmmo: (weaponId: WeaponId) => void;
  onBuySupply: (supplyId: string, priceCredits: number) => void;
  onToggleShowcase: (mineralId: string) => void;
  onExtractResources: (mineralId: string) => void;
  onSellMineralBonus: (mineralId: string) => void;
}

export function Panels(props: PanelsProps) {
  const { panel, paused } = props;
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [notebookTab, setNotebookTab] = useState<'entries' | 'structural' | 'xrf'>('entries');
  const [invTab, setInvTab] = useState<'supplies' | 'samples' | 'minerals'>('supplies');

  if (!paused && panel === 'none') return null;

  const isPauseRoot = paused && panel === 'none';

  const titles: Record<OverlayPanel, string> = {
    none: 'توقف بازی',
    backpack: 'کوله‌پشتی تجهیزات صحرایی',
    inventory: 'نمونه‌ها و کاتالوگ کانی‌ها',
    map: 'نقشه زمین‌شناسی ۲.۴ کیلومتری',
    notebook: 'دفترچه صحرایی و لاگ ساختاری',
    lab: 'آزمایشگاه صحرایی زمین‌شناسی',
    missions: 'مأموریت‌های اکتشاف و پیشرفت',
    vehicles: 'گاراژ و ناوگان خودرو، قایق و پهپاد',
    geophysics: 'اکتشاف ژئوفیزیک (مغناطیس / مقاومت / IP)',
    drilling: 'حفاری اکتشافی و لاگ مغزه',
    mining: 'توسعه معدن و اقتصاد',
    report: 'گزارش جامع اکتشاف و عکس‌های صحرایی',
    settings: 'تنظیمات بازی',
    about: 'درباره مرزهای زمین (GEO FRONTIER)',
    credits: 'سازندگان و معرفی رسمی',
    save_load: 'ذخیره و بارگذاری عملیات',
    companies: 'شرکت‌های رقیب و بازار اکتشاف',
    events: 'رویدادهای پویا و شرایط جوی',
    character: 'انتخاب و شخصی‌سازی شخصیت',
    shop: 'فروشگاه تجهیزات، ارتقاء و سلاح دفاعی',
    museum: 'موزه شخصی و کلکسیون کانی‌ها',
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-5 bg-[#0a0e12]/84">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#141a1f] border border-white/15 rounded-lg overflow-hidden text-[#ece9e1]">
        {/* سربرگ */}
        <div className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3 border-b border-white/10 bg-[#10161b]">
          <h2 className="text-base sm:text-xl font-bold text-[#f5f2eb] truncate">
            {titles[panel]}
          </h2>
          <button
            onClick={isPauseRoot ? props.onResume : props.onClose}
            aria-label="بستن"
            title="بستن"
            className="p-1.5 rounded hover:bg-white/10 text-[#b6bfc7] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* محتوای قابل اسکرول */}
        <div className="flex-1 overflow-y-auto geo-scroll p-4 sm:p-5">
          {isPauseRoot && (
            <div className="grid sm:grid-cols-2 gap-5 items-start">
              <div className="flex flex-col gap-2">
                <button
                  onClick={props.onResume}
                  className="py-2.5 px-4 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold text-sm rounded cursor-pointer text-right"
                >
                  ادامه بازی
                </button>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <PauseNavBtn label="نقشه [M]" onClick={() => props.onOpenPanel('map')} />
                  <PauseNavBtn label="کوله‌پشتی [Tab/B]" onClick={() => props.onOpenPanel('backpack')} />
                  <PauseNavBtn label="انتخاب شخصیت" onClick={() => props.onOpenPanel('character')} />
                  <PauseNavBtn label="فروشگاه و ارتقاء" onClick={() => props.onOpenPanel('shop')} />
                  <PauseNavBtn label="موزه و کلکسیون کانی" onClick={() => props.onOpenPanel('museum')} />
                  <PauseNavBtn label="کانی‌ها و نمونه‌ها" onClick={() => props.onOpenPanel('inventory')} />
                  <PauseNavBtn label="دفترچه [I]" onClick={() => props.onOpenPanel('notebook')} />
                  <PauseNavBtn label="آزمایشگاه [L]" onClick={() => props.onOpenPanel('lab')} />
                  <PauseNavBtn label="گاراژ و ناوگان" onClick={() => props.onOpenPanel('vehicles')} />
                  <PauseNavBtn label="ژئوفیزیک [G]" onClick={() => props.onOpenPanel('geophysics')} />
                  <PauseNavBtn label="حفاری و معدن [K]" onClick={() => props.onOpenPanel('drilling')} />
                  <PauseNavBtn label="گزارش و عکس‌ها" onClick={() => props.onOpenPanel('report')} />
                  <PauseNavBtn label="مأموریت‌ها [J]" onClick={() => props.onOpenPanel('missions')} />
                  <PauseNavBtn label="ذخیره / بارگذاری" onClick={() => props.onOpenPanel('save_load')} />
                  <PauseNavBtn label="تنظیمات" onClick={() => props.onOpenPanel('settings')} />
                  <PauseNavBtn label="درباره و سازندگان" onClick={() => props.onOpenPanel('credits')} />
                </div>
                <button
                  onClick={() => {
                    props.onResetCamera();
                    props.onResume();
                  }}
                  className="mt-1 py-2 px-4 bg-[#1b242c] hover:bg-[#24303a] text-[#e0a854] text-xs font-medium rounded border border-[#c89143]/35 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  تراز افق دوربین [H]
                </button>
                <button
                  onClick={props.onSaveManual}
                  className="py-2 px-4 bg-[#1d2730] hover:bg-[#273542] text-[#e8e5de] text-xs font-medium rounded border border-white/12 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#c89143]" />
                  ذخیره سریع بازی
                </button>
                <button
                  onClick={props.onReturnToMenu}
                  className="py-2 px-4 bg-transparent hover:bg-white/8 text-[#c7cdd2] text-xs rounded border border-white/12 cursor-pointer"
                >
                  بازگشت به منوی اصلی
                </button>
              </div>

              <div className="bg-[#182026] border border-white/10 rounded p-4 space-y-3">
                <OfficialLogoPair size="md" showLabels={false} />
                <p className="text-sm font-bold text-[#f0ede6]">
                  {BRANDING.exactPersianAttribution}
                </p>
                <div className="text-xs text-[#a9b2ba] space-y-1">
                  <div>
                    روز <span className="font-mono-tech text-[#f2efe8]">{props.day}</span> · نمونه‌ها:{' '}
                    <span className="font-mono-tech text-[#f2efe8]">{props.samples.length}</span> · کانی‌ها:{' '}
                    <span className="font-mono-tech text-[#e0a854]">{props.discoveredMineralIds.length}/{MINERALS.length}</span>
                  </div>
                  <div>
                    برداشت ساختاری:{' '}
                    <span className="font-mono-tech text-[#f2efe8]">{props.measurements.length}</span> · ژئوفیزیک:{' '}
                    <span className="font-mono-tech text-[#f2efe8]">{props.geophysicsReadings.length}</span> · چاه‌ها:{' '}
                    <span className="font-mono-tech text-[#f2efe8]">{props.drillHoles.length}</span>
                  </div>
                  <div>
                    بودجه عملیات:{' '}
                    <span className="font-mono-tech text-[#6bd0b0]">${props.fundsUsd.toLocaleString()}</span>
                  </div>
                </div>
                <div className="text-[11px] text-[#98a2aa] pt-2 border-t border-white/10 leading-relaxed">
                  کنترل‌ها: <span className="ltr-tech">WASD</span> حرکت/پرواز · <span className="ltr-tech">1–9</span> ابزارها ·{' '}
                  <span className="ltr-tech">X</span> سلاح · <span className="ltr-tech">R</span> خشاب ·{' '}
                  <span className="ltr-tech">E</span> تعامل/سوار شدن · <span className="ltr-tech">F</span> خروج ·{' '}
                  <span className="ltr-tech">H</span> تراز افق
                </div>
              </div>
            </div>
          )}

          {panel === 'map' && (
            <GeoMap
              player={props.player}
              samples={props.samples}
              measurements={props.measurements}
              inspectedOutcropIds={props.inspectedOutcropIds}
              discoveredLocationIds={props.discoveredLocationIds}
              waypoints={props.waypoints}
              geophysicsReadings={props.geophysicsReadings}
              drillHoles={props.drillHoles}
              capturedCampIds={props.progression.capturedCampIds ?? []}
              onFastTravel={(x, z, label) => {
                props.onFastTravel(x, z, label);
                props.onClose();
              }}
              onAddWaypointHere={props.onAddWaypointHere}
              onDeleteWaypoint={props.onDeleteWaypoint}
            />
          )}

          {panel === 'lab' && (
            <LabStation
              samples={props.samples}
              fundsUsd={props.fundsUsd}
              initialStation={props.initialLabStation}
              onRegisterSample={props.onRegisterSample}
              onPrepSample={props.onPrepSample}
              onAnalyzeSample={props.onAnalyzeSample}
              onMagneticTest={props.onMagneticTest}
              onInspectMicroscope={props.onInspectMicroscope}
              onSellSample={props.onSellSample}
              onUpdateSampleNote={props.onUpdateSampleNote}
            />
          )}

          {panel === 'vehicles' && (
            <VehiclesPanel
              fleet={props.fleet}
              fundsUsd={props.fundsUsd}
              onEnter={(k) => {
                props.onEnterVehicle(k);
                props.onClose();
              }}
              onUnlock={props.onUnlockVehicle}
              onService={props.onServiceVehicle}
              onRecallTruck={() => {
                props.onRecallTruck();
                props.onClose();
              }}
            />
          )}

          {panel === 'shop' && (
            <ShopPanel
              credits={props.fundsUsd}
              rareGems={props.rareGems}
              resources={props.mineralResources}
              loadout={props.loadout}
              weapons={props.weapons}
              supplies={props.supplies}
              onUpgradeEquipment={props.onUpgradeEquipment}
              onSelectWeaponSkin={props.onSelectWeaponSkin}
              onBuyWeapon={props.onBuyWeapon}
              onBuyAmmo={props.onBuyAmmo}
              onBuySupply={props.onBuySupply}
            />
          )}

          {panel === 'museum' && (
            <MineralMuseumPanel
              discoveredMineralIds={props.discoveredMineralIds}
              samples={props.samples}
              progression={props.progression}
              credits={props.fundsUsd}
              rareGems={props.rareGems}
              resources={props.mineralResources}
              onToggleShowcase={props.onToggleShowcase}
              onExtractResources={props.onExtractResources}
              onSellMineralBonus={props.onSellMineralBonus}
            />
          )}

          {panel === 'geophysics' && (
            <GeophysicsPanel
              readings={props.geophysicsReadings}
              player={props.player}
              onRunSurvey={props.onRunGeophysics}
            />
          )}

          {(panel === 'drilling' || panel === 'mining') && (
            <DrillingAndMiningPanel
              initialTab={panel}
              player={props.player}
              fundsUsd={props.fundsUsd}
              drillHoles={props.drillHoles}
              mine={props.mine}
              onDrillBorehole={props.onDrillBorehole}
              onActivateMine={props.onActivateMine}
              onBuyMineEquip={props.onBuyMineEquip}
              onMineAction={props.onMineAction}
            />
          )}

          {panel === 'report' && (
            <FieldReportPanel
              samples={props.samples}
              measurements={props.measurements}
              geophysicsReadings={props.geophysicsReadings}
              drillHoles={props.drillHoles}
              discoveredMineralIds={props.discoveredMineralIds}
              photos={props.fieldPhotos}
              mine={props.mine}
            />
          )}

          {panel === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1 bg-[#101519] p-1 rounded border border-white/10 w-fit">
                {(['supplies', 'samples', 'minerals'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setInvTab(t)}
                    className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                      invTab === t ? 'bg-[#c89143] text-[#11161a] font-bold' : 'text-[#b6bfc7]'
                    }`}
                  >
                    {t === 'supplies'
                      ? 'تجهیزات و آذوقه'
                      : t === 'samples'
                        ? `نمونه‌های جمع‌آوری‌شده (${props.samples.length})`
                        : `کاتالوگ کانی‌ها (${props.discoveredMineralIds.length}/${MINERALS.length})`}
                  </button>
                ))}
              </div>

              {invTab === 'supplies' && (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {props.supplies.map((item) => (
                    <div
                      key={item.id}
                      className="bg-[#192128] border border-white/10 rounded p-3 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#f2efe8]">
                          {item.name}
                          <span className="mr-2 text-xs text-[#e0a854]">
                            <span className="font-mono-tech">×{item.quantity}</span> {item.unit}
                          </span>
                        </div>
                        <p className="text-xs text-[#a4aeb6] mt-1 leading-relaxed">{item.description}</p>
                        <div className="text-[10px] text-[#7c8891] mt-1">{item.category}</div>
                      </div>
                      {item.effect && (
                        <button
                          disabled={item.quantity <= 0}
                          onClick={() => props.onUseSupply(item.id)}
                          className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4fa287] hover:bg-[#60b89a] disabled:opacity-35 text-[#0e1513] cursor-pointer shrink-0"
                        >
                          استفاده
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {invTab === 'samples' && (
                props.samples.length === 0 ? (
                  <p className="text-xs text-[#98a2aa]">هنوز نمونه‌ای جمع‌آوری نشده است.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="text-right text-[#98a2aa] border-b border-white/10">
                          <th className="py-2 pl-3">شناسه</th>
                          <th className="py-2 pl-3">نام سنگ / کانی</th>
                          <th className="py-2 pl-3">دسته</th>
                          <th className="py-2 pl-3">GPS</th>
                          <th className="py-2">وضعیت</th>
                        </tr>
                      </thead>
                      <tbody>
                        {props.samples.map((s) => (
                          <tr key={s.id} className="border-b border-white/5">
                            <td className="py-2 pl-3 font-mono-tech text-[#e0a854]">{s.id}</td>
                            <td className="py-2 pl-3 text-[#f0ede6]">{s.customLabel || s.rockName}</td>
                            <td className="py-2 pl-3 text-[#a9b2ba]">{s.category}</td>
                            <td className="py-2 pl-3 font-mono-tech text-[#98a2aa]">{s.gps.lat}</td>
                            <td className="py-2 text-[#6bd0b0]">
                              {s.sold ? 'فروخته‌شده' : s.labAnalyzed ? 'آنالیز شده' : s.registeredInLab ? 'ثبت‌شده در آزمایشگاه' : 'خام صحرایی'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {invTab === 'minerals' && (
                <MineralCatalogView discoveredIds={props.discoveredMineralIds} />
              )}
            </div>
          )}

          {panel === 'notebook' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1 bg-[#101519] p-1 rounded w-fit border border-white/10">
                {(['entries', 'structural', 'xrf'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setNotebookTab(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                      notebookTab === t
                        ? 'bg-[#c89143] text-[#11161a] font-bold'
                        : 'text-[#b6bfc7] hover:text-white'
                    }`}
                  >
                    {t === 'entries'
                      ? `یادداشت‌ها (${props.notebook.length})`
                      : t === 'structural'
                        ? `امتداد و شیب (${props.measurements.length})`
                        : `لاگ XRF (${props.xrfReadings.length})`}
                  </button>
                ))}
              </div>

              {notebookTab === 'entries' && (
                <div className="space-y-4">
                  <div className="bg-[#182026] border border-white/10 rounded p-3 space-y-2">
                    <div className="text-xs font-bold text-[#ece9e1]">افزودن یادداشت صحرایی جدید</div>
                    <input
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="عنوان (مثلاً: شدت اکسیداسیون کلاهک آهنی)"
                      className="w-full bg-[#12181d] border border-white/15 rounded px-2.5 py-1.5 text-xs text-[#f2efe8]"
                    />
                    <textarea
                      rows={2}
                      value={noteBody}
                      onChange={(e) => setNoteBody(e.target.value)}
                      placeholder="سنگ‌شناسی، ساخت، بافت یا نشانه‌های کانی‌زایی را ثبت کنید..."
                      className="w-full bg-[#12181d] border border-white/15 rounded px-2.5 py-1.5 text-xs text-[#f2efe8]"
                    />
                    <button
                      onClick={() => {
                        if (!noteTitle.trim() && !noteBody.trim()) return;
                        props.onAddNotebookNote(noteTitle.trim() || 'مشاهده صحرایی', noteBody.trim());
                        setNoteTitle('');
                        setNoteBody('');
                      }}
                      className="px-3.5 py-1.5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-xs font-bold rounded cursor-pointer"
                    >
                      ذخیره یادداشت
                    </button>
                  </div>
                  <div className="space-y-2">
                    {props.notebook.map((n) => (
                      <div key={n.id} className="bg-[#192128] border border-white/10 rounded p-3">
                        <div className="flex items-center justify-between text-[11px] text-[#98a2aa]">
                          <span className="text-[#e0a854] font-semibold">{n.category}</span>
                          <span>
                            روز <span className="font-mono-tech">{n.day}</span> · <span className="font-mono-tech">{n.time}</span>
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#f2efe8] mt-1">{n.title}</div>
                        <p className="text-xs text-[#b5bec6] mt-1 leading-relaxed">{n.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {notebookTab === 'structural' && (
                <div className="overflow-x-auto">
                  {props.measurements.length === 0 ? (
                    <p className="text-xs text-[#98a2aa]">هنوز برداشت ساختاری ثبت نشده است.</p>
                  ) : (
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="text-right text-[#98a2aa] border-b border-white/10">
                          <th className="py-2 pl-3">رخنمون</th>
                          <th className="py-2 pl-3">سنگ‌شناسی</th>
                          <th className="py-2 pl-3">امتداد / شیب</th>
                          <th className="py-2 pl-3">عناصر ساختاری</th>
                          <th className="py-2">GPS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {props.measurements.map((m) => (
                          <tr key={m.id} className="border-b border-white/5">
                            <td className="py-2 pl-3 font-mono-tech text-[#e0a854]">{m.outcropCode}</td>
                            <td className="py-2 pl-3 text-[#f0ede6]">{m.rockName}</td>
                            <td className="py-2 pl-3 font-mono-tech text-[#6bd0b0]">
                              {String(m.strikeDeg).padStart(3, '0')}° / {m.dipDeg}° {m.dipDirection}
                            </td>
                            <td className="py-2 pl-3 text-[#b5bec6]">{m.featureType}</td>
                            <td className="py-2 font-mono-tech text-[#98a2aa]">{m.gps.lat}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {notebookTab === 'xrf' && (
                <div className="space-y-2">
                  {props.xrfReadings.length === 0 ? (
                    <p className="text-xs text-[#98a2aa]">هنوز اسکن XRF ثبت نشده است.</p>
                  ) : (
                    props.xrfReadings.map((r) => (
                      <div key={r.id} className="bg-[#192128] border border-white/10 rounded p-3 text-xs">
                        <div className="flex justify-between text-[#e0a854]">
                          <span><span className="font-mono-tech">{r.outcropCode}</span> · {r.rockName}</span>
                          <span className="text-[#98a2aa]">روز {r.recordedAtDay} {r.recordedAtTime}</span>
                        </div>
                        <div className="font-mono-tech text-[#ece9e1] mt-1.5 text-right">
                          Cu {r.elements.cuPct.toFixed(2)}% · Fe {r.elements.fePct.toFixed(1)}% · Au {r.elements.auPpm.toFixed(2)} ppm · Pb {r.elements.pbPct.toFixed(2)}% · Zn {r.elements.znPct.toFixed(2)}%
                        </div>
                        <div className="text-[#6bd0b0] mt-1">{r.anomalySummary}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {panel === 'missions' && (
            <div className="space-y-3">
              {props.missions.map((m) => (
                <div
                  key={m.id}
                  className={`p-4 rounded border ${
                    m.completed ? 'bg-[#16231e] border-[#4fa287]/50' : 'bg-[#192128] border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#e0a854]">
                        مرحله <span className="font-mono-tech">{m.stage}</span> · پاداش:{' '}
                        <span className="font-mono-tech">${m.rewardFunds.toLocaleString()}</span>
                      </div>
                      <h3 className="text-base font-bold text-[#f5f2eb] flex items-center gap-2 mt-0.5">
                        {m.completed && <CheckCircle2 className="w-4 h-4 text-[#6bd0b0] shrink-0" />}
                        {m.title}
                      </h3>
                    </div>
                    <span className={`text-xs font-medium whitespace-nowrap ${m.completed ? 'text-[#6bd0b0]' : 'text-[#b4bdc4]'}`}>
                      {m.completed ? 'تکمیل شده' : 'فعال'}
                    </span>
                  </div>
                  <p className="text-xs text-[#aeb7bf] mt-1.5 leading-relaxed">{m.summary}</p>
                  <div className="mt-3 space-y-1.5">
                    {m.objectives.map((obj) => (
                      <div key={obj.id} className="flex items-center justify-between gap-2 text-xs bg-[#12181d] px-3 py-1.5 rounded">
                        <span className={obj.completed ? 'text-[#6bd0b0] line-through' : 'text-[#e6e2da]'}>
                          {obj.label}
                        </span>
                        <span className="font-mono-tech text-[#e0a854] shrink-0">
                          {obj.current}/{obj.target}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <div className="text-xs text-[#98a2aa] pt-2">
                پوشش بررسی صحرایی: <span className="font-mono-tech text-[#f2efe8]">{props.inspectedOutcropIds.length}</span> از{' '}
                <span className="font-mono-tech text-[#f2efe8]">{OUTCROPS.length}</span> رخنمون.
              </div>
            </div>
          )}

          {panel === 'settings' && (
            <div className="space-y-4 max-w-lg text-sm">
              <SettingRow label={<>حساسیت چرخش دوربین (<span className="font-mono-tech">{props.settings.mouseSensitivity.toFixed(1)}×</span>)</>}>
                <input
                  type="range" min={0.4} max={2.4} step={0.1}
                  value={props.settings.mouseSensitivity}
                  onChange={(e) => props.onUpdateSettings({ ...props.settings, mouseSensitivity: parseFloat(e.target.value) })}
                  className="w-36 sm:w-44 accent-[#c89143]"
                />
              </SettingRow>
              <SettingRow label={<>شدت صدا (<span className="font-mono-tech">{Math.round(props.settings.masterVolume * 100)}%</span>)</>}>
                <input
                  type="range" min={0} max={1} step={0.05}
                  value={props.settings.masterVolume}
                  onChange={(e) => props.onUpdateSettings({ ...props.settings, masterVolume: parseFloat(e.target.value) })}
                  className="w-36 sm:w-44 accent-[#c89143]"
                />
              </SettingRow>
              <SettingRow label="قطع صدای محیط">
                <input type="checkbox" checked={props.settings.muted} onChange={(e) => props.onUpdateSettings({ ...props.settings, muted: e.target.checked })} className="w-4 h-4 accent-[#c89143]" />
              </SettingRow>
              <SettingRow label="معکوس کردن محور عمودی دوربین">
                <input type="checkbox" checked={props.settings.invertY} onChange={(e) => props.onUpdateSettings({ ...props.settings, invertY: e.target.checked })} className="w-4 h-4 accent-[#c89143]" />
              </SettingRow>
              <SettingRow label="کیفیت گرافیک">
                <select
                  value={props.settings.graphicsQuality}
                  onChange={(e) => props.onUpdateSettings({ ...props.settings, graphicsQuality: e.target.value as 'balanced' | 'high' })}
                  className="bg-[#1b242c] border border-white/15 rounded px-2.5 py-1 text-xs text-[#f2efe8]"
                >
                  <option value="high">بالا (بافت‌های دقیق)</option>
                  <option value="balanced">متعادل (مناسب موبایل)</option>
                </select>
              </SettingRow>
              <SettingRow label="تنظیم تراز افق دوربین">
                <button
                  onClick={props.onResetCamera}
                  className="px-3 py-1.5 bg-[#1b242c] hover:bg-[#273542] border border-[#c89143]/40 rounded text-xs text-[#e0a854] font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" /> تراز افق دوربین [H]
                </button>
              </SettingRow>
            </div>
          )}

          {panel === 'save_load' && (
            <div className="space-y-3 max-w-lg">
              <div className="bg-[#192128] border border-white/10 rounded p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-[#f5f2eb]">ذخیره دستی عملیات</div>
                  <div className="text-xs text-[#98a2aa] mt-0.5">
                    {props.manualSaveDate ? new Date(props.manualSaveDate).toLocaleString('fa-IR') : 'هنوز ذخیره دستی ثبت نشده است'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={props.onSaveManual} className="px-3 py-1.5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-xs font-bold rounded cursor-pointer">ذخیره</button>
                  <button disabled={!props.manualSaveDate} onClick={() => props.onLoadSlot('manual')} className="px-3 py-1.5 bg-[#232f38] hover:bg-[#2d3b46] disabled:opacity-40 text-xs rounded cursor-pointer">بارگذاری</button>
                </div>
              </div>
              <div className="bg-[#192128] border border-white/10 rounded p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-[#f5f2eb]">ذخیره خودکار (چک‌پوینت)</div>
                  <div className="text-xs text-[#98a2aa] mt-0.5">
                    {props.autoSaveDate ? new Date(props.autoSaveDate).toLocaleString('fa-IR') : 'هنوز ذخیره خودکاری ثبت نشده است'}
                  </div>
                </div>
                <button disabled={!props.autoSaveDate} onClick={() => props.onLoadSlot('auto')} className="px-3 py-1.5 bg-[#232f38] hover:bg-[#2d3b46] disabled:opacity-40 text-xs rounded cursor-pointer">بارگذاری</button>
              </div>
              <button onClick={props.onResetSaves} className="text-xs text-[#d97b62] hover:text-[#f09278] flex items-center gap-1.5 pt-2 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> پاک‌سازی تمام ذخیره‌های مرورگر
              </button>
            </div>
          )}

          {(panel === 'about' || panel === 'credits') && (
            <div className="space-y-5 max-w-2xl">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-4 border-b border-white/10">
                <OfficialLogoPair size="lg" showLabels={true} />
                <div className="space-y-1.5">
                  <h3 className="text-2xl font-extrabold text-[#f5f2eb]">
                    {BRANDING.gameTitle}
                    <span className="font-mono-tech text-xs text-[#98a2aa] mr-2 font-normal">{BRANDING.gameTitleEn}</span>
                  </h3>
                  <p className="text-sm text-[#c7cdd2]">{BRANDING.subtitle}</p>
                  <p className="text-sm sm:text-base font-bold text-[#e0a854] pt-1">{BRANDING.exactPersianAttribution}</p>
                </div>
              </div>
              <div className="space-y-2.5 text-sm text-[#cfd5da] leading-relaxed">
                <p>
                  مرزهای زمین یک شبیه‌ساز سه‌بعدی اول‌شخص جهان‌باز برای اکتشاف زمین‌شناسی، ناوبری با خودرو و قایق و پهپاد، جمع‌آوری {MINERALS.length} کانی طبیعی، آنالیز آزمایشگاهی، برداشت ژئوفیزیک، حفاری و لاگ مغزه، و توسعه معدن در منطقه و دشت قزوین است.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs bg-[#182026] border border-white/10 rounded p-4">
                <div><div className="text-[#98a2aa]">توسعه‌دهنده</div><div className="text-[#f2efe8] font-medium mt-0.5">{BRANDING.organizationFa}</div></div>
                <div><div className="text-[#98a2aa]">دانشگاه</div><div className="text-[#f2efe8] font-medium mt-0.5">{BRANDING.universityFa}</div></div>
                <div><div className="text-[#98a2aa]">شبکه مختصات مبنا</div><div className="text-[#f2efe8] font-mono-tech mt-0.5 text-right">{BRANDING.datumNote}</div></div>
                <div><div className="text-[#98a2aa]">ذخیره‌سازی اطلاعات</div><div className="text-[#f2efe8] mt-0.5">حافظه محلی مرورگر (اجرای آفلاین)</div></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PauseNavBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="py-2 px-3 bg-[#1d262e] hover:bg-[#27343f] text-[#e6e2da] text-xs font-medium rounded border border-white/10 cursor-pointer text-right">
      {label}
    </button>
  );
}

function SettingRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-white/10">
      <span className="text-xs sm:text-sm text-[#e6e2da]">{label}</span>
      {children}
    </div>
  );
}
