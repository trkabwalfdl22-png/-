import { useState } from 'react';
import { Maximize2, Minus, Plus, Info } from 'lucide-react';
import { LAKE_CENTER, riverCenterX, ROAD_SEGMENTS, AIRPORT_POS } from '../game/terrain';
import type { PlayerSnapshot, RadarEntity } from '../types/game';

interface LiveMinimapProps {
  player: PlayerSnapshot;
  isTouch: boolean;
  onOpenFullMap: () => void;
}

const ZOOM_RANGES = [105, 175, 270] as const;

export function LiveMinimap({ player, isTouch, onOpenFullMap }: LiveMinimapProps) {
  const [zoomIdx, setZoomIdx] = useState(1);
  const [showLegend, setShowLegend] = useState(false);

  const rangeM = ZOOM_RANGES[zoomIdx];
  const size = isTouch ? 120 : 148;
  const half = size / 2;
  const r = half - 5;
  const scale = r / rangeM;

  // Player basis on XZ plane (camera looks along [-sin(yaw), -cos(yaw)])
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw);
  const rz = -Math.sin(player.yaw);

  const toRadar = (wx: number, wz: number): [number, number] => {
    const vx = wx - player.x;
    const vz = wz - player.z;
    const localR = vx * rx + vz * rz;
    const localF = vx * fx + vz * fz;
    return [half + localR * scale, half - localF * scale];
  };

  // Sample river segments near player
  const riverPts: string[] = [];
  const zMin = Math.max(-520, Math.floor((player.z - rangeM * 1.4) / 24) * 24);
  const zMax = Math.min(620, Math.ceil((player.z + rangeM * 1.4) / 24) * 24);
  for (let z = zMin; z <= zMax; z += 24) {
    const [px, py] = toRadar(riverCenterX(z), z);
    riverPts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }

  // Airport runway corners projected onto radar
  const runwayPts = [
    toRadar(AIRPORT_POS.x - 10, AIRPORT_POS.z - 72),
    toRadar(AIRPORT_POS.x + 10, AIRPORT_POS.z - 72),
    toRadar(AIRPORT_POS.x + 10, AIRPORT_POS.z + 72),
    toRadar(AIRPORT_POS.x - 10, AIRPORT_POS.z + 72),
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  const [lakeX, lakeY] = toRadar(LAKE_CENTER.x, LAKE_CENTER.z);

  // North marker angle on radar rim
  const northX = half + Math.sin(player.yaw) * (r - 2);
  const northY = half - Math.cos(player.yaw) * (r - 2);

  const renderEntitySymbol = (e: RadarEntity) => {
    const [ex, ey] = toRadar(e.x, e.z);
    const d = Math.hypot(ex - half, ey - half);
    if (d > r - 3) {
      // Clamp vital markers (airport, camp, aircraft, helicopter) to rim edge
      if (e.kind !== 'camp' && e.kind !== 'airport' && e.kind !== 'aircraft' && e.kind !== 'helicopter') {
        return null;
      }
      const clScale = (r - 5) / Math.max(0.001, d);
      const cx = half + (ex - half) * clScale;
      const cy = half + (ey - half) * clScale;
      return (
        <circle
          key={e.id}
          cx={cx}
          cy={cy}
          r={2.5}
          fill={e.color ?? '#e0a854'}
          fillOpacity={0.75}
          stroke="#0c1115"
          strokeWidth={0.8}
        />
      );
    }

    if (e.kind === 'enemy') {
      return (
        <circle
          key={e.id}
          cx={ex}
          cy={ey}
          r={e.hostileState === 'alert' ? 3.8 : 3.0}
          fill={e.hostileState === 'alert' ? '#ff4444' : '#ff9842'}
          stroke="#111"
          strokeWidth={1}
        />
      );
    }
    if (e.kind === 'dinosaur') {
      return (
        <polygon
          key={e.id}
          points={`${ex},${ey - 5.2} ${ex + 4.4},${ey} ${ex},${ey + 5.2} ${ex - 4.4},${ey}`}
          fill={e.color ?? '#f5a623'}
          stroke="#181208"
          strokeWidth={1.1}
        />
      );
    }
    if (e.kind === 'camp') {
      return (
        <polygon
          key={e.id}
          points={`${ex},${ey - 4.8} ${ex + 4.4},${ey + 3.6} ${ex - 4.4},${ey + 3.6}`}
          fill={e.color ?? '#e34234'}
          stroke="#0c1115"
          strokeWidth={1}
        />
      );
    }
    if (e.kind === 'gem') {
      return (
        <rect
          key={e.id}
          x={ex - 2.6}
          y={ey - 2.6}
          width={5.2}
          height={5.2}
          transform={`rotate(45 ${ex} ${ey})`}
          fill="#d47cff"
          stroke="#101519"
          strokeWidth={0.8}
        />
      );
    }
    if (e.kind === 'loot') {
      return (
        <rect
          key={e.id}
          x={ex - 2.6}
          y={ey - 2.6}
          width={5.2}
          height={5.2}
          fill={e.color ?? '#f0c24b'}
          stroke="#101519"
          strokeWidth={0.8}
        />
      );
    }
    if (e.kind === 'aircraft' || e.kind === 'helicopter') {
      return (
        <g key={e.id} transform={`translate(${ex}, ${ey})`}>
          <circle r={4.2} fill="#141c24" stroke={e.color ?? '#ffc857'} strokeWidth={1.2} />
          <text
            y={2.4}
            textAnchor="middle"
            fontSize={6.5}
            fontWeight="bold"
            fill={e.color ?? '#ffc857'}
          >
            {e.kind === 'aircraft' ? '✈' : 'H'}
          </text>
        </g>
      );
    }
    if (e.kind === 'airport' || e.kind === 'helipad') {
      return (
        <rect
          key={e.id}
          x={ex - 3.2}
          y={ey - 3.2}
          width={6.4}
          height={6.4}
          rx={1.5}
          fill="#20475c"
          stroke="#8fd3ff"
          strokeWidth={1}
        />
      );
    }
    if (e.kind === 'settlement') {
      return (
        <rect
          key={e.id}
          x={ex - 2.8}
          y={ey - 2.8}
          width={5.6}
          height={5.6}
          fill="#7ed4b4"
          stroke="#0f1519"
          strokeWidth={0.9}
        />
      );
    }
    return (
      <circle
        key={e.id}
        cx={ex}
        cy={ey}
        r={2.4}
        fill={e.color ?? '#52d6a9'}
        stroke="#0e1418"
        strokeWidth={0.7}
      />
    );
  };

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1 shrink-0 relative">
      <div
        className="rounded-full bg-[#0e1419]/92 border-2 border-[#c89143]/75 relative overflow-hidden"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
          <defs>
            <clipPath id="radarClipCircle">
              <circle cx={half} cy={half} r={r} />
            </clipPath>
          </defs>

          <circle cx={half} cy={half} r={r} fill="#162028" />
          <g clipPath="url(#radarClipCircle)">
            {/* Subtle range rings */}
            <circle cx={half} cy={half} r={r * 0.5} fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <circle cx={half} cy={half} r={r * 0.85} fill="none" stroke="rgba(255,255,255,0.05)" />

            {/* Lake & River */}
            <ellipse
              cx={lakeX}
              cy={lakeY}
              rx={LAKE_CENTER.rx * scale}
              ry={LAKE_CENTER.rz * scale}
              fill="rgba(59,134,152,0.52)"
            />
            {riverPts.length > 1 && (
              <polyline
                points={riverPts.join(' ')}
                fill="none"
                stroke="#4fa8c4"
                strokeWidth={Math.max(2, 11 * scale)}
                strokeOpacity={0.7}
                strokeLinecap="round"
              />
            )}

            {/* Roads */}
            {ROAD_SEGMENTS.map((s, idx) => {
              const [x1, y1] = toRadar(s.ax, s.az);
              const [x2, y2] = toRadar(s.bx, s.bz);
              return (
                <line
                  key={idx}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#9c8a6e"
                  strokeOpacity={0.55}
                  strokeWidth={1.6}
                />
              );
            })}

            {/* Airport Runway */}
            <polygon points={runwayPts} fill="#3c434a" stroke="#d9d6cc" strokeWidth={0.8} />

            {/* World Entities & Scanner-Gated Enemies */}
            {player.radarEntities.map(renderEntitySymbol)}

            {/* Player Forward FOV Wedge */}
            <path
              d={`M ${half} ${half} L ${half - r * 0.36} ${half - r * 0.62} A ${r * 0.7} ${r * 0.7} 0 0 1 ${half + r * 0.36} ${half - r * 0.62} Z`}
              fill="rgba(224,168,84,0.12)"
            />

            {/* Player Triangle strictly pointing UP (radar rotates with camera yaw) */}
            <polygon
              points={`${half},${half - 6} ${half + 4.2},${half + 4.2} ${half},${half + 1.8} ${half - 4.2},${half + 4.2}`}
              fill="#f8f5ec"
              stroke="#0c1115"
              strokeWidth={1.1}
            />
          </g>

          {/* Rotating North Badge */}
          <g transform={`translate(${northX}, ${northY})`}>
            <circle r={6.2} fill="#11171c" stroke="#c89143" strokeWidth={1} />
            <text y={2.5} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#e0a854">
              N
            </text>
          </g>
        </svg>
      </div>

      {/* Compact Minimap Action Controls */}
      <div className="flex items-center gap-1 self-center">
        <button
          onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
          className="w-6 h-6 rounded bg-[#11171c]/92 hover:bg-[#222d36] border border-white/15 flex items-center justify-center text-[#ece9e1] cursor-pointer"
          title="بزرگ‌نمایی رادار"
          aria-label="بزرگ‌نمایی رادار"
        >
          <Plus className="w-3 h-3" />
        </button>
        <button
          onClick={() => setZoomIdx((i) => Math.min(ZOOM_RANGES.length - 1, i + 1))}
          className="w-6 h-6 rounded bg-[#11171c]/92 hover:bg-[#222d36] border border-white/15 flex items-center justify-center text-[#ece9e1] cursor-pointer"
          title="کوچک‌نمایی رادار"
          aria-label="کوچک‌نمایی رادار"
        >
          <Minus className="w-3 h-3" />
        </button>
        <button
          onClick={() => setShowLegend((v) => !v)}
          className="w-6 h-6 rounded bg-[#11171c]/92 hover:bg-[#222d36] border border-white/15 flex items-center justify-center text-[#e0a854] cursor-pointer"
          title="راهنمای علائم رادار"
          aria-label="راهنمای رادار"
        >
          <Info className="w-3 h-3" />
        </button>
        <button
          onClick={onOpenFullMap}
          className="w-6 h-6 rounded bg-[#11171c]/92 hover:bg-[#222d36] border border-white/15 flex items-center justify-center text-[#6bd0b0] cursor-pointer"
          title="نقشه کامل [M]"
          aria-label="نقشه کامل"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>

      {showLegend && (
        <div className="absolute top-full right-0 mt-1 w-44 rounded-md bg-[#11171c]/96 border border-white/15 p-2 text-[10px] text-[#cfd5da] space-y-1 z-30">
          <div className="font-bold text-[#e0a854] mb-1">راهنمای رادار ({rangeM}m)</div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff4444] shrink-0" /> نگهبانان رقیب (محدوده حسگر)
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[#f5a623] shrink-0" /> دایناسور زرهی اردوگاه
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#e34234] shrink-0" /> پایگاه گروه رقیب / غنیمت
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#52d6a9] shrink-0" /> کانی و گوهرهای نادر
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#8fd3ff] shrink-0" /> فرودگاه، بالگرد و خودرو
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#7ed4b4] shrink-0" /> پایگاه IKIU و سکونتگاه‌ها
          </div>
        </div>
      )}
    </div>
  );
}
