import * as THREE from 'three';
import { BRANDING } from '../config/branding';
import { drawPureEmblem, loadPureEmblemCanvas } from './logoUtils';

export interface ProceduralTextures {
  terrainDetail: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  rockDetail: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  corrugatedMetal: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  canvasTent: THREE.CanvasTexture;
  tentNormal: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  barkDetail: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  compassDial: THREE.CanvasTexture;
  xrfScreen: THREE.CanvasTexture;
  flagTexture: THREE.CanvasTexture;
  flagNormal: THREE.CanvasTexture;
  signTexture: THREE.CanvasTexture;
  truckDoorTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Generate tangent-space normal map from a grayscale height canvas using Sobel filter */
function createNormalFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }

  nCtx.putImageData(dst, 0, 0);
  const tex = finalizeTexture(nCanvas, maxAniso, repeatX, repeatY, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Deterministic seamless value noise for crisp procedural PBR maps */
function pHash(x: number, y: number, period: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const n = Math.sin(px * 127.1 + py * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, period: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = pHash(ix, iy, period);
  const b = pHash(ix + 1, iy, period);
  const c = pHash(ix, iy + 1, period);
  const d = pHash(ix + 1, iy + 1, period);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function loadAuthenticLogoIntoCanvas(
  drawCallback: (img: HTMLImageElement) => void,
  onReady: () => void,
  src: string = BRANDING.associationLogoPath
) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawCallback(img);
    onReady();
  };
  img.onerror = () => {
    // Keep procedural fallback emblem if asset is temporarily unavailable
  };
  img.src = src;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Terrain PBR Set (Albedo multiplier + Normal + Roughness) — seamless tileable strata/pebbles/erosion
  const size = 512;
  const [terrC, terrCtx] = makeCanvas(size, size);
  const [terrH, terrHCtx] = makeCanvas(size, size);
  const [terrR, terrRCtx] = makeCanvas(size, size);
  const tImg = terrCtx.createImageData(size, size);
  const thImg = terrHCtx.createImageData(size, size);
  const trImg = terrRCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableNoise(u, v, 8);
      const n2 = tileableNoise(u, v, 16);
      const n3 = tileableNoise(u, v, 32);
      const n4 = tileableNoise(u, v, 64);
      const hVal = n1 * 0.42 + n2 * 0.28 + n3 * 0.18 + n4 * 0.12;
      const crack = Math.abs(Math.sin((u * 3 + v * 0.6 + n2 * 0.35) * Math.PI * 2));
      const height = Math.max(0, Math.min(1, hVal * 0.85 + (crack < 0.08 ? -0.18 : 0.08)));

      // Subtle warm-neutral detail multiplier preserving terrain vertex colors
      const shade = Math.round(168 + height * 78 + (n4 - 0.5) * 26);
      const idx = (y * size + x) * 4;
      tImg.data[idx] = Math.max(105, Math.min(250, shade));
      tImg.data[idx + 1] = Math.max(102, Math.min(247, shade - 3));
      tImg.data[idx + 2] = Math.max(96, Math.min(240, shade - 8));
      tImg.data[idx + 3] = 255;

      const hv = Math.round(height * 255);
      thImg.data[idx] = hv;
      thImg.data[idx + 1] = hv;
      thImg.data[idx + 2] = hv;
      thImg.data[idx + 3] = 255;

      // Roughness: pebbles slightly smoother than dusty hollows
      const rv = Math.round(210 + (1 - height) * 40);
      trImg.data[idx] = rv;
      trImg.data[idx + 1] = rv;
      trImg.data[idx + 2] = rv;
      trImg.data[idx + 3] = 255;
    }
  }
  terrCtx.putImageData(tImg, 0, 0);
  terrHCtx.putImageData(thImg, 0, 0);
  terrRCtx.putImageData(trImg, 0, 0);

  // Scatter crisp micro-pebbles and fine dark mineral flecks on terrain height & albedo
  for (let i = 0; i < 2600; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const pr = 0.8 + Math.random() * 2.9;
    const dark = i % 5 === 0;
    const pv = dark ? 95 + Math.floor(Math.random() * 45) : 145 + Math.floor(Math.random() * 90);
    terrCtx.fillStyle = `rgba(${pv},${pv - 4},${pv - 10},${dark ? 0.36 : 0.44})`;
    terrCtx.beginPath();
    terrCtx.ellipse(px, py, pr, pr * (0.55 + Math.random() * 0.45), Math.random() * Math.PI, 0, Math.PI * 2);
    terrCtx.fill();
    terrHCtx.fillStyle = dark ? `rgba(110,110,110,0.35)` : `rgba(248,248,248,0.48)`;
    terrHCtx.beginPath();
    terrHCtx.arc(px, py, pr, 0, Math.PI * 2);
    terrHCtx.fill();
  }

  const terrainDetail = track(finalizeTexture(terrC, maxAniso, 1, 1, true));
  terrainDetail.wrapS = THREE.RepeatWrapping;
  terrainDetail.wrapT = THREE.RepeatWrapping;
  const terrainNormal = track(createNormalFromHeight(terrH, 2.55, maxAniso, 1, 1));
  const terrainRoughness = track(finalizeTexture(terrR, maxAniso, 1, 1, false));
  terrainRoughness.wrapS = THREE.RepeatWrapping;
  terrainRoughness.wrapT = THREE.RepeatWrapping;

  // 2. Stratified Fractured Rock PBR Set (Albedo + Normal + Roughness)
  const [rockC, rockCtx] = makeCanvas(size, size);
  const [rockH, rockHCtx] = makeCanvas(size, size);
  const [rockR, rockRCtx] = makeCanvas(size, size);
  const rImg = rockCtx.createImageData(size, size);
  const rhImg = rockHCtx.createImageData(size, size);
  const rrImg = rockRCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = tileableNoise(u, v, 4) * 0.14 + tileableNoise(u, v, 8) * 0.06;
      const strata = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 18);
      const grain = tileableNoise(u, v, 32) * 0.55 + tileableNoise(u, v, 64) * 0.45;
      const joint1 = Math.abs(Math.sin((u * 2 + v * 0.35 + warp * 0.8) * Math.PI * 2));
      const joint2 = Math.abs(Math.sin((v * 5 + warp * 1.1) * Math.PI * 2));
      const crack = joint1 < 0.035 || joint2 < 0.03 ? -0.42 : 0;

      const height = Math.max(0, Math.min(1, strata * 0.45 + grain * 0.48 + crack + 0.12));
      const shade = Math.round(115 + height * 130);
      const warmShift = strata > 0.6 ? 8 : -4;
      const idx = (y * size + x) * 4;
      rImg.data[idx] = Math.max(55, Math.min(248, shade + warmShift));
      rImg.data[idx + 1] = Math.max(52, Math.min(245, shade + Math.round(warmShift * 0.5)));
      rImg.data[idx + 2] = Math.max(48, Math.min(238, shade - 4));
      rImg.data[idx + 3] = 255;

      const hv = Math.round(height * 255);
      rhImg.data[idx] = hv;
      rhImg.data[idx + 1] = hv;
      rhImg.data[idx + 2] = hv;
      rhImg.data[idx + 3] = 255;

      // Cracks are rougher, crystalline mineral faces slightly glossier
      const rv = crack < 0 ? 250 : Math.round(170 + (1 - grain) * 70);
      rrImg.data[idx] = rv;
      rrImg.data[idx + 1] = rv;
      rrImg.data[idx + 2] = rv;
      rrImg.data[idx + 3] = 255;
    }
  }
  rockCtx.putImageData(rImg, 0, 0);
  rockHCtx.putImageData(rhImg, 0, 0);
  rockRCtx.putImageData(rrImg, 0, 0);

  const rockDetail = track(finalizeTexture(rockC, maxAniso, 2, 2, true));
  const rockNormal = track(createNormalFromHeight(rockH, 4.2, maxAniso, 2, 2));
  const rockRoughness = track(finalizeTexture(rockR, maxAniso, 2, 2, false));

  // 3. Corrugated Lab Container Metal + Normal
  const [metalC, metalCtx] = makeCanvas(512, 256);
  const [metalH, metalHCtx] = makeCanvas(512, 256);
  for (let x = 0; x < 512; x++) {
    const wave = 0.5 + 0.5 * Math.sin((x / 16) * Math.PI * 2);
    const v = Math.round(192 + wave * 52);
    metalCtx.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
    metalCtx.fillRect(x, 0, 1, 256);
    const hv = Math.round(wave * 255);
    metalHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    metalHCtx.fillRect(x, 0, 1, 256);
  }
  const dust = metalCtx.createLinearGradient(0, 165, 0, 256);
  dust.addColorStop(0, 'rgba(130,108,82,0)');
  dust.addColorStop(1, 'rgba(116,96,72,0.42)');
  metalCtx.fillStyle = dust;
  metalCtx.fillRect(0, 165, 512, 91);
  const corrugatedMetal = track(finalizeTexture(metalC, maxAniso, 1, 1, true));
  const metalNormal = track(createNormalFromHeight(metalH, 3.0, maxAniso, 1, 1));

  // 4. Canvas Tent Weave + Normal
  const [tentC, tentCtx] = makeCanvas(256, 256);
  const [tentH, tentHCtx] = makeCanvas(256, 256);
  tentCtx.fillStyle = '#d8cbb4';
  tentCtx.fillRect(0, 0, 256, 256);
  tentHCtx.fillStyle = '#808080';
  tentHCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    tentCtx.fillStyle = 'rgba(105,88,66,0.14)';
    tentCtx.fillRect(i, 0, 2, 256);
    tentCtx.fillRect(0, i, 256, 2);
    tentHCtx.fillStyle = '#b4b4b4';
    tentHCtx.fillRect(i, 0, 2, 256);
    tentHCtx.fillRect(0, i, 256, 2);
  }
  const canvasTent = track(finalizeTexture(tentC, maxAniso, 2, 2, true));
  const tentNormal = track(createNormalFromHeight(tentH, 1.5, maxAniso, 2, 2));

  // 5. Timber & Bark + Normal
  const [woodC, woodCtx] = makeCanvas(256, 256);
  const [woodH, woodHCtx] = makeCanvas(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x += 2) {
      const n = tileableNoise(x / 256, y / 256, 12);
      const fiber = Math.sin(y * 0.4 + n * 4.2) * 0.5 + 0.5;
      const shade = 70 + fiber * 45 + n * 18;
      woodCtx.fillStyle = `rgb(${Math.round(shade)},${Math.round(shade * 0.72)},${Math.round(shade * 0.48)})`;
      woodCtx.fillRect(x, y, 2, 1);
      const hv = Math.round(fiber * 255);
      woodHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      woodHCtx.fillRect(x, y, 2, 1);
    }
  }
  const woodGrain = track(finalizeTexture(woodC, maxAniso, 1, 1, true));
  const woodNormal = track(createNormalFromHeight(woodH, 3.0, maxAniso, 1, 1));

  // Bark detail for realistic conifer trunks
  const [barkC, barkCtx] = makeCanvas(256, 256);
  barkCtx.fillStyle = '#4c3828';
  barkCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const bx = Math.random() * 256;
    const by = Math.random() * 256;
    const bw = 2 + Math.random() * 7;
    const bh = 12 + Math.random() * 34;
    const v = 50 + Math.floor(Math.random() * 48);
    barkCtx.fillStyle = `rgb(${v + 12},${v - 2},${v - 14})`;
    barkCtx.fillRect(bx, by, bw, bh);
  }
  const barkDetail = track(finalizeTexture(barkC, maxAniso, 1, 2, true));

  // 5b. Seamless Procedural Water Ripple Normal Map (multi-frequency directional wave interference)
  const wSize = 512;
  const [waterH, waterHCtx] = makeCanvas(wSize, wSize);
  const wImg = waterHCtx.createImageData(wSize, wSize);
  for (let y = 0; y < wSize; y++) {
    const v = y / wSize;
    for (let x = 0; x < wSize; x++) {
      const u = x / wSize;
      const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2 + tileableNoise(u, v, 8) * 1.6);
      const w2 = Math.sin((u * -3 + v * 5) * Math.PI * 2 + tileableNoise(u + 0.3, v + 0.2, 12) * 1.4);
      const w3 = tileableNoise(u, v, 24) * 2 - 1;
      const w4 = tileableNoise(u + 0.5, v + 0.1, 48) * 2 - 1;
      const h = 0.5 + 0.18 * w1 + 0.16 * w2 + 0.12 * w3 + 0.08 * w4;
      const hv = Math.max(0, Math.min(255, Math.round(h * 255)));
      const idx = (y * wSize + x) * 4;
      wImg.data[idx] = hv;
      wImg.data[idx + 1] = hv;
      wImg.data[idx + 2] = hv;
      wImg.data[idx + 3] = 255;
    }
  }
  waterHCtx.putImageData(wImg, 0, 0);
  const waterNormal = track(createNormalFromHeight(waterH, 2.8, maxAniso, 1, 1));

  // 6. Brunton Compass dial face
  const [compC, compCtx] = makeCanvas(256, 256);
  compCtx.fillStyle = '#15191d';
  compCtx.fillRect(0, 0, 256, 256);
  compCtx.strokeStyle = '#d8d4c8';
  compCtx.lineWidth = 3;
  compCtx.beginPath();
  compCtx.arc(128, 128, 110, 0, Math.PI * 2);
  compCtx.stroke();
  for (let d = 0; d < 360; d += 10) {
    const rad = (d * Math.PI) / 180;
    const inner = d % 30 === 0 ? 86 : 98;
    compCtx.beginPath();
    compCtx.moveTo(128 + Math.cos(rad) * inner, 128 + Math.sin(rad) * inner);
    compCtx.lineTo(128 + Math.cos(rad) * 108, 128 + Math.sin(rad) * 108);
    compCtx.lineWidth = d % 90 === 0 ? 3.5 : 1.5;
    compCtx.strokeStyle = d === 270 ? '#e05743' : '#ece9e1';
    compCtx.stroke();
  }
  compCtx.fillStyle = '#e05743';
  compCtx.font = 'bold 28px monospace';
  compCtx.textAlign = 'center';
  compCtx.textBaseline = 'middle';
  compCtx.fillText('N', 128, 60);
  compCtx.fillStyle = '#ece9e1';
  compCtx.font = 'bold 22px monospace';
  compCtx.fillText('S', 128, 196);
  compCtx.fillText('E', 194, 128);
  compCtx.fillText('W', 62, 128);
  compCtx.fillStyle = '#e05743';
  compCtx.beginPath();
  compCtx.moveTo(128, 48);
  compCtx.lineTo(120, 128);
  compCtx.lineTo(136, 128);
  compCtx.closePath();
  compCtx.fill();
  compCtx.fillStyle = '#d6d4cd';
  compCtx.beginPath();
  compCtx.moveTo(128, 208);
  compCtx.lineTo(120, 128);
  compCtx.lineTo(136, 128);
  compCtx.closePath();
  compCtx.fill();
  const compassDial = track(finalizeTexture(compC, maxAniso, 1, 1, true));

  // 7. Portable XRF Screen (technical readouts stay LTR)
  const [xrfC, xrfCtx] = makeCanvas(256, 192);
  xrfCtx.fillStyle = '#0c1f1c';
  xrfCtx.fillRect(0, 0, 256, 192);
  xrfCtx.fillStyle = '#5ec4a3';
  xrfCtx.font = 'bold 18px monospace';
  xrfCtx.fillText('XRF ANALYZER', 18, 30);
  xrfCtx.strokeStyle = '#4fa287';
  xrfCtx.lineWidth = 2;
  xrfCtx.strokeRect(14, 42, 228, 134);
  xrfCtx.fillStyle = '#d8f7eb';
  xrfCtx.font = 'bold 17px monospace';
  xrfCtx.fillText('Cu : --.-- %', 26, 74);
  xrfCtx.fillText('Fe : --.-- %', 26, 102);
  xrfCtx.fillText('Au : --.-- ppm', 26, 130);
  xrfCtx.fillStyle = '#e0a854';
  xrfCtx.fillText('READY  [E]', 26, 160);
  const xrfScreen = track(finalizeTexture(xrfC, maxAniso, 1, 1, true));

  // 8. Authentic Physical 3D IKIU University Flag + Woven Cloth Normal
  const [flagC, flagCtx] = makeCanvas(768, 512);
  const [flagH, flagHCtx] = makeCanvas(256, 256);
  flagHCtx.fillStyle = '#808080';
  flagHCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    flagHCtx.fillStyle = i % 6 === 0 ? '#a8a8a8' : '#666666';
    flagHCtx.fillRect(0, i, 256, 1);
    flagHCtx.fillRect(i, 0, 1, 256);
  }
  const flagNormal = track(createNormalFromHeight(flagH, 0.9, maxAniso, 3, 2));

  const drawFlagBase = () => {
    flagCtx.fillStyle = '#ece7da';
    flagCtx.fillRect(0, 0, 768, 512);
    // Thin navy hoist edge & subtle gold trim (zero text ribbon!)
    flagCtx.fillStyle = '#15222c';
    flagCtx.fillRect(0, 0, 26, 512);
    flagCtx.fillStyle = '#b98234';
    flagCtx.fillRect(26, 0, 8, 512);
    flagCtx.strokeStyle = '#15222c';
    flagCtx.lineWidth = 8;
    flagCtx.strokeRect(34, 4, 730, 504);
  };
  drawFlagBase();
  const flagTexture = track(finalizeTexture(flagC, maxAniso, 1, 1, true));
  let loadedAssocEmblem: HTMLCanvasElement | null = null;
  let loadedUnivEmblem: HTMLCanvasElement | null = null;
  const renderFlagLogos = () => {
    drawFlagBase();
    // Fill flag with the two large, full, crisp, text-free geometric emblems
    const emblemSize = 330;
    const cy = 256;
    if (loadedAssocEmblem && loadedUnivEmblem) {
      drawPureEmblem(flagCtx, loadedAssocEmblem, 218, cy, emblemSize);
      drawPureEmblem(flagCtx, loadedUnivEmblem, 578, cy, emblemSize);
      flagCtx.fillStyle = '#b98234';
      flagCtx.fillRect(396, 86, 4, 340);
    } else if (loadedAssocEmblem) {
      drawPureEmblem(flagCtx, loadedAssocEmblem, 400, cy, 390);
    } else if (loadedUnivEmblem) {
      drawPureEmblem(flagCtx, loadedUnivEmblem, 400, cy, 390);
    }
    flagCtx.fillStyle = 'rgba(0,0,0,0.018)';
    for (let y = 0; y < 512; y += 6) flagCtx.fillRect(34, y, 730, 2);
    flagTexture.needsUpdate = true;
  };
  void loadPureEmblemCanvas('assoc', 512, '#ece7da').then((c) => {
    loadedAssocEmblem = c;
    renderFlagLogos();
  });
  void loadPureEmblemCanvas('univ', 512, '#ece7da').then((c) => {
    loadedUnivEmblem = c;
    renderFlagLogos();
  });

  // 9. Laboratory Exterior Signboard (Persian 'مرزهای زمین' + BOTH large pure text-free emblems)
  const [signC, signCtx] = makeCanvas(1024, 280);
  let signAssocEmblem: HTMLCanvasElement | null = null;
  let signUnivEmblem: HTMLCanvasElement | null = null;
  const drawSignBase = () => {
    signCtx.fillStyle = '#141e26';
    signCtx.fillRect(0, 0, 1024, 280);
    signCtx.strokeStyle = '#c89143';
    signCtx.lineWidth = 10;
    signCtx.strokeRect(10, 10, 1004, 260);
    // Left matte plaque (University emblem)
    signCtx.fillStyle = '#ece7da';
    signCtx.fillRect(30, 34, 212, 212);
    // Right matte plaque (Association emblem)
    signCtx.fillStyle = '#ece7da';
    signCtx.fillRect(782, 34, 212, 212);

    // Clean bold Persian title ONLY ('مرزهای زمین')
    signCtx.textAlign = 'center';
    signCtx.textBaseline = 'middle';
    signCtx.fillStyle = '#f5f1e6';
    signCtx.font = 'bold 64px Tahoma, sans-serif';
    signCtx.fillText('مرزهای زمین', 512, 144);
  };
  drawSignBase();
  const signTexture = track(finalizeTexture(signC, maxAniso, 1, 1, true));
  const renderSignLogos = () => {
    drawSignBase();
    if (signUnivEmblem) drawPureEmblem(signCtx, signUnivEmblem, 136, 140, 200);
    if (signAssocEmblem) drawPureEmblem(signCtx, signAssocEmblem, 888, 140, 200);
    signTexture.needsUpdate = true;
  };
  void loadPureEmblemCanvas('assoc', 512, '#ece7da').then((c) => {
    signAssocEmblem = c;
    renderSignLogos();
  });
  void loadPureEmblemCanvas('univ', 512, '#ece7da').then((c) => {
    signUnivEmblem = c;
    renderSignLogos();
  });

  // 10. 4x4 Expedition Truck Door Livery (large crisp pure emblem, zero text!)
  const [doorC, doorCtx] = makeCanvas(512, 256);
  const drawDoorBase = () => {
    doorCtx.fillStyle = '#ece7da';
    doorCtx.fillRect(0, 0, 512, 256);
    doorCtx.fillStyle = '#17232d';
    doorCtx.fillRect(0, 224, 512, 32);
    doorCtx.fillStyle = '#b98234';
    doorCtx.fillRect(0, 214, 512, 10);
  };
  drawDoorBase();
  const truckDoorTexture = track(finalizeTexture(doorC, maxAniso, 1, 1, true));
  let doorAssoc: HTMLCanvasElement | null = null;
  let doorUniv: HTMLCanvasElement | null = null;
  const renderDoorLogos = () => {
    drawDoorBase();
    if (doorAssoc && doorUniv) {
      drawPureEmblem(doorCtx, doorAssoc, 152, 107, 178);
      drawPureEmblem(doorCtx, doorUniv, 360, 107, 178);
    } else if (doorAssoc) {
      drawPureEmblem(doorCtx, doorAssoc, 256, 107, 186);
    }
    truckDoorTexture.needsUpdate = true;
  };
  void loadPureEmblemCanvas('assoc', 512, '#ece7da').then((c) => {
    doorAssoc = c;
    renderDoorLogos();
  });
  void loadPureEmblemCanvas('univ', 512, '#ece7da').then((c) => {
    doorUniv = c;
    renderDoorLogos();
  });

  return {
    terrainDetail,
    terrainNormal,
    terrainRoughness,
    rockDetail,
    rockNormal,
    rockRoughness,
    corrugatedMetal,
    metalNormal,
    canvasTent,
    tentNormal,
    woodGrain,
    woodNormal,
    barkDetail,
    waterNormal,
    compassDial,
    xrfScreen,
    flagTexture,
    flagNormal,
    signTexture,
    truckDoorTexture,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
