import { canvasToBlob, createManagedCanvas, releaseCanvas } from './imageCanvas';
import { loadImageSource } from './imageLoader';
import {
  MAX_SAFE_IMAGE_DIMENSION,
  SINGLE_IMAGE_VALIDATION,
  getExtensionForMime,
  type SupportedExportMime,
} from './imageValidation';
import {
  COLLAGE_LAYOUTS,
  type MemeBadgeLayer,
  type MemeDocumentState,
  type MemeDrawingLayer,
  type MemePrivacyMask,
  type MemeLogoConfig,
  type MemePhotoSlotState,
  type MemeStickerLayer,
  type MemeTextLayer,
} from './memeMakerTypes';
import { validateFiles } from '../fileValidationService';

export type MemeHitTargetKind = 'text' | 'badge' | 'sticker' | 'logo';

export interface MemeHitTarget {
  kind: MemeHitTargetKind;
  id: string;
  /** Normalized 0..1 bounding box in canvas coordinates */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MemePixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MemeRenderOptions {
  imageCache?: Map<string, HTMLImageElement>;
  videoCache?: Map<string, HTMLVideoElement>;
  currentTimeSec?: number;
  selectedTarget?: { kind: MemeHitTargetKind; id: string } | null;
  showPlaceholders?: boolean;
  snapGuides?: { vertical?: boolean; horizontal?: boolean } | null;
  showSafeZone?: boolean;
  draftDrawing?: MemeDrawingLayer | null;
  draftPrivacyMask?: MemePrivacyMask | null;
}

export interface HighlightedTextSegment {
  text: string;
  highlighted: boolean;
}

/**
 * Splits a caption string by `**keyword**` inline highlight markers.
 * Unclosed markers gracefully stay plain text so typing never breaks.
 */
export function parseHighlightedSegments(text: string): HighlightedTextSegment[] {
  if (!text.includes('**')) {
    return [{ text, highlighted: false }];
  }
  const segments: HighlightedTextSegment[] = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), highlighted: false });
    }
    segments.push({ text: match[1], highlighted: true });
    lastIndex = match.index + match[0].length;
    match = regex.exec(text);
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), highlighted: false });
  }
  return segments.length > 0 ? segments : [{ text, highlighted: false }];
}

function wrapHighlightedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
): HighlightedTextSegment[][] {
  const safeMaxWidth = Math.max(24, maxWidthPx);
  const paragraphs = text.split('\n');
  const result: HighlightedTextSegment[][] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push([{ text: '', highlighted: false }]);
      continue;
    }

    // Tokenize into words preserving highlight flags
    const rawSegments = parseHighlightedSegments(para);
    const tokens: HighlightedTextSegment[] = [];
    for (const seg of rawSegments) {
      const parts = seg.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        tokens.push({ text: part, highlighted: seg.highlighted });
      }
    }

    let currentLine: HighlightedTextSegment[] = [];
    let currentWidth = 0;

    const pushLine = () => {
      // Trim trailing whitespace token
      while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
        currentLine.pop();
      }
      result.push(currentLine.length > 0 ? currentLine : [{ text: '', highlighted: false }]);
      currentLine = [];
      currentWidth = 0;
    };

    for (const token of tokens) {
      const isSpace = /^\s+$/.test(token.text);
      if (isSpace && currentLine.length === 0) continue;

      const tokenW = ctx.measureText(token.text).width;
      if (currentLine.length > 0 && currentWidth + tokenW > safeMaxWidth && !isSpace) {
        pushLine();
      }

      if (!isSpace && tokenW > safeMaxWidth) {
        // Split very long word cleanly across characters
        const chars = Array.from(token.text);
        let chunk = '';
        for (const ch of chars) {
          const next = chunk + ch;
          if (chunk && ctx.measureText(next).width > safeMaxWidth) {
            currentLine.push({ text: chunk, highlighted: token.highlighted });
            pushLine();
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        if (chunk) {
          currentLine.push({ text: chunk, highlighted: token.highlighted });
          currentWidth = ctx.measureText(chunk).width;
        }
      } else {
        const last = currentLine[currentLine.length - 1];
        if (last && last.highlighted === token.highlighted) {
          last.text += token.text;
        } else {
          currentLine.push({ ...token });
        }
        currentWidth += tokenW;
      }
    }

    if (currentLine.length > 0) {
      pushLine();
    }
  }

  return result.length > 0 ? result : [[{ text: '', highlighted: false }]];
}

export interface MemeExportResult {
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
  sizeBytes: number;
}

export interface DecodedMemeImage {
  dataUrl: string;
  width: number;
  height: number;
  mimeType: string;
  fileName: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace(/^#/, '');
  const clamped = Math.max(0, Math.min(1, alpha));
  if (/^[\da-f]{3}$/i.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  if (/^[\da-f]{6}$/i.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return `rgba(0, 0, 0, ${clamped})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  if (r <= 0.5) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function computeSlotPixelRects(doc: MemeDocumentState): MemePixelRect[] {
  const layout = COLLAGE_LAYOUTS.find((item) => item.id === doc.layoutId) ?? COLLAGE_LAYOUTS[0];
  const footerHeight = doc.footerBar.enabled ? doc.footerBar.heightPx : 0;
  const tickerHeight = doc.newsTicker?.enabled ? doc.newsTicker.heightPx : 0;
  const bottomChrome = footerHeight + tickerHeight;
  const usableBottomPx = Math.min(doc.height - bottomChrome, Math.round(doc.height * doc.photoAreaBottom));
  const areaTopPx = Math.max(0, Math.round(doc.height * doc.photoAreaTop));
  const pad = Math.max(0, doc.collagePadding);
  const gap = Math.max(0, doc.collageGap);

  const areaX = pad;
  const areaY = areaTopPx + pad;
  const areaW = Math.max(16, doc.width - pad * 2);
  const areaH = Math.max(16, usableBottomPx - areaTopPx - pad * 2);

  return layout.slots.map((slot) => {
    const rawX = areaX + slot.x * areaW;
    const rawY = areaY + slot.y * areaH;
    const rawW = slot.w * areaW;
    const rawH = slot.h * areaH;

    const insetLeft = slot.x > 0.001 ? gap / 2 : 0;
    const insetRight = slot.x + slot.w < 0.999 ? gap / 2 : 0;
    const insetTop = slot.y > 0.001 ? gap / 2 : 0;
    const insetBottom = slot.y + slot.h < 0.999 ? gap / 2 : 0;

    return {
      x: rawX + insetLeft,
      y: rawY + insetTop,
      w: Math.max(8, rawW - insetLeft - insetRight),
      h: Math.max(8, rawH - insetTop - insetBottom),
    };
  });
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
): string[] {
  const safeMaxWidth = Math.max(24, maxWidthPx);
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= safeMaxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
      }

      // If a single word is wider than maxWidth, split cleanly across graphemes/chars
      if (ctx.measureText(word).width <= safeMaxWidth) {
        currentLine = word;
      } else {
        const chars = Array.from(word);
        let chunk = '';
        for (const ch of chars) {
          const nextChunk = chunk + ch;
          if (chunk && ctx.measureText(nextChunk).width > safeMaxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = nextChunk;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

async function loadCachedImage(
  dataUrl: string,
  cache?: Map<string, HTMLImageElement>,
): Promise<HTMLImageElement | null> {
  if (!dataUrl) return null;
  const cached = cache?.get(dataUrl);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      img.onload = null;
      img.onerror = null;
      cache?.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.removeAttribute('src');
      resolve(null);
    };
    img.src = dataUrl;
  });
}

/** Releases decoded image elements retained by a Meme Maker workspace cache. */
export function disposeMemeImageCache(cache?: Map<string, HTMLImageElement>): void {
  if (!cache) return;
  for (const image of cache.values()) {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute('src');
  }
  cache.clear();
}

function buildFontString(
  family: string,
  sizePx: number,
  weight: string,
  italic: boolean,
): string {
  const quoted = family.includes(' ') ? `"${family}"` : family;
  return `${italic ? 'italic ' : ''}${weight} ${Math.round(sizePx)}px ${quoted}, "Noto Sans Telugu", system-ui, sans-serif`;
}

function drawSlotDrawable(
  ctx: CanvasRenderingContext2D,
  drawable: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  rect: MemePixelRect,
  slot: MemePhotoSlotState,
): void {
  const imgW = srcW || 1;
  const imgH = srcH || 1;
  const rotation = ((slot.rotation ?? 0) * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rotation));
  const absSin = Math.abs(Math.sin(rotation));

  // Size against the rotated bounds, not the unrotated image rectangle.
  // This prevents quarter-turn and diagonal rotations from exposing empty
  // corners inside a photo slot while preserving the selected Cover/Fit mode.
  const rotatedUnitW = imgW * absCos + imgH * absSin;
  const rotatedUnitH = imgW * absSin + imgH * absCos;
  const scaleBase =
    slot.fit === 'contain'
      ? Math.min(rect.w / rotatedUnitW, rect.h / rotatedUnitH)
      : Math.max(rect.w / rotatedUnitW, rect.h / rotatedUnitH);
  const zoom = Math.max(0.5, Math.min(4, slot.zoom || 1));
  const drawW = imgW * scaleBase * zoom;
  const drawH = imgH * scaleBase * zoom;
  const rotatedW = drawW * absCos + drawH * absSin;
  const rotatedH = drawW * absSin + drawH * absCos;

  const panOffsetX = ((slot.panX || 0) / 100) * Math.max(rect.w * 0.5, Math.abs(rotatedW - rect.w) * 0.5);
  const panOffsetY = ((slot.panY || 0) / 100) * Math.max(rect.h * 0.5, Math.abs(rotatedH - rect.h) * 0.5);
  const centerX = rect.x + rect.w / 2 + panOffsetX;
  const centerY = rect.y + rect.h / 2 + panOffsetY;

  const brightnessPct = Math.max(40, Math.min(180, 100 + (slot.brightness || 0)));
  const contrastPct = Math.max(40, Math.min(180, 100 + (slot.contrast || 0)));
  if ('filter' in ctx && (brightnessPct !== 100 || contrastPct !== 100)) {
    ctx.filter = `brightness(${brightnessPct}%) contrast(${contrastPct}%)`;
  }

  const flipX = slot.flipX ? -1 : 1;
  const flipY = slot.flipY ? -1 : 1;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(rotation);
  ctx.scale(flipX, flipY);
  ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if ('filter' in ctx) {
    ctx.filter = 'none';
  }
}

function drawSlotPlaceholder(
  ctx: CanvasRenderingContext2D,
  rect: MemePixelRect,
  slot: MemePhotoSlotState,
  index: number,
): void {
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  grad.addColorStop(0, slot.placeholderColor || '#1e293b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Subtle dashed inner frame
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  const inset = Math.min(20, rect.w * 0.08, rect.h * 0.08);
  ctx.strokeRect(rect.x + inset, rect.y + inset, rect.w - inset * 2, rect.h - inset * 2);
  ctx.restore();

  // Center label
  const fontSize = Math.max(16, Math.min(28, Math.round(Math.min(rect.w, rect.h) * 0.065)));
  ctx.save();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
  ctx.font = buildFontString('Noto Sans Telugu', fontSize, '600', false);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = slot.placeholderLabel || `Photo ${index + 1}`;
  const lines = wrapTextLines(ctx, label, rect.w * 0.8);
  const lh = fontSize * 1.35;
  const startY = rect.y + rect.h / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((line, lineIdx) => {
    ctx.fillText(line, rect.x + rect.w / 2, startY + lineIdx * lh);
  });
  ctx.restore();
}

function drawGradientOverlay(ctx: CanvasRenderingContext2D, doc: MemeDocumentState): void {
  if (doc.gradientPreset === 'none' || doc.gradientOpacity <= 0.01) return;
  const footerHeight = doc.footerBar.enabled ? doc.footerBar.heightPx : 0;
  const usableH = doc.height - footerHeight;
  const color = doc.gradientColor || '#000000';
  const alpha = Math.max(0, Math.min(1, doc.gradientOpacity));

  ctx.save();
  if (doc.gradientPreset === 'bottom-dark' || doc.gradientPreset === 'brand-bottom') {
    const grad = ctx.createLinearGradient(0, usableH * 0.35, 0, usableH);
    grad.addColorStop(0, hexToRgba(color, 0));
    grad.addColorStop(0.55, hexToRgba(color, alpha * 0.65));
    grad.addColorStop(1, hexToRgba(color, alpha));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, doc.width, usableH);
  } else if (doc.gradientPreset === 'top-dark') {
    const grad = ctx.createLinearGradient(0, 0, 0, usableH * 0.6);
    grad.addColorStop(0, hexToRgba(color, alpha));
    grad.addColorStop(0.55, hexToRgba(color, alpha * 0.55));
    grad.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, doc.width, usableH);
  } else if (doc.gradientPreset === 'top-bottom') {
    const grad = ctx.createLinearGradient(0, 0, 0, usableH);
    grad.addColorStop(0, hexToRgba(color, alpha * 0.82));
    grad.addColorStop(0.32, hexToRgba(color, 0));
    grad.addColorStop(0.62, hexToRgba(color, 0));
    grad.addColorStop(1, hexToRgba(color, alpha * 0.92));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, doc.width, usableH);
  } else if (doc.gradientPreset === 'full-tint') {
    ctx.fillStyle = hexToRgba(color, alpha);
    ctx.fillRect(0, 0, doc.width, usableH);
  }
  ctx.restore();
}

function drawFooterBar(ctx: CanvasRenderingContext2D, doc: MemeDocumentState): void {
  const footer = doc.footerBar;
  if (!footer.enabled) return;

  const h = Math.max(40, Math.min(140, footer.heightPx || 68));
  const y = doc.height - h;

  ctx.save();
  ctx.fillStyle = footer.backgroundColor || '#0f172a';
  ctx.fillRect(0, y, doc.width, h);

  // Top accent strip
  ctx.fillStyle = footer.accentColor || '#ef4444';
  ctx.fillRect(0, y, doc.width, 5);

  const padX = Math.round(doc.width * 0.035);
  const centerY = y + h / 2 + 2;

  // Left: page name
  const nameSize = Math.max(18, Math.round(h * 0.34));
  ctx.fillStyle = footer.textColor || '#f8fafc';
  ctx.font = buildFontString('Montserrat', nameSize, '800', false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(footer.pageName || 'YOUR PAGE', padX, centerY);

  // Right: handle + platform chips
  const platformLabels: Record<'instagram' | 'facebook' | 'youtube' | 'x', { label: string; bg: string }> = {
    instagram: { label: 'IG', bg: '#db2777' },
    facebook: { label: 'FB', bg: '#2563eb' },
    youtube: { label: 'YT', bg: '#dc2626' },
    x: { label: 'X', bg: '#334155' },
  };

  let rightCursor = doc.width - padX;
  const chipSize = Math.max(24, Math.round(h * 0.44));
  const chipGap = 8;

  for (let i = footer.platforms.length - 1; i >= 0; i -= 1) {
    const plat = footer.platforms[i];
    const meta = platformLabels[plat];
    if (!meta) continue;
    rightCursor -= chipSize;
    drawRoundedRectPath(ctx, rightCursor, centerY - chipSize / 2, chipSize, chipSize, 6);
    ctx.fillStyle = meta.bg;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = buildFontString('Inter', Math.round(chipSize * 0.45), '800', false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label, rightCursor + chipSize / 2, centerY + 1);
    rightCursor -= chipGap;
  }

  if (footer.handle) {
    ctx.fillStyle = footer.textColor || '#f8fafc';
    ctx.globalAlpha = 0.9;
    ctx.font = buildFontString('Inter', Math.max(16, Math.round(h * 0.3)), '600', false);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(footer.handle, rightCursor - 6, centerY);
  }

  ctx.restore();
}

function drawNewsTicker(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  currentTimeSec: number,
): void {
  const ticker = doc.newsTicker;
  if (!ticker?.enabled) return;

  const footerH = doc.footerBar.enabled ? Math.max(40, Math.min(140, doc.footerBar.heightPx || 68)) : 0;
  const h = Math.max(38, Math.min(100, ticker.heightPx || 56));
  const y = doc.height - footerH - h;
  const centerY = y + h / 2 + 1;
  const fontSize = Math.max(18, Math.round(h * 0.46));

  ctx.save();
  // Ticker main bar
  ctx.fillStyle = ticker.backgroundColor || '#b91c1c';
  ctx.fillRect(0, y, doc.width, h);

  // Left fixed label pill/box
  const labelText = (ticker.label || 'BREAKING').trim();
  ctx.font = buildFontString('Ramabhadra', Math.round(fontSize * 0.92), '700', false);
  const labelW = labelText ? Math.max(110, ctx.measureText(labelText).width + 36) : 0;

  // Scrolling text inside clipped track
  const trackX = labelW;
  const trackW = Math.max(60, doc.width - trackX);
  ctx.save();
  ctx.beginPath();
  ctx.rect(trackX, y, trackW, h);
  ctx.clip();

  const message = `${(ticker.text || 'BREAKING NEWS UPDATE').trim()}   •   `;
  ctx.font = buildFontString('Noto Sans Telugu', fontSize, '700', false);
  const textWidth = Math.max(120, ctx.measureText(message).width);
  const speed = Math.max(30, Math.min(350, ticker.speedPxPerSec || 135));
  const offset = (currentTimeSec * speed) % textWidth;

  ctx.fillStyle = ticker.textColor || '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  let cursorX = trackX - offset;
  while (cursorX < doc.width + textWidth) {
    ctx.fillText(message, cursorX, centerY);
    cursorX += textWidth;
  }
  ctx.restore();

  // Draw left label box on top so text scrolls cleanly behind it
  if (labelW > 0) {
    ctx.fillStyle = ticker.accentColor || '#facc15';
    ctx.fillRect(0, y, labelW, h);
    ctx.fillStyle = '#0f172a';
    ctx.font = buildFontString('Ramabhadra', Math.round(fontSize * 0.92), '700', false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, labelW / 2, centerY);
  }

  ctx.restore();
}

function drawBadgeLayer(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  badge: MemeBadgeLayer,
): MemeHitTarget {
  const scaleFactor = doc.width / 1080;
  const fontSize = Math.max(14, badge.fontSize * scaleFactor);
  const padX = Math.max(8, badge.paddingX * scaleFactor);
  const padY = Math.max(4, badge.paddingY * scaleFactor);
  const stripeW = badge.accentStripeColor ? Math.max(5, 8 * scaleFactor) : 0;

  ctx.save();
  ctx.font = buildFontString(badge.fontFamily, fontSize, '700', false);
  const metrics = ctx.measureText(badge.text || 'BADGE');
  const boxW = metrics.width + padX * 2 + stripeW;
  const boxH = fontSize * 1.32 + padY * 2;
  const centerX = badge.x * doc.width;
  const centerY = badge.y * doc.height;
  const left = centerX - boxW / 2;
  const top = centerY - boxH / 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 14 * scaleFactor;
  ctx.shadowOffsetY = 4 * scaleFactor;
  drawRoundedRectPath(ctx, left, top, boxW, boxH, badge.borderRadius * scaleFactor);
  ctx.fillStyle = badge.backgroundColor;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (badge.accentStripeColor && stripeW > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, left, top, boxW, boxH, badge.borderRadius * scaleFactor);
    ctx.clip();
    ctx.fillStyle = badge.accentStripeColor;
    ctx.fillRect(left, top, stripeW, boxH);
    ctx.restore();
  }

  ctx.fillStyle = badge.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.text || 'BADGE', left + stripeW + (boxW - stripeW) / 2, centerY + 1);
  ctx.restore();

  return {
    kind: 'badge',
    id: badge.id,
    x: left / doc.width,
    y: top / doc.height,
    w: boxW / doc.width,
    h: boxH / doc.height,
  };
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  layer: MemeTextLayer,
): MemeHitTarget {
  const scaleFactor = doc.width / 1080;
  const fontSize = Math.max(14, layer.fontSize * scaleFactor);
  const displayText = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const maxBoxW = Math.max(80, doc.width * Math.max(0.15, Math.min(0.98, layer.maxWidth)));

  ctx.save();
  ctx.font = buildFontString(layer.fontFamily, fontSize, layer.fontWeight, layer.italic);
  const lines = wrapHighlightedLines(ctx, displayText, maxBoxW);
  const lineH = fontSize * Math.max(1.05, Math.min(2.2, layer.lineHeight || 1.35));
  const textBlockH = lines.length * lineH;

  const lineWidths = lines.map((segs) =>
    segs.reduce((acc, seg) => acc + ctx.measureText(seg.text).width, 0),
  );
  let widestLine = 0;
  for (const w of lineWidths) {
    if (w > widestLine) widestLine = w;
  }

  const pad = Math.max(0, layer.backgroundPadding * scaleFactor);
  const boxW = Math.max(40, Math.min(maxBoxW, widestLine) + pad * 2);
  const boxH = textBlockH + pad * 2;
  const centerX = layer.x * doc.width;
  const centerY = layer.y * doc.height;

  const anchorLeft =
    layer.align === 'left'
      ? centerX - maxBoxW / 2
      : layer.align === 'right'
        ? centerX + maxBoxW / 2 - boxW
        : centerX - boxW / 2;
  const boxTop = centerY - boxH / 2;
  const boxCenterX = anchorLeft + boxW / 2;
  const rotation = ((layer.rotation ?? 0) * Math.PI) / 180;
  ctx.translate(boxCenterX, centerY);
  ctx.rotate(rotation);
  ctx.translate(-boxCenterX, -centerY);

  if (layer.backgroundColor && layer.backgroundColor !== 'transparent') {
    drawRoundedRectPath(ctx, anchorLeft, boxTop, boxW, boxH, layer.backgroundRadius * scaleFactor);
    ctx.fillStyle = layer.backgroundColor;
    ctx.fill();
  }

  ctx.textBaseline = 'middle';
  const firstLineCenterY = centerY - ((lines.length - 1) * lineH) / 2;
  const highlightHex = layer.highlightColor || '#fde047';

  if (layer.shadowEnabled) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.max(6, fontSize * 0.22);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, fontSize * 0.06);
  }

  lines.forEach((segs, idx) => {
    const lineY = firstLineCenterY + idx * lineH;
    const totalLineW = lineWidths[idx] ?? 0;

    // Fast path when the entire line has a single non-highlighted segment
    if (segs.length === 1 && !segs[0].highlighted) {
      ctx.textAlign = layer.align;
      const textAnchorX =
        layer.align === 'left'
          ? anchorLeft + pad
          : layer.align === 'right'
            ? anchorLeft + boxW - pad
            : centerX;
      if (layer.strokeWidth > 0) {
        ctx.lineWidth = layer.strokeWidth * scaleFactor;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.strokeStyle = layer.strokeColor || '#000000';
        ctx.strokeText(segs[0].text, textAnchorX, lineY);
      }
      ctx.fillStyle = layer.color || '#ffffff';
      ctx.fillText(segs[0].text, textAnchorX, lineY);
      return;
    }

    // Multi-segment highlighted line rendering
    ctx.textAlign = 'left';
    let cursorX =
      layer.align === 'left'
        ? anchorLeft + pad
        : layer.align === 'right'
          ? anchorLeft + boxW - pad - totalLineW
          : centerX - totalLineW / 2;

    for (const seg of segs) {
      if (!seg.text) continue;
      if (layer.strokeWidth > 0) {
        ctx.lineWidth = layer.strokeWidth * scaleFactor;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.strokeStyle = layer.strokeColor || '#000000';
        ctx.strokeText(seg.text, cursorX, lineY);
      }
      ctx.fillStyle = seg.highlighted ? highlightHex : layer.color || '#ffffff';
      ctx.fillText(seg.text, cursorX, lineY);
      cursorX += ctx.measureText(seg.text).width;
    }
  });

  ctx.restore();

  const absCos = Math.abs(Math.cos(rotation));
  const absSin = Math.abs(Math.sin(rotation));
  const rotatedW = boxW * absCos + boxH * absSin;
  const rotatedH = boxW * absSin + boxH * absCos;
  return {
    kind: 'text',
    id: layer.id,
    x: (boxCenterX - rotatedW / 2) / doc.width,
    y: (centerY - rotatedH / 2) / doc.height,
    w: rotatedW / doc.width,
    h: rotatedH / doc.height,
  };
}

async function drawStickerLayer(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  sticker: MemeStickerLayer,
  imageCache?: Map<string, HTMLImageElement>,
): Promise<MemeHitTarget> {
  const scaleFactor = doc.width / 1080;
  const size = Math.max(24, sticker.size * scaleFactor);
  const cx = sticker.x * doc.width;
  const cy = sticker.y * doc.height;

  if (sticker.kind === 'image' && sticker.imageDataUrl) {
    const img = await loadCachedImage(sticker.imageDataUrl, imageCache);
    if (img) {
      const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
      const drawW = ratio >= 1 ? size : size * ratio;
      const drawH = ratio >= 1 ? size / ratio : size;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((sticker.rotation || 0) * Math.PI) / 180);

      if (sticker.stickerBorder) {
        const borderPad = Math.max(8, size * 0.055);
        ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
        ctx.shadowBlur = 16 * scaleFactor;
        ctx.shadowOffsetY = 5 * scaleFactor;
        drawRoundedRectPath(
          ctx,
          -drawW / 2 - borderPad,
          -drawH / 2 - borderPad,
          drawW + borderPad * 2,
          drawH + borderPad * 2,
          Math.max(10, borderPad * 1.4),
        );
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      return {
        kind: 'sticker',
        id: sticker.id,
        x: (cx - drawW * 0.55) / doc.width,
        y: (cy - drawH * 0.55) / doc.height,
        w: (drawW * 1.1) / doc.width,
        h: (drawH * 1.1) / doc.height,
      };
    }
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((sticker.rotation || 0) * Math.PI) / 180);

  if (sticker.kind === 'emoji') {
    ctx.font = `${Math.round(size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sticker.content || '🔥', 0, 0);
  } else if (sticker.kind === 'circle') {
    ctx.strokeStyle = sticker.color || '#ef4444';
    ctx.lineWidth = Math.max(6, size * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sticker.kind === 'arrow') {
    const half = size * 0.5;
    const head = size * 0.34;
    ctx.strokeStyle = sticker.color || '#ef4444';
    ctx.fillStyle = sticker.color || '#ef4444';
    ctx.lineWidth = Math.max(8, size * 0.12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half - head * 0.6, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half - head, -head * 0.72);
    ctx.lineTo(half - head, head * 0.72);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();

  return {
    kind: 'sticker',
    id: sticker.id,
    x: (cx - size * 0.55) / doc.width,
    y: (cy - size * 0.55) / doc.height,
    w: (size * 1.1) / doc.width,
    h: (size * 1.1) / doc.height,
  };
}

function resolveLogoCenter(
  doc: MemeDocumentState,
  logo: MemeLogoConfig,
  drawW: number,
  drawH: number,
): { cx: number; cy: number } {
  const scaleFactor = doc.width / 1080;
  const margin = Math.max(8, logo.marginPx * scaleFactor);
  const footerOffset = doc.footerBar.enabled ? doc.footerBar.heightPx : 0;

  switch (logo.position) {
    case 'top-left':
      return { cx: margin + drawW / 2, cy: margin + drawH / 2 };
    case 'top-right':
      return { cx: doc.width - margin - drawW / 2, cy: margin + drawH / 2 };
    case 'bottom-left':
      return { cx: margin + drawW / 2, cy: doc.height - footerOffset - margin - drawH / 2 };
    case 'bottom-right':
      return { cx: doc.width - margin - drawW / 2, cy: doc.height - footerOffset - margin - drawH / 2 };
    case 'center':
      return { cx: doc.width / 2, cy: (doc.height - footerOffset) / 2 };
    case 'custom':
    default:
      return { cx: logo.customX * doc.width, cy: logo.customY * doc.height };
  }
}

async function drawLogoLayer(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  imageCache?: Map<string, HTMLImageElement>,
): Promise<MemeHitTarget | null> {
  const logo = doc.logo;
  if (!logo.imageDataUrl || logo.hidden) return null;

  const img = await loadCachedImage(logo.imageDataUrl, imageCache);
  if (!img) return null;

  const minSide = Math.min(doc.width, doc.height);
  const targetMax = Math.max(36, (minSide * Math.max(5, Math.min(40, logo.sizePercent))) / 100);
  const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  const drawW = ratio >= 1 ? targetMax : targetMax * ratio;
  const drawH = ratio >= 1 ? targetMax / ratio : targetMax;

  const pad = logo.backdrop === 'none' ? 0 : Math.max(10, targetMax * 0.14);
  const boxW = drawW + pad * 2;
  const boxH = drawH + pad * 2;
  const { cx, cy } = resolveLogoCenter(doc, logo, boxW, boxH);

  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, logo.opacity));

  if (logo.backdrop === 'circle-light' || logo.backdrop === 'circle-dark') {
    const radius = Math.max(boxW, boxH) / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = logo.backdrop === 'circle-light' ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.86)';
    ctx.fill();
  } else if (logo.backdrop === 'pill-light' || logo.backdrop === 'pill-dark') {
    drawRoundedRectPath(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.min(boxW, boxH) * 0.28);
    ctx.fillStyle = logo.backdrop === 'pill-light' ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.86)';
    ctx.fill();
  }

  ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  ctx.restore();

  return {
    kind: 'logo',
    id: 'logo',
    x: (cx - boxW / 2) / doc.width,
    y: (cy - boxH / 2) / doc.height,
    w: boxW / doc.width,
    h: boxH / doc.height,
  };
}

function drawSelectionOutline(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  target: MemeHitTarget,
): void {
  const x = target.x * doc.width;
  const y = target.y * doc.height;
  const w = target.w * doc.width;
  const h = target.h * doc.height;

  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = Math.max(3, doc.width * 0.0035);
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  if (target.kind === 'text') {
    const handleRadius = Math.max(10, doc.width * 0.009);
    const resizeX = x + w;
    const resizeY = y + h;
    const rotateX = x + w / 2;
    const rotateY = y - Math.max(28, doc.width * 0.035);
    ctx.setLineDash([]);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(3, doc.width * 0.003);
    ctx.beginPath();
    ctx.moveTo(rotateX, y);
    ctx.lineTo(rotateX, rotateY);
    ctx.stroke();
    for (const [hx, hy] of [[resizeX, resizeY], [rotateX, rotateY]]) {
      ctx.beginPath();
      ctx.arc(hx, hy, handleRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMemeDrawing(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  drawing: MemeDrawingLayer,
): void {
  const points = drawing.points;
  if (points.length < 2) return;
  const scale = doc.width / 1080;
  const coords = points.map((point) => ({
    x: Math.max(0, Math.min(1, point.x)) * doc.width,
    y: Math.max(0, Math.min(1, point.y)) * doc.height,
  }));
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!first || !last) return;

  ctx.save();
  ctx.strokeStyle = drawing.color || '#ef4444';
  ctx.fillStyle = drawing.color || '#ef4444';
  ctx.lineWidth = Math.max(2, drawing.width * scale * (drawing.kind === 'highlight' ? 3 : 1));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (drawing.kind === 'highlight') ctx.globalAlpha = 0.32;

  if (drawing.kind === 'pen' || drawing.kind === 'highlight') {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (const point of coords.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  } else if (drawing.kind === 'rectangle') {
    ctx.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y);
  } else if (drawing.kind === 'circle') {
    const centerX = (first.x + last.x) / 2;
    const centerY = (first.y + last.y) / 2;
    const radius = Math.max(1, Math.hypot(last.x - first.x, last.y - first.y) / 2);
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
  } else if (drawing.kind === 'arrow') {
    const angle = Math.atan2(last.y - first.y, last.x - first.x);
    const head = Math.max(16 * scale, drawing.width * scale * 4);
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x - head * Math.cos(angle - Math.PI / 6), last.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(last.x - head * Math.cos(angle + Math.PI / 6), last.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawMemePrivacyMask(
  ctx: CanvasRenderingContext2D,
  doc: MemeDocumentState,
  mask: MemePrivacyMask,
): void {
  const x = Math.max(0, Math.round(mask.x * doc.width));
  const y = Math.max(0, Math.round(mask.y * doc.height));
  const right = Math.min(doc.width, Math.round((mask.x + mask.w) * doc.width));
  const bottom = Math.min(doc.height, Math.round((mask.y + mask.h) * doc.height));
  const width = right - x;
  const height = bottom - y;
  if (width < 2 || height < 2) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();

  try {
    const source = document.createElement('canvas');
    source.width = doc.width;
    source.height = doc.height;
    const sourceCtx = source.getContext('2d');
    if (!sourceCtx) throw new Error('Privacy mask canvas unavailable');
    sourceCtx.drawImage(ctx.canvas, 0, 0);

    if (mask.mode === 'blur') {
      ctx.filter = `blur(${Math.max(6, mask.intensity * 5)}px)`;
      ctx.drawImage(source, 0, 0);
      ctx.filter = 'none';
    } else {
      const blockSize = Math.max(5, 4 + mask.intensity * 4);
      const pixelated = document.createElement('canvas');
      pixelated.width = Math.max(1, Math.ceil(doc.width / blockSize));
      pixelated.height = Math.max(1, Math.ceil(doc.height / blockSize));
      const pixelCtx = pixelated.getContext('2d');
      if (!pixelCtx) throw new Error('Pixelation canvas unavailable');
      pixelCtx.imageSmoothingEnabled = true;
      pixelCtx.drawImage(source, 0, 0, pixelated.width, pixelated.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelated, 0, 0, doc.width, doc.height);
      ctx.imageSmoothingEnabled = true;
    }
  } catch {
    // Privacy is fail-closed: if a browser cannot process the effect, hide the
    // selected region with an opaque cover rather than accidentally exporting it.
    ctx.filter = 'none';
    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}

export async function renderMemeDocumentToCanvas(
  canvas: HTMLCanvasElement,
  doc: MemeDocumentState,
  options: MemeRenderOptions = {},
): Promise<MemeHitTarget[]> {
  if (canvas.width !== doc.width) canvas.width = doc.width;
  if (canvas.height !== doc.height) canvas.height = doc.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Canvas background
  ctx.fillStyle = doc.backgroundColor || '#0f172a';
  ctx.fillRect(0, 0, doc.width, doc.height);

  // 2. Photo & Video collage slots
  const rects = computeSlotPixelRects(doc);
  const showPlaceholders = options.showPlaceholders ?? true;
  const currentTimeSec = options.currentTimeSec ?? 0;

  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    const slot = doc.slots[i];
    if (!slot) continue;

    ctx.save();
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, doc.slotRadius);
    ctx.clip();

    if (slot.mediaType === 'video' && slot.videoObjectUrl) {
      const vid = options.videoCache?.get(slot.videoObjectUrl);
      if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
        drawSlotDrawable(ctx, vid, vid.videoWidth, vid.videoHeight, rect, slot);
      } else if (slot.imageDataUrl) {
        const poster = await loadCachedImage(slot.imageDataUrl, options.imageCache);
        if (poster) {
          drawSlotDrawable(ctx, poster, poster.naturalWidth || poster.width, poster.naturalHeight || poster.height, rect, slot);
        } else if (showPlaceholders) {
          drawSlotPlaceholder(ctx, rect, slot, i);
        }
      } else if (showPlaceholders) {
        drawSlotPlaceholder(ctx, rect, slot, i);
      }
    } else if (slot.imageDataUrl) {
      const img = await loadCachedImage(slot.imageDataUrl, options.imageCache);
      if (img) {
        drawSlotDrawable(ctx, img, img.naturalWidth || img.width, img.naturalHeight || img.height, rect, slot);
      } else if (showPlaceholders) {
        drawSlotPlaceholder(ctx, rect, slot, i);
      }
    } else if (showPlaceholders) {
      drawSlotPlaceholder(ctx, rect, slot, i);
    }

    ctx.restore();
  }

  // 3. Readability gradient overlay
  drawGradientOverlay(ctx, doc);

  // 4. Animated scrolling news ticker & Social footer bar
  drawNewsTicker(ctx, doc, currentTimeSec);
  drawFooterBar(ctx, doc);

  // 5. Interactive overlay layers (badges -> text -> stickers -> logo)
  const hitTargets: MemeHitTarget[] = [];

  for (const badge of doc.badges) {
    if (badge.hidden) continue;
    hitTargets.push(drawBadgeLayer(ctx, doc, badge));
  }

  for (const layer of doc.textLayers) {
    if (layer.hidden) continue;
    // Respect optional timed caption windows when playing/exporting video
    if (options.currentTimeSec !== undefined) {
      if (typeof layer.startSec === 'number' && currentTimeSec < layer.startSec) {
        continue;
      }
      if (typeof layer.endSec === 'number' && layer.endSec > 0 && currentTimeSec > layer.endSec) {
        continue;
      }
    }
    hitTargets.push(drawTextLayer(ctx, doc, layer));
  }

  for (const sticker of doc.stickers) {
    if (sticker.hidden) continue;
    hitTargets.push(await drawStickerLayer(ctx, doc, sticker, options.imageCache));
  }

  for (const drawing of doc.drawings ?? []) drawMemeDrawing(ctx, doc, drawing);
  if (options.draftDrawing) drawMemeDrawing(ctx, doc, options.draftDrawing);

  const logoHit = await drawLogoLayer(ctx, doc, options.imageCache);
  if (logoHit) {
    hitTargets.push(logoHit);
  }

  // Privacy masks are deliberately applied last so they also cover captions and logos.
  for (const mask of doc.privacyMasks ?? []) drawMemePrivacyMask(ctx, doc, mask);
  if (options.draftPrivacyMask) drawMemePrivacyMask(ctx, doc, options.draftPrivacyMask);

  // 6. Optional Instagram / Story Safe-Zone Guides (never exported)
  if (options.showSafeZone) {
    ctx.save();
    const isStory = doc.sizeId === 'ig-story';
    const topMargin = isStory ? doc.height * 0.13 : doc.height * 0.05;
    const bottomMargin = isStory ? doc.height * 0.18 : doc.height * 0.06;
    const sideMargin = doc.width * 0.05;

    ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
    ctx.fillRect(0, 0, doc.width, topMargin);
    ctx.fillRect(0, doc.height - bottomMargin, doc.width, bottomMargin);

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = Math.max(2, doc.width * 0.0025);
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(
      sideMargin,
      topMargin,
      doc.width - sideMargin * 2,
      doc.height - topMargin - bottomMargin,
    );

    ctx.fillStyle = 'rgba(250, 204, 21, 0.95)';
    ctx.font = buildFontString('Inter', Math.max(16, Math.round(doc.width * 0.019)), '700', false);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      isStory ? 'REEL / STORY SAFE ZONE (NOT EXPORTED)' : 'SOCIAL SAFE ZONE (NOT EXPORTED)',
      sideMargin + 12,
      topMargin + 10,
    );
    ctx.restore();
  }

  // 7. Magnetic Snap-to-Center Alignment Guides (never exported)
  if (options.snapGuides?.vertical || options.snapGuides?.horizontal) {
    ctx.save();
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = Math.max(2, doc.width * 0.0025);
    ctx.setLineDash([8, 6]);
    if (options.snapGuides.vertical) {
      ctx.beginPath();
      ctx.moveTo(doc.width / 2, 0);
      ctx.lineTo(doc.width / 2, doc.height);
      ctx.stroke();
    }
    if (options.snapGuides.horizontal) {
      ctx.beginPath();
      ctx.moveTo(0, doc.height / 2);
      ctx.lineTo(doc.width, doc.height / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Editor selection frame
  if (options.selectedTarget) {
    const match = hitTargets.find(
      (item) => item.kind === options.selectedTarget?.kind && item.id === options.selectedTarget?.id,
    );
    if (match) {
      drawSelectionOutline(ctx, doc, match);
    }
  }

  return hitTargets;
}

export async function exportMemeCanvas(
  doc: MemeDocumentState,
  mimeType: SupportedExportMime,
  quality = 0.92,
  imageCache?: Map<string, HTMLImageElement>,
): Promise<MemeExportResult> {
  const managed = createManagedCanvas(doc.width, doc.height);
  try {
    await renderMemeDocumentToCanvas(managed.canvas, doc, {
      imageCache,
      selectedTarget: null,
      showPlaceholders: false,
    });
    const blob = await canvasToBlob(managed.canvas, mimeType, quality);
    const actualMime = blob.type || mimeType;
    return {
      blob,
      width: doc.width,
      height: doc.height,
      mimeType: actualMime,
      extension: getExtensionForMime(actualMime),
      sizeBytes: blob.size,
    };
  } finally {
    releaseCanvas(managed.canvas);
  }
}

/**
 * Validates an uploaded image or logo using magic-byte inspection & SVG sanitization,
 * decodes it locally, and returns a clean capped PNG data URL.
 */
export async function validateAndDecodeMemeImage(
  file: File,
  maxEdgePx = 2048,
): Promise<DecodedMemeImage> {
  const validation = await validateFiles([file], [], SINGLE_IMAGE_VALIDATION);
  if (!validation.valid || validation.accepted.length === 0) {
    throw new Error(validation.errors[0]?.message ?? `Unsupported or invalid image file "${file.name}".`);
  }

  const loaded = await loadImageSource(file, file.type);
  let canvas: HTMLCanvasElement | null = null;
  try {
    let targetW = loaded.width;
    let targetH = loaded.height;
    const cap = Math.min(MAX_SAFE_IMAGE_DIMENSION, maxEdgePx);
    if (targetW > cap || targetH > cap) {
      const scale = Math.min(cap / targetW, cap / targetH);
      targetW = Math.max(1, Math.round(targetW * scale));
      targetH = Math.max(1, Math.round(targetH * scale));
    }

    const managed = createManagedCanvas(targetW, targetH);
    canvas = managed.canvas;
    managed.ctx.drawImage(loaded.drawable, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/png');
    return {
      dataUrl,
      width: targetW,
      height: targetH,
      mimeType: loaded.mimeType,
      fileName: file.name,
    };
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}
