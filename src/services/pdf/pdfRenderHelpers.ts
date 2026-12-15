import { degrees, type PDFPage } from 'pdf-lib';

export interface PageVisualGeometry {
  /** CropBox (or MediaBox fallback) origin X in unrotated PDF user space. */
  cropX: number;
  /** CropBox (or MediaBox fallback) origin Y in unrotated PDF user space. */
  cropY: number;
  /** CropBox width in unrotated PDF user space. */
  cropWidth: number;
  /** CropBox height in unrotated PDF user space. */
  cropHeight: number;
  /** Normalized page rotation angle (0, 90, 180, or 270). */
  rotation: 0 | 90 | 180 | 270;
  /** Effective visual width as seen by the user after page rotation. */
  visualWidth: number;
  /** Effective visual height as seen by the user after page rotation. */
  visualHeight: number;
}

/**
 * Computes visual page dimensions and CropBox origin accounting for /Rotate (0/90/180/270).
 */
export function getPageVisualGeometry(page: PDFPage): PageVisualGeometry {
  const rawAngle = ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const rotation = (rawAngle === 90 || rawAngle === 180 || rawAngle === 270 ? rawAngle : 0) as
    | 0
    | 90
    | 180
    | 270;

  let crop = page.getCropBox();
  if (!crop || !Number.isFinite(crop.width) || crop.width <= 0 || crop.height <= 0) {
    crop = page.getMediaBox();
  }
  const cropX = Number.isFinite(crop.x) ? crop.x : 0;
  const cropY = Number.isFinite(crop.y) ? crop.y : 0;
  const cropWidth = Math.max(1, crop.width || page.getSize().width);
  const cropHeight = Math.max(1, crop.height || page.getSize().height);

  const swapped = rotation === 90 || rotation === 270;
  return {
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    rotation,
    visualWidth: swapped ? cropHeight : cropWidth,
    visualHeight: swapped ? cropWidth : cropHeight,
  };
}

export interface PdfMappedRect {
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: ReturnType<typeof degrees>;
  rotationDegrees: number;
}

/**
 * Maps a visual rectangle defined in top-left screen coordinates (in visual PDF points)
 * onto the underlying PDF page coordinate space so the element appears upright at the exact
 * visual location regardless of page /Rotate (0/90/180/270) or non-zero CropBox origin.
 */
export function mapVisualRectToPdfPage(
  geom: PageVisualGeometry,
  visualX: number,
  visualYFromTop: number,
  visualW: number,
  visualH: number,
  extraVisualRotationDeg = 0,
): PdfMappedRect {
  const { cropX, cropY, cropWidth, cropHeight, rotation } = geom;
  // Convert top-left visual coordinates into visual bottom-left coordinates (vx, vy)
  const vx = visualX;
  const vy = geom.visualHeight - visualYFromTop - visualH;

  // Map the bottom-left anchor of the upright element in visual space to unrotated PDF space
  let pdfX: number;
  let pdfY: number;

  if (rotation === 90) {
    // 90° CW display: visual +X goes down PDF -Y; visual +Y goes right PDF +X
    pdfX = cropX + vy;
    pdfY = cropY + cropHeight - vx;
  } else if (rotation === 180) {
    // 180° display: visual +X goes PDF -X; visual +Y goes PDF -Y
    pdfX = cropX + cropWidth - vx;
    pdfY = cropY + cropHeight - vy;
  } else if (rotation === 270) {
    // 270° CW (90° CCW) display: visual +X goes PDF +Y; visual +Y goes PDF -X
    pdfX = cropX + cropWidth - vy;
    pdfY = cropY + vx;
  } else {
    pdfX = cropX + vx;
    pdfY = cropY + vy;
  }

  // Note: pdf-lib's degrees(theta) rotates counter-clockwise around (x, y).
  // When page has /Rotate = 90 (displayed 90° CW), content must be rotated -90° (= 270° CCW)
  // in PDF user space so that after the viewer's +90° CW display rotation it appears upright!
  const counterRotation = (360 - rotation) % 360;
  const totalDeg = (counterRotation + extraVisualRotationDeg + 360) % 360;

  return {
    x: pdfX,
    y: pdfY,
    width: visualW,
    height: visualH,
    rotate: degrees(totalDeg),
    rotationDegrees: totalDeg,
  };
}

/**
 * Checks whether a string can be safely encoded by pdf-lib's StandardFonts (WinAnsiEncoding).
 */
export function isWinAnsiEncodable(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d) continue;
    if (code >= 0x20 && code <= 0x7e) continue;
    // Common WinAnsi Latin-1 range (0xA0..0xFF) excluding unassigned controls
    if (code >= 0xa0 && code <= 0xff) continue;
    // Euro sign & smart quotes / dashes present in WinAnsi
    if (
      code === 0x20ac ||
      code === 0x2013 ||
      code === 0x2014 ||
      code === 0x2018 ||
      code === 0x2019 ||
      code === 0x201c ||
      code === 0x201d ||
      code === 0x2022 ||
      code === 0x2026 ||
      code === 0x2122
    ) {
      continue;
    }
    return false;
  }
  return true;
}

/**
 * Fallback sanitizer when Canvas 2D is unavailable (e.g., headless tests) so pdf-lib never crashes.
 */
export function toWinAnsiFallback(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}

export interface UnicodeStampOptions {
  fontSizePt: number;
  colorHex: string;
  fontWeight?: 'normal' | 'bold';
  fontFamily?: string;
  backgroundHex?: string | null;
  paddingPt?: number;
}

/**
 * Renders any Unicode text (Hindi, Telugu, Arabic, CJK, Cyrillic, currency symbols, emoji)
 * into a crisp 3x-DPI transparent PNG so pdf-lib can embed it cleanly without WinAnsi errors.
 * Returns null in environments without Canvas 2D support (e.g., jsdom).
 */
export async function renderUnicodeTextToPng(
  text: string,
  options: UnicodeStampOptions,
): Promise<{ pngBytes: Uint8Array; widthPt: number; heightPt: number } | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const scale = 3;
  const weight = options.fontWeight === 'bold' ? '700' : '500';
  const family =
    options.fontFamily ||
    '"Noto Sans", "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontPx = Math.max(10, options.fontSizePt * scale);
  const padPx = Math.round((options.paddingPt ?? 3) * scale);

  ctx.font = `${weight} ${fontPx}px ${family}`;
  const metrics = ctx.measureText(text);
  const measuredW = Math.max(fontPx * 0.5, metrics.width);
  const ascent = metrics.actualBoundingBoxAscent || fontPx * 0.82;
  const descent = metrics.actualBoundingBoxDescent || fontPx * 0.24;

  const widthPx = Math.ceil(measuredW + padPx * 2);
  const heightPx = Math.ceil(ascent + descent + padPx * 2);

  canvas.width = Math.max(4, widthPx);
  canvas.height = Math.max(4, heightPx);

  const drawCtx = canvas.getContext('2d');
  if (!drawCtx) return null;

  if (options.backgroundHex) {
    drawCtx.fillStyle = options.backgroundHex;
    const r = Math.min(8 * scale, heightPx / 2);
    drawCtx.beginPath();
    drawCtx.moveTo(r, 0);
    drawCtx.lineTo(widthPx - r, 0);
    drawCtx.quadraticCurveTo(widthPx, 0, widthPx, r);
    drawCtx.lineTo(widthPx, heightPx - r);
    drawCtx.quadraticCurveTo(widthPx, heightPx, widthPx - r, heightPx);
    drawCtx.lineTo(r, heightPx);
    drawCtx.quadraticCurveTo(0, heightPx, 0, heightPx - r);
    drawCtx.lineTo(0, r);
    drawCtx.quadraticCurveTo(0, 0, r, 0);
    drawCtx.closePath();
    drawCtx.fill();
  }

  drawCtx.font = `${weight} ${fontPx}px ${family}`;
  drawCtx.fillStyle = options.colorHex;
  drawCtx.textBaseline = 'alphabetic';
  drawCtx.fillText(text, padPx, padPx + ascent);

  try {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/png');
    });
    if (!blob) return null;
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    return {
      pngBytes,
      widthPt: widthPx / scale,
      heightPt: heightPx / scale,
    };
  } catch {
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function toRomanNumeral(num: number, lowercase = false): string {
  const n = Math.max(1, Math.min(3999, Math.floor(num)));
  const pairs: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let remaining = n;
  let result = '';
  for (const [val, sym] of pairs) {
    while (remaining >= val) {
      result += sym;
      remaining -= val;
    }
  }
  return lowercase ? result.toLowerCase() : result;
}

export function formatBatesNumber(
  seq: number,
  prefix = 'DOC-',
  suffix = '',
  digits = 4,
): string {
  const safeDigits = Math.max(1, Math.min(10, Math.floor(digits)));
  const padded = String(Math.max(0, Math.floor(seq))).padStart(safeDigits, '0');
  return `${prefix}${padded}${suffix}`;
}
