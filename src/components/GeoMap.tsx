import { useRef, useState } from 'react';
import { MapPin, Plus, Minus, RotateCcw, Trash2 } from 'lucide-react';
import { FAULT_LINES, OUTCROPS } from '../data/geology';
import { WORLD_LOCATIONS } from '../data/worldLocations';
import { FACTION_PALETTE } from '../game/combatAndAir';
import { AIRPORT_POS, BASE_HELIPAD_POS, LAKE_CENTER, riverCenterX, ROAD_SEGMENTS } from '../game/terrain';
import { FACTION_CAMPS } from '../game/worldPopulation';
import type {
  CollectedSample,
  DrillHole,
  GeophysicalReading,
  MapWaypoint,
  PlayerSnapshot,
  StructuralMeasurement,
} from '../types/game';

interface GeoMapProps {
  player: PlayerSnapshot;
  samples: CollectedSample[];
  measurements: StructuralMeasurement[];
  inspectedOutcropIds: string[];
  discoveredLocationIds: string[];
  waypoints: MapWaypoint[];
  geophysicsReadings?: GeophysicalReading[];
  drillHoles?: DrillHole[];
  capturedCampIds?: string[];
  onFastTravel: (x: number, z: number, label: string) => void;
  onAddWaypointHere: () => void;
  onDeleteWaypoint: (id: string) => void;
}

const WORLD_MIN = -1150;
const WORLD_MAX = 1150;
const WORLD_SPAN = WORLD_MAX - WORLD_MIN;
const SVG_W = 680;
const SVG_H = 560;

function toMapX(x: number): number {
  return ((x - WORLD_MIN) / WORLD_SPAN) * SVG_W;
}
function toMapY(z: number): number {
  return ((z - WORLD_MIN) / WORLD_SPAN) * SVG_H;
}

export function GeoMap({
  player,
  samples,
  measurements,
  inspectedOutcropIds,
  discoveredLocationIds,
  waypoints,
  geophysicsReadings = [],
  drillHoles = [],
  capturedCampIds = [],
  onFastTravel,
  onAddWaypointHere,
  onDeleteWaypoint,
}: GeoMapProps) {
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [showInterpreted, setShowInterpreted] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showGeophysics, setShowGeophysics] = useState(true);

  const riverPoints: string[] = [];
  for (let z = -520; z <= 620; z += 18) {
    riverPoints.push(`${toMapX(riverCenterX(z)).toFixed(1)},${toMapY(z).toFixed(1)}`);
  }

  const discSet = new Set(discoveredLocationIds);
  const discoveredLocs = WORLD_LOCATIONS.filter((loc) => loc.initiallyDiscovered || discSet.has(loc.id));
  const sampledIds = new Set(samples.map((s) => s.outcropId));
  const measuredMap = new Map(measurements.map((m) => [m.outcropId, m]));

  const viewW = SVG_W / zoom;
  const viewH = SVG_H / zoom;
  const vbX = (SVG_W - viewW) / 2 + pan.x;
  const vbY = (SVG_H - viewH) / 2 + pan.y;

  const handlePointerDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const scale = 1 / zoom;
    const dx = (e.clientX - dragRef.current.x) * scale * 1.1;
    const dy = (e.clientY - dragRef.current.y) * scale * 1.1;
    setPan({ x: dragRef.current.px - dx, y: dragRef.current.py - dy });
  };
  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div dir="rtl" className="flex flex-col lg:flex-row gap-4">
      <div className="flex-1 flex flex-col gap-2 min-w-0">
        {/* نوار کنترل لایه‌ها و بزرگ‌نمایی */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowRoads((v) => !v)}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                showRoads
                  ? 'bg-[#c89143]/25 border-[#c89143] text-[#f5f2eb]'
                  : 'bg-[#192128] border-white/12 text-[#98a2aa]'
              }`}
            >
              راه‌ها و مسیرها
            </button>
            <button
              onClick={() => setShowInterpreted((v) => !v)}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                showInterpreted
                  ? 'bg-[#4fa287]/25 border-[#4fa287] text-[#f5f2eb]'
                  : 'bg-[#192128] border-white/12 text-[#98a2aa]'
              }`}
            >
              مناطق زمین‌شناسی
            </button>
            <button
              onClick={() => setShowGeophysics((v) => !v)}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                showGeophysics
                  ? 'bg-[#4ea8bf]/25 border-[#4ea8bf] text-[#f5f2eb]'
                  : 'bg-[#192128] border-white/12 text-[#98a2aa]'
              }`}
            >
              ژئوفیزیک ({geophysicsReadings.length})
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoom((z) => Math.min(5.5, z * 1.4))}
              className="p-1.5 rounded bg-[#192128] hover:bg-[#23303a] border border-white/12 cursor-pointer"
              title="بزرگ‌نمایی"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.85, z / 1.4))}
              className="p-1.5 rounded bg-[#192128] hover:bg-[#23303a] border border-white/12 cursor-pointer"
              title="کوچک‌نمایی"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(2.8);
                setPan({
                  x: toMapX(player.x) - SVG_W / 2,
                  y: toMapY(player.z) - SVG_H / 2,
                });
              }}
              className="px-2 py-1 rounded bg-[#192128] hover:bg-[#23303a] border border-white/12 cursor-pointer text-[11px]"
              title="تمرکز روی موقعیت شما"
            >
              من
            </button>
            <button
              onClick={() => {
                setZoom(1.0);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1.5 rounded bg-[#192128] hover:bg-[#23303a] border border-white/12 cursor-pointer"
              title="بازنشانی نمای نقشه"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* نقشه برداری بزرگ‌مقیاس قابل جابجایی و زوم */}
        <div
          className="bg-[#141b20] border border-white/12 rounded overflow-hidden cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.85, Math.min(5.5, z * (e.deltaY < 0 ? 1.15 : 0.87))));
          }}
        >
          <svg viewBox={`${vbX} ${vbY} ${viewW} ${viewH}`} className="w-full h-auto block select-none">
            <defs>
              <pattern id="geoGridLarge" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="0.8" />
              </pattern>
            </defs>
            <rect width={SVG_W} height={SVG_H} fill="#182026" />
            <rect width={SVG_W} height={SVG_H} fill="url(#geoGridLarge)" />

            {/* پهنه‌های کلان جغرافیایی (رشته‌کوه، بیابان، فلات، جنگل، دریا) */}
            {showInterpreted && (
              <>
                <rect x={toMapX(-1150)} y={toMapY(-1150)} width={toMapX(-100) - toMapX(-1150)} height={toMapY(-80) - toMapY(-1150)} fill="rgba(116,120,128,0.16)" />
                <ellipse cx={toMapX(430)} cy={toMapY(210)} rx={105} ry={100} fill="rgba(205,172,115,0.16)" />
                <ellipse cx={toMapX(-320)} cy={toMapY(330)} rx={80} ry={70} fill="rgba(164,113,82,0.18)" />
                <ellipse cx={toMapX(15)} cy={toMapY(260)} rx={65} ry={58} fill="rgba(68,112,62,0.22)" />
                <ellipse cx={toMapX(0)} cy={toMapY(-62)} rx={32} ry={22} fill="rgba(186,98,52,0.22)" />
                {/* دریا و خط ساحلی شرقی */}
                <rect x={toMapX(620)} y={0} width={SVG_W - toMapX(620)} height={SVG_H} fill="rgba(52,126,150,0.34)" />
              </>
            )}

            {/* برچسب‌های منطقه‌ای کلان */}
            <text x={toMapX(-360)} y={toMapY(-460)} fill="#9fa9b3" fontSize="9.5" fontFamily="Vazirmatn" textAnchor="middle">
              کوهستان قزوین (غرب و شمال)
            </text>
            <text x={toMapX(430)} y={toMapY(380)} fill="#dbc08f" fontSize="9.5" fontFamily="Vazirmatn" textAnchor="middle">
              حوضه بیابانی شرق
            </text>
            <text x={toMapX(-330)} y={toMapY(460)} fill="#d1a084" fontSize="9.5" fontFamily="Vazirmatn" textAnchor="middle">
              فلات سنگی و دره فسیل‌ها
            </text>
            <text x={toMapX(15)} y={toMapY(385)} fill="#8fc288" fontSize="9.5" fontFamily="Vazirmatn" textAnchor="middle">
              جنگل جنوب
            </text>
            <text x={toMapX(820)} y={toMapY(0)} fill="#7fd0e6" fontSize="10" fontFamily="Vazirmatn" textAnchor="middle">
              ساحل شرق
            </text>

            {/* شبکه راه‌ها و مسیرهای خاکی اکتشاف */}
            {showRoads &&
              ROAD_SEGMENTS.map((s, idx) => (
                <line
                  key={idx}
                  x1={toMapX(s.ax)}
                  y1={toMapY(s.az)}
                  x2={toMapX(s.bx)}
                  y2={toMapY(s.bz)}
                  stroke="#c8b493"
                  strokeOpacity="0.65"
                  strokeWidth={Math.max(1.2, 2.1 / Math.sqrt(zoom))}
                  strokeDasharray="4 2"
                />
              ))}

            {/* رودخانه پیوسته و دریاچه بزرگ شرقی */}
            <polyline
              points={riverPoints.join(' ')}
              fill="none"
              stroke="#5bbad4"
              strokeWidth={Math.max(2.0, 3.8 / Math.sqrt(zoom))}
              strokeLinecap="round"
            />
            <ellipse
              cx={toMapX(LAKE_CENTER.x)}
              cy={toMapY(LAKE_CENTER.z)}
              rx={(LAKE_CENTER.rx / WORLD_SPAN) * SVG_W}
              ry={(LAKE_CENTER.rz / WORLD_SPAN) * SVG_H}
              fill="rgba(59,134,152,0.72)"
              stroke="#7fd0e6"
              strokeWidth="1"
            />

            {/* گسل‌های شناخته شده */}
            {FAULT_LINES.map((f) => (
              <polyline
                key={f.id}
                points={f.points.map(([x, z]) => `${toMapX(x)},${toMapY(z)}`).join(' ')}
                fill="none"
                stroke={f.type === 'گسل راندگی' ? '#d96a53' : '#e0c068'}
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
            ))}

            {/* ایستگاه‌های ژئوفیزیک برداشت‌شده */}
            {showGeophysics &&
              geophysicsReadings.map((g) => {
                const strong = g.ipChargeabilityMs >= 28 || g.magNt >= 47250;
                return (
                  <circle
                    key={g.id}
                    cx={toMapX(g.x)}
                    cy={toMapY(g.z)}
                    r={strong ? 6 : 3.5}
                    fill={strong ? 'rgba(224,108,72,0.45)' : 'rgba(78,168,191,0.32)'}
                    stroke={strong ? '#eb8665' : '#4ea8bf'}
                    strokeWidth="0.8"
                  />
                );
              })}

            {/* چاه‌های حفاری */}
            {drillHoles.map((dh) => (
              <g key={dh.id} transform={`translate(${toMapX(dh.x)}, ${toMapY(dh.z)})`}>
                <rect x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)" fill="#6bd0b0" stroke="#11161a" strokeWidth="1" />
              </g>
            ))}

            {/* برونزدها (تنها نمونه‌های بررسی/ثبت‌شده با علامت مشخص) */}
            {OUTCROPS.map((oc) => {
              const cx = toMapX(oc.x);
              const cy = toMapY(oc.z);
              const isSampled = sampledIds.has(oc.id);
              const isInspected = inspectedOutcropIds.includes(oc.id);
              const meas = measuredMap.get(oc.id);
              if (!isSampled && !isInspected && Math.hypot(oc.x - player.x, oc.z - player.z) > 120) return null;
              return (
                <g
                  key={oc.id}
                  transform={`translate(${cx}, ${cy})`}
                  className="cursor-pointer"
                  onClick={() => onFastTravel(oc.x + oc.radius + 2.5, oc.z + 2.5, oc.name)}
                >
                  <circle r="3.2" fill={isSampled ? '#4fa287' : '#d2d8dc'} stroke="#11161a" strokeWidth="0.9" />
                  {meas && (
                    <g transform={`rotate(${meas.strikeDeg})`}>
                      <line x1="0" y1="-6" x2="0" y2="6" stroke="#f5f2eb" strokeWidth="1.2" />
                      <line x1="0" y1="0" x2="3.5" y2="0" stroke="#f5f2eb" strokeWidth="1.2" />
                    </g>
                  )}
                </g>
              );
            })}

            {/* تنها مکان‌های کشف‌شده نمایش داده می‌شوند (اکتشاف واقعی!) */}
            {discoveredLocs.map((loc) => (
              <g
                key={loc.id}
                transform={`translate(${toMapX(loc.x)}, ${toMapY(loc.z)})`}
                className="cursor-pointer"
                onClick={() => onFastTravel(loc.x + 4, loc.z + 8, loc.name)}
              >
                <circle r="5.2" fill={loc.category === 'پایگاه' ? '#e0a854' : loc.category === 'معدن' ? '#d96a53' : loc.category === 'آبی' ? '#5fd0e8' : '#7bc9b0'} stroke="#11161a" strokeWidth="1.4" />
                <text y="-8" fill="#f5f2eb" fontSize="8.5" fontFamily="Vazirmatn" textAnchor="middle">
                  {loc.name}
                </text>
              </g>
            ))}

            {/* نقاط مسیر ثبت‌شده با GPS توسط بازیکن */}
            {waypoints.map((wp) => (
              <g
                key={wp.id}
                transform={`translate(${toMapX(wp.gps.x)}, ${toMapY(wp.gps.z)})`}
                className="cursor-pointer"
                onClick={() => onFastTravel(wp.gps.x, wp.gps.z, wp.name)}
              >
                <polygon points="0,-7 4,1 -4,1" fill="#ffd166" stroke="#11161a" strokeWidth="1" />
                <text y="10" fill="#ffd166" fontSize="7.5" fontFamily="Vazirmatn" textAnchor="middle">
                  {wp.name}
                </text>
              </g>
            ))}

            {/* فرودگاه قزوین و سکوهای بالگرد */}
            <g transform={`translate(${toMapX(AIRPORT_POS.x)}, ${toMapY(AIRPORT_POS.z)})`}>
              <rect x="-4" y="-14" width="8" height="28" fill="#2b3138" stroke="#8fd3ff" strokeWidth="1" />
              <text y="-17" fill="#8fd3ff" fontSize="8.5" fontFamily="Vazirmatn" textAnchor="middle">
                فرودگاه قزوین
              </text>
            </g>
            <g transform={`translate(${toMapX(BASE_HELIPAD_POS.x)}, ${toMapY(BASE_HELIPAD_POS.z)})`}>
              <circle r="4.5" fill="#1b3240" stroke="#8fd3ff" strokeWidth="1" />
              <text y="2.5" fill="#8fd3ff" fontSize="6.5" fontWeight="bold" textAnchor="middle">H</text>
            </g>

            {/* پایگاه‌های رقیب و پایگاه‌های فتح‌شده با پرچم تیم ما */}
            {FACTION_CAMPS.map((camp) => {
              const pal = FACTION_PALETTE[camp.factionId];
              const captured = capturedCampIds.includes(camp.id);
              const color = captured ? '#4fa287' : pal.accentHex;
              return (
                <g
                  key={camp.id}
                  transform={`translate(${toMapX(camp.x)}, ${toMapY(camp.z)})`}
                  className="cursor-pointer"
                  onClick={() => onFastTravel(camp.x + 28, camp.z + 28, camp.name)}
                >
                  <polygon points="0,-6.5 6,4.5 -6,4.5" fill={color} stroke="#11161a" strokeWidth="1.2" />
                  <text y="12.5" fill={color} fontSize="7.5" fontFamily="Vazirmatn" textAnchor="middle">
                    {captured ? 'پایگاه ما ✓' : pal.name}
                  </text>
                </g>
              );
            })}

            {/* خودروی ۴×۴، قایق، هواپیما و بالگرد زنده */}
            <rect
              x={toMapX(player.truckPos.x) - 3.5}
              y={toMapY(player.truckPos.z) - 3.5}
              width="7"
              height="7"
              fill="#e0a854"
              stroke="#11161a"
              strokeWidth="1"
            />
            <circle cx={toMapX(player.boatPos.x)} cy={toMapY(player.boatPos.z)} r="3.5" fill="#5fd0e8" stroke="#11161a" strokeWidth="1" />
            <g transform={`translate(${toMapX(player.airplanePos.x)}, ${toMapY(player.airplanePos.z)})`}>
              <circle r="4.2" fill="#f4f1e8" stroke="#11161a" strokeWidth="1" />
              <text y="2.5" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#11161a">✈</text>
            </g>
            <g transform={`translate(${toMapX(player.helicopterPos.x)}, ${toMapY(player.helicopterPos.z)})`}>
              <circle r="4.2" fill="#ffc857" stroke="#11161a" strokeWidth="1" />
              <text y="2.5" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#11161a">H</text>
            </g>

            {/* موقعیت بازیکن */}
            <g transform={`translate(${toMapX(player.x)}, ${toMapY(player.z)}) rotate(${player.headingDeg})`}>
              <polygon points="0,-8 5,6 0,2 -5,6" fill="#ffd166" stroke="#11161a" strokeWidth="1.2" />
            </g>
          </svg>
        </div>

        <div className="text-[11px] text-[#98a2aa]">
          نقاط کشف‌شده: <span className="font-mono-tech text-[#f2efe8]">{discoveredLocs.length}</span> از{' '}
          <span className="font-mono-tech">{WORLD_LOCATIONS.length}</span> — برای کشف مکان‌های جدید در جهان ۲.۴ کیلومتری سفر کنید. (نقشه با درگ و اسکرول قابل جابجایی است.)
        </div>
      </div>

      {/* پنل کناری: نقاط کشف‌شده و نقاط مسیر GPS */}
      <div className="w-full lg:w-64 flex flex-col gap-3 text-xs shrink-0">
        <div className="bg-[#141b20] border border-white/10 rounded p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#ece9e1]">نقاط مسیر GPS</span>
            <button
              onClick={onAddWaypointHere}
              className="px-2 py-1 bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613] rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3 h-3" />
              ثبت اینجا
            </button>
          </div>
          {waypoints.length === 0 ? (
            <div className="text-[11px] text-[#98a2aa]">هنوز نقطه مسیری ثبت نکرده‌اید.</div>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto geo-scroll">
              {waypoints.map((wp) => (
                <div key={wp.id} className="flex items-center justify-between gap-1 bg-[#1b242c] rounded px-2 py-1.5">
                  <button
                    onClick={() => onFastTravel(wp.gps.x, wp.gps.z, wp.name)}
                    className="text-right truncate flex-1 cursor-pointer text-[#f2efe8]"
                  >
                    {wp.name}
                  </button>
                  <button
                    onClick={() => onDeleteWaypoint(wp.id)}
                    className="text-[#98a2aa] hover:text-[#e06c53] cursor-pointer p-0.5"
                    aria-label="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#141b20] border border-white/10 rounded p-3 space-y-1.5">
          <div className="font-bold text-[#ece9e1]">مکان‌های کشف‌شده ({discoveredLocs.length})</div>
          <div className="space-y-1 max-h-52 overflow-y-auto geo-scroll">
            {discoveredLocs.map((loc) => (
              <button
                key={loc.id}
                onClick={() => onFastTravel(loc.x + 4, loc.z + 8, loc.name)}
                className="w-full text-right px-2.5 py-1.5 rounded bg-[#1d262e] hover:bg-[#27343f] text-[#e6e2da] text-[11px] cursor-pointer transition-colors"
              >
                <div className="font-medium truncate">{loc.name}</div>
                <div className="text-[10px] text-[#98a2aa]">{loc.category}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
