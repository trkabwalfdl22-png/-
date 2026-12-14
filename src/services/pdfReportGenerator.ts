import type {
  ProvinceAnalyticalInsights,
  ProvinceComparisonReport,
  ProvinceStatisticalSummary,
} from '../types/seismic';
import { formatPersianDateTime } from '../utils/formatters';
import { getPlotly } from '../utils/plotlyLoader';

interface ChartSnapshotInput {
  title: string;
  el: HTMLDivElement | null;
}

export interface ProvincePdfExportParams {
  report: ProvinceComparisonReport;
  insights: ProvinceAnalyticalInsights;
  rows: ProvinceStatisticalSummary[];
  periodLabelFa: string;
  minMagLabelFa: string;
  groupLabelFa: string;
  charts: ChartSnapshotInput[];
  filename?: string;
}

const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN = 60;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = PAGE_H - 36;
const MAX_BODY_Y = PAGE_H - 76;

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

async function captureChartImage(el: HTMLDivElement | null): Promise<HTMLImageElement | null> {
  if (!el || !el.querySelector('.plot-container')) return null;
  try {
    const Plotly = await getPlotly();
    const dataUrl = await Plotly.toImage(el, {
      format: 'png',
      width: 1060,
      height: 390,
      scale: 2,
    });
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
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
    '700 20px Vazirmatn, sans-serif',
    '#0B1B36'
  );
  drawLtrText(
    ctx,
    'SEISMO IRAN · لرزه‌نگار ایران',
    MARGIN + 20,
    MARGIN + 20,
    '600 15px Vazirmatn, "JetBrains Mono", sans-serif',
    '#1D4ED8',
    'left'
  );
  return MARGIN + 76;
}

export async function downloadProvinceComparisonPdf(
  params: ProvincePdfExportParams
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const { report, insights, rows, periodLabelFa, minMagLabelFa, groupLabelFa, charts } = params;

  const capturedCharts: Array<{ title: string; img: HTMLImageElement }> = [];
  for (const ch of charts) {
    const img = await captureChartImage(ch.el);
    if (img) capturedCharts.push({ title: ch.title, img });
  }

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

  // --- PAGE 1 HEADER BANNER ---
  const grad = ctx.createLinearGradient(MARGIN, y, PAGE_W - MARGIN, y + 148);
  grad.addColorStop(0, '#EFF6FF');
  grad.addColorStop(1, '#F8FBFF');
  fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, 148, 18, '#F4F8FF', '#93C5FD', 1.8);
  ctx.save();
  roundRectPath(ctx, MARGIN, y, CONTENT_W, 148, 18);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  drawRtlText(
    ctx,
    'گزارش تحلیلی و آماری لرزه‌خیزی استان‌های ایران',
    PAGE_W - MARGIN - 26,
    y + 20,
    '800 28px Vazirmatn, sans-serif',
    '#0B1B36'
  );
  drawRtlText(
    ctx,
    'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
    PAGE_W - MARGIN - 26,
    y + 58,
    '500 17px Vazirmatn, sans-serif',
    '#1E3A5F'
  );
  drawLtrText(
    ctx,
    'SEISMO IRAN',
    MARGIN + 26,
    y + 24,
    '700 21px "JetBrains Mono", monospace',
    '#1D4ED8',
    'left'
  );

  const startPersian = formatPersianDateTime(report.startIso);
  const endPersian = formatPersianDateTime(report.endIso);
  const metaLine1 = `بازه مطالعه: ${periodLabelFa} (${report.durationDays} روز)  ·  از ${startPersian} تا ${endPersian}`;
  const metaLine2 = `فیلتر بزرگا: ${minMagLabelFa}  ·  محدوده مقایسه: ${groupLabelFa}  ·  تاریخ صدور: ${formatPersianDateTime(report.generatedAt)}`;

  drawRtlText(
    ctx,
    metaLine1,
    PAGE_W - MARGIN - 26,
    y + 94,
    '500 14px Vazirmatn, sans-serif',
    '#334155'
  );
  drawRtlText(
    ctx,
    metaLine2,
    PAGE_W - MARGIN - 26,
    y + 118,
    '500 14px Vazirmatn, sans-serif',
    '#475569'
  );

  y += 168;

  // --- KPI SUMMARY STRIP ---
  const kpis = [
    {
      label: 'کل رخدادهای کشور',
      value: String(report.totalIranEvents),
      sub: `بازه ${report.durationDays} روزه`,
      color: '#0B1B36',
    },
    {
      label: 'استان‌های فعال',
      value: `${report.activeProvincesCount} / ${report.provinces.length}`,
      sub: 'پوشش استانی کاتالوگ',
      color: '#1D4ED8',
    },
    {
      label: 'پُرلرزه‌ترین استان',
      value: report.topProvinceByCount || 'ثبت نشده',
      sub: 'بیشترین فراوانی رخداد',
      color: '#B45309',
    },
    {
      label: 'بیشترین انرژی',
      value: report.topProvinceByEnergy || 'ثبت نشده',
      sub: 'انرژی گوتنبرگ–ریشتر',
      color: '#0F766E',
    },
    {
      label: 'نرخ روزانه / مبنای ۳۶۵ر',
      value: `${report.nationalDailyRate} / ${report.baselineDailyRate ?? '—'}`,
      sub: 'رخداد در روز (کل ایران)',
      color: '#0369A1',
    },
  ];

  const gap = 12;
  const kpiW = (CONTENT_W - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, idx) => {
    // RTL order: index 0 on the right
    const x = PAGE_W - MARGIN - (idx + 1) * kpiW - idx * gap;
    fillStrokeRoundedBox(ctx, x, y, kpiW, 108, 14, '#FFFFFF', '#DBEAFE', 1.4);
    drawRtlText(
      ctx,
      k.label,
      x + kpiW - 14,
      y + 14,
      '600 14px Vazirmatn, sans-serif',
      '#64748B'
    );
    drawRtlText(
      ctx,
      k.value,
      x + kpiW - 14,
      y + 42,
      '700 22px Vazirmatn, sans-serif',
      k.color
    );
    drawRtlText(
      ctx,
      k.sub,
      x + kpiW - 14,
      y + 78,
      '400 12px Vazirmatn, sans-serif',
      '#64748B'
    );
  });

  y += 126;

  // --- ANALYTICAL FINDINGS SECTION ---
  const bulletTexts = [
    insights.headlineSummaryFa,
    insights.topActivityFindingFa,
    insights.energyAndMagnitudeFindingFa,
    insights.rateAnomalyFindingFa,
    insights.depthRegimeFindingFa,
  ];
  const bulletFont = '500 15.5px Vazirmatn, sans-serif';
  const bulletLineH = 26;
  const wrappedBullets = bulletTexts.map((txt, idx) =>
    wrapRtlLines(ctx, `${idx + 1}. ${txt}`, CONTENT_W - 52, bulletFont)
  );
  const insightsBodyH = wrappedBullets.reduce(
    (sum, lines) => sum + lines.length * bulletLineH + 10,
    0
  );
  const insightsBoxH = 62 + insightsBodyH + 14;

  fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, insightsBoxH, 16, '#F8FBFF', '#BFDBFE', 1.4);
  drawRtlText(
    ctx,
    'خلاصه تحلیلی و یافته‌های آماری کلیدی',
    PAGE_W - MARGIN - 22,
    y + 18,
    '700 19px Vazirmatn, sans-serif',
    '#1D4ED8'
  );

  let iy = y + 54;
  wrappedBullets.forEach((lines) => {
    lines.forEach((line) => {
      drawRtlText(ctx, line, PAGE_W - MARGIN - 24, iy, bulletFont, '#1E293B');
      iy += bulletLineH;
    });
    iy += 10;
  });

  y += insightsBoxH + 20;

  // --- CHARTS (Auto-paginated) ---
  for (const ch of capturedCharts) {
    const chartBoxH = 390;
    if (y + chartBoxH > MAX_BODY_Y) {
      startNewPage('نمودارهای مقایسه آماری و روند زمانی استان‌ها');
    }
    fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, chartBoxH, 14, '#FFFFFF', '#DBEAFE', 1.3);
    drawRtlText(
      ctx,
      ch.title,
      PAGE_W - MARGIN - 20,
      y + 14,
      '700 16px Vazirmatn, sans-serif',
      '#0B1B36'
    );
    ctx.drawImage(ch.img, MARGIN + 26, y + 44, CONTENT_W - 52, chartBoxH - 56);
    y += chartBoxH + 18;
  }

  // --- PROVINCE STATISTICAL TABLE ---
  const drawTableHeader = (startY: number): number => {
    drawRtlText(
      ctx,
      `جدول آماری تفصیلی فعالیت لرزه‌ای استان‌ها (${rows.length} ردیف)`,
      PAGE_W - MARGIN,
      startY,
      '700 19px Vazirmatn, sans-serif',
      '#0B1B36'
    );
    const thY = startY + 34;
    fillStrokeRoundedBox(ctx, MARGIN, thY, CONTENT_W, 40, 8, '#EFF6FF', '#BFDBFE', 1);
    return thY;
  };

  // Column widths sum = CONTENT_W (1120)
  // RTL order from right edge (PAGE_W - MARGIN) to left edge (MARGIN)
  const cols: Array<{ label: string; width: number; align: 'right' | 'center' }> = [
    { label: 'ردیف', width: 52, align: 'center' },
    { label: 'استان', width: 204, align: 'right' },
    { label: 'تعداد کل', width: 96, align: 'center' },
    { label: 'M≥3.5 / 4.5', width: 122, align: 'center' },
    { label: 'بیشینه M', width: 108, align: 'center' },
    { label: 'ژرفا (km)', width: 112, align: 'center' },
    { label: 'کم‌عمق٪', width: 98, align: 'center' },
    { label: 'انرژی log₁₀J', width: 126, align: 'center' },
    { label: 'نرخ روزانه', width: 102, align: 'center' },
    { label: 'نسبت مبنا', width: 100, align: 'center' },
  ];

  const drawColumnHeaders = (thY: number) => {
    let rightCursor = PAGE_W - MARGIN;
    for (const col of cols) {
      const cellLeft = rightCursor - col.width;
      if (col.align === 'right') {
        drawRtlText(
          ctx,
          col.label,
          rightCursor - 12,
          thY + 11,
          '700 13.5px Vazirmatn, sans-serif',
          '#1E3A5F',
          'right'
        );
      } else {
        drawRtlText(
          ctx,
          col.label,
          cellLeft + col.width / 2,
          thY + 11,
          '700 13.5px Vazirmatn, sans-serif',
          '#1E3A5F',
          'center'
        );
      }
      rightCursor = cellLeft;
    }
  };

  if (y + 150 > MAX_BODY_Y) {
    startNewPage('جدول آماری تفصیلی فعالیت لرزه‌ای استان‌های ایران');
  }

  let tableHeaderY = drawTableHeader(y);
  drawColumnHeaders(tableHeaderY);
  y = tableHeaderY + 42;

  const rowH = 38;
  rows.forEach((row, idx) => {
    if (y + rowH > MAX_BODY_Y) {
      startNewPage('ادامه جدول آماری فعالیت لرزه‌ای استان‌ها');
      tableHeaderY = drawTableHeader(y);
      drawColumnHeaders(tableHeaderY);
      y = tableHeaderY + 42;
    }

    if (idx % 2 === 1) {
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

    const values = [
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
    ];

    let rightCursor = PAGE_W - MARGIN;
    cols.forEach((col, cIdx) => {
      const cellLeft = rightCursor - col.width;
      const val = values[cIdx];
      if (cIdx === 1) {
        drawRtlText(
          ctx,
          val,
          rightCursor - 12,
          y + 10,
          '700 14px Vazirmatn, sans-serif',
          '#0B1B36',
          'right'
        );
      } else {
        const color =
          cIdx === 2 && row.totalEvents > 0
            ? '#1D4ED8'
            : cIdx === 4 && row.maxMagnitude !== null
            ? '#B45309'
            : cIdx === 7 && row.releasedEnergyLog10J !== null
            ? '#0F766E'
            : '#334155';
        drawLtrText(
          ctx,
          val,
          cellLeft + col.width / 2,
          y + 11,
          '600 13.5px "JetBrains Mono", monospace',
          color,
          'center'
        );
      }
      rightCursor = cellLeft;
    });

    y += rowH;
  });

  y += 22;

  // --- SCIENTIFIC METHODOLOGY NOTE ---
  const noteFont = '400 14px Vazirmatn, sans-serif';
  const noteLines = wrapRtlLines(
    ctx,
    `روش‌شناسی و محدودیت داده استانی: ${insights.methodologyNoteFa}`,
    CONTENT_W - 44,
    noteFont
  );
  const noteH = 26 + noteLines.length * 24;
  if (y + noteH > MAX_BODY_Y) {
    startNewPage('روش‌شناسی و شفافیت علمی گزارش');
  }
  fillStrokeRoundedBox(ctx, MARGIN, y, CONTENT_W, noteH, 12, '#F4F8FF', '#BFDBFE', 1.2);
  let ny = y + 14;
  noteLines.forEach((line) => {
    drawRtlText(ctx, line, PAGE_W - MARGIN - 20, ny, noteFont, '#334155');
    ny += 24;
  });

  // --- FOOTERS ON ALL PAGES ---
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
      `صفحه ${idx + 1} از ${totalPages}  ·  منبع کاتالوگ: ${report.dataSourceNameFa}`,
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
      '500 12px Vazirmatn, "JetBrains Mono", sans-serif',
      '#64748B',
      'left'
    );
  });

  // --- ASSEMBLE PDF ---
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
  doc.save(params.filename || `seismo-iran-provinces-report-${stamp}.pdf`);
}
