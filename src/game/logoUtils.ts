import * as THREE from 'three';
import { BRANDING } from '../config/branding';

export type EmblemKind = 'assoc' | 'univ';

interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const FALLBACK_CROPS: Record<EmblemKind, { x0: number; y0: number; x1: number; y1: number }> = {
  // Exact geometric square border coordinates inside each uploaded image file (strips top/bottom text)
  assoc: { x0: 0.21, y0: 0.21, x1: 0.79, y1: 0.79 },
  univ: { x0: 0.275, y0: 0.32, x1: 0.725, y1: 0.77 },
};

/**
 * Detects the exact outer solid square border of the emblem inside the uploaded image,
 * removing all outer white margin AND top/bottom calligraphy/English text so only the
 * full, sharp geometric emblem remains.
 */
function detectSquareEmblemRect(img: HTMLImageElement, kind: EmblemKind): CropRect {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const fallback = FALLBACK_CROPS[kind];
  const fbRect: CropRect = {
    sx: Math.floor(natW * fallback.x0),
    sy: Math.floor(natH * fallback.y0),
    sw: Math.floor(natW * (fallback.x1 - fallback.x0)),
    sh: Math.floor(natH * (fallback.y1 - fallback.y0)),
  };

  try {
    const scanW = Math.min(512, natW);
    const scanH = Math.min(512, natH);
    const c = document.createElement('canvas');
    c.width = scanW;
    c.height = scanH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fbRect;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, scanW, scanH);
    ctx.drawImage(img, 0, 0, scanW, scanH);
    const data = ctx.getImageData(0, 0, scanW, scanH).data;

    const isDark = (x: number, y: number): boolean => {
      const i = (y * scanW + x) * 4;
      const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
      return data[i + 3] > 60 && lum < 120;
    };

    // Only the solid horizontal top & bottom bars of the square border exceed ~36% row coverage
    let topRow = -1;
    let botRow = -1;
    const minRowCov = scanW * 0.36;
    for (let y = 0; y < scanH; y++) {
      let darkCount = 0;
      for (let x = 0; x < scanW; x++) {
        if (isDark(x, y)) darkCount++;
      }
      if (darkCount >= minRowCov) {
        if (topRow === -1) topRow = y;
        botRow = y;
      }
    }

    if (topRow === -1 || botRow - topRow < scanH * 0.25) return fbRect;

    // Inside those exact vertical bounds, find the solid left & right border lines
    let leftCol = -1;
    let rightCol = -1;
    const boxH = botRow - topRow + 1;
    const minColCov = boxH * 0.5;
    for (let x = 0; x < scanW; x++) {
      let darkCount = 0;
      for (let y = topRow; y <= botRow; y++) {
        if (isDark(x, y)) darkCount++;
      }
      if (darkCount >= minColCov) {
        if (leftCol === -1) leftCol = x;
        rightCol = x;
      }
    }

    if (leftCol === -1 || rightCol - leftCol < scanW * 0.25) return fbRect;

    // Convert scan coords back to native resolution + small crisp padding
    const scaleX = natW / scanW;
    const scaleY = natH / scanH;
    const padX = Math.max(2, Math.round((rightCol - leftCol) * scaleX * 0.02));
    const padY = Math.max(2, Math.round((botRow - topRow) * scaleY * 0.02));
    const sx = Math.max(0, Math.floor(leftCol * scaleX) - padX);
    const sy = Math.max(0, Math.floor(topRow * scaleY) - padY);
    const ex = Math.min(natW, Math.ceil((rightCol + 1) * scaleX) + padX);
    const ey = Math.min(natH, Math.ceil((botRow + 1) * scaleY) + padY);
    return { sx, sy, sw: ex - sx, sh: ey - sy };
  } catch {
    return fbRect;
  }
}

const emblemCanvasCache = new Map<EmblemKind, Promise<HTMLCanvasElement | null>>();
const emblemTexCache = new Map<EmblemKind, THREE.CanvasTexture>();

/**
 * Loads and returns a high-resolution square canvas containing ONLY the crisp,
 * full geometric emblem (zero text, high contrast, warm natural matte white background).
 */
export function loadPureEmblemCanvas(
  kind: EmblemKind,
  outSize = 512,
  bgHex = '#ece7da'
): Promise<HTMLCanvasElement | null> {
  if (outSize === 512 && bgHex === '#ece7da' && emblemCanvasCache.has(kind)) {
    return emblemCanvasCache.get(kind)!;
  }
  const url = kind === 'assoc' ? BRANDING.associationLogoPath : BRANDING.universityLogoPath;
  if (!url) return Promise.resolve(null);

  const p = new Promise<HTMLCanvasElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const rect = detectSquareEmblemRect(img, kind);
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, outSize, outSize);

      // Fit full square emblem with tight uniform padding so border is never clipped
      const pad = Math.round(outSize * 0.045);
      const avail = outSize - pad * 2;
      const scale = Math.min(avail / rect.sw, avail / rect.sh);
      const dw = rect.sw * scale;
      const dh = rect.sh * scale;
      const dx = (outSize - dw) / 2;
      const dy = (outSize - dh) / 2;

      // Draw crisp monochrome emblem onto transparent helper first to tint cleanly onto bgHex
      const tmp = document.createElement('canvas');
      tmp.width = outSize;
      tmp.height = outSize;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, outSize, outSize);
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, dx, dy, dw, dh);

      try {
        const imgData = tCtx.getImageData(0, 0, outSize, outSize);
        const d = imgData.data;
        // Parse bgHex
        const br = parseInt(bgHex.slice(1, 3), 16);
        const bg = parseInt(bgHex.slice(3, 5), 16);
        const bb = parseInt(bgHex.slice(5, 7), 16);
        for (let i = 0; i < d.length; i += 4) {
          // High-contrast crisp ink-on-linen ramp
          const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
          const t = Math.max(0, Math.min(1, (lum - 65) / 145));
          // Blend pitch-navy ink (#0c1318) -> natural linen bg
          d[i] = Math.round(12 + (br - 12) * t);
          d[i + 1] = Math.round(19 + (bg - 19) * t);
          d[i + 2] = Math.round(24 + (bb - 24) * t);
          d[i + 3] = 255;
        }
        ctx.putImageData(imgData, 0, 0);
      } catch {
        ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, dx, dy, dw, dh);
      }

      resolve(canvas);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

  if (outSize === 512 && bgHex === '#ece7da') {
    emblemCanvasCache.set(kind, p);
  }
  return p;
}

/**
 * Returns a cached high-res THREE.CanvasTexture containing ONLY the crisp, full,
 * text-free official emblem for direct 3D aircraft, helicopter, and plaque decals.
 */
export function getPureEmblemTexture(kind: EmblemKind): THREE.CanvasTexture {
  const existing = emblemTexCache.get(kind);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ece7da';
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  emblemTexCache.set(kind, tex);

  void loadPureEmblemCanvas(kind, 512, '#ece7da').then((pure) => {
    if (!pure) return;
    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(pure, 0, 0);
    tex.needsUpdate = true;
  });

  return tex;
}

/**
 * Draws the pure, full, text-free geometric emblem into a target rectangle on any 2D canvas.
 */
export function drawPureEmblem(
  ctx: CanvasRenderingContext2D,
  emblemCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  maxSize: number
): void {
  const half = maxSize / 2;
  ctx.drawImage(emblemCanvas, cx - half, cy - half, maxSize, maxSize);
}
