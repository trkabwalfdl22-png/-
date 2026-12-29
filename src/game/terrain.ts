import * as THREE from 'three';
import type { GeologicalRegionId } from '../types/game';
import { enhanceWaterMaterial, type WorldShaderUniforms } from './shaders';

/** 2.4 km × 2.4 km continuous open-world terrain */
export const WORLD_HALF_SIZE = 1200;
export const PLAYABLE_RADIUS = 1100;
export const WATER_LEVEL = -1.65;

/** Major lake centered southeast of camp, connected to the winding river */
export const LAKE_CENTER = { x: 245, z: 225, rx: 112, rz: 92 };

/** Main Expedition Airfield & Base Camp Helipad coordinates */
export const AIRPORT_POS = { x: 165, z: -95, runwayHalfLen: 72, runwayHalfW: 11 };
export const BASE_HELIPAD_POS = { x: -26, z: 36 };
export const COBALT_CAMP_POS = { x: -345, z: 365 };

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.07;
    amp *= 0.48;
  }
  return value;
}

/** Sharp ridged multifractal noise for Alborz peaks, canyon walls, and fault scarps */
function ridgedFbm(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let prev = 1;
  for (let i = 0; i < octaves; i++) {
    let n = smoothNoise(x * freq, z * freq) * 2 - 1;
    n = 1 - Math.abs(n);
    n = n * n;
    sum += n * amp * prev;
    prev = Math.max(0.25, n);
    freq *= 2.12;
    amp *= 0.5;
  }
  return sum;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Winding river sweeping from the north mountains past base camp into the large eastern lake and south delta */
export function riverCenterX(z: number): number {
  const base = 34 + Math.sin(z * 0.022 + 0.5) * 14 + Math.cos(z * 0.008) * 9;
  // Gentle bend eastwards toward the mountain lake around z = 120..260
  const lakeBend = smoothstep(55, 225, z) * (1 - smoothstep(260, 420, z)) * 185;
  // Continue meandering south from the lake
  const southBend = smoothstep(225, 580, z) * 120;
  return base + lakeBend + southBend * 0.45;
}

export function distanceToRiver(x: number, z: number): number {
  return Math.abs(x - riverCenterX(z));
}

export function lakeDistanceFactor(x: number, z: number): number {
  const dx = (x - LAKE_CENTER.x) / LAKE_CENTER.rx;
  const dz = (z - LAKE_CENTER.z) / LAKE_CENTER.rz;
  return Math.hypot(dx, dz);
}

export function isNavigableWater(x: number, z: number): boolean {
  if (z >= -480 && z <= 580 && distanceToRiver(x, z) < 11.5) return true;
  if (lakeDistanceFactor(x, z) < 0.94) return true;
  if (x > 660 && Math.abs(z) < 620) return true;
  return false;
}

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
}

/** Connected long-distance gravel/off-road expedition road network spanning the entire world */
export const ROAD_SEGMENTS: RoadSegment[] = [
  // Base camp local spurs
  { ax: 0, az: 21, bx: 20, bz: 4, width: 3.8 },
  { ax: 20, az: 4, bx: 65, bz: -45, width: 3.8 },
  { ax: -4, az: 18, bx: -54, bz: 8, width: 3.8 },
  { ax: -2, az: 16, bx: -4, bz: -60, width: 3.8 },
  // Camp -> Mountain Settlement -> Active Open-Pit Mine
  { ax: -54, az: 8, bx: -195, bz: 82, width: 4.8 },
  { ax: -195, az: 82, bx: -310, bz: -80, width: 5.2 },
  { ax: -310, az: -80, bx: -380, bz: -260, width: 5.8 },
  // Camp -> Rocky Plateau & Fossil Canyon (SW)
  { ax: -195, az: 82, bx: -260, bz: 320, width: 4.6 },
  { ax: -260, az: 320, bx: -420, bz: 430, width: 4.4 },
  // Camp -> Forest -> Lake Research Pier (SE)
  { ax: 0, az: 28, bx: 45, bz: 155, width: 4.6 },
  { ax: 45, az: 155, bx: 155, bz: 180, width: 4.8 },
  // Abandoned Adit -> Airfield -> Historic Mining District -> Coastal Outpost (NE/E)
  { ax: 65, az: -45, bx: 165, bz: -95, width: 4.8 },
  { ax: 165, az: -95, bx: 220, bz: -165, width: 4.6 },
  { ax: 220, az: -165, bx: 350, bz: -280, width: 5.0 },
  { ax: 350, az: -280, bx: 590, bz: -140, width: 4.8 },
  // Lake Pier -> Desert Research Outpost -> Salt Flats (E/SE)
  { ax: 260, az: 130, bx: 410, bz: 25, width: 4.6 },
  { ax: 410, az: 25, bx: 460, bz: 275, width: 4.8 },
  { ax: 410, az: 25, bx: 610, bz: -20, width: 4.8 },
];

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0;
  return Math.hypot(px - (ax + t * abx), pz - (az + t * abz));
}

export function roadFactor(x: number, z: number): number {
  let best = 0;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const d = distToSegment(x, z, s.ax, s.az, s.bx, s.bz);
    const f = 1 - smoothstep(s.width * 0.45, s.width * 1.35, d);
    if (f > best) best = f;
  }
  return best;
}

/** Deterministic continuous elevation model for all 15 interconnected regions */
export function terrainHeightAt(x: number, z: number): number {
  // Regional biome weights
  const desertW = smoothstep(230, 440, x) * smoothstep(-140, 120, z) * (1 - smoothstep(560, 720, x));
  const plateauW = smoothstep(-110, -240, x) * smoothstep(120, 260, z);
  const mountainW = smoothstep(-120, -480, x) + smoothstep(-160, -460, z) * 0.85;
  const coastW = smoothstep(580, 760, x);

  // Base undulating geology
  let h =
    fbm(x * 0.0085, z * 0.0085, 4) * 14.5 +
    ridgedFbm(x * 0.011 + 3.2, z * 0.011 - 1.9, 3) * 8.4 +
    fbm(x * 0.04 + 11.4, z * 0.04 - 7.1, 2) * 1.8;

  // Fine erosion gullies on foothills
  const erosion = Math.abs(fbm(x * 0.065 + 2.1, z * 0.065 + 5.7, 2)) * 1.25;
  h -= erosion * (1 - desertW * 0.65);

  // 1. Near camp & classic inner ridges (preserve original local topography cleanly)
  const localWestRise = smoothstep(-28, -110, x) * (1 - smoothstep(-130, -220, x)) * 12;
  const northRise =
    z < -22 ? smoothstep(-22, -115, z) * (14 + ridgedFbm(x * 0.016 + 5, z * 0.016, 4) * 16) : 0;
  const neAditBench = smoothstep(32, 92, x) * smoothstep(-8, -75, z) * (1 - smoothstep(140, 240, x)) * 11;
  const southHighland = smoothstep(42, 130, z) * (1 - smoothstep(260, 420, z)) * 5.5;
  h += localWestRise + northRise + neAditBench + southHighland;

  // 2. Vast Outer Mountain Ranges (Alborz North/West)
  if (mountainW > 0.01) {
    h += Math.min(1.6, mountainW) * (24 + ridgedFbm(x * 0.0065, z * 0.0065, 4) * 58);
  }

  // 3. Rocky Stratified Plateaus & Deep Valleys (SW)
  if (plateauW > 0.01) {
    const rawMesa = 22 + fbm(x * 0.006, z * 0.006, 3) * 14;
    const terraced = Math.floor(rawMesa / 7.5) * 7.5 + smoothstep(0.25, 0.75, (rawMesa % 7.5) / 7.5) * 7.5;
    h = h * (1 - plateauW * 0.85) + terraced * (plateauW * 0.85);
  }

  // 4. Desert Basins, Wind Dunes & Salt Flats (E/SE)
  if (desertW > 0.01) {
    const dunes = Math.sin((x * 0.06 + z * 0.025) + fbm(x * 0.02, z * 0.02, 2) * 2.5) * 2.4;
    const flatSalt = 2.8 + dunes;
    h = h * (1 - desertW * 0.82) + flatSalt * (desertW * 0.82);
  }

  // 5. Coastal Shoreline sloping cleanly to sea level on the far east
  if (coastW > 0.01) {
    const seaFloor = -5.2 + fbm(x * 0.02, z * 0.02, 2) * 1.1;
    h = h * (1 - coastW) + seaFloor * coastW;
  }

  // 6. Sweeping Alborz Outer Horizon Rim (only far past 920m — NO cramped walls!)
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 920) {
    const rim = smoothstep(920, 1185, distFromCenter);
    h += rim * (55 + ridgedFbm(x * 0.009, z * 0.009, 4) * 54) * (1 - coastW * 0.85);
  }

  // 7. Continuous winding river channel from z = -560 to z = +640
  const rDist = distanceToRiver(x, z);
  const riverWidth = 9.5 + Math.sin(z * 0.055) * 2.2;
  if (rDist < riverWidth + 18 && z > -540 && z < 640) {
    const carve = 1 - smoothstep(riverWidth * 0.48, riverWidth + 15, rDist);
    const channelFloor = -3.35 + Math.sin(z * 0.04) * 0.2;
    h = h * (1 - carve) + channelFloor * carve;
  }

  // 8. Large Navigable Mountain Lake (SE)
  const lDist = lakeDistanceFactor(x, z);
  if (lDist < 1.32) {
    const lCarve = 1 - smoothstep(0.65, 1.3, lDist);
    const lakeFloor = -4.6 + fbm(x * 0.03, z * 0.03, 2) * 0.6;
    h = h * (1 - lCarve) + lakeFloor * lCarve;
  }

  // 9. Flatten major functional hubs so buildings, labs, vehicles, and settlements sit flush
  const flattenTo = (cx: number, cz: number, innerR: number, outerR: number, targetY: number) => {
    const d = Math.hypot(x - cx, z - cz);
    const b = 1 - smoothstep(innerR, outerR, d);
    if (b > 0) h = h * (1 - b) + targetY * b;
  };

  flattenTo(0, 21, 22, 46, 1.85);            // Main Expedition Base Camp, Helipad & Enterable Lab
  flattenTo(-26, 36, 10, 20, 1.85);          // Base Camp Helipad Apron
  flattenTo(-32, -50, 8, 18, 14.5);          // Ridge Research Station
  flattenTo(65, -45, 11, 24, 10.6);          // Classic Mine Adit
  flattenTo(-195, 82, 22, 46, 12.2);         // Mountain Settlement
  flattenTo(-380, -260, 38, 72, 24.5);       // Active Open-Pit Mining District
  flattenTo(350, -280, 26, 52, 16.0);        // Abandoned Mining District & Red Talon Camp
  flattenTo(-472, 192, 18, 34, 18.2);        // Goldveil Cartel Western Valley Camp
  flattenTo(-345, 365, 22, 38, 22.0);        // Cobalt Wardens SW Plateau Stronghold
  flattenTo(460, 275, 22, 44, 3.2);          // Desert Research Station & Iron Dune Guard
  flattenTo(132, 182, 16, 32, 1.2);          // Lake Research Camp

  // Flatten Rectangular Expedition Airport Runway & Hangar Apron (165, -95)
  const apDx = Math.abs(x - AIRPORT_POS.x);
  const apDz = Math.abs(z - AIRPORT_POS.z);
  const apRx = Math.max(0, apDx - 32);
  const apRz = Math.max(0, apDz - 82);
  const apDist = Math.hypot(apRx, apRz);
  if (apDist < 26) {
    const ab = 1 - smoothstep(0, 26, apDist);
    h = h * (1 - ab) + 3.4 * ab;
  }

  return h;
}

export function terrainNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 1.2;
  const hL = terrainHeightAt(x - e, z);
  const hR = terrainHeightAt(x + e, z);
  const hD = terrainHeightAt(x, z - e);
  const hU = terrainHeightAt(x, z + e);
  return out.set(hL - hR, 2 * e, hD - hU).normalize();
}

export function getRegionAt(x: number, z: number): GeologicalRegionId {
  if (Math.abs(x - AIRPORT_POS.x) < 42 && Math.abs(z - AIRPORT_POS.z) < 92) return 'airfield';
  if (Math.hypot(x, z - 21) < 48) return 'camp';
  if (Math.hypot(x + 195, z - 82) < 46) return 'settlement';
  if (Math.hypot(x + 380, z + 260) < 76) return 'active_mine';
  if (Math.hypot(x - 350, z + 280) < 58) return 'adit';
  if (Math.hypot(x - 65, z + 45) < 30) return 'adit';
  if (Math.hypot(x - 460, z - 275) < 44) return 'research_station';
  if (Math.hypot(x + 32, z + 50) < 20) return 'research_station';
  if (Math.hypot(x - 132, z - 182) < 28) return 'research_station';
  if (lakeDistanceFactor(x, z) < 1.05) return 'lake';
  if (x > 610) return 'coast';
  if (distanceToRiver(x, z) < 18 && z > -500 && z < 600) return 'river';
  if (z < -36 && x > -26 && x < 50) return 'volcanic';
  if (x > 210 && z > -120 && z < 460) return 'desert';
  if (x < -150 && z > 150) return 'plateau';
  if (z > 130 && Math.abs(x) < 175) return 'forest';
  if (x < -80 || z < -120) return 'mountain';
  return 'highland';
}

// Reusable colors for chunk vertex coloring (zero GC)
const _cGrass = new THREE.Color('#5a6843');
const _cForest = new THREE.Color('#3f5130');
const _cDirt = new THREE.Color('#967f60');
const _cDesert = new THREE.Color('#c9ad7f');
const _cPlateau = new THREE.Color('#a47152');
const _cRoad = new THREE.Color('#b6a489');
const _cRock = new THREE.Color('#5c5954');
const _cStrataWarm = new THREE.Color('#8e7558');
const _cScree = new THREE.Color('#756e62');
const _cGossan = new THREE.Color('#a44d26');
const _cSulfur = new THREE.Color('#baa553');
const _cGravel = new THREE.Color('#736c5e');
const _cCoastSand = new THREE.Color('#c7be9e');
const _cCamp = new THREE.Color('#a69478');
const _cPeakSnow = new THREE.Color('#cfd3d8');
const _cTmp = new THREE.Color();
const _nTmp = new THREE.Vector3();

/** Computes authentic geological biome vertex color at (x, y, z) */
export function terrainColorAt(x: number, y: number, z: number, out = _cTmp): THREE.Color {
  terrainNormalAt(x, z, _nTmp);
  const slope = 1 - Math.max(0, Math.min(1, _nTmp.y));
  const desertW = smoothstep(210, 420, x) * smoothstep(-150, 120, z);
  const plateauW = smoothstep(-120, -240, x) * smoothstep(130, 260, z);
  const forestW = smoothstep(110, 190, z) * (1 - smoothstep(140, 230, Math.abs(x)));
  const moisture = smoothstep(0.05, 0.72, 1 - distanceToRiver(x, z) / 55);
  const elevFactor = smoothstep(6, 38, y);

  // Base cover
  out.copy(_cDirt).lerp(_cGrass, Math.max(0.12, moisture * 0.75) * (1 - elevFactor * 0.65));
  if (forestW > 0.02) out.lerp(_cForest, forestW * 0.62);
  if (desertW > 0.02) out.lerp(_cDesert, desertW * 0.88);
  if (plateauW > 0.02) out.lerp(_cPlateau, plateauW * 0.72);

  // Exposed stratified cliffs
  const strataWave = 0.5 + 0.5 * Math.sin(y * 1.15 + fbm(x * 0.025, z * 0.025, 2) * 2.4);
  const rockMix = smoothstep(0.11, 0.31, slope) * 0.9 + smoothstep(24, 52, y) * 0.45;
  if (rockMix > 0.02) {
    const rockTone = strataWave > 0.58 ? _cStrataWarm : strataWave > 0.25 ? _cRock : _cScree;
    out.lerp(rockTone, Math.min(1, rockMix));
  }

  // High Alborz snow/frost peaks
  if (y > 46 && slope < 0.42) {
    out.lerp(_cPeakSnow, smoothstep(46, 72, y) * 0.72);
  }

  // Hydrothermal gossan & sulfur alteration halos
  const gossanDist = Math.hypot(x + 4, z + 60);
  if (gossanDist < 42) {
    out.lerp(_cGossan, Math.min(0.88, 1 - smoothstep(9, 40, gossanDist)));
  }
  const sulfurDist = Math.hypot(x - 22, z + 68);
  if (sulfurDist < 28) {
    out.lerp(_cSulfur, (1 - smoothstep(5, 26, sulfurDist)) * 0.78);
  }

  // River/lake cobble shores & coastal beach sand
  const rDist = distanceToRiver(x, z);
  if (rDist < 17 && z > -530 && z < 630) {
    out.lerp(_cGravel, (1 - smoothstep(5.5, 16, rDist)) * 0.85);
  }
  const lDist = lakeDistanceFactor(x, z);
  if (lDist < 1.12 && lDist > 0.78) {
    out.lerp(_cCoastSand, 0.55);
  }
  if (x > 575 && y < 3.5) {
    out.lerp(_cCoastSand, smoothstep(575, 650, x) * 0.85);
  }

  // Camp & roads
  const campDist = Math.hypot(x, z - 21);
  if (campDist < 30) out.lerp(_cCamp, (1 - smoothstep(14, 28, campDist)) * 0.7);
  const rf = roadFactor(x, z);
  if (rf > 0.05 && rDist > 6.5 && lDist > 0.96) {
    out.lerp(_cRoad, rf * 0.65);
  }

  const micro = 0.91 + 0.18 * smoothNoise(x * 0.14, z * 0.14);
  out.multiplyScalar(micro);
  return out;
}

/** Creates the vast river + eastern mountain lake + coastal sea water surface */
export function createWaterSystem(
  waterNormal?: THREE.Texture,
  worldUniforms?: WorldShaderUniforms
): THREE.Group {
  const group = new THREE.Group();
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const ctx = waterCanvas.getContext('2d')!;
  ctx.fillStyle = '#24525d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 620; i++) {
    const wx = Math.random() * 256;
    const wy = Math.random() * 256;
    const ww = 10 + Math.random() * 34;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(170,224,234,0.18)' : 'rgba(12,34,42,0.26)';
    ctx.fillRect(wx, wy, ww, 2 + Math.random() * 2.2);
  }
  const tex = new THREE.CanvasTexture(waterCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 48);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x2c788a,
    roughness: 0.1,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
  });

  if (waterNormal && worldUniforms) {
    enhanceWaterMaterial(mat, waterNormal, worldUniforms);
  }

  // 1. Long Continuous Winding River Ribbon (-520 to +620)
  const segsZ = 160;
  const segsX = 10;
  const width = 21;
  const zStart = -520;
  const zEnd = 620;
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const vz = iz / segsZ;
    const z = zStart + (zEnd - zStart) * vz;
    const cx = riverCenterX(z);
    for (let ix = 0; ix <= segsX; ix++) {
      const vx = ix / segsX;
      positions.push(cx + (vx - 0.5) * width, WATER_LEVEL, z);
      uvs.push(vx * 2, vz * 40);
    }
  }
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * (segsX + 1) + ix;
      const b = a + 1;
      const c = a + (segsX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const river = new THREE.Mesh(geo, mat);
  river.name = 'river_water';
  group.add(river);

  // 2. Large Navigable Eastern Mountain Lake (radial rings for smooth wave displacement)
  const lakeGeo = new THREE.RingGeometry(0.001, 1, 56, 12);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(lakeGeo, mat);
  lake.scale.set(LAKE_CENTER.rx * 1.06, 1, LAKE_CENTER.rz * 1.06);
  lake.position.set(LAKE_CENTER.x, WATER_LEVEL, LAKE_CENTER.z);
  lake.name = 'lake_water';
  group.add(lake);

  // 3. Far Eastern Coastal Sea (subdivided for subtle ocean wave swells)
  const seaGeo = new THREE.PlaneGeometry(760, 2400, 24, 48);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, mat);
  sea.position.set(960, WATER_LEVEL, 0);
  sea.name = 'coastal_sea';
  group.add(sea);

  return group;
}
