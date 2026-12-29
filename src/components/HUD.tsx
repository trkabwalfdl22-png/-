import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Crosshair,
  Map as MapIcon,
  MapPin,
  Pause,
  RefreshCw,
  Target,
  Volume2,
  Zap,
} from 'lucide-react';
import { getWeaponDef } from '../data/equipment';
import { REGION_LABELS } from '../data/geology';
import type {
  InteractionPrompt,
  Mission,
  OverlayPanel,
  PlayerSnapshot,
  SurvivalStats,
  ToolId,
} from '../types/game';
import { TOOL_CATALOG } from './EquipmentBackpack';
import { LiveMinimap } from './LiveMinimap';

interface HUDProps {
  player: PlayerSnapshot;
  survival: SurvivalStats;
  activeTool: ToolId;
  day: number;
  timeHours: number;
  fundsUsd: number;
  level: number;
  rareGems: number;
  pulseBlasterTier: number;
  playerName?: string;
  prompt: InteractionPrompt | null;
  activeMission: Mission | null;
  scanProgress: { label: string; pct: number } | null;
  hitMarker: { killed: boolean; ts: number } | null;
  toast: { text: string; tone: 'info' | 'success' | 'warn' } | null;
  onOpenPanel: (panel: OverlayPanel) => void;
  onPause: () => void;
  onInteract: () => void;
  onTriggerDefensePulse: () => void;
  onRecordWaypoint: () => void;
  onExitVehicle: () => void;
  onToggleVehicleEngine: () => void;
  onHornVehicle: () => void;
  onVehicleSpecialAction: () => void;
  onToggleCombatMode: () => void;
  onFireWeapon: () => void;
  onReloadWeapon: () => void;
  onCycleWeapon: () => void;
  onMobileAiming: (active: boolean) => void;
  onMobileFiring: (active: boolean) => void;
  onMobileMove: (x: number, y: number) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMobileJump: () => void;
  onMobileSprint: (active: boolean) => void;
  onMobileCrouch: () => void;
  onMobileDroneLift: (dir: number) => void;
  onMobileFlightLift: (dir: number) => void;
}

const CARDINALS: Array<[number, string]> = [
  [0, 'N'],
  [45, 'NE'],
  [90, 'E'],
  [135, 'SE'],
  [180, 'S'],
  [225, 'SW'],
  [270, 'W'],
  [315, 'NW'],
];

const CARDINAL_LABELS: Record<string, string> = {
  N: 'شمال',
  NE: 'شمال‌شرق',
  E: 'شرق',
  SE: 'جنوب‌شرق',
  S: 'جنوب',
  SW: 'جنوب‌غرب',
  W: 'غرب',
  NW: 'شمال‌غرب',
};

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Uncluttered Field Expedition HUD
 * Shows ONLY:
 * - Compact player status (vitals)
 * - Small compass & region
 * - Single active equipped tool (opens Equipment Backpack)
 * - Contextual interaction prompt
 * - Minimal active mission line
 * Zero permanent toolbars, zero overlap on desktop or mobile!
 */
export function HUD({
  player,
  survival,
  activeTool,
  day,
  timeHours,
  fundsUsd,
  level,
  rareGems,
  pulseBlasterTier,
  playerName,
  prompt,
  activeMission,
  scanProgress,
  hitMarker,
  toast,
  onOpenPanel,
  onPause,
  onInteract,
  onTriggerDefensePulse,
  onRecordWaypoint,
  onExitVehicle,
  onToggleVehicleEngine,
  onHornVehicle,
  onVehicleSpecialAction,
  onToggleCombatMode,
  onFireWeapon,
  onReloadWeapon,
  onCycleWeapon,
  onMobileAiming,
  onMobileFiring,
  onMobileMove,
  onMobileLook,
  onMobileJump,
  onMobileSprint,
  onMobileCrouch,
  onMobileDroneLift,
  onMobileFlightLift,
}: HUDProps) {
  const [isTouch, setIsTouch] = useState(false);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [crouchActive, setCrouchActive] = useState(false);
  const [mobileAdsActive, setMobileAdsActive] = useState(false);
  const [mobileFiringActive, setMobileFiringActive] = useState(false);

  const inArmedVehicle = player.controlMode !== 'foot' && player.controlMode !== 'drone';

  const startFire = (e?: React.SyntheticEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setMobileFiringActive(true);
    onMobileFiring(true);
  };

  const stopFire = (e?: React.SyntheticEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setMobileFiringActive(false);
    onMobileFiring(false);
  };

  useEffect(() => {
    if (!mobileFiringActive) return;
    const handleGlobalRelease = () => {
      setMobileFiringActive(false);
      onMobileFiring(false);
    };
    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('pointercancel', handleGlobalRelease);
    window.addEventListener('touchend', handleGlobalRelease);
    window.addEventListener('touchcancel', handleGlobalRelease);
    window.addEventListener('blur', handleGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('pointercancel', handleGlobalRelease);
      window.removeEventListener('touchend', handleGlobalRelease);
      window.removeEventListener('touchcancel', handleGlobalRelease);
      window.removeEventListener('blur', handleGlobalRelease);
    };
  }, [mobileFiringActive, onMobileFiring]);

  useEffect(() => {
    if (!player.combatMode && !inArmedVehicle && mobileAdsActive) {
      setMobileAdsActive(false);
      onMobileAiming(false);
    }
    if (!player.combatMode && !inArmedVehicle && mobileFiringActive) {
      setMobileFiringActive(false);
      onMobileFiring(false);
    }
  }, [inArmedVehicle, mobileAdsActive, mobileFiringActive, onMobileAiming, onMobileFiring, player.combatMode]);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsTouch(coarse || ('ontouchstart' in window && navigator.maxTouchPoints > 0 && window.innerWidth < 1024));
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const nearestCardinal = CARDINALS.reduce(
    (best, cur) => {
      const diff = Math.min(
        Math.abs(player.headingDeg - cur[0]),
        360 - Math.abs(player.headingDeg - cur[0])
      );
      return diff < best.diff ? { label: cur[1], diff } : best;
    },
    { label: 'N', diff: 999 }
  ).label;

  const activeToolMeta = TOOL_CATALOG.find((t) => t.id === activeTool) ?? TOOL_CATALOG[0];
  const ActiveToolIcon = activeToolMeta.icon;
  const activeWeaponDef = getWeaponDef(player.activeWeapon);
  const firstPendingObj = activeMission?.objectives.find((o) => !o.completed);
  const cardinalFull = CARDINAL_LABELS[nearestCardinal] || 'شمال';
  const inVehicle = player.controlMode !== 'foot';
  const inAircraft = player.controlMode === 'airplane' || player.controlMode === 'helicopter';

  // Touch joystick handlers (strictly isolated zone)
  const updateJoy = (touch: React.Touch) => {
    if (!joyBaseRef.current) return;
    const rect = joyBaseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.34;
    const dx = touch.clientX - cx;
    const dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setJoyKnob({ x: kx, y: ky });
    onMobileMove(kx / maxR, -ky / maxR);
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchIdRef.current = t.identifier;
    updateJoy(t);
  };
  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
        updateJoy(e.changedTouches[i]);
        break;
      }
    }
  };
  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    joyTouchIdRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onMobileMove(0, 0);
  };

  const handleLookStart = (e: React.TouchEvent) => {
    if (e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  };
  const handleLookMove = (e: React.TouchEvent) => {
    if (!lookTouchRef.current) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchRef.current.id) {
        const dx = t.clientX - lookTouchRef.current.x;
        const dy = t.clientY - lookTouchRef.current.y;
        lookTouchRef.current.x = t.clientX;
        lookTouchRef.current.y = t.clientY;
        onMobileLook(dx, dy);
        break;
      }
    }
  };
  const handleLookEnd = () => {
    lookTouchRef.current = null;
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-10 pointer-events-none select-none flex flex-col justify-between">
      {/* منطقه آزاد میانی برای چرخش دوربین لمسی (کاملاً بالاتر از دکمه‌های پایین تا هیچ دکمه‌ای پوشیده نشود) */}
      {isTouch && (
        <div
          className="fixed right-0 left-0 pointer-events-auto z-0 touch-none"
          style={{ top: '115px', bottom: '220px', touchAction: 'none' }}
          onTouchStart={handleLookStart}
          onTouchMove={handleLookMove}
          onTouchEnd={handleLookEnd}
          onTouchCancel={handleLookEnd}
        />
      )}

      {/* === نوار بالای صفحه: رادار زنده بالا-راست، قطب‌نما، مأموریت و توقف === */}
      <div
        className="relative z-20 w-full px-3 flex flex-col gap-1.5"
        style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-start justify-between gap-2">
          {/* راست: رادار زنده + قطب‌نما و منطقه فعلی */}
          <div className="flex items-start gap-2.5 min-w-0">
            <LiveMinimap
              player={player}
              isTouch={isTouch}
              onOpenFullMap={() => onOpenPanel('map')}
            />
            <div className="bg-[#11171c]/88 border border-white/12 rounded-md px-2.5 py-1.5 min-w-0 max-w-[44vw] sm:max-w-xs">
              <div className="flex items-center gap-1.5 text-xs text-[#f2efe8]">
                <span className="text-[#e0a854] font-semibold whitespace-nowrap">
                  {cardinalFull}{' '}
                  <span className="font-mono-tech text-[11px]">
                    {String(player.headingDeg).padStart(3, '0')}°
                  </span>
                </span>
                <span className="text-white/25">·</span>
                <span className="truncate text-[11px]">{REGION_LABELS[player.region]}</span>
              </div>
              <div className="text-[10px] text-[#98a2aa] mt-0.5 whitespace-nowrap truncate">
                {playerName ? (
                  <>
                    <span className="text-[#ece9e1] font-semibold">{playerName}</span> ·{' '}
                  </>
                ) : null}
                روز {day} · <span className="font-mono-tech">{formatClock(timeHours)}</span> ·{' '}
                <span className="text-[#e0a854]">سطح {level}</span> ·{' '}
                <span className="font-mono-tech text-[#6bd0b0]">{fundsUsd.toLocaleString()}</span> ·{' '}
                <span className="font-mono-tech text-[#c58af9]">{rareGems} گوهر</span>
              </div>
            </div>
          </div>

          {/* چپ: خط مأموریت ساده + نقشه + توقف */}
          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
            {activeMission && !isTouch && (
              <button
                onClick={() => onOpenPanel('missions')}
                className="bg-[#11171c]/88 hover:bg-[#1c252d] border border-white/12 rounded-md px-3 py-1.5 text-right transition-colors cursor-pointer max-w-[240px]"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e0a854]">
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{activeMission.title}</span>
                </div>
                {firstPendingObj && (
                  <div className="text-[10px] text-[#cfd5da] truncate mt-0.5">
                    {firstPendingObj.label}
                  </div>
                )}
              </button>
            )}

            <button
              onClick={() => onOpenPanel('map')}
              aria-label="نقشه"
              title="نقشه زمین‌شناسی [M]"
              className="bg-[#11171c]/90 hover:bg-[#222d36] border border-white/14 rounded-md px-2.5 h-10 flex items-center gap-1.5 text-xs text-[#ece9e1] cursor-pointer shrink-0"
            >
              <MapIcon className="w-4 h-4 text-[#c89143]" />
              {!isTouch && <span>نقشه</span>}
            </button>

            <button
              onClick={onPause}
              aria-label="توقف"
              title="توقف [Esc]"
              className="bg-[#11171c]/90 hover:bg-[#222d36] border border-white/14 rounded-md w-10 h-10 flex items-center justify-center text-[#ece9e1] cursor-pointer shrink-0"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>


        {/* هشدار وضعیت امنیتی نگهبانان رقیب */}
        {(player.nearbyHostileAlert === 'alert' || player.nearbyHostileAlert === 'suspicious') && (
          <div
            className={`mx-auto rounded-md px-3 py-1 border text-[11px] font-semibold flex items-center gap-1.5 ${
              player.nearbyHostileAlert === 'alert'
                ? 'bg-[#361717]/95 border-[#e06154] text-[#ffb6ad]'
                : 'bg-[#2c2414]/95 border-[#e0a854] text-[#ffe1a6]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {player.nearbyHostileAlert === 'alert'
                ? 'هشدار امنیتی: نگهبانان پایگاه شما را شناسایی کرده و شلیک می‌کنند! از سلاح [X] یا پناهگاه استفاده کنید.'
                : 'حالت جستجو: نگهبانان صدای شلیک یا حضور شما را بررسی می‌کنند.'}
            </span>
          </div>
        )}

        {/* نام هدف و دوران زمین‌شناسی دایناسور / NPC هنگام نشانه‌گیری */}
        {player.targetedEntity && player.controlMode !== 'drone' && (
          <div className="mx-auto w-72 max-w-[88vw] rounded-lg bg-[#10161c]/94 border border-[#e0a854]/65 px-3 py-2 text-center shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#f7f4ec] truncate">
                {player.targetedEntity.name}
              </span>
              {player.targetedEntity.era ? (
                <span className="px-1.5 py-0.5 rounded bg-[#3b290e] border border-[#e0a854]/70 text-[10px] font-bold text-[#ffd77a] whitespace-nowrap shrink-0">
                  {player.targetedEntity.era}
                </span>
              ) : (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                    player.targetedEntity.hostile
                      ? 'bg-[#3b1919] text-[#ff9c92]'
                      : 'bg-[#19352e] text-[#7be0be]'
                  }`}
                >
                  {player.targetedEntity.hostile ? 'دشمن' : 'آسیب‌پذیر'}
                </span>
              )}
            </div>
            <div className="text-[10px] text-[#aeb9c2] truncate mt-0.5 text-right">
              {player.targetedEntity.subtitle}
            </div>
            <div className="mt-1.5 h-1.5 rounded bg-white/12 overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (player.targetedEntity.hp / Math.max(1, player.targetedEntity.maxHp)) * 100))}%`,
                  backgroundColor: player.targetedEntity.isDinosaur
                    ? '#f5a623'
                    : player.targetedEntity.hostile
                      ? '#e34234'
                      : '#58c7a3',
                }}
              />
            </div>
            {player.targetedEntity.isDinosaur && (
              <div className="text-[10px] text-[#ffd166] font-medium mt-1">
                پوست زرهی — برای تبدیل به فسیل با آرپی‌جی-۷ [Z] شلیک کنید
              </div>
            )}
          </div>
        )}
      </div>

      {/* افکت تمرکز نشانه (ADS Vignette) هنگام نشانه روی مگسک / سایت یا تیربار وسیله */}
      {(player.combatMode || inArmedVehicle) && player.weaponAiming && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 48%, rgba(8, 12, 16, 0.56) 100%)',
          }}
        />
      )}

      {/* نشانه‌گر مرکز صفحه (در حالت نبرد یا وسیله نقلیه مسلح: کراس‌هیر داینامیک + هیت‌مارکر X) */}
      {(player.combatMode || !inVehicle || inArmedVehicle) && player.controlMode !== 'drone' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
          {player.combatMode || inArmedVehicle ? (
            <div className="relative flex items-center justify-center">
              {!player.weaponAiming && (() => {
                const spreadPx = Math.min(18, 6 + Math.round(player.speed * 1.4));
                return (
                  <>
                    <div
                      className="absolute w-0.5 h-2.5 bg-white/90 rounded-full"
                      style={{ transform: `translateY(-${spreadPx}px)` }}
                    />
                    <div
                      className="absolute w-0.5 h-2.5 bg-white/90 rounded-full"
                      style={{ transform: `translateY(${spreadPx}px)` }}
                    />
                    <div
                      className="absolute h-0.5 w-2.5 bg-white/90 rounded-full"
                      style={{ transform: `translateX(-${spreadPx}px)` }}
                    />
                    <div
                      className="absolute h-0.5 w-2.5 bg-white/90 rounded-full"
                      style={{ transform: `translateX(${spreadPx}px)` }}
                    />
                  </>
                );
              })()}
              <div
                className={`rounded-full ${
                  player.weaponAiming
                    ? 'w-1 h-1 bg-[#ff4b3a]/90'
                    : 'w-1 h-1 bg-[#ffd166]'
                }`}
              />
              {hitMarker && (
                <div className="absolute flex items-center justify-center">
                  <div
                    className={`absolute w-3.5 h-0.5 rotate-45 -translate-x-2 -translate-y-2 ${
                      hitMarker.killed ? 'bg-[#ff3b30]' : 'bg-[#ffe484]'
                    }`}
                  />
                  <div
                    className={`absolute w-3.5 h-0.5 -rotate-45 translate-x-2 -translate-y-2 ${
                      hitMarker.killed ? 'bg-[#ff3b30]' : 'bg-[#ffe484]'
                    }`}
                  />
                  <div
                    className={`absolute w-3.5 h-0.5 -rotate-45 -translate-x-2 translate-y-2 ${
                      hitMarker.killed ? 'bg-[#ff3b30]' : 'bg-[#ffe484]'
                    }`}
                  />
                  <div
                    className={`absolute w-3.5 h-0.5 rotate-45 translate-x-2 translate-y-2 ${
                      hitMarker.killed ? 'bg-[#ff3b30]' : 'bg-[#ffe484]'
                    }`}
                  />
                </div>
              )}
            </div>
          ) : (
            <div
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                prompt ? 'bg-[#e0a854] ring-2 ring-[#e0a854]/40' : 'bg-white/60'
              }`}
            />
          )}
        </div>
      )}

      {/* نوار پیشرفت اسکن فیزیکی (قطب‌نما / XRF) */}
      {scanProgress && (
        <div className="fixed left-1/2 top-[42%] -translate-x-1/2 w-64 max-w-[88vw] bg-[#11171c]/95 border border-[#c89143] rounded-md px-3.5 py-2.5 text-center z-20">
          <div className="text-xs font-semibold text-[#e0a854]">{scanProgress.label}</div>
          <div className="mt-2 h-2 bg-white/12 rounded overflow-hidden">
            <div
              className="h-full bg-[#4fa287] transition-all duration-100"
              style={{ width: `${Math.min(100, scanProgress.pct)}%` }}
            />
          </div>
        </div>
      )}

      {/* نمایشگر زنده گیرنده GPS وقتی ابزار GPS تجهیز شده است */}
      {!inVehicle && activeTool === 'gps' && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 pointer-events-auto bg-[#11171c]/94 border border-[#4fa287]/75 rounded-md px-3.5 py-2 flex items-center gap-3 text-xs z-20 max-w-[92vw]">
          <div>
            <div className="text-[10px] text-[#6bd0b0] font-semibold">گیرنده GPS دستی</div>
            <div className="font-mono-tech text-[11px] text-[#f2efe8]" dir="ltr">
              {player.gps.lat} {player.gps.lon} · {player.gps.elev}m
            </div>
          </div>
          <button
            onClick={onRecordWaypoint}
            className="px-2.5 py-1.5 bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613] font-bold rounded text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            ثبت نقطه مسیر
          </button>
        </div>
      )}

      {/* پیام تعامل زمینه‌ای (وسط پایین) */}
      {prompt && !inVehicle && !scanProgress && (
        <div className="fixed left-1/2 top-[58%] -translate-x-1/2 pointer-events-auto max-w-[88vw]">
          <button
            onClick={onInteract}
            className="bg-[#11171c]/95 hover:bg-[#1f2931] border border-[#c89143]/75 rounded-md px-4 py-2 text-center cursor-pointer transition-colors"
          >
            <div className="text-xs font-semibold text-[#f5f2eb] truncate">{prompt.title}</div>
            <div className="text-[11px] text-[#e0a854] font-medium mt-0.5 whitespace-nowrap">
              {isTouch ? 'لمس کنید: ' : '[E] '}
              {prompt.actionLabel}
              {prompt.distance > 0 ? (
                <>
                  {' '}· <span className="font-mono-tech">{prompt.distance}m</span>
                </>
              ) : null}
            </div>
          </button>
        </div>
      )}

      {/* اعلان کوتاه */}
      {toast && (
        <div className="fixed left-1/2 top-24 -translate-x-1/2 max-w-[90vw] px-4 py-2 rounded-md border text-xs font-medium bg-[#11171c]/95 border-[#c89143]/65 text-center z-20">
          <span
            className={
              toast.tone === 'success'
                ? 'text-[#6bd0b0]'
                : toast.tone === 'warn'
                  ? 'text-[#eb8665]'
                  : 'text-[#e0a854]'
            }
          >
            {toast.text}
          </span>
        </div>
      )}

      {/* === منطقه پایین صفحه: بسیار خلوت و بدون همپوشانی === */}
      {!isTouch ? (
        <div className="relative z-30 w-full px-4 pb-3.5 flex items-end justify-between gap-4">
          {/* راست: وضعیت فشرده بقا */}
          <div className="bg-[#11171c]/88 border border-white/12 rounded-md px-3 py-2 flex flex-col gap-1.5 w-40 shrink-0">
            <VitalBar label="سلامت" value={survival.health} color="#d96a53" />
            <VitalBar label="انرژی" value={survival.energy} color="#e0a854" />
            <VitalBar label="آب" value={survival.hydration} color="#4ea8bf" />
            <VitalBar label="تغذیه" value={survival.hunger} color="#68a875" />
          </div>

          {/* چپ: کنترل‌های وسیله نقلیه یا وضعیت سلاح/ابزار و کوله‌پشتی */}
          <div className="flex items-center gap-2 pointer-events-auto shrink-0">
            {inVehicle ? (
              <>
                {inArmedVehicle && (
                  <>
                    <button
                      type="button"
                      onPointerDown={startFire}
                      onPointerUp={stopFire}
                      onPointerCancel={stopFire}
                      onPointerLeave={() => {
                        if (mobileFiringActive) stopFire();
                      }}
                      className={`px-4 py-2 rounded-md border text-xs font-bold text-white cursor-pointer whitespace-nowrap flex items-center gap-1.5 touch-none ${
                        mobileFiringActive
                          ? 'bg-[#ff4b3a] border-white'
                          : 'bg-[#c93b32] hover:bg-[#e0483d] border-[#ff897d]/60'
                      }`}
                      title="شلیک تیربار (یا کلیک چپ)"
                    >
                      <Crosshair className="w-4 h-4" />
                      شلیک
                    </button>
                    <button
                      onClick={() => {
                        const next = !mobileAdsActive;
                        setMobileAdsActive(next);
                        onMobileAiming(next);
                      }}
                      className={`px-3.5 py-2 rounded-md border text-xs font-bold cursor-pointer whitespace-nowrap ${
                        mobileAdsActive
                          ? 'bg-[#e0a854] border-white text-[#11161a]'
                          : 'bg-[#11171c]/92 hover:bg-[#1e2830] border-[#e0a854]/65 text-[#e0a854]'
                      }`}
                      title="نشانه‌گیری (یا کلیک راست)"
                    >
                      نشانه
                    </button>
                    {(player.controlMode === 'truck' || player.controlMode === 'boat') && (
                      <button
                        onClick={onHornVehicle}
                        className="px-3 py-2 rounded-md bg-[#11171c]/92 hover:bg-[#1e2830] border border-[#4fa287]/70 text-xs font-bold text-[#6bd0b0] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                        title="بوق وسیله نقلیه [B]"
                      >
                        <Volume2 className="w-4 h-4" />
                        بوق [B]
                      </button>
                    )}
                    <button
                      onClick={onToggleVehicleEngine}
                      className={`px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        player.vehicleEngineOn
                          ? 'bg-[#1f332c] border-[#4fa287]/70 text-[#6bd0b0] hover:bg-[#274038]'
                          : 'bg-[#33211b] border-[#d96a53]/70 text-[#f1a08e] hover:bg-[#442a21]'
                      }`}
                      title="روشن/خاموش کردن موتور [V]"
                    >
                      موتور: {player.vehicleEngineOn ? 'روشن' : 'خاموش'}
                    </button>
                  </>
                )}
                {(player.controlMode === 'boat' || player.controlMode === 'drone') && (
                  <button
                    onClick={onVehicleSpecialAction}
                    className="px-3 py-2 rounded-md bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613] font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    {player.controlMode === 'boat' ? 'نمونه‌برداری' : 'اسکن'}
                  </button>
                )}
                <button
                  onClick={onExitVehicle}
                  className="px-3.5 py-2 rounded-md bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  خروج [F]
                </button>
              </>
            ) : (
              <>
                <div
                  className={`rounded-md px-3 py-1.5 border flex items-center gap-2.5 ${
                    player.combatMode
                      ? 'bg-[#271819]/95 border-[#e06154]/80'
                      : 'bg-[#11171c]/90 border-white/14'
                  }`}
                >
                  <button
                    onClick={onToggleCombatMode}
                    className="text-right cursor-pointer"
                    title="سلاح / ابزار [X]"
                  >
                    <div className="text-[10px] text-[#98a2aa]">
                      {player.combatMode ? 'سلاح آماده [X]' : 'سلاح غلاف‌دار [X]'}
                    </div>
                    <div className="text-xs font-bold text-[#f5f2eb] whitespace-nowrap">
                      {activeWeaponDef.name}
                    </div>
                  </button>
                  <div className="border-r border-white/15 pr-2.5 flex items-center gap-2">
                    <div className="text-left font-mono-tech" dir="ltr">
                      <div className="text-sm font-bold text-[#e0a854]">
                        {player.weaponReloading
                          ? 'RELOAD'
                          : `${player.weaponMagAmmo} / ${player.weaponReserveAmmo}`}
                      </div>
                      <div className="text-[9px] text-[#98a2aa]">
                        کلیک چپ شلیک · راست نشانه · [R] خشاب · [Z] تعویض
                      </div>
                    </div>
                    <button
                      onClick={onCycleWeapon}
                      className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-[#e0a854] cursor-pointer"
                      title="تعویض سلاح [Z]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {pulseBlasterTier > 0 && (
                  <button
                    onClick={onTriggerDefensePulse}
                    className="bg-[#1b2931]/94 hover:bg-[#253944] border border-[#4ea8bf]/75 rounded-md px-3 py-2 text-xs font-bold text-[#7ad9f0] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="شلیک موج پالس دفاعی برای گیج کردن نگهبانان رقیب"
                  >
                    <Zap className="w-4 h-4" />
                    پالس [Q]
                  </button>
                )}

                <button
                  onClick={() => onOpenPanel('backpack')}
                  className="bg-[#11171c]/92 hover:bg-[#1e2830] border border-[#c89143]/60 rounded-md px-3.5 py-2 flex items-center gap-2.5 text-right cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded bg-[#c89143]/20 text-[#e0a854] flex items-center justify-center shrink-0">
                    <ActiveToolIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] text-[#98a2aa]">تجهیز فعال</div>
                    <div className="text-xs font-bold text-[#f5f2eb] whitespace-nowrap">
                      {activeToolMeta.name}
                    </div>
                  </div>
                </button>
              </>
            )}

            <button
              onClick={() => onOpenPanel('backpack')}
              className="bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold rounded-md px-3.5 py-2.5 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Backpack className="w-4 h-4" />
              کوله‌پشتی [Tab]
            </button>
          </div>
        </div>
      ) : (
        /* موبایل: جوی‌استیک چپ و دکمه‌های حرکتی/پرواز/نبرد راست */
        <div
          className="relative z-30 w-full px-3 flex items-end justify-between gap-4 pointer-events-auto"
          style={{
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(12px, env(safe-area-inset-left))',
            paddingRight: 'max(12px, env(safe-area-inset-right))',
          }}
        >
          {/* جوی‌استیک حرکتی مستقل چپ */}
          <div
            ref={joyBaseRef}
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
            className="w-24 h-24 rounded-full bg-[#11171c]/74 border border-white/25 flex items-center justify-center touch-none shrink-0 relative"
            dir="ltr"
          >
            <div className="absolute inset-2.5 rounded-full border border-white/10 pointer-events-none" />
            <div
              className="w-10 h-10 rounded-full bg-[#c89143]/92 border border-white/50"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          {/* راست: دکمه‌های فشرده و جدا از هم */}
          <div className="grid grid-cols-2 gap-2 shrink-0">
            {inAircraft ? (
              <>
                <button
                  type="button"
                  onPointerDown={startFire}
                  onPointerUp={stopFire}
                  onPointerCancel={stopFire}
                  onTouchStart={startFire}
                  onTouchEnd={stopFire}
                  onTouchCancel={stopFire}
                  className={`w-14 h-14 rounded-full border-2 text-[11px] font-bold text-white flex items-center justify-center touch-none ${
                    mobileFiringActive
                      ? 'bg-[#ff4b3a] border-white'
                      : 'bg-[#c93b32] border-white/60'
                  }`}
                >
                  شلیک
                </button>
                <button
                  onClick={() => {
                    const next = !mobileAdsActive;
                    setMobileAdsActive(next);
                    onMobileAiming(next);
                  }}
                  className={`w-12 h-12 rounded-full border text-[10px] font-bold self-center justify-self-center ${
                    mobileAdsActive
                      ? 'bg-[#e0a854] border-white text-[#11161a]'
                      : 'bg-[#1a252d]/92 border-[#e0a854]/65 text-[#e0a854]'
                  }`}
                >
                  نشانه
                </button>
                <button
                  onTouchStart={() => onMobileFlightLift(1)}
                  onTouchEnd={() => onMobileFlightLift(0)}
                  onTouchCancel={() => onMobileFlightLift(0)}
                  className="w-12 h-12 rounded-full bg-[#1d323e]/92 border border-[#62d9f5]/60 text-[10px] font-bold text-[#aeeeff]"
                >
                  اوج‌گیری
                </button>
                <button
                  onTouchStart={() => onMobileFlightLift(-1)}
                  onTouchEnd={() => onMobileFlightLift(0)}
                  onTouchCancel={() => onMobileFlightLift(0)}
                  className="w-12 h-12 rounded-full bg-[#11171c]/92 border border-white/25 text-[10px] font-semibold text-[#f0ede6]"
                >
                  کاهش
                </button>
                <button
                  onClick={onToggleVehicleEngine}
                  className={`col-span-2 py-1.5 rounded-full border text-[10px] font-bold ${
                    player.vehicleEngineOn
                      ? 'bg-[#1f332c] border-[#4fa287]/70 text-[#6bd0b0]'
                      : 'bg-[#33211b] border-[#d96a53]/70 text-[#f1a08e]'
                  }`}
                >
                  {player.vehicleEngineOn ? 'خاموش کردن موتور' : 'روشن کردن موتور'}
                </button>
                <button
                  onClick={onExitVehicle}
                  className="col-span-2 py-2 rounded-full bg-[#c89143] border border-white/45 text-[10px] font-bold text-[#11161a]"
                >
                  فرود / خروج
                </button>
              </>
            ) : player.controlMode === 'drone' ? (
              <>
                <button
                  onTouchStart={() => onMobileDroneLift(1)}
                  onTouchEnd={() => onMobileDroneLift(0)}
                  className="w-12 h-12 rounded-full bg-[#11171c]/90 border border-white/25 text-[10px] font-semibold text-[#f0ede6]"
                >
                  بالا
                </button>
                <button
                  onTouchStart={() => onMobileDroneLift(-1)}
                  onTouchEnd={() => onMobileDroneLift(0)}
                  className="w-12 h-12 rounded-full bg-[#11171c]/90 border border-white/25 text-[10px] font-semibold text-[#f0ede6]"
                >
                  پایین
                </button>
                <button
                  onClick={onVehicleSpecialAction}
                  className="w-12 h-12 rounded-full bg-[#4fa287] border border-white/40 text-[#0e1513] flex items-center justify-center"
                >
                  <Crosshair className="w-4 h-4" />
                </button>
                <button
                  onClick={onExitVehicle}
                  className="w-12 h-12 rounded-full bg-[#c89143] border border-white/45 text-[10px] font-bold text-[#11161a]"
                >
                  خروج
                </button>
              </>
            ) : inVehicle ? (
              <>
                <button
                  type="button"
                  onPointerDown={startFire}
                  onPointerUp={stopFire}
                  onPointerCancel={stopFire}
                  onTouchStart={startFire}
                  onTouchEnd={stopFire}
                  onTouchCancel={stopFire}
                  className={`w-14 h-14 rounded-full border-2 text-[11px] font-bold text-white flex items-center justify-center touch-none ${
                    mobileFiringActive
                      ? 'bg-[#ff4b3a] border-white'
                      : 'bg-[#c93b32] border-white/60'
                  }`}
                >
                  شلیک
                </button>
                <button
                  onClick={() => {
                    const next = !mobileAdsActive;
                    setMobileAdsActive(next);
                    onMobileAiming(next);
                  }}
                  className={`w-12 h-12 rounded-full border text-[10px] font-bold self-center justify-self-center ${
                    mobileAdsActive
                      ? 'bg-[#e0a854] border-white text-[#11161a]'
                      : 'bg-[#1a252d]/92 border-[#e0a854]/65 text-[#e0a854]'
                  }`}
                >
                  نشانه
                </button>
                <button
                  onClick={onHornVehicle}
                  className="w-12 h-12 rounded-full bg-[#4fa287] border border-white/40 text-[10px] font-bold text-[#0e1513] flex items-center justify-center gap-0.5"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  بوق
                </button>
                <button
                  onClick={onToggleVehicleEngine}
                  className={`w-12 h-12 rounded-full border text-[10px] font-bold ${
                    player.vehicleEngineOn
                      ? 'bg-[#1f332c] border-[#4fa287]/70 text-[#6bd0b0]'
                      : 'bg-[#33211b] border-[#d96a53]/70 text-[#f1a08e]'
                  }`}
                >
                  {player.vehicleEngineOn ? 'خاموش' : 'روشن'}
                </button>
                {player.controlMode === 'boat' && (
                  <button
                    onClick={onVehicleSpecialAction}
                    className="col-span-2 py-1.5 rounded-full bg-[#24434e] border border-[#5ec2db] text-[10px] font-bold text-[#8be3fa]"
                  >
                    نمونه‌برداری رسوب
                  </button>
                )}
                <button
                  onClick={onExitVehicle}
                  className="col-span-2 py-2 rounded-full bg-[#c89143] border border-white/45 text-[10px] font-bold text-[#11161a]"
                >
                  خروج
                </button>
              </>
            ) : player.combatMode ? (
              <>
                <button
                  type="button"
                  onPointerDown={startFire}
                  onPointerUp={stopFire}
                  onPointerCancel={stopFire}
                  onTouchStart={startFire}
                  onTouchEnd={stopFire}
                  onTouchCancel={stopFire}
                  className={`w-14 h-14 rounded-full border-2 text-[11px] font-bold text-white flex items-center justify-center touch-none ${
                    mobileFiringActive
                      ? 'bg-[#ff4b3a] border-white'
                      : 'bg-[#c93b32] border-white/60'
                  }`}
                >
                  شلیک
                </button>
                <button
                  onClick={() => {
                    const next = !mobileAdsActive;
                    setMobileAdsActive(next);
                    onMobileAiming(next);
                  }}
                  className={`w-12 h-12 rounded-full border text-[10px] font-bold ${
                    mobileAdsActive
                      ? 'bg-[#e0a854] border-white text-[#11161a]'
                      : 'bg-[#1a252d]/92 border-[#e0a854]/65 text-[#e0a854]'
                  }`}
                >
                  نشانه
                </button>
                <button
                  onClick={onReloadWeapon}
                  className="w-12 h-12 rounded-full bg-[#11171c]/90 border border-white/25 text-[10px] font-semibold text-[#f0ede6]"
                >
                  خشاب ({player.weaponMagAmmo})
                </button>
                <button
                  onClick={onCycleWeapon}
                  className="w-12 h-12 rounded-full bg-[#1d2830]/92 border border-white/25 text-[10px] font-semibold text-[#e0a854]"
                >
                  سلاح بعد
                </button>
                <button
                  onClick={() => {
                    setMobileAdsActive(false);
                    onMobileAiming(false);
                    onMobileFiring(false);
                    onToggleCombatMode();
                  }}
                  className="col-span-2 py-1.5 rounded-full bg-[#c89143] border border-white/45 text-[10px] font-bold text-[#11161a]"
                >
                  ابزار زمین‌شناسی
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onOpenPanel('backpack')}
                  className="w-12 h-12 rounded-full bg-[#11171c]/92 border border-[#c89143]/70 text-[#e0a854] flex items-center justify-center"
                  aria-label="کوله‌پشتی تجهیزات"
                >
                  <Backpack className="w-4 h-4" />
                </button>
                <button
                  onClick={onToggleCombatMode}
                  className="w-12 h-12 rounded-full bg-[#2e1818]/92 border border-[#e06154]/70 text-[10px] font-bold text-[#ffb6ad]"
                >
                  سلاح
                </button>
                <button
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    setSprintHeld(true);
                    onMobileSprint(true);
                  }}
                  onTouchEnd={(e) => {
                    e.stopPropagation();
                    setSprintHeld(false);
                    onMobileSprint(false);
                  }}
                  onTouchCancel={() => {
                    setSprintHeld(false);
                    onMobileSprint(false);
                  }}
                  className={`w-12 h-12 rounded-full border text-[10px] font-semibold flex items-center justify-center ${
                    sprintHeld
                      ? 'bg-[#c89143] border-white/45 text-[#11161a]'
                      : 'bg-[#11171c]/90 border-white/22 text-[#f0ede6]'
                  }`}
                >
                  دویدن
                </button>
                <button
                  onClick={onInteract}
                  className="w-12 h-12 rounded-full bg-[#c89143] border border-white/45 text-[10px] font-bold text-[#11161a] flex items-center justify-center"
                >
                  تعامل
                </button>
                <button
                  onClick={() => {
                    setCrouchActive((c) => !c);
                    onMobileCrouch();
                  }}
                  className={`w-12 h-12 rounded-full border text-[10px] font-semibold flex items-center justify-center ${
                    crouchActive
                      ? 'bg-[#c89143] border-white/45 text-[#11161a]'
                      : 'bg-[#11171c]/90 border-white/22 text-[#f0ede6]'
                  }`}
                >
                  خم
                </button>
                <button
                  onClick={onMobileJump}
                  className="w-12 h-12 rounded-full bg-[#11171c]/90 border border-white/22 text-[10px] font-semibold text-[#f0ede6]"
                >
                  پرش
                </button>
                {pulseBlasterTier > 0 && (
                  <button
                    onClick={onTriggerDefensePulse}
                    className="col-span-2 py-2 rounded-full bg-[#24434e] border border-[#5ec2db] text-[10px] font-bold text-[#8be3fa] flex items-center justify-center gap-1"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    پالس دفاعی
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function VitalBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="w-10 text-[#b9c3cb] whitespace-nowrap">{label}</span>
      <div className="flex-1 h-1.5 bg-white/12 rounded overflow-hidden">
        <div
          className="h-full rounded transition-all duration-150"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-6 text-left font-mono-tech text-[10px] text-[#ece9e1]">{pct}</span>
    </div>
  );
}
