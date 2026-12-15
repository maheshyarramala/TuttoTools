import { canvasToBlob, createManagedCanvas, releaseCanvas } from '../imageCanvas';
import {
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
  getFontCssFamily,
  type BadgeLayer,
  type ExportFormat,
  type SelectedLayerTarget,
  type ShapeLayer,
  type SubjectLayer,
  type TextLayer,
  type ThumbnailDocument,
  type ThumbnailLayer,
  type TransformHandle,
} from './thumbnailTypes';

export interface ThumbnailRenderOptions {
  selectedTarget?: SelectedLayerTarget;
  showSelectionOverlay?: boolean;
  showSafeZones?: boolean;
}

export type ImageElementCache = Map<string, HTMLImageElement>;

const HANDLE_RADIUS = 11;
const ROTATE_HANDLE_OFFSET = 42;

export function loadCachedImage(
  url: string,
  cache: ImageElementCache,
): Promise<HTMLImageElement | null> {
  const existing = cache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      cache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function preloadDocumentImages(
  doc: ThumbnailDocument,
  cache: ImageElementCache,
): Promise<void> {
  const urls: string[] = [];
  if (doc.background.visible && doc.background.mode === 'image' && doc.background.imageUrl) {
    urls.push(doc.background.imageUrl);
  }
  for (const layer of doc.layers) {
    if (layer.visible && layer.type === 'subject' && layer.imageUrl) {
      urls.push(layer.imageUrl);
    }
  }
  await Promise.all(urls.map((url) => loadCachedImage(url, cache)));
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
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

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6 && cleaned.length !== 3) {
    return `rgba(2, 6, 23, ${alpha})`;
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) {
    return `rgba(2, 6, 23, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function renderBackground(
  ctx: CanvasRenderingContext2D,
  doc: ThumbnailDocument,
  cache: ImageElementCache,
) {
  const bg = doc.background;
  ctx.save();
  ctx.clearRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);

  if (!bg.visible) {
    // Subtle dark checkerboard hint only when background is hidden in editor; transparent on PNG export
    ctx.restore();
    return;
  }

  if (bg.mode === 'solid') {
    ctx.fillStyle = bg.solidColor;
    ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
  } else if (bg.mode === 'gradient' || !bg.imageUrl) {
    const angleRad = ((bg.gradientAngle - 90) * Math.PI) / 180;
    const cx = THUMBNAIL_WIDTH / 2;
    const cy = THUMBNAIL_HEIGHT / 2;
    const len = Math.hypot(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT) / 2;
    const x0 = cx - Math.cos(angleRad) * len;
    const y0 = cy - Math.sin(angleRad) * len;
    const x1 = cx + Math.cos(angleRad) * len;
    const y1 = cy + Math.sin(angleRad) * len;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, bg.gradientStart);
    grad.addColorStop(1, bg.gradientEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
  } else {
    // Draw fallback gradient first so canvas never flashes blank while loading
    const fallbackGrad = ctx.createLinearGradient(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    fallbackGrad.addColorStop(0, bg.gradientStart);
    fallbackGrad.addColorStop(1, bg.gradientEnd);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);

    const img = cache.get(bg.imageUrl);
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const baseScale = Math.max(
        THUMBNAIL_WIDTH / img.naturalWidth,
        THUMBNAIL_HEIGHT / img.naturalHeight,
      );
      const zoomFactor = Math.max(1, bg.zoom / 100);
      const drawW = img.naturalWidth * baseScale * zoomFactor;
      const drawH = img.naturalHeight * baseScale * zoomFactor;
      const maxOffsetX = Math.max(120, (drawW - THUMBNAIL_WIDTH) / 2 + 120);
      const maxOffsetY = Math.max(80, (drawH - THUMBNAIL_HEIGHT) / 2 + 80);
      const drawX = (THUMBNAIL_WIDTH - drawW) / 2 + (bg.panX / 50) * maxOffsetX;
      const drawY = (THUMBNAIL_HEIGHT - drawH) / 2 + (bg.panY / 50) * maxOffsetY;

      const filters: string[] = [];
      if (bg.brightness !== 100) filters.push(`brightness(${bg.brightness}%)`);
      if (bg.contrast !== 100) filters.push(`contrast(${bg.contrast}%)`);
      if (bg.blur > 0) filters.push(`blur(${bg.blur}px)`);
      if (filters.length > 0 && 'filter' in ctx) {
        ctx.filter = filters.join(' ');
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      if ('filter' in ctx) {
        ctx.filter = 'none';
      }
    }
  }

  // Scrim overlay for editorial text contrast
  if (bg.scrimDirection !== 'none' && bg.scrimOpacity > 0.01) {
    const strong = hexToRgba(bg.scrimColor, Math.min(0.95, bg.scrimOpacity));
    const mid = hexToRgba(bg.scrimColor, Math.min(0.6, bg.scrimOpacity * 0.52));
    const clear = hexToRgba(bg.scrimColor, 0);

    if (bg.scrimDirection === 'full') {
      ctx.fillStyle = strong;
      ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    } else {
      let grad: CanvasGradient;
      if (bg.scrimDirection === 'left') {
        grad = ctx.createLinearGradient(0, 0, THUMBNAIL_WIDTH * 0.85, 0);
      } else if (bg.scrimDirection === 'right') {
        grad = ctx.createLinearGradient(THUMBNAIL_WIDTH, 0, THUMBNAIL_WIDTH * 0.15, 0);
      } else {
        grad = ctx.createLinearGradient(0, THUMBNAIL_HEIGHT, 0, THUMBNAIL_HEIGHT * 0.15);
      }
      grad.addColorStop(0, strong);
      grad.addColorStop(0.55, mid);
      grad.addColorStop(1, clear);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    }
  }

  ctx.restore();
}

function renderSubjectLayer(
  ctx: CanvasRenderingContext2D,
  layer: SubjectLayer,
  cache: ImageElementCache,
) {
  const img = cache.get(layer.imageUrl);
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  if (layer.flipX) {
    ctx.scale(-1, 1);
  }

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    if (layer.glowEnabled) {
      ctx.shadowColor = layer.glowColor;
      ctx.shadowBlur = layer.glowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else if (layer.shadowEnabled) {
      ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 12;
    }
    ctx.drawImage(img, -layer.width / 2, -layer.height / 2, layer.width, layer.height);
  } else {
    // Clean subtle frame while image loads
    ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, -layer.width / 2, -layer.height / 2, layer.width, layer.height, 14);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function renderShapeLayer(ctx: CanvasRenderingContext2D, layer: ShapeLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.fillStyle = layer.fillColor;
  ctx.strokeStyle = layer.strokeColor;
  ctx.lineWidth = layer.strokeWidth;

  const hw = layer.width / 2;
  const hh = layer.height / 2;

  if (layer.shape === 'rectangle') {
    ctx.fillRect(-hw, -hh, layer.width, layer.height);
    if (layer.strokeWidth > 0) ctx.strokeRect(-hw, -hh, layer.width, layer.height);
  } else if (layer.shape === 'rounded-rect') {
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  } else if (layer.shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  } else if (layer.shape === 'line') {
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, Math.max(4, layer.height), hh);
    ctx.fill();
  } else if (layer.shape === 'arrow') {
    const shaftH = layer.height * 0.36;
    const headX = hw * 0.2;
    ctx.beginPath();
    ctx.moveTo(-hw, -shaftH / 2);
    ctx.lineTo(headX, -shaftH / 2);
    ctx.lineTo(headX, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(headX, hh);
    ctx.lineTo(headX, shaftH / 2);
    ctx.lineTo(-hw, shaftH / 2);
    ctx.closePath();
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  } else if (layer.shape === 'star') {
    const points = 5;
    const outerR = Math.min(hw, hh);
    const innerR = outerR * 0.44;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  }

  ctx.restore();
}

function renderBadgeLayer(ctx: CanvasRenderingContext2D, layer: BadgeLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  const hw = layer.width / 2;
  const hh = layer.height / 2;

  ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
  ctx.fillStyle = layer.backgroundColor;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (layer.borderColor) {
    ctx.strokeStyle = layer.borderColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.fillStyle = layer.textColor;
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${getFontCssFamily('modern-grotesk')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(layer.text.toUpperCase(), 0, 1, layer.width - 24);

  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
): string[] {
  const paragraphs = rawText.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

function renderTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  const fontCss = getFontCssFamily(layer.fontFamily);
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${fontCss}`;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';

  const displayText = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const maxTextW = Math.max(120, layer.width - layer.backgroundPadding * 2);
  const lines = wrapTextLines(ctx, displayText, maxTextW);
  const lineStep = layer.fontSize * layer.lineHeight;
  const totalHeight = lines.length * lineStep;
  const startY = -totalHeight / 2 + lineStep / 2;

  const anchorX =
    layer.align === 'left'
      ? -layer.width / 2 + layer.backgroundPadding
      : layer.align === 'right'
        ? layer.width / 2 - layer.backgroundPadding
        : 0;

  if (layer.backgroundColor) {
    let maxLineW = 0;
    for (const line of lines) {
      maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
    }
    const boxW = Math.min(layer.width, maxLineW + layer.backgroundPadding * 2.4);
    const boxH = totalHeight + layer.backgroundPadding * 1.4;
    const boxX =
      layer.align === 'left'
        ? -layer.width / 2
        : layer.align === 'right'
          ? layer.width / 2 - boxW
          : -boxW / 2;
    drawRoundedRectPath(ctx, boxX, -boxH / 2, boxW, boxH, 12);
    ctx.fillStyle = layer.backgroundColor;
    ctx.fill();
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ly = startY + i * lineStep;

    if (layer.shadowEnabled) {
      ctx.shadowColor = layer.shadowColor;
      ctx.shadowBlur = layer.shadowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 5;
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    if (layer.strokeWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = layer.strokeWidth;
      ctx.strokeStyle = layer.strokeColor;
      ctx.strokeText(line, anchorX, ly, maxTextW);
    }

    ctx.fillStyle = layer.color;
    ctx.fillText(line, anchorX, ly, maxTextW);
  }

  ctx.restore();
}

function renderSafeZonesOverlay(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // 5% title-safe guide
  const mx = Math.round(THUMBNAIL_WIDTH * 0.05);
  const my = Math.round(THUMBNAIL_HEIGHT * 0.05);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(mx, my, THUMBNAIL_WIDTH - mx * 2, THUMBNAIL_HEIGHT - my * 2);

  // YouTube duration badge safe exclusion zone (bottom-right)
  ctx.setLineDash([]);
  const badgeW = 148;
  const badgeH = 48;
  const bx = THUMBNAIL_WIDTH - badgeW - 24;
  const by = THUMBNAIL_HEIGHT - badgeH - 22;
  drawRoundedRectPath(ctx, bx, by, badgeW, badgeH, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('12:45', bx + badgeW / 2, by + badgeH / 2 + 1);
  ctx.restore();
}

function renderSelectionOverlay(ctx: CanvasRenderingContext2D, layer: ThumbnailLayer) {
  ctx.save();
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  const hw = layer.width / 2;
  const hh = layer.height / 2;

  ctx.strokeStyle = layer.locked ? '#F59E0B' : '#38BDF8';
  ctx.lineWidth = 3;
  ctx.setLineDash(layer.locked ? [8, 6] : []);
  ctx.strokeRect(-hw, -hh, layer.width, layer.height);
  ctx.setLineDash([]);

  if (!layer.locked) {
    // Stem to rotation handle
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(0, -hh - ROTATE_HANDLE_OFFSET);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Rotate knob
    ctx.beginPath();
    ctx.arc(0, -hh - ROTATE_HANDLE_OFFSET, HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#0284C7';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Four corner resize handles
    const corners: Array<[number, number]> = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderThumbnailToContext(
  ctx: CanvasRenderingContext2D,
  doc: ThumbnailDocument,
  cache: ImageElementCache,
  options: ThumbnailRenderOptions = {},
): void {
  renderBackground(ctx, doc, cache);

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    if (layer.type === 'subject') {
      renderSubjectLayer(ctx, layer, cache);
    } else if (layer.type === 'shape') {
      renderShapeLayer(ctx, layer);
    } else if (layer.type === 'badge') {
      renderBadgeLayer(ctx, layer);
    } else if (layer.type === 'text') {
      renderTextLayer(ctx, layer);
    }
  }

  if (options.showSafeZones) {
    renderSafeZonesOverlay(ctx);
  }

  if (
    options.showSelectionOverlay &&
    options.selectedTarget &&
    options.selectedTarget !== 'background'
  ) {
    const selected = doc.layers.find((item) => item.id === options.selectedTarget);
    if (selected && selected.visible) {
      renderSelectionOverlay(ctx, selected);
    }
  }
}

export function pointToLayerLocal(
  px: number,
  py: number,
  layer: ThumbnailLayer,
): { lx: number; ly: number } {
  const dx = px - layer.x;
  const dy = py - layer.y;
  const rad = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    lx: dx * cos - dy * sin,
    ly: dx * sin + dy * cos,
  };
}

export function hitTestTransformHandle(
  px: number,
  py: number,
  layer: ThumbnailLayer,
): TransformHandle | null {
  if (layer.locked || !layer.visible) return null;
  const { lx, ly } = pointToLayerLocal(px, py, layer);
  const hw = layer.width / 2;
  const hh = layer.height / 2;
  const hitR = HANDLE_RADIUS + 14;

  if (Math.hypot(lx, ly - (-hh - ROTATE_HANDLE_OFFSET)) <= hitR) {
    return 'rotate';
  }
  const corners: Array<[TransformHandle, number, number]> = [
    ['nw', -hw, -hh],
    ['ne', hw, -hh],
    ['se', hw, hh],
    ['sw', -hw, hh],
  ];
  for (const [handle, cx, cy] of corners) {
    if (Math.hypot(lx - cx, ly - cy) <= hitR) {
      return handle;
    }
  }
  return null;
}

export function hitTestTopLayer(
  px: number,
  py: number,
  layers: ThumbnailLayer[],
): ThumbnailLayer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible) continue;
    const { lx, ly } = pointToLayerLocal(px, py, layer);
    if (
      Math.abs(lx) <= layer.width / 2 + 8 &&
      Math.abs(ly) <= layer.height / 2 + 8
    ) {
      return layer;
    }
  }
  return null;
}

export async function exportThumbnailBlob(
  doc: ThumbnailDocument,
  format: ExportFormat,
  quality: number,
  cache: ImageElementCache,
): Promise<Blob> {
  await preloadDocumentImages(doc, cache);
  const { canvas, ctx } = createManagedCanvas(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
  try {
    // For opaque JPEG export when background is hidden, fill crisp dark backdrop instead of black artifacts
    if (format === 'image/jpeg' && !doc.background.visible) {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    }
    renderThumbnailToContext(ctx, doc, cache, {
      showSelectionOverlay: false,
      showSafeZones: false,
    });
    return await canvasToBlob(canvas, format, quality);
  } finally {
    releaseCanvas(canvas);
  }
}
