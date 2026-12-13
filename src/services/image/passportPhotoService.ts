import { createManagedCanvas, exportCanvasImage, releaseCanvas } from './imageCanvas';
import { compressImage } from './imageTransforms';

export interface PassportPreset {
  id: string;
  label: string;
  region: string;
  physicalLabel: string;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  recommendedBg: string;
  notes: string;
}

export const PASSPORT_PRESETS: PassportPreset[] = [
  {
    id: 'india-passport',
    label: 'India Passport / Visa',
    region: 'India',
    physicalLabel: '35 × 45 mm',
    widthMm: 35,
    heightMm: 45,
    widthPx: 413,
    heightPx: 531,
    recommendedBg: '#FFFFFF',
    notes: 'Official 35 × 45 mm (300 DPI) white background standard for Indian Passport, OCI, and exams.',
  },
  {
    id: 'us-passport',
    label: 'US Passport / Visa',
    region: 'USA',
    physicalLabel: '2 × 2 in (51 × 51 mm)',
    widthMm: 50.8,
    heightMm: 50.8,
    widthPx: 600,
    heightPx: 600,
    recommendedBg: '#FFFFFF',
    notes: 'Official 2 × 2 inch (600 × 600 px at 300 DPI) square photo with plain white background.',
  },
  {
    id: 'uk-schengen',
    label: 'UK / Schengen / EU Visa',
    region: 'Europe',
    physicalLabel: '35 × 45 mm',
    widthMm: 35,
    heightMm: 45,
    widthPx: 413,
    heightPx: 531,
    recommendedBg: '#F1F5F9',
    notes: 'Standard 35 × 45 mm biometric photo with light neutral gray or off-white background.',
  },
  {
    id: 'india-pan-stamp',
    label: 'PAN Card / Stamp Size',
    region: 'India',
    physicalLabel: '25 × 35 mm',
    widthMm: 25,
    heightMm: 35,
    widthPx: 295,
    heightPx: 413,
    recommendedBg: '#FFFFFF',
    notes: 'Compact 25 × 35 mm format commonly required for PAN card, driving license, and local ID forms.',
  },
  {
    id: 'canada-visa',
    label: 'Canada Visa / PR',
    region: 'Canada',
    physicalLabel: '50 × 70 mm',
    widthMm: 50,
    heightMm: 70,
    widthPx: 591,
    heightPx: 827,
    recommendedBg: '#FFFFFF',
    notes: 'Official 50 × 70 mm portrait dimensions at 300 DPI with plain white background.',
  },
  {
    id: 'australia-passport',
    label: 'Australia Passport',
    region: 'Australia',
    physicalLabel: '35 × 45 mm',
    widthMm: 35,
    heightMm: 45,
    widthPx: 413,
    heightPx: 531,
    recommendedBg: '#F8FAFC',
    notes: 'Official 35 × 45 mm (300 DPI) light gray or plain white background for Australian Passport.',
  },
  {
    id: 'japan-visa',
    label: 'Japan Visa / Square ID',
    region: 'Japan',
    physicalLabel: '45 × 45 mm',
    widthMm: 45,
    heightMm: 45,
    widthPx: 531,
    heightPx: 531,
    recommendedBg: '#FFFFFF',
    notes: '45 × 45 mm square biometric format at 300 DPI.',
  },
];

export interface PrintSheetSpec {
  id: '4x6' | '5x7' | 'a4';
  label: string;
  physicalLabel: string;
  widthPx: number;
  heightPx: number;
}

export const PRINT_SHEETS: PrintSheetSpec[] = [
  {
    id: '4x6',
    label: '4 × 6 in Photo Card',
    physicalLabel: '10 × 15 cm (300 DPI)',
    widthPx: 1800,
    heightPx: 1200,
  },
  {
    id: '5x7',
    label: '5 × 7 in Photo Sheet',
    physicalLabel: '12.7 × 17.8 cm (300 DPI)',
    widthPx: 2100,
    heightPx: 1500,
  },
  {
    id: 'a4',
    label: 'A4 Printable Sheet',
    physicalLabel: '210 × 297 mm (300 DPI)',
    widthPx: 2480,
    heightPx: 3508,
  },
];

export const PASSPORT_BG_COLORS = [
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Off-White', hex: '#F8FAFC' },
  { label: 'Light Gray', hex: '#E2E8F0' },
  { label: 'Sky Blue', hex: '#DBEAFE' },
  { label: 'Passport Blue', hex: '#60A5FA' },
];

export interface PassportPhotoConfig {
  presetId: string;
  /** Custom width in millimeters when presetId === 'custom' (15–150 mm). */
  customWidthMm?: number;
  /** Custom height in millimeters when presetId === 'custom' (15–150 mm). */
  customHeightMm?: number;
  backgroundHex: string;
  /** 1.0 = cover-fit minimum scale; up to 3.0x zoom */
  zoom: number;
  /** Horizontal offset as percentage (-50 to +50) */
  offsetX: number;
  /** Vertical offset as percentage (-50 to +50) */
  offsetY: number;
  /** Brightness percentage (70 to 130, default 100) */
  brightness: number;
  /** Contrast percentage (70 to 130, default 100) */
  contrast: number;
  /** Show subtle thin border around printed copies */
  showBorder: boolean;
  /** Show dashed scissor cut lines on printable sheets */
  showCutGuides: boolean;
}

export const DEFAULT_PASSPORT_CONFIG: PassportPhotoConfig = {
  presetId: 'india-passport',
  customWidthMm: 35,
  customHeightMm: 45,
  backgroundHex: '#FFFFFF',
  zoom: 1.05,
  offsetX: 0,
  offsetY: 0,
  brightness: 100,
  contrast: 100,
  showBorder: true,
  showCutGuides: true,
};

export function mmToPxAt300Dpi(mm: number): number {
  const clamped = Math.max(15, Math.min(150, Number.isFinite(mm) ? mm : 35));
  return Math.max(120, Math.round((clamped / 25.4) * 300));
}

export function getPassportPreset(id: string): PassportPreset {
  return PASSPORT_PRESETS.find((p) => p.id === id) ?? PASSPORT_PRESETS[0];
}

export function resolvePassportPreset(config: Pick<PassportPhotoConfig, 'presetId' | 'customWidthMm' | 'customHeightMm'>): PassportPreset {
  if (config.presetId === 'custom') {
    const wMm = Math.max(15, Math.min(150, Number.isFinite(config.customWidthMm) ? (config.customWidthMm as number) : 35));
    const hMm = Math.max(15, Math.min(150, Number.isFinite(config.customHeightMm) ? (config.customHeightMm as number) : 45));
    const wPx = mmToPxAt300Dpi(wMm);
    const hPx = mmToPxAt300Dpi(hMm);
    return {
      id: 'custom',
      label: 'Custom Photo Size',
      region: 'Custom',
      physicalLabel: `${Math.round(wMm * 10) / 10} × ${Math.round(hMm * 10) / 10} mm`,
      widthMm: wMm,
      heightMm: hMm,
      widthPx: wPx,
      heightPx: hPx,
      recommendedBg: '#FFFFFF',
      notes: 'Custom dimensions calculated at 300 DPI for crisp digital or kiosk printing.',
    };
  }
  return getPassportPreset(config.presetId);
}

export function getPrintSheetSpec(id: PrintSheetSpec['id']): PrintSheetSpec {
  return PRINT_SHEETS.find((s) => s.id === id) ?? PRINT_SHEETS[0];
}

export interface SheetLayoutMetrics {
  cols: number;
  rows: number;
  count: number;
  cellWidth: number;
  cellHeight: number;
  gapPx: number;
  startX: number;
  startY: number;
}

export function computeSheetLayout(
  sheet: PrintSheetSpec,
  preset: PassportPreset,
  gapPx = 22,
  outerMarginPx = 36,
): SheetLayoutMetrics {
  const usableW = Math.max(100, sheet.widthPx - outerMarginPx * 2);
  const usableH = Math.max(100, sheet.heightPx - outerMarginPx * 2);

  const cols = Math.max(1, Math.floor((usableW + gapPx) / (preset.widthPx + gapPx)));
  const rows = Math.max(1, Math.floor((usableH + gapPx) / (preset.heightPx + gapPx)));

  const totalW = cols * preset.widthPx + (cols - 1) * gapPx;
  const totalH = rows * preset.heightPx + (rows - 1) * gapPx;

  return {
    cols,
    rows,
    count: cols * rows,
    cellWidth: preset.widthPx,
    cellHeight: preset.heightPx,
    gapPx,
    startX: Math.round((sheet.widthPx - totalW) / 2),
    startY: Math.round((sheet.heightPx - totalH) / 2),
  };
}

/**
 * Renders the framed passport photo onto a target canvas at exact preset dimensions.
 * Optionally overlays subtle head/eye biometric alignment guides for preview only.
 */
export function renderPassportPhotoToCanvas(
  canvas: HTMLCanvasElement,
  source: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  config: PassportPhotoConfig,
  showAlignmentGuide = false,
): void {
  const preset = resolvePassportPreset(config);
  canvas.width = preset.widthPx;
  canvas.height = preset.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = config.backgroundHex || '#FFFFFF';
  ctx.fillRect(0, 0, preset.widthPx, preset.heightPx);

  const coverScale = Math.max(preset.widthPx / Math.max(1, sourceWidth), preset.heightPx / Math.max(1, sourceHeight));
  const drawScale = coverScale * Math.max(0.5, Math.min(3.5, config.zoom));
  const drawW = sourceWidth * drawScale;
  const drawH = sourceHeight * drawScale;

  const centerX = preset.widthPx / 2 + (config.offsetX / 100) * preset.widthPx;
  const centerY = preset.heightPx / 2 + (config.offsetY / 100) * preset.heightPx;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (config.brightness !== 100 || config.contrast !== 100) {
    ctx.filter = `brightness(${config.brightness}%) contrast(${config.contrast}%)`;
  }
  ctx.drawImage(source, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
  ctx.filter = 'none';

  if (showAlignmentGuide) {
    // Biometric oval + eye-line + crown/chin margins
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.72)';
    ctx.lineWidth = Math.max(2, preset.widthPx * 0.004);
    ctx.setLineDash([8, 6]);

    // Head oval centered horizontally, roughly 12% to 74% vertically
    const cx = preset.widthPx / 2;
    const cy = preset.heightPx * 0.43;
    const rx = preset.widthPx * 0.27;
    const ry = preset.heightPx * 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Eye line around 42% from top
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
    ctx.beginPath();
    ctx.moveTo(preset.widthPx * 0.12, preset.heightPx * 0.42);
    ctx.lineTo(preset.widthPx * 0.88, preset.heightPx * 0.42);
    ctx.stroke();

    // Shoulder line around 82% from top
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.55)';
    ctx.beginPath();
    ctx.moveTo(preset.widthPx * 0.08, preset.heightPx * 0.82);
    ctx.lineTo(preset.widthPx * 0.92, preset.heightPx * 0.82);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

/**
 * Exports a single digital passport photo in JPEG or PNG, with optional exact Target-KB compression.
 */
export async function exportSinglePassportPhoto(
  source: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  config: PassportPhotoConfig,
  options: { format: 'image/jpeg' | 'image/png'; targetSizeKb?: number },
): Promise<{ blob: Blob; width: number; height: number; sizeBytes: number; extension: string }> {
  const preset = resolvePassportPreset(config);
  const { canvas } = createManagedCanvas(preset.widthPx, preset.heightPx);
  try {
    renderPassportPhotoToCanvas(canvas, source, sourceWidth, sourceHeight, config, false);
    const initial = await exportCanvasImage(canvas, options.format, 0.94);

    if (
      options.format === 'image/jpeg' &&
      typeof options.targetSizeKb === 'number' &&
      options.targetSizeKb > 0 &&
      initial.sizeBytes > options.targetSizeKb * 1024
    ) {
      const compressed = await compressImage(initial.blob, {
        outputMime: 'image/jpeg',
        quality: 0.85,
        backgroundHex: config.backgroundHex,
        targetSizeKb: options.targetSizeKb,
        allowDownscaleForTarget: true,
      });
      return {
        blob: compressed.blob,
        width: compressed.width,
        height: compressed.height,
        sizeBytes: compressed.sizeBytes,
        extension: '.jpg',
      };
    }

    return {
      blob: initial.blob,
      width: initial.width,
      height: initial.height,
      sizeBytes: initial.sizeBytes,
      extension: options.format === 'image/png' ? '.png' : '.jpg',
    };
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * Exports a high-resolution 300 DPI printable multi-photo sheet (4x6, 5x7, or A4)
 * with subtle border frames and dashed cut guides.
 */
export async function exportPassportPrintSheet(
  source: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  config: PassportPhotoConfig,
  sheetId: PrintSheetSpec['id'],
  outputType: 'jpeg' | 'pdf' = 'jpeg',
): Promise<{ blob: Blob; count: number; width: number; height: number; extension: string }> {
  const preset = resolvePassportPreset(config);
  const sheet = getPrintSheetSpec(sheetId);
  const layout = computeSheetLayout(sheet, preset);

  const { canvas: tileCanvas } = createManagedCanvas(preset.widthPx, preset.heightPx);
  const { canvas: sheetCanvas, ctx: sheetCtx } = createManagedCanvas(sheet.widthPx, sheet.heightPx);

  try {
    renderPassportPhotoToCanvas(tileCanvas, source, sourceWidth, sourceHeight, config, false);

    sheetCtx.fillStyle = '#FFFFFF';
    sheetCtx.fillRect(0, 0, sheet.widthPx, sheet.heightPx);

    for (let r = 0; r < layout.rows; r += 1) {
      for (let c = 0; c < layout.cols; c += 1) {
        const x = layout.startX + c * (layout.cellWidth + layout.gapPx);
        const y = layout.startY + r * (layout.cellHeight + layout.gapPx);
        sheetCtx.drawImage(tileCanvas, x, y, layout.cellWidth, layout.cellHeight);

        if (config.showBorder) {
          sheetCtx.strokeStyle = '#CBD5E1';
          sheetCtx.lineWidth = 2;
          sheetCtx.strokeRect(x, y, layout.cellWidth, layout.cellHeight);
        }
      }
    }

    if (config.showCutGuides) {
      sheetCtx.save();
      sheetCtx.strokeStyle = '#94A3B8';
      sheetCtx.lineWidth = 1.5;
      sheetCtx.setLineDash([10, 8]);

      // Vertical cut lines between columns and outer edges
      for (let c = 0; c <= layout.cols; c += 1) {
        const x =
          c === 0
            ? layout.startX - Math.round(layout.gapPx / 2)
            : c === layout.cols
              ? layout.startX + layout.cols * layout.cellWidth + (layout.cols - 1) * layout.gapPx + Math.round(layout.gapPx / 2)
              : layout.startX + c * layout.cellWidth + (c - 1) * layout.gapPx + Math.round(layout.gapPx / 2);
        sheetCtx.beginPath();
        sheetCtx.moveTo(x, Math.max(16, layout.startY - 28));
        sheetCtx.lineTo(
          x,
          Math.min(
            sheet.heightPx - 16,
            layout.startY + layout.rows * layout.cellHeight + (layout.rows - 1) * layout.gapPx + 28,
          ),
        );
        sheetCtx.stroke();
      }

      // Horizontal cut lines between rows and outer edges
      for (let r = 0; r <= layout.rows; r += 1) {
        const y =
          r === 0
            ? layout.startY - Math.round(layout.gapPx / 2)
            : r === layout.rows
              ? layout.startY + layout.rows * layout.cellHeight + (layout.rows - 1) * layout.gapPx + Math.round(layout.gapPx / 2)
              : layout.startY + r * layout.cellHeight + (r - 1) * layout.gapPx + Math.round(layout.gapPx / 2);
        sheetCtx.beginPath();
        sheetCtx.moveTo(Math.max(16, layout.startX - 28), y);
        sheetCtx.lineTo(
          Math.min(
            sheet.widthPx - 16,
            layout.startX + layout.cols * layout.cellWidth + (layout.cols - 1) * layout.gapPx + 28,
          ),
          y,
        );
        sheetCtx.stroke();
      }
      sheetCtx.restore();
    }

    // Subtle footer info along bottom edge outside cut area
    sheetCtx.fillStyle = '#64748B';
    sheetCtx.font = '600 22px sans-serif';
    sheetCtx.textAlign = 'center';
    sheetCtx.fillText(
      `TuttoTools Passport Sheet · ${preset.label} (${preset.physicalLabel}) · ${layout.count} copies · Print at 100% scale (300 DPI)`,
      sheet.widthPx / 2,
      sheet.heightPx - 18,
    );

    const encodedJpg = await exportCanvasImage(sheetCanvas, 'image/jpeg', 0.94);

    if (outputType === 'pdf') {
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const jpgBytes = new Uint8Array(await encodedJpg.blob.arrayBuffer());
      const embedded = await pdfDoc.embedJpg(jpgBytes);
      // Convert 300 DPI pixels to PDF points (72 pt/in)
      const ptW = (sheet.widthPx / 300) * 72;
      const ptH = (sheet.heightPx / 300) * 72;
      const page = pdfDoc.addPage([ptW, ptH]);
      page.drawImage(embedded, { x: 0, y: 0, width: ptW, height: ptH });
      const pdfBytes = await pdfDoc.save();
      return {
        blob: new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' }),
        count: layout.count,
        width: sheet.widthPx,
        height: sheet.heightPx,
        extension: '.pdf',
      };
    }

    return {
      blob: encodedJpg.blob,
      count: layout.count,
      width: sheet.widthPx,
      height: sheet.heightPx,
      extension: '.jpg',
    };
  } finally {
    releaseCanvas(tileCanvas);
    releaseCanvas(sheetCanvas);
  }
}
