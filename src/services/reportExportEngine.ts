import type {
  ProvinceAnalyticalInsights,
  ProvinceComparisonReport,
  ProvinceStatisticalSummary,
} from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';
import { getPlotly } from '../utils/plotlyLoader';
import type { ProvincePdfExportParams } from './pdfReportGenerator';

export interface ReportKpiItem {
  label: string;
  value: string;
  sub?: string;
  tone?: 'navy' | 'blue' | 'amber' | 'teal' | 'rose' | 'sky';
}

export interface ReportTableSpec {
  headers: string[];
  rows: string[][];
  /** Column indices containing RTL Persian text (default: [0]) */
  rtlCols?: number[];
  /** Relative column weights (will be normalized across table width) */
  colWeights?: number[];
}

export interface ReportSectionBlock {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: ReportTableSpec;
  chartEl?: HTMLDivElement | null;
  chartTitle?: string;
}

export interface StructuredReportSpec {
  filenameBase: string;
  titleFa: string;
  subtitleFa: string;
  metaLines: string[];
  kpis?: ReportKpiItem[];
  sections: ReportSectionBlock[];
  methodologyNoteFa?: string;
  dataSourceFooterFa?: string;
}

const IKIU_LOGO_SRC = './assets/aistudio/file_00000000ade48243ae2da240a61a948d_06e1e4e2.png';
const ASSOCIATION_LOGO_SRC = './assets/aistudio/file_00000000328081f4a41ba5a0888c08e9_72f02371.webp';

const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN = 60;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = PAGE_H - 36;
const MAX_BODY_Y = PAGE_H - 76;

const TONE_HEX: Record<NonNullable<ReportKpiItem['tone']>, string> = {
  navy: '#0B1B36',
  blue: '#1D4ED8',
  amber: '#B45309',
  teal: '#0F766E',
  rose: '#BE123C',
  sky: '#0369A1',
};

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadImageAsPngBytes(src: string, sizePx = 180): Promise<Uint8Array | null> {
  const img = await loadImageElement(src);
  if (!img) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sizePx, sizePx);
    const scale = Math.min((sizePx - 8) / img.naturalWidth, (sizePx - 8) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (sizePx - dw) / 2, (sizePx - dh) / 2, dw, dh);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

async function capturePlotlyChart(
  el: HTMLDivElement | null | undefined
): Promise<{ img: HTMLImageElement; bytes: Uint8Array } | null> {
  if (!el || !el.querySelector('.plot-container')) return null;
  try {
    const Plotly = await getPlotly();
    const dataUrl = await Plotly.toImage(el, {
      format: 'png',
      width: 1060,
      height: 390,
      scale: 2,
    });
    const img = await loadImageElement(dataUrl);
    if (!img) return null;
    const res = await fetch(dataUrl);
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { img, bytes };
  } catch {
    return null;
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillStrokeRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.save();
  ctx.font = font;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  ctx.restore();
  return lines.length > 0 ? lines : [''];
}

function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string {
  ctx.save();
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.restore();
    return text;
  }
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  ctx.restore();
  return s.length > 1 ? `${s}…` : text;
}

function drawRtlText(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'right'
) {
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, rightX, y);
  ctx.restore();
}

function drawLtrText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'center'
) {
  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function createA4Canvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('مرورگر امکان ایجاد بوم PDF را ندارد.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

function drawContinuationHeader(ctx: CanvasRenderingContext2D, title: string): number {
  fillStrokeRoundedBox(ctx, MARGIN, MARGIN, CONTENT_W, 56, 12, '#F4F8FF', '#BFDBFE');
  drawRtlText(
    ctx,
    title,
    PAGE_W - MARGIN - 20,
    MARGIN + 17,
    '700 19px Vazirmatn, sans-serif',
    '#0B1B36'
  );
  drawLtrText(
    ctx,
    'SEISMO IRAN · لرزه‌نگار ایران',
    MARGIN + 20,
    MARGIN + 20,
    '600 14px Vazirmatn, "JetBrains Mono", sans-serif',
    '#1D4ED8',
    'left'
  );
  return MARGIN + 76;
}

export async function downloadStructuredPdf(spec: StructuredReportSpec): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const [ikiuLogo, assocLogo] = await Promise.all([
    loadImageElement(IKIU_LOGO_SRC),
    loadImageElement(ASSOCIATION_LOGO_SRC),
  ]);

  const sectionCharts = await Promise.all(
    spec.sections.map((s) => capturePlotlyChart(s.chartEl))
  );

  const pages: HTMLCanvasElement[] = [];
  let page = createA4Canvas();
  pages.push(page.canvas);
  let ctx = page.ctx;
  let y = MARGIN;

  const startNewPage = (headerTitle: string) => {
    page = createA4Canvas();
    pages.push(page.canvas);
    ctx = page.ctx;
    y = drawContinuationHeader(ctx, headerTitle);
  };

  // --- PAGE 1 INSTITUTIONAL BANNER ---
  const metaH = Math.max(2, spec.metaLines.length) * 23;
  const bannerH = 112 + metaH;
  const grad = ctx.createLinearGradient(MARGIN, y, PAGE_W - MARGIN, y + bannerH);
  grad.addColorStop(0, '#EFF6FF');
  grad.addColorStop(1, '#F8FBFF');
  fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, bannerH, 18, '#F4F8FF', '#93C5FD', 1.8);
  ctx.save();
  roundRectPath(ctx, MARGIN, y, CONTENT_W, bannerH, 18);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Logos on top-left of RTL banner
  let textLeftReserve = 28;
  const logoSize = 64;
  if (ikiuLogo || assocLogo) {
    let lx = MARGIN + 22;
    for (const logoImg of [ikiuLogo, assocLogo]) {
      if (!logoImg) continue;
      fillStrokeRoundedBox(ctx, lx, y + 18, logoSize, logoSize, 10, '#FFFFFF', '#BFDBFE', 1.2);
      ctx.drawImage(logoImg, lx + 4, y + 22, logoSize - 8, logoSize - 8);
      lx += logoSize + 10;
    }
    textLeftReserve = lx - MARGIN + 16;
  }

  const titleMaxW = CONTENT_W - textLeftReserve - 26;
  const titleFont = '800 25px Vazirmatn, sans-serif';
  const titleText = truncateToWidth(ctx, spec.titleFa, titleMaxW, titleFont);
  drawRtlText(ctx, titleText, PAGE_W - MARGIN - 24, y + 20, titleFont, '#0B1B36');

  const subFont = '500 15.5px Vazirmatn, sans-serif';
  drawRtlText(
    ctx,
    truncateToWidth(ctx, spec.subtitleFa, titleMaxW, subFont),
    PAGE_W - MARGIN - 24,
    y + 56,
    subFont,
    '#1E3A5F'
  );

  let my = y + 92;
  const metaFont = '500 13.5px Vazirmatn, sans-serif';
  for (const line of spec.metaLines) {
    drawRtlText(ctx, line, PAGE_W - MARGIN - 24, my, metaFont, '#334155');
    my += 23;
  }

  y += bannerH + 20;

  // --- KPI SUMMARY STRIP ---
  if (spec.kpis && spec.kpis.length > 0) {
    const rowsOfKpis: ReportKpiItem[][] = [];
    if (spec.kpis.length <= 5) {
      rowsOfKpis.push(spec.kpis);
    } else {
      const perRow = Math.ceil(spec.kpis.length / 2);
      rowsOfKpis.push(spec.kpis.slice(0, perRow));
      rowsOfKpis.push(spec.kpis.slice(perRow));
    }

    for (const kpiRow of rowsOfKpis) {
      if (y + 114 > MAX_BODY_Y) {
        startNewPage(spec.titleFa);
      }
      const gap = 12;
      const kpiW = (CONTENT_W - gap * (kpiRow.length - 1)) / kpiRow.length;
      kpiRow.forEach((k, idx) => {
        const x = PAGE_W - MARGIN - (idx + 1) * kpiW - idx * gap;
        fillStrokeRoundedBox(ctx, x, y, kpiW, 102, 14, '#FFFFFF', '#DBEAFE', 1.4);
        drawRtlText(
          ctx,
          truncateToWidth(ctx, k.label, kpiW - 24, '600 13px Vazirmatn, sans-serif'),
          x + kpiW - 14,
          y + 13,
          '600 13px Vazirmatn, sans-serif',
          '#64748B'
        );
        const valFont = '700 20px Vazirmatn, sans-serif';
        drawRtlText(
          ctx,
          truncateToWidth(ctx, k.value, kpiW - 24, valFont),
          x + kpiW - 14,
          y + 39,
          valFont,
          TONE_HEX[k.tone || 'navy']
        );
        if (k.sub) {
          drawRtlText(
            ctx,
            truncateToWidth(ctx, k.sub, kpiW - 24, '400 11.5px Vazirmatn, sans-serif'),
            x + kpiW - 14,
            y + 74,
            '400 11.5px Vazirmatn, sans-serif',
            '#64748B'
          );
        }
      });
      y += 118;
    }
  }

  // --- REPORT SECTIONS ---
  for (let sIdx = 0; sIdx < spec.sections.length; sIdx++) {
    const section = spec.sections[sIdx];
    const chartSnap = sectionCharts[sIdx];

    if (y + 120 > MAX_BODY_Y) {
      startNewPage(section.title);
    }

    // Section heading bar
    drawRtlText(
      ctx,
      section.title,
      PAGE_W - MARGIN,
      y,
      '700 19px Vazirmatn, sans-serif',
      '#0B1B36'
    );
    y += 32;

    // Paragraphs & Bullets
    const bodyItems = [
      ...(section.paragraphs || []),
      ...(section.bullets || []).map((b, i) => `${i + 1}. ${b}`),
    ];

    if (bodyItems.length > 0) {
      const textFont = '500 15px Vazirmatn, sans-serif';
      const lineH = 25;
      const wrappedItems = bodyItems.map((txt) => wrapRtlLines(ctx, txt, CONTENT_W - 44, textFont));
      const boxH =
        wrappedItems.reduce((sum, lines) => sum + lines.length * lineH + 8, 0) + 26;

      if (y + boxH > MAX_BODY_Y) {
        startNewPage(section.title);
      }

      fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, boxH, 14, '#F8FBFF', '#BFDBFE', 1.3);
      let ty = y + 14;
      for (const lines of wrappedItems) {
        for (const line of lines) {
          drawRtlText(ctx, line, PAGE_W - MARGIN - 20, ty, textFont, '#1E293B');
          ty += lineH;
        }
        ty += 8;
      }
      y += boxH + 16;
    }

    // Chart Image
    if (chartSnap) {
      const chartBoxH = 380;
      if (y + chartBoxH > MAX_BODY_Y) {
        startNewPage(section.chartTitle || section.title);
      }
      fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, chartBoxH, 14, '#FFFFFF', '#DBEAFE', 1.3);
      if (section.chartTitle) {
        drawRtlText(
          ctx,
          section.chartTitle,
          PAGE_W - MARGIN - 20,
          y + 14,
          '700 15.5px Vazirmatn, sans-serif',
          '#0B1B36'
        );
      }
      ctx.drawImage(chartSnap.img, MARGIN + 26, y + 42, CONTENT_W - 52, chartBoxH - 54);
      y += chartBoxH + 16;
    }

    // Table
    if (section.table && section.table.headers.length > 0) {
      const tbl = section.table;
      const colCount = tbl.headers.length;
      const rawWeights =
        tbl.colWeights && tbl.colWeights.length === colCount
          ? tbl.colWeights
          : tbl.headers.map((_, idx) => (idx === 0 ? 1.5 : 1));
      const weightSum = rawWeights.reduce((s, w) => s + w, 0) || 1;
      const colWidths = rawWeights.map((w) => (w / weightSum) * CONTENT_W);
      const rtlSet = new Set(tbl.rtlCols ?? [0]);

      const drawHeaderRow = (startY: number): number => {
        fillStrokeRoundedBox(ctx, MARGIN, startY, CONTENT_W, 38, 8, '#EFF6FF', '#BFDBFE', 1);
        let rightCursor = PAGE_W - MARGIN;
        tbl.headers.forEach((hdr, cIdx) => {
          const w = colWidths[cIdx];
          const cellLeft = rightCursor - w;
          const font = '700 13px Vazirmatn, sans-serif';
          const label = truncateToWidth(ctx, hdr, w - 14, font);
          if (rtlSet.has(cIdx)) {
            drawRtlText(ctx, label, rightCursor - 10, startY + 10, font, '#1E3A5F', 'right');
          } else {
            drawRtlText(ctx, label, cellLeft + w / 2, startY + 10, font, '#1E3A5F', 'center');
          }
          rightCursor = cellLeft;
        });
        return startY + 40;
      };

      if (y + 110 > MAX_BODY_Y) {
        startNewPage(section.title);
      }
      y = drawHeaderRow(y);

      const rowH = 36;
      const maxRows = tbl.rows.slice(0, 120);
      maxRows.forEach((row, rIdx) => {
        if (y + rowH > MAX_BODY_Y) {
          startNewPage(`ادامه: ${section.title}`);
          y = drawHeaderRow(y);
        }

        if (rIdx % 2 === 1) {
          ctx.save();
          ctx.fillStyle = '#F8FBFF';
          ctx.fillRect(MARGIN, y, CONTENT_W, rowH);
          ctx.restore();
        }
        ctx.save();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(MARGIN, y + rowH);
        ctx.lineTo(PAGE_W - MARGIN, y + rowH);
        ctx.stroke();
        ctx.restore();

        let rightCursor = PAGE_W - MARGIN;
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const w = colWidths[cIdx];
          const cellLeft = rightCursor - w;
          const rawVal = row[cIdx] ?? '—';
          if (rtlSet.has(cIdx)) {
            const font = '600 13px Vazirmatn, sans-serif';
            const text = truncateToWidth(ctx, rawVal, w - 16, font);
            drawRtlText(ctx, text, rightCursor - 10, y + 9, font, '#0B1B36', 'right');
          } else {
            const font = '600 12.5px "JetBrains Mono", Vazirmatn, monospace';
            const text = truncateToWidth(ctx, rawVal, w - 12, font);
            drawLtrText(ctx, text, cellLeft + w / 2, y + 10, font, '#334155', 'center');
          }
          rightCursor = cellLeft;
        }
        y += rowH;
      });

      if (tbl.rows.length > maxRows.length) {
        y += 8;
        drawRtlText(
          ctx,
          `نمایش ${maxRows.length} ردیف اول از مجموع ${tbl.rows.length} رکورد در نسخه PDF`,
          PAGE_W - MARGIN,
          y,
          '500 12px Vazirmatn, sans-serif',
          '#64748B'
        );
        y += 22;
      }

      y += 18;
    }
  }

  // --- METHODOLOGY BOX ---
  if (spec.methodologyNoteFa) {
    const noteFont = '400 13.5px Vazirmatn, sans-serif';
    const noteLines = wrapRtlLines(
      ctx,
      `روش‌شناسی و شفافیت علمی: ${spec.methodologyNoteFa}`,
      CONTENT_W - 44,
      noteFont
    );
    const noteH = 26 + noteLines.length * 23;
    if (y + noteH > MAX_BODY_Y) {
      startNewPage('روش‌شناسی و شفافیت علمی گزارش');
    }
    fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, noteH, 12, '#F4F8FF', '#BFDBFE', 1.2);
    let ny = y + 14;
    for (const line of noteLines) {
      drawRtlText(ctx, line, PAGE_W - MARGIN - 20, ny, noteFont, '#334155');
      ny += 23;
    }
  }

  // --- PAGE FOOTERS ---
  const totalPages = pages.length;
  pages.forEach((pCanvas, idx) => {
    const pCtx = pCanvas.getContext('2d');
    if (!pCtx) return;
    pCtx.save();
    pCtx.strokeStyle = '#E2E8F0';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(MARGIN, FOOTER_Y - 12);
    pCtx.lineTo(PAGE_W - MARGIN, FOOTER_Y - 12);
    pCtx.stroke();
    pCtx.restore();

    drawRtlText(
      pCtx,
      `صفحه ${idx + 1} از ${totalPages}${spec.dataSourceFooterFa ? `  ·  ${spec.dataSourceFooterFa}` : ''}`,
      PAGE_W - MARGIN,
      FOOTER_Y,
      '500 12.5px Vazirmatn, sans-serif',
      '#64748B'
    );
    drawLtrText(
      pCtx,
      'SEISMO IRAN · لرزه‌نگار ایران | IKIU Geological Sciences',
      MARGIN,
      FOOTER_Y + 1,
      '500 11.5px Vazirmatn, "JetBrains Mono", sans-serif',
      '#64748B',
      'left'
    );
  });

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pages.forEach((pCanvas, idx) => {
    if (idx > 0) doc.addPage();
    const imgData = pCanvas.toDataURL('image/jpeg', 0.94);
    doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`${spec.filenameBase}-${stamp}.pdf`);
}

export async function downloadStructuredDocx(spec: StructuredReportSpec): Promise<void> {
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    HeadingLevel,
    ImageRun,
    Packer,
    PageNumber,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = docx;

  const [ikiuBytes, assocBytes, chartSnaps] = await Promise.all([
    loadImageAsPngBytes(IKIU_LOGO_SRC, 140),
    loadImageAsPngBytes(ASSOCIATION_LOGO_SRC, 140),
    Promise.all(spec.sections.map((s) => capturePlotlyChart(s.chartEl))),
  ]);

  const rtlRun = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: string; font?: string }
  ) =>
    new TextRun({
      text,
      bold: opts?.bold,
      size: opts?.size ?? 22, // half-points: 22 = 11pt
      color: opts?.color ?? '1E293B',
      font: opts?.font ?? 'Tahoma',
      rightToLeft: true,
    });

  const thinBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };

  const docChildren: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  // 1. Institutional Top Header Table (Logos + Title)
  const logoRuns: InstanceType<typeof ImageRun>[] = [];
  if (ikiuBytes) {
    logoRuns.push(
      new ImageRun({
        type: 'png',
        data: ikiuBytes,
        transformation: { width: 52, height: 52 },
      })
    );
  }
  if (assocBytes) {
    logoRuns.push(
      new ImageRun({
        type: 'png',
        data: assocBytes,
        transformation: { width: 52, height: 52 },
      })
    );
  }

  docChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      borders: {
        top: { style: BorderStyle.SINGLE, size: 8, color: '93C5FD' },
        bottom: { style: BorderStyle.SINGLE, size: 8, color: '93C5FD' },
        left: { style: BorderStyle.SINGLE, size: 8, color: '93C5FD' },
        right: { style: BorderStyle.SINGLE, size: 8, color: '93C5FD' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: logoRuns.length > 0 ? 78 : 100, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'EFF6FF' },
              margins: { top: 160, bottom: 160, left: 180, right: 180 },
              children: [
                new Paragraph({
                  bidirectional: true,
                  spacing: { after: 80 },
                  children: [
                    rtlRun(spec.titleFa, { bold: true, size: 30, color: '0B1B36' }),
                  ],
                }),
                new Paragraph({
                  bidirectional: true,
                  spacing: { after: 80 },
                  children: [
                    rtlRun(spec.subtitleFa, { bold: true, size: 22, color: '1D4ED8' }),
                  ],
                }),
                ...spec.metaLines.map(
                  (line) =>
                    new Paragraph({
                      bidirectional: true,
                      spacing: { after: 40 },
                      children: [rtlRun(line, { size: 19, color: '475569' })],
                    })
                ),
              ],
            }),
            ...(logoRuns.length > 0
              ? [
                  new TableCell({
                    width: { size: 22, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.CLEAR, fill: 'EFF6FF' },
                    margins: { top: 160, bottom: 160, left: 120, right: 120 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: logoRuns,
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 60 },
                        children: [
                          rtlRun('لرزه‌نگار ایران', { bold: true, size: 18, color: '0B1B36' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 20 },
                        children: [
                          new TextRun({
                            text: 'SEISMO IRAN',
                            bold: true,
                            size: 16,
                            color: '1D4ED8',
                            font: 'Consolas',
                          }),
                        ],
                      }),
                    ],
                  }),
                ]
              : []),
          ],
        }),
      ],
    })
  );

  docChildren.push(new Paragraph({ spacing: { after: 140 }, children: [] }));

  // 2. KPI Grid Table
  if (spec.kpis && spec.kpis.length > 0) {
    const chunks: ReportKpiItem[][] = [];
    const chunkSize = Math.min(4, Math.max(2, spec.kpis.length));
    for (let i = 0; i < spec.kpis.length; i += chunkSize) {
      chunks.push(spec.kpis.slice(i, i + chunkSize));
    }

    const kpiRows = chunks.map(
      (chunk) =>
        new TableRow({
          cantSplit: true,
          children: chunk.map(
            (k) =>
              new TableCell({
                width: { size: Math.floor(100 / chunk.length), type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FBFF' },
                margins: { top: 110, bottom: 110, left: 120, right: 120 },
                borders: {
                  top: thinBorder,
                  bottom: thinBorder,
                  left: thinBorder,
                  right: thinBorder,
                },
                children: [
                  new Paragraph({
                    bidirectional: true,
                    spacing: { after: 40 },
                    children: [rtlRun(k.label, { size: 18, color: '64748B' })],
                  }),
                  new Paragraph({
                    bidirectional: true,
                    spacing: { after: 40 },
                    children: [
                      rtlRun(k.value, {
                        bold: true,
                        size: 26,
                        color: TONE_HEX[k.tone || 'navy'].replace('#', ''),
                      }),
                    ],
                  }),
                  ...(k.sub
                    ? [
                        new Paragraph({
                          bidirectional: true,
                          children: [rtlRun(k.sub, { size: 17, color: '64748B' })],
                        }),
                      ]
                    : []),
                ],
              })
          ),
        })
    );

    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: kpiRows,
      })
    );
    docChildren.push(new Paragraph({ spacing: { after: 160 }, children: [] }));
  }

  // 3. Sections
  spec.sections.forEach((section, sIdx) => {
    docChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        bidirectional: true,
        spacing: { before: 160, after: 100 },
        children: [rtlRun(section.title, { bold: true, size: 26, color: '0B1B36' })],
      })
    );

    section.paragraphs?.forEach((p) => {
      docChildren.push(
        new Paragraph({
          bidirectional: true,
          spacing: { after: 90 },
          children: [rtlRun(p, { size: 22, color: '1E293B' })],
        })
      );
    });

    section.bullets?.forEach((b, bIdx) => {
      docChildren.push(
        new Paragraph({
          bidirectional: true,
          spacing: { after: 70 },
          children: [rtlRun(`${bIdx + 1}. ${b}`, { size: 21, color: '1E293B' })],
        })
      );
    });

    const chartSnap = chartSnaps[sIdx];
    if (chartSnap) {
      if (section.chartTitle) {
        docChildren.push(
          new Paragraph({
            bidirectional: true,
            spacing: { before: 80, after: 60 },
            children: [rtlRun(section.chartTitle, { bold: true, size: 21, color: '1E3A5F' })],
          })
        );
      }
      docChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new ImageRun({
              type: 'png',
              data: chartSnap.bytes,
              transformation: { width: 580, height: 214 },
            }),
          ],
        })
      );
    }

    if (section.table && section.table.headers.length > 0) {
      const tbl = section.table;
      const colCount = tbl.headers.length;
      const rawWeights =
        tbl.colWeights && tbl.colWeights.length === colCount
          ? tbl.colWeights
          : tbl.headers.map((_, idx) => (idx === 0 ? 1.5 : 1));
      const weightSum = rawWeights.reduce((s, w) => s + w, 0) || 1;
      const rtlSet = new Set(tbl.rtlCols ?? [0]);

      const headerRow = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: tbl.headers.map((hdr, cIdx) => {
          const pct = Math.max(6, Math.round((rawWeights[cIdx] / weightSum) * 100));
          return new TableCell({
            width: { size: pct, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: 'DBEAFE' },
            margins: { top: 80, bottom: 80, left: 90, right: 90 },
            borders: {
              top: thinBorder,
              bottom: thinBorder,
              left: thinBorder,
              right: thinBorder,
            },
            children: [
              new Paragraph({
                bidirectional: true,
                alignment: rtlSet.has(cIdx) ? AlignmentType.RIGHT : AlignmentType.CENTER,
                children: [rtlRun(hdr, { bold: true, size: 19, color: '0B1B36' })],
              }),
            ],
          });
        }),
      });

      const bodyRows = tbl.rows.slice(0, 200).map(
        (row, rIdx) =>
          new TableRow({
            cantSplit: true,
            children: tbl.headers.map((_, cIdx) => {
              const pct = Math.max(6, Math.round((rawWeights[cIdx] / weightSum) * 100));
              const val = row[cIdx] ?? '—';
              return new TableCell({
                width: { size: pct, type: WidthType.PERCENTAGE },
                shading:
                  rIdx % 2 === 1 ? { type: ShadingType.CLEAR, fill: 'F8FBFF' } : undefined,
                margins: { top: 70, bottom: 70, left: 90, right: 90 },
                borders: {
                  top: thinBorder,
                  bottom: thinBorder,
                  left: thinBorder,
                  right: thinBorder,
                },
                children: [
                  new Paragraph({
                    bidirectional: rtlSet.has(cIdx),
                    alignment: rtlSet.has(cIdx) ? AlignmentType.RIGHT : AlignmentType.CENTER,
                    children: [
                      rtlSet.has(cIdx)
                        ? rtlRun(val, { size: 19, color: '0B1B36' })
                        : new TextRun({
                            text: val,
                            size: 18,
                            color: '334155',
                            font: 'Consolas',
                          }),
                    ],
                  }),
                ],
              });
            }),
          })
      );

      docChildren.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: true,
          rows: [headerRow, ...bodyRows],
        })
      );
      docChildren.push(new Paragraph({ spacing: { after: 140 }, children: [] }));
    }
  });

  // 4. Methodology Callout
  if (spec.methodologyNoteFa) {
    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: 'F4F8FF' },
                margins: { top: 120, bottom: 120, left: 160, right: 160 },
                borders: {
                  top: thinBorder,
                  bottom: thinBorder,
                  left: thinBorder,
                  right: thinBorder,
                },
                children: [
                  new Paragraph({
                    bidirectional: true,
                    children: [
                      rtlRun(`روش‌شناسی و شفافیت علمی: ${spec.methodologyNoteFa}`, {
                        size: 19,
                        color: '334155',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const doc = new Document({
    creator: 'لرزه‌نگار ایران | SEISMO IRAN · IKIU Geological Sciences Student Association',
    title: spec.titleFa,
    description: spec.subtitleFa,
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 900,
              right: 900,
              bottom: 900,
              left: 900,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                bidirectional: true,
                alignment: AlignmentType.RIGHT,
                children: [
                  rtlRun(`${spec.titleFa}  ·  لرزه‌نگار ایران | SEISMO IRAN`, { size: 17, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                bidirectional: true,
                alignment: AlignmentType.CENTER,
                children: [
                  rtlRun(
                    `انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)${
                      spec.dataSourceFooterFa ? ` · ${spec.dataSourceFooterFa}` : ''
                    }  |  صفحه `,
                    { size: 17, color: '64748B' }
                  ),
                  new TextRun({ children: [PageNumber.CURRENT], size: 17, color: '64748B' }),
                  rtlRun(' از ', { size: 17, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 17, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `${spec.filenameBase}-${stamp}.docx`);
}

export function buildProvinceComparisonSpec(
  params: Omit<ProvincePdfExportParams, 'filename'>
): StructuredReportSpec {
  const { report, insights, rows, periodLabelFa, minMagLabelFa, groupLabelFa, charts } = params;

  const sections: ReportSectionBlock[] = [
    {
      title: 'خلاصه تحلیلی و یافته‌های آماری کلیدی',
      bullets: [
        insights.headlineSummaryFa,
        insights.topActivityFindingFa,
        insights.energyAndMagnitudeFindingFa,
        insights.rateAnomalyFindingFa,
        insights.depthRegimeFindingFa,
      ],
    },
    ...charts.map((c) => ({
      title: c.title,
      chartTitle: c.title,
      chartEl: c.el,
    })),
    {
      title: `جدول آماری تفصیلی فعالیت لرزه‌ای استان‌ها (${rows.length} ردیف)`,
      table: {
        headers: [
          'ردیف',
          'استان',
          'تعداد کل',
          'M≥3.5 / 4.5',
          'بیشینه M',
          'ژرفا (km)',
          'کم‌عمق٪',
          'انرژی log₁₀J',
          'نرخ روزانه',
          'نسبت مبنا',
        ],
        rtlCols: [1],
        colWeights: [0.5, 1.8, 0.9, 1.1, 1.0, 1.0, 0.9, 1.15, 0.95, 0.95],
        rows: rows.map((row, idx) => [
          String(idx + 1),
          row.provinceFa,
          String(row.totalEvents),
          `${row.m35PlusCount} / ${row.m45PlusCount}`,
          row.maxMagnitude !== null ? `M ${row.maxMagnitude.toFixed(1)}` : '—',
          row.meanDepthKm !== null ? `${row.meanDepthKm}` : '—',
          row.totalEvents > 0 ? `${row.shallowSharePct}%` : '—',
          row.releasedEnergyLog10J !== null ? String(row.releasedEnergyLog10J) : '—',
          String(row.dailyRate),
          row.rateChangeRatio !== null ? `${row.rateChangeRatio}x` : '—',
        ]),
      },
    },
  ];

  return {
    filenameBase: 'seismo-iran-provinces-report',
    titleFa: 'گزارش تحلیلی و آماری لرزه‌خیزی استان‌های ایران',
    subtitleFa: 'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
    metaLines: [
      `بازه مطالعه: ${periodLabelFa} (${report.durationDays} روز) · از ${formatPersianDateTime(report.startIso)} تا ${formatPersianDateTime(report.endIso)}`,
      `فیلتر بزرگا: ${minMagLabelFa} · محدوده مقایسه: ${groupLabelFa} · تاریخ صدور: ${formatPersianDateTime(report.generatedAt)}`,
    ],
    kpis: [
      {
        label: 'کل رخدادهای کشور',
        value: String(report.totalIranEvents),
        sub: `بازه ${report.durationDays} روزه`,
        tone: 'navy',
      },
      {
        label: 'استان‌های فعال',
        value: `${report.activeProvincesCount} / ${report.provinces.length}`,
        sub: 'پوشش استانی کاتالوگ',
        tone: 'blue',
      },
      {
        label: 'پُرلرزه‌ترین استان',
        value: report.topProvinceByCount || 'ثبت نشده',
        sub: 'بیشترین فراوانی رخداد',
        tone: 'amber',
      },
      {
        label: 'بیشترین انرژی',
        value: report.topProvinceByEnergy || 'ثبت نشده',
        sub: 'انرژی گوتنبرگ–ریشتر',
        tone: 'teal',
      },
      {
        label: 'نرخ روزانه / مبنا',
        value: `${report.nationalDailyRate} / ${report.baselineDailyRate ?? '—'}`,
        sub: 'رخداد در روز',
        tone: 'sky',
      },
    ],
    sections,
    methodologyNoteFa: insights.methodologyNoteFa,
    dataSourceFooterFa: `منبع کاتالوگ: ${report.dataSourceNameFa}`,
  };
}

export async function downloadProvinceComparisonDocx(
  params: ProvincePdfExportParams
): Promise<void> {
  const spec = buildProvinceComparisonSpec(params);
  await downloadStructuredDocx(spec);
}

export function formatReportGeneratedLine(): string {
  return `تاریخ صدور گزارش: ${formatPersianDateTime(new Date().toISOString())}`;
}
