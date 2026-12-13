import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { validateSingleFile } from '../fileValidationService';
import { evaluateWcagContrast, parseColorString } from '../design/colorService';
import type { FileValidationRule } from '../../types/engine';

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type QrDotStyle = 'square' | 'rounded' | 'dots' | 'classy';
export type QrFrameStyle = 'none' | 'bottom-banner';

export interface QrRenderOptions {
  width: number;
  margin: number;
  errorCorrectionLevel: QrErrorCorrectionLevel;
  darkColor: string;
  lightColor: string;
  dotStyle?: QrDotStyle;
  useGradient?: boolean;
  gradientColor?: string;
  logoDataUrl?: string;
  logoSizePercent?: number;
  frameStyle?: QrFrameStyle;
  frameText?: string;
}

export const DEFAULT_QR_OPTIONS: QrRenderOptions = {
  width: 320,
  margin: 2,
  errorCorrectionLevel: 'M',
  darkColor: '#0F172A',
  lightColor: '#FFFFFF',
  dotStyle: 'square',
  useGradient: false,
  gradientColor: '#2563EB',
  logoSizePercent: 20,
  frameStyle: 'none',
  frameText: 'SCAN ME',
};

export const QR_IMAGE_VALIDATION_RULES: FileValidationRule = {
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  maxFileSizeBytes: 15 * 1024 * 1024,
  allowEmptyFiles: false,
  verifySignature: true,
};

function sanitizeHexForQr(color: string, fallback: string): string {
  const parsed = parseColorString(color);
  if (!parsed) return fallback;
  const r = Math.round(parsed.r).toString(16).padStart(2, '0');
  const g = Math.round(parsed.g).toString(16).padStart(2, '0');
  const b = Math.round(parsed.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getQrContrastRatio(darkColor: string, lightColor: string): number {
  const fg = parseColorString(darkColor) ?? { r: 15, g: 23, b: 42, a: 1 };
  const bg = parseColorString(lightColor) ?? { r: 255, g: 255, b: 255, a: 1 };
  return evaluateWcagContrast(fg, bg).ratio;
}

// ---------------------------------------------------------------------------
// QR Payload Builders
// ---------------------------------------------------------------------------

export function buildEmailQrPayload(params: {
  to: string;
  subject?: string;
  body?: string;
}): { valid: boolean; payload: string; error?: string } {
  const to = params.to.trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { valid: false, payload: '', error: 'Please enter a valid recipient email address.' };
  }
  const query = new URLSearchParams();
  if (params.subject?.trim()) query.set('subject', params.subject.trim());
  if (params.body?.trim()) query.set('body', params.body.trim());
  const qs = query.toString();
  return { valid: true, payload: qs ? `mailto:${to}?${qs}` : `mailto:${to}` };
}

export function buildPhoneQrPayload(phone: string): {
  valid: boolean;
  payload: string;
  error?: string;
} {
  const cleaned = phone.trim().replace(/[\s()-]+/g, '');
  if (!cleaned || !/^\+?\d{3,20}$/.test(cleaned)) {
    return {
      valid: false,
      payload: '',
      error: 'Please enter a valid phone number (digits with optional leading +).',
    };
  }
  return { valid: true, payload: `tel:${cleaned}` };
}

export function buildSmsQrPayload(params: {
  phone: string;
  message?: string;
}): { valid: boolean; payload: string; error?: string } {
  const cleaned = params.phone.trim().replace(/[\s()-]+/g, '');
  if (!cleaned || !/^\+?\d{3,20}$/.test(cleaned)) {
    return {
      valid: false,
      payload: '',
      error: 'Please enter a valid phone number for SMS.',
    };
  }
  const msg = (params.message ?? '').trim();
  return { valid: true, payload: `SMSTO:${cleaned}:${msg}` };
}

export interface UpiQrInput {
  upiId: string;
  payeeName?: string;
  amount?: string | number;
  note?: string;
  currency?: string;
  transactionRef?: string;
  merchantCode?: string;
}

export function buildUpiQrPayload(input: UpiQrInput): {
  valid: boolean;
  payload: string;
  error?: string;
} {
  const upiId = input.upiId.trim();
  if (!upiId || !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId)) {
    return {
      valid: false,
      payload: '',
      error: 'Enter a valid UPI ID (for example: merchant@okaxis or name@upi).',
    };
  }

  const params = new URLSearchParams();
  params.set('pa', upiId);
  const payeeName = (input.payeeName ?? '').trim() || upiId.split('@')[0];
  params.set('pn', payeeName.slice(0, 60));

  if (input.amount !== undefined && input.amount !== '') {
    const numeric = typeof input.amount === 'number' ? input.amount : Number(String(input.amount).trim());
    if (!Number.isFinite(numeric) || numeric < 0) {
      return {
        valid: false,
        payload: '',
        error: 'Enter a valid positive UPI amount or leave it blank for open amount.',
      };
    }
    if (numeric > 10000000) {
      return {
        valid: false,
        payload: '',
        error: 'Amount exceeds the maximum supported UPI QR limit.',
      };
    }
    if (numeric > 0) {
      params.set('am', numeric.toFixed(2));
    }
  }

  params.set('cu', (input.currency ?? 'INR').trim().toUpperCase() || 'INR');

  const note = (input.note ?? '').trim();
  if (note) {
    params.set('tn', note.slice(0, 80));
  }

  const tr = (input.transactionRef ?? '').trim();
  if (tr) {
    params.set('tr', tr.slice(0, 35));
  }

  const mc = (input.merchantCode ?? '').trim();
  if (mc) {
    if (!/^\d{4}$/.test(mc)) {
      return {
        valid: false,
        payload: '',
        error: 'Merchant Category Code (MCC) must be exactly 4 digits (for example: 5411).',
      };
    }
    params.set('mc', mc);
  }

  return {
    valid: true,
    payload: `upi://pay?${params.toString()}`,
  };
}

export interface BulkQrEntry {
  index: number;
  label: string;
  payload: string;
}

/**
 * Parses multi-line text or CSV lines for Bulk QR Generation.
 * Supports either `payload` per line or `label, payload` / `label | payload` pairs.
 */
export function parseBulkQrEntries(rawText: string, maxItems = 100): {
  entries: BulkQrEntry[];
  truncatedCount: number;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sliced = lines.slice(0, maxItems);
  const entries: BulkQrEntry[] = sliced.map((line, idx) => {
    // Only split on pipe or comma when left side is a short label and right side looks like a payload
    const pipeIdx = line.indexOf('|');
    if (pipeIdx > 0 && pipeIdx < line.length - 1) {
      return {
        index: idx + 1,
        label: line.slice(0, pipeIdx).trim() || `qr-${idx + 1}`,
        payload: line.slice(pipeIdx + 1).trim(),
      };
    }
    const commaIdx = line.indexOf(',');
    if (commaIdx > 0 && commaIdx < line.length - 1 && !line.slice(0, commaIdx).includes('://')) {
      return {
        index: idx + 1,
        label: line.slice(0, commaIdx).trim() || `qr-${idx + 1}`,
        payload: line.slice(commaIdx + 1).trim(),
      };
    }
    return {
      index: idx + 1,
      label: `qr-${String(idx + 1).padStart(2, '0')}`,
      payload: line,
    };
  });

  return {
    entries: entries.filter((e) => e.payload.length > 0),
    truncatedCount: Math.max(0, lines.length - maxItems),
  };
}

export function buildWhatsAppQrPayload(params: {
  phone: string;
  message?: string;
}): { valid: boolean; payload: string; error?: string } {
  const digits = params.phone.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      payload: '',
      error: 'Enter a valid WhatsApp phone number including country code (7–15 digits).',
    };
  }
  const message = (params.message ?? '').trim();
  const base = `https://wa.me/${digits}`;
  return {
    valid: true,
    payload: message ? `${base}?text=${encodeURIComponent(message)}` : base,
  };
}

/**
 * Escapes special ZXing Wi-Fi QR characters: \ ; , : "
 */
export function escapeWifiQrField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export type WifiSecurityType = 'WPA' | 'WEP' | 'nopass';

export interface WifiQrInput {
  ssid: string;
  security: WifiSecurityType;
  password: string;
  hidden: boolean;
}

export function buildWifiQrPayload(input: WifiQrInput): {
  valid: boolean;
  payload: string;
  error?: string;
} {
  const ssid = input.ssid.trim();
  if (!ssid) {
    return { valid: false, payload: '', error: 'Network name (SSID) is required.' };
  }
  if (ssid.length > 64) {
    return { valid: false, payload: '', error: 'SSID must be 64 characters or fewer.' };
  }
  if (input.security !== 'nopass' && input.password.length === 0) {
    return {
      valid: false,
      payload: '',
      error: `A password is required for ${input.security === 'WPA' ? 'WPA/WPA2/WPA3' : 'WEP'} networks.`,
    };
  }

  const escapedSsid = escapeWifiQrField(ssid);
  const escapedPass = input.security === 'nopass' ? '' : escapeWifiQrField(input.password);
  const parts = [`T:${input.security}`, `S:${escapedSsid}`];
  if (input.security !== 'nopass') {
    parts.push(`P:${escapedPass}`);
  }
  if (input.hidden) {
    parts.push('H:true');
  }
  return {
    valid: true,
    payload: `WIFI:${parts.join(';')};;`,
  };
}

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export interface VCardInput {
  firstName: string;
  lastName: string;
  organization: string;
  title: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  note: string;
}

export function buildVCardQrPayload(input: VCardInput): {
  valid: boolean;
  payload: string;
  error?: string;
} {
  const first = input.firstName.trim();
  const last = input.lastName.trim();
  const org = input.organization.trim();

  if (!first && !last && !org) {
    return {
      valid: false,
      payload: '',
      error: 'Enter at least a first name, last name, or organization to build a vCard.',
    };
  }

  const fullName = [first, last].filter(Boolean).join(' ') || org;
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVCardValue(last)};${escapeVCardValue(first)};;;`,
    `FN:${escapeVCardValue(fullName)}`,
  ];

  if (org) lines.push(`ORG:${escapeVCardValue(org)}`);
  if (input.title.trim()) lines.push(`TITLE:${escapeVCardValue(input.title.trim())}`);
  if (input.phone.trim()) lines.push(`TEL;TYPE=CELL:${escapeVCardValue(input.phone.trim())}`);
  if (input.email.trim()) lines.push(`EMAIL:${escapeVCardValue(input.email.trim())}`);
  if (input.website.trim()) lines.push(`URL:${escapeVCardValue(input.website.trim())}`);
  if (input.address.trim()) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(input.address.trim())};;;;`);
  }
  if (input.note.trim()) lines.push(`NOTE:${escapeVCardValue(input.note.trim())}`);
  lines.push('END:VCARD');

  return { valid: true, payload: lines.join('\n') };
}

// ---------------------------------------------------------------------------
// QR Rendering & Styled Export (Dot Styles, Gradient, Center Logo, Scan Frame)
// ---------------------------------------------------------------------------

function usesCustomQrStyling(options: QrRenderOptions): boolean {
  const dotStyle = options.dotStyle ?? 'square';
  const frameStyle = options.frameStyle ?? 'none';
  return (
    dotStyle !== 'square' ||
    Boolean(options.useGradient) ||
    Boolean(options.logoDataUrl) ||
    frameStyle !== 'none'
  );
}

function isFinderModule(row: number, col: number, count: number): boolean {
  const topLeft = row < 7 && col < 7;
  const topRight = row < 7 && col >= count - 7;
  const bottomLeft = row >= count - 7 && col < 7;
  return topLeft || topRight || bottomLeft;
}

function getEffectiveEcc(options: QrRenderOptions): QrErrorCorrectionLevel {
  return options.logoDataUrl ? 'H' : options.errorCorrectionLevel;
}

function isSafeLogoDataUrl(url?: string): url is string {
  return Boolean(url && /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(url));
}

function roundedRectCanvasPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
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

function classyLeafCanvasPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  const r = size * 0.44;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function classyLeafSvgPath(x: number, y: number, size: number): string {
  const r = size * 0.44;
  const x2 = x + size;
  const y2 = y + size;
  return `M ${(x + r).toFixed(2)} ${y.toFixed(2)} L ${x2.toFixed(2)} ${y.toFixed(2)} L ${x2.toFixed(2)} ${(y2 - r).toFixed(2)} Q ${x2.toFixed(2)} ${y2.toFixed(2)} ${(x2 - r).toFixed(2)} ${y2.toFixed(2)} L ${x.toFixed(2)} ${y2.toFixed(2)} L ${x.toFixed(2)} ${(y + r).toFixed(2)} Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)} Z`;
}

function buildStyledQrSvg(payload: string, options: QrRenderOptions): string {
  const width = Math.min(1024, Math.max(128, Math.round(options.width)));
  const margin = Math.min(10, Math.max(0, Math.round(options.margin)));
  const dotStyle: QrDotStyle = options.dotStyle ?? 'square';
  const frameStyle: QrFrameStyle = options.frameStyle ?? 'none';
  const darkHex = sanitizeHexForQr(options.darkColor, '#0F172A');
  const lightHex = sanitizeHexForQr(options.lightColor, '#FFFFFF');
  const gradHex = sanitizeHexForQr(options.gradientColor ?? '#2563EB', '#2563EB');
  const useGrad = Boolean(options.useGradient);
  const hasLogo = isSafeLogoDataUrl(options.logoDataUrl);
  const logoPct = Math.min(26, Math.max(14, options.logoSizePercent ?? 20)) / 100;

  const qr = QRCode.create(payload, { errorCorrectionLevel: getEffectiveEcc(options) });
  const moduleCount = qr.modules.size;
  const totalModules = moduleCount + margin * 2;
  const cell = width / totalModules;
  const bannerHeight = frameStyle === 'bottom-banner' ? Math.round(width * 0.17) : 0;
  const totalHeight = width + bannerHeight;
  const fillRef = useGrad ? 'url(#toolora-qr-grad)' : darkHex;

  const logoBoxSize = hasLogo ? width * logoPct : 0;
  const logoPad = hasLogo ? Math.max(cell * 0.9, 6) : 0;
  const cutoutHalf = (logoBoxSize + logoPad * 2) / 2;
  const qrCenter = width / 2;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}" shape-rendering="geometricPrecision">`,
  );
  if (useGrad) {
    parts.push(
      `<defs><linearGradient id="toolora-qr-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${darkHex}"/><stop offset="100%" stop-color="${gradHex}"/></linearGradient></defs>`,
    );
  }
  parts.push(`<rect width="${width}" height="${totalHeight}" fill="${lightHex}" rx="${frameStyle === 'bottom-banner' ? 14 : 0}"/>`);

  // Draw the 3 crisp finder patterns
  const finderCorners: Array<[number, number]> = [
    [0, 0],
    [0, moduleCount - 7],
    [moduleCount - 7, 0],
  ];
  const finderOuterRx = dotStyle === 'square' ? 0 : cell * 1.4;
  const finderInnerRx = dotStyle === 'square' ? 0 : cell * 0.95;
  const finderEyeRx = dotStyle === 'dots' ? cell * 1.5 : dotStyle === 'square' ? 0 : cell * 0.65;

  for (const [fRow, fCol] of finderCorners) {
    const fx = (fCol + margin) * cell;
    const fy = (fRow + margin) * cell;
    parts.push(
      `<rect x="${fx.toFixed(2)}" y="${fy.toFixed(2)}" width="${(cell * 7).toFixed(2)}" height="${(cell * 7).toFixed(2)}" rx="${finderOuterRx.toFixed(2)}" fill="${fillRef}"/>`,
    );
    parts.push(
      `<rect x="${(fx + cell).toFixed(2)}" y="${(fy + cell).toFixed(2)}" width="${(cell * 5).toFixed(2)}" height="${(cell * 5).toFixed(2)}" rx="${finderInnerRx.toFixed(2)}" fill="${lightHex}"/>`,
    );
    parts.push(
      `<rect x="${(fx + cell * 2).toFixed(2)}" y="${(fy + cell * 2).toFixed(2)}" width="${(cell * 3).toFixed(2)}" height="${(cell * 3).toFixed(2)}" rx="${finderEyeRx.toFixed(2)}" fill="${fillRef}"/>`,
    );
  }

  // Draw data modules
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (isFinderModule(row, col, moduleCount)) continue;
      if (!qr.modules.get(row, col)) continue;
      const x = (col + margin) * cell;
      const y = (row + margin) * cell;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      if (
        hasLogo &&
        Math.abs(cx - qrCenter) < cutoutHalf &&
        Math.abs(cy - qrCenter) < cutoutHalf
      ) {
        continue;
      }

      if (dotStyle === 'dots') {
        parts.push(
          `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(cell * 0.44).toFixed(2)}" fill="${fillRef}"/>`,
        );
      } else if (dotStyle === 'rounded') {
        const inset = cell * 0.05;
        const size = cell - inset * 2;
        parts.push(
          `<rect x="${(x + inset).toFixed(2)}" y="${(y + inset).toFixed(2)}" width="${size.toFixed(2)}" height="${size.toFixed(2)}" rx="${(size * 0.34).toFixed(2)}" fill="${fillRef}"/>`,
        );
      } else if (dotStyle === 'classy') {
        const inset = cell * 0.04;
        const size = cell - inset * 2;
        parts.push(`<path d="${classyLeafSvgPath(x + inset, y + inset, size)}" fill="${fillRef}"/>`);
      } else {
        parts.push(
          `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + 0.15).toFixed(2)}" height="${(cell + 0.15).toFixed(2)}" fill="${fillRef}"/>`,
        );
      }
    }
  }

  // Center logo with clean backing pad
  if (hasLogo && options.logoDataUrl) {
    const padSize = logoBoxSize + logoPad * 2;
    const padX = qrCenter - padSize / 2;
    const padY = qrCenter - padSize / 2;
    const imgX = qrCenter - logoBoxSize / 2;
    const imgY = qrCenter - logoBoxSize / 2;
    parts.push(
      `<rect x="${padX.toFixed(2)}" y="${padY.toFixed(2)}" width="${padSize.toFixed(2)}" height="${padSize.toFixed(2)}" rx="${(padSize * 0.22).toFixed(2)}" fill="${lightHex}"/>`,
    );
    parts.push(
      `<image href="${options.logoDataUrl}" x="${imgX.toFixed(2)}" y="${imgY.toFixed(2)}" width="${logoBoxSize.toFixed(2)}" height="${logoBoxSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }

  // Bottom "Scan Me" banner frame
  if (frameStyle === 'bottom-banner' && bannerHeight > 0) {
    const padX = Math.round(width * 0.06);
    const pillH = Math.round(bannerHeight * 0.72);
    const pillY = width + Math.round((bannerHeight - pillH) * 0.32);
    const label = escapeXmlText((options.frameText?.trim() || 'SCAN ME').slice(0, 28).toUpperCase());
    const fontSize = Math.max(12, Math.round(pillH * 0.46));
    parts.push(
      `<rect x="${padX}" y="${pillY}" width="${width - padX * 2}" height="${pillH}" rx="${Math.round(pillH * 0.28)}" fill="${fillRef}"/>`,
    );
    parts.push(
      `<text x="${(width / 2).toFixed(1)}" y="${(pillY + pillH / 2 + fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="${fontSize}" letter-spacing="1.4" fill="${lightHex}">${label}</text>`,
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

async function renderStyledQrToDataUrl(payload: string, options: QrRenderOptions): Promise<string> {
  const width = Math.min(1024, Math.max(128, Math.round(options.width)));
  const margin = Math.min(10, Math.max(0, Math.round(options.margin)));
  const dotStyle: QrDotStyle = options.dotStyle ?? 'square';
  const frameStyle: QrFrameStyle = options.frameStyle ?? 'none';
  const darkHex = sanitizeHexForQr(options.darkColor, '#0F172A');
  const lightHex = sanitizeHexForQr(options.lightColor, '#FFFFFF');
  const gradHex = sanitizeHexForQr(options.gradientColor ?? '#2563EB', '#2563EB');
  const useGrad = Boolean(options.useGradient);
  const hasLogo = isSafeLogoDataUrl(options.logoDataUrl);
  const logoPct = Math.min(26, Math.max(14, options.logoSizePercent ?? 20)) / 100;

  if (typeof document === 'undefined') {
    const svg = buildStyledQrSvg(payload, options);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const bannerHeight = frameStyle === 'bottom-banner' ? Math.round(width * 0.17) : 0;
  const totalHeight = width + bannerHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const svg = buildStyledQrSvg(payload, options);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const qr = QRCode.create(payload, { errorCorrectionLevel: getEffectiveEcc(options) });
  const moduleCount = qr.modules.size;
  const totalModules = moduleCount + margin * 2;
  const cell = width / totalModules;

  // Fill background
  ctx.fillStyle = lightHex;
  ctx.fillRect(0, 0, width, totalHeight);

  const fgStyle: string | CanvasGradient = useGrad
    ? (() => {
        const g = ctx.createLinearGradient(0, 0, width, width);
        g.addColorStop(0, darkHex);
        g.addColorStop(1, gradHex);
        return g;
      })()
    : darkHex;

  // Finder patterns
  const finderCorners: Array<[number, number]> = [
    [0, 0],
    [0, moduleCount - 7],
    [moduleCount - 7, 0],
  ];
  const finderOuterRx = dotStyle === 'square' ? 0 : cell * 1.4;
  const finderInnerRx = dotStyle === 'square' ? 0 : cell * 0.95;
  const finderEyeRx = dotStyle === 'dots' ? cell * 1.5 : dotStyle === 'square' ? 0 : cell * 0.65;

  for (const [fRow, fCol] of finderCorners) {
    const fx = (fCol + margin) * cell;
    const fy = (fRow + margin) * cell;
    ctx.fillStyle = fgStyle;
    roundedRectCanvasPath(ctx, fx, fy, cell * 7, cell * 7, finderOuterRx);
    ctx.fill();

    ctx.fillStyle = lightHex;
    roundedRectCanvasPath(ctx, fx + cell, fy + cell, cell * 5, cell * 5, finderInnerRx);
    ctx.fill();

    ctx.fillStyle = fgStyle;
    roundedRectCanvasPath(ctx, fx + cell * 2, fy + cell * 2, cell * 3, cell * 3, finderEyeRx);
    ctx.fill();
  }

  // Data modules
  const logoBoxSize = hasLogo ? width * logoPct : 0;
  const logoPad = hasLogo ? Math.max(cell * 0.9, 6) : 0;
  const cutoutHalf = (logoBoxSize + logoPad * 2) / 2;
  const qrCenter = width / 2;

  ctx.fillStyle = fgStyle;
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (isFinderModule(row, col, moduleCount)) continue;
      if (!qr.modules.get(row, col)) continue;
      const x = (col + margin) * cell;
      const y = (row + margin) * cell;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      if (
        hasLogo &&
        Math.abs(cx - qrCenter) < cutoutHalf &&
        Math.abs(cy - qrCenter) < cutoutHalf
      ) {
        continue;
      }

      if (dotStyle === 'dots') {
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.44, 0, Math.PI * 2);
        ctx.fill();
      } else if (dotStyle === 'rounded') {
        const inset = cell * 0.05;
        const size = cell - inset * 2;
        roundedRectCanvasPath(ctx, x + inset, y + inset, size, size, size * 0.34);
        ctx.fill();
      } else if (dotStyle === 'classy') {
        const inset = cell * 0.04;
        const size = cell - inset * 2;
        classyLeafCanvasPath(ctx, x + inset, y + inset, size);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, cell + 0.25, cell + 0.25);
      }
    }
  }

  // Center logo
  if (hasLogo && options.logoDataUrl) {
    const padSize = logoBoxSize + logoPad * 2;
    const padX = qrCenter - padSize / 2;
    const padY = qrCenter - padSize / 2;
    ctx.fillStyle = lightHex;
    roundedRectCanvasPath(ctx, padX, padY, padSize, padSize, padSize * 0.22);
    ctx.fill();

    try {
      const logoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load center logo image.'));
        img.src = options.logoDataUrl!;
      });
      const ratio = Math.min(
        logoBoxSize / (logoImg.naturalWidth || logoImg.width || 1),
        logoBoxSize / (logoImg.naturalHeight || logoImg.height || 1),
      );
      const drawW = (logoImg.naturalWidth || logoImg.width || logoBoxSize) * ratio;
      const drawH = (logoImg.naturalHeight || logoImg.height || logoBoxSize) * ratio;
      ctx.drawImage(logoImg, qrCenter - drawW / 2, qrCenter - drawH / 2, drawW, drawH);
    } catch {
      // Leave clean center cutout if image cannot decode in headless env
    }
  }

  // Bottom banner frame
  if (frameStyle === 'bottom-banner' && bannerHeight > 0) {
    const padX = Math.round(width * 0.06);
    const pillH = Math.round(bannerHeight * 0.72);
    const pillY = width + Math.round((bannerHeight - pillH) * 0.32);
    const label = (options.frameText?.trim() || 'SCAN ME').slice(0, 28).toUpperCase();
    const fontSize = Math.max(12, Math.round(pillH * 0.46));

    ctx.fillStyle = fgStyle;
    roundedRectCanvasPath(ctx, padX, pillY, width - padX * 2, pillH, Math.round(pillH * 0.28));
    ctx.fill();

    ctx.fillStyle = lightHex;
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, width / 2, pillY + pillH / 2 + 1);
  }

  const pngUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return pngUrl;
}

export async function generateQrDataUrl(
  payload: string,
  options: QrRenderOptions = DEFAULT_QR_OPTIONS,
): Promise<string> {
  if (!payload) {
    throw new Error('Cannot generate a QR code for an empty payload.');
  }
  if (usesCustomQrStyling(options)) {
    return renderStyledQrToDataUrl(payload, options);
  }
  const width = Math.min(1024, Math.max(128, Math.round(options.width)));
  const margin = Math.min(10, Math.max(0, Math.round(options.margin)));
  return QRCode.toDataURL(payload, {
    width,
    margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: sanitizeHexForQr(options.darkColor, '#0F172A'),
      light: sanitizeHexForQr(options.lightColor, '#FFFFFF'),
    },
  });
}

export async function generateQrSvgString(
  payload: string,
  options: QrRenderOptions = DEFAULT_QR_OPTIONS,
): Promise<string> {
  if (!payload) {
    throw new Error('Cannot generate a QR SVG for an empty payload.');
  }
  if (usesCustomQrStyling(options)) {
    return buildStyledQrSvg(payload, options);
  }
  const width = Math.min(1024, Math.max(128, Math.round(options.width)));
  const margin = Math.min(10, Math.max(0, Math.round(options.margin)));
  return QRCode.toString(payload, {
    type: 'svg',
    width,
    margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: sanitizeHexForQr(options.darkColor, '#0F172A'),
      light: sanitizeHexForQr(options.lightColor, '#FFFFFF'),
    },
  });
}

export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return null;
  }
  const result = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  return result?.data ?? null;
}

export async function decodeQrFromImageFile(file: File): Promise<{
  ok: boolean;
  value?: string;
  error?: string;
}> {
  const validation = await validateSingleFile(file, QR_IMAGE_VALIDATION_RULES);
  if (!validation.valid) {
    return {
      ok: false,
      error: validation.errors[0]?.message ?? 'Invalid image file selected.',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image file.'));
      el.src = objectUrl;
    });

    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { ok: false, error: 'Canvas 2D context is not available in this browser.' };
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const decoded = decodeQrFromImageData(imageData.data, width, height);

    // Release canvas backing buffer promptly
    canvas.width = 0;
    canvas.height = 0;

    if (!decoded) {
      return {
        ok: false,
        error:
          'No QR code could be detected in this image. Ensure the QR code is sharp, well-lit, and has a clear quiet zone border.',
      };
    }
    return { ok: true, value: decoded };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to scan QR code from this image.',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export type DecodedPayloadKind =
  | 'url'
  | 'unsafe-scheme'
  | 'wifi'
  | 'vcard'
  | 'email'
  | 'phone'
  | 'text';

export interface DecodedPayloadClassification {
  kind: DecodedPayloadKind;
  label: string;
  safeHref?: string;
  warning?: string;
}

export function classifyDecodedPayload(rawValue: string): DecodedPayloadClassification {
  const trimmed = rawValue.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return {
      kind: 'unsafe-scheme',
      label: 'Unsafe URI Scheme Blocked',
      warning:
        'This QR code contains an executable or non-web URI scheme. It is displayed strictly as plain text and is never opened automatically.',
    };
  }

  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return {
          kind: 'url',
          label: 'Web Link (URL)',
          safeHref: parsed.toString(),
          warning:
            'Inspect the destination domain carefully before opening any scanned link.',
        };
      }
    } catch {
      // Fall through to plain text
    }
  }

  if (trimmed.startsWith('WIFI:')) {
    return { kind: 'wifi', label: 'Wi-Fi Configuration' };
  }
  if (trimmed.toUpperCase().startsWith('BEGIN:VCARD')) {
    return { kind: 'vcard', label: 'vCard Contact' };
  }
  if (lower.startsWith('mailto:')) {
    return { kind: 'email', label: 'Email Link' };
  }
  if (lower.startsWith('tel:') || lower.startsWith('smsto:')) {
    return { kind: 'phone', label: 'Phone / SMS' };
  }

  return { kind: 'text', label: 'Plain Text' };
}

// ---------------------------------------------------------------------------
// Barcode Validation & GS1 Check-Digit Math (#88)
// ---------------------------------------------------------------------------

export type BarcodeFormat = 'CODE128' | 'EAN13' | 'EAN8' | 'UPC' | 'CODE39' | 'ITF14';

export interface BarcodeFormatInfo {
  format: BarcodeFormat;
  label: string;
  example: string;
  ruleSummary: string;
}

export const BARCODE_FORMATS: BarcodeFormatInfo[] = [
  {
    format: 'CODE128',
    label: 'Code 128',
    example: 'TUTTOTOOLS-2026',
    ruleSummary: 'Printable ASCII characters (1–80 chars). Ideal for shipping, inventory, and SKUs.',
  },
  {
    format: 'EAN13',
    label: 'EAN-13',
    example: '4006381333931',
    ruleSummary: '12 digits (check digit auto-computed) or 13 digits with valid GS1 check digit.',
  },
  {
    format: 'EAN8',
    label: 'EAN-8',
    example: '96385074',
    ruleSummary: '7 digits (check digit auto-computed) or 8 digits with valid GS1 check digit.',
  },
  {
    format: 'UPC',
    label: 'UPC-A',
    example: '036000291452',
    ruleSummary: '11 digits (check digit auto-computed) or 12 digits with valid GS1 check digit.',
  },
  {
    format: 'CODE39',
    label: 'Code 39',
    example: 'ITEM-042A',
    ruleSummary: 'Uppercase A–Z, 0–9, space, and - . $ / + % (1–43 chars).',
  },
  {
    format: 'ITF14',
    label: 'ITF-14',
    example: '10012345678902',
    ruleSummary: '13 digits (check digit auto-computed) or 14 digits with valid GS1 check digit.',
  },
];

/**
 * Computes the standard GS1 Mod-10 check digit (used by EAN-13, EAN-8, UPC-A, and ITF-14).
 * Weights alternate 3, 1, 3, 1... moving from the rightmost data digit to the leftmost.
 */
export function computeGs1CheckDigit(dataDigits: string): number {
  let sum = 0;
  for (let i = 0; i < dataDigits.length; i += 1) {
    const digit = Number(dataDigits[dataDigits.length - 1 - i]);
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  return (10 - (sum % 10)) % 10;
}

export interface BarcodeValidationResult {
  valid: boolean;
  normalizedValue: string;
  checkDigit?: number;
  autoCompletedCheckDigit?: boolean;
  error?: string;
}

function validateGs1FixedLength(
  rawValue: string,
  dataLength: number,
  formatLabel: string,
): BarcodeValidationResult {
  const digits = rawValue.trim();
  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      normalizedValue: '',
      error: `${formatLabel} accepts numeric digits (0–9) only.`,
    };
  }
  if (digits.length === dataLength) {
    const checkDigit = computeGs1CheckDigit(digits);
    return {
      valid: true,
      normalizedValue: `${digits}${checkDigit}`,
      checkDigit,
      autoCompletedCheckDigit: true,
    };
  }
  if (digits.length === dataLength + 1) {
    const expected = computeGs1CheckDigit(digits.slice(0, dataLength));
    const provided = Number(digits[dataLength]);
    if (provided !== expected) {
      return {
        valid: false,
        normalizedValue: '',
        error: `Invalid ${formatLabel} check digit: got ${provided}, expected ${expected} (try ${digits.slice(0, dataLength)}${expected}).`,
      };
    }
    return {
      valid: true,
      normalizedValue: digits,
      checkDigit: expected,
      autoCompletedCheckDigit: false,
    };
  }
  return {
    valid: false,
    normalizedValue: '',
    error: `${formatLabel} requires ${dataLength} digits (auto check digit) or ${dataLength + 1} digits. You entered ${digits.length}.`,
  };
}

export function validateBarcodeInput(
  format: BarcodeFormat,
  rawValue: string,
): BarcodeValidationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: false, normalizedValue: '', error: 'Enter a barcode value to encode.' };
  }

  switch (format) {
    case 'EAN13':
      return validateGs1FixedLength(trimmed, 12, 'EAN-13');
    case 'EAN8':
      return validateGs1FixedLength(trimmed, 7, 'EAN-8');
    case 'UPC':
      return validateGs1FixedLength(trimmed, 11, 'UPC-A');
    case 'ITF14':
      return validateGs1FixedLength(trimmed, 13, 'ITF-14');
    case 'CODE39': {
      const upper = trimmed.toUpperCase();
      if (upper.length > 43) {
        return {
          valid: false,
          normalizedValue: '',
          error: 'Code 39 values must be 43 characters or fewer.',
        };
      }
      if (!/^[0-9A-Z \-.$/+%]+$/.test(upper)) {
        return {
          valid: false,
          normalizedValue: '',
          error: 'Code 39 supports only A–Z, 0–9, space, and - . $ / + %.',
        };
      }
      return { valid: true, normalizedValue: upper };
    }
    case 'CODE128': {
      if (trimmed.length > 80) {
        return {
          valid: false,
          normalizedValue: '',
          error: 'Code 128 values must be 80 characters or fewer for reliable scanning.',
        };
      }
      if (!/^[\x20-\x7E]+$/.test(trimmed)) {
        return {
          valid: false,
          normalizedValue: '',
          error: 'Code 128 accepts standard printable ASCII characters only.',
        };
      }
      return { valid: true, normalizedValue: trimmed };
    }
  }
}
