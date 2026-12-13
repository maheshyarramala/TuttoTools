import type { CropSelectionBox } from '../../components/image/photoEditor/types';

export type LayerAlignKind = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';
export type LayerDistributeAxis = 'horizontal' | 'vertical';
export type CropHandleKind = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export interface LayerBoundsBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface PinchGestureState {
  distance: number;
  midpoint: Point2D;
  zoomPercent: number;
  panOffset: Point2D;
}

export interface ColorBackdropRemovalOptions {
  targetColorHex?: string;
  tolerance: number; // 0..100
  feather: number; // 0..30
  edgeConnectedOnly: boolean;
}

export function estimateCanvasMemoryMb(width: number, height: number): number {
  const safeW = Math.max(0, Math.round(width));
  const safeH = Math.max(0, Math.round(height));
  return Number(((safeW * safeH * 4) / (1024 * 1024)).toFixed(1));
}

export function computeFitZoomPercent(
  viewportWidth: number,
  viewportHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  padding = 48,
): number {
  if (canvasWidth <= 0 || canvasHeight <= 0 || viewportWidth <= padding || viewportHeight <= padding) {
    return 55;
  }
  const availW = Math.max(120, viewportWidth - padding);
  const availH = Math.max(120, viewportHeight - padding);
  const ratio = Math.min(availW / canvasWidth, availH / canvasHeight);
  return Math.max(15, Math.min(200, Math.round(ratio * 100)));
}

export function computePinchZoomAndPan(
  start: PinchGestureState,
  p1: Point2D,
  p2: Point2D,
  minZoom = 15,
  maxZoom = 300,
): { zoomPercent: number; panOffset: Point2D } {
  const currentDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const currentMidpoint: Point2D = {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
  const scaleFactor = start.distance > 1 ? currentDistance / start.distance : 1;
  const nextZoom = Math.max(minZoom, Math.min(maxZoom, Math.round(start.zoomPercent * scaleFactor)));
  const dx = currentMidpoint.x - start.midpoint.x;
  const dy = currentMidpoint.y - start.midpoint.y;
  return {
    zoomPercent: nextZoom,
    panOffset: {
      x: Math.round(start.panOffset.x + dx),
      y: Math.round(start.panOffset.y + dy),
    },
  };
}

export function alignLayerBounds(
  items: LayerBoundsBox[],
  kind: LayerAlignKind,
  canvasWidth: number,
  canvasHeight: number,
): Array<{ id: string; left: number; top: number }> {
  if (items.length === 0) return [];

  // Single layer aligns against the canvas; multiple layers align against their collective bounding box
  const useSelectionBounds = items.length >= 2;
  const refLeft = useSelectionBounds ? Math.min(...items.map((item) => item.left)) : 0;
  const refTop = useSelectionBounds ? Math.min(...items.map((item) => item.top)) : 0;
  const refRight = useSelectionBounds
    ? Math.max(...items.map((item) => item.left + item.width))
    : canvasWidth;
  const refBottom = useSelectionBounds
    ? Math.max(...items.map((item) => item.top + item.height))
    : canvasHeight;
  const refCenterX = (refLeft + refRight) / 2;
  const refCenterY = (refTop + refBottom) / 2;

  return items.map((item) => {
    let left = item.left;
    let top = item.top;
    switch (kind) {
      case 'left':
        left = refLeft;
        break;
      case 'center-h':
        left = refCenterX - item.width / 2;
        break;
      case 'right':
        left = refRight - item.width;
        break;
      case 'top':
        top = refTop;
        break;
      case 'center-v':
        top = refCenterY - item.height / 2;
        break;
      case 'bottom':
        top = refBottom - item.height;
        break;
    }
    return { id: item.id, left: Math.round(left), top: Math.round(top) };
  });
}

export function distributeLayerBounds(
  items: LayerBoundsBox[],
  axis: LayerDistributeAxis,
): Array<{ id: string; left: number; top: number }> {
  if (items.length < 3) {
    return items.map((item) => ({ id: item.id, left: item.left, top: item.top }));
  }

  if (axis === 'horizontal') {
    const sorted = [...items].sort((a, b) => a.left - b.left);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const totalSpan = last.left + last.width - first.left;
    const totalObjectWidths = sorted.reduce((sum, item) => sum + item.width, 0);
    const gap = (totalSpan - totalObjectWidths) / (sorted.length - 1);

    let cursor = first.left;
    return sorted.map((item, idx) => {
      const nextLeft = idx === 0 ? first.left : idx === sorted.length - 1 ? last.left : cursor;
      cursor = nextLeft + item.width + gap;
      return { id: item.id, left: Math.round(nextLeft), top: Math.round(item.top) };
    });
  }

  const sorted = [...items].sort((a, b) => a.top - b.top);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const totalSpan = last.top + last.height - first.top;
  const totalObjectHeights = sorted.reduce((sum, item) => sum + item.height, 0);
  const gap = (totalSpan - totalObjectHeights) / (sorted.length - 1);

  let cursor = first.top;
  return sorted.map((item, idx) => {
    const nextTop = idx === 0 ? first.top : idx === sorted.length - 1 ? last.top : cursor;
    cursor = nextTop + item.height + gap;
    return { id: item.id, left: Math.round(item.left), top: Math.round(nextTop) };
  });
}

export function clampCropBox(
  box: CropSelectionBox,
  canvasWidth: number,
  canvasHeight: number,
  minSize = 16,
): CropSelectionBox {
  const maxW = Math.max(minSize, Math.round(canvasWidth));
  const maxH = Math.max(minSize, Math.round(canvasHeight));
  const width = Math.max(minSize, Math.min(maxW, Math.round(box.width)));
  const height = Math.max(minSize, Math.min(maxH, Math.round(box.height)));
  const x = Math.max(0, Math.min(maxW - width, Math.round(box.x)));
  const y = Math.max(0, Math.min(maxH - height, Math.round(box.y)));
  return { x, y, width, height };
}

export function resizeCropBoxFromHandle(
  startBox: CropSelectionBox,
  handle: CropHandleKind,
  deltaX: number,
  deltaY: number,
  canvasWidth: number,
  canvasHeight: number,
  aspectRatio: number | null,
  minSize = 24,
): CropSelectionBox {
  if (handle === 'move') {
    return clampCropBox(
      {
        x: startBox.x + deltaX,
        y: startBox.y + deltaY,
        width: startBox.width,
        height: startBox.height,
      },
      canvasWidth,
      canvasHeight,
      minSize,
    );
  }

  const right = startBox.x + startBox.width;
  const bottom = startBox.y + startBox.height;

  let nextX = startBox.x;
  let nextY = startBox.y;
  let nextW = startBox.width;
  let nextH = startBox.height;

  if (handle === 'se') {
    nextW = Math.max(minSize, Math.min(canvasWidth - startBox.x, startBox.width + deltaX));
    nextH = Math.max(minSize, Math.min(canvasHeight - startBox.y, startBox.height + deltaY));
    if (aspectRatio) {
      nextH = Math.max(minSize, Math.round(nextW / aspectRatio));
      if (startBox.y + nextH > canvasHeight) {
        nextH = canvasHeight - startBox.y;
        nextW = Math.max(minSize, Math.round(nextH * aspectRatio));
      }
    }
  } else if (handle === 'sw') {
    nextX = Math.max(0, Math.min(right - minSize, startBox.x + deltaX));
    nextW = right - nextX;
    nextH = Math.max(minSize, Math.min(canvasHeight - startBox.y, startBox.height + deltaY));
    if (aspectRatio) {
      nextH = Math.max(minSize, Math.round(nextW / aspectRatio));
      if (startBox.y + nextH > canvasHeight) {
        nextH = canvasHeight - startBox.y;
        nextW = Math.max(minSize, Math.round(nextH * aspectRatio));
        nextX = right - nextW;
      }
    }
  } else if (handle === 'ne') {
    nextW = Math.max(minSize, Math.min(canvasWidth - startBox.x, startBox.width + deltaX));
    nextY = Math.max(0, Math.min(bottom - minSize, startBox.y + deltaY));
    nextH = bottom - nextY;
    if (aspectRatio) {
      nextH = Math.max(minSize, Math.round(nextW / aspectRatio));
      if (bottom - nextH < 0) {
        nextH = bottom;
        nextW = Math.max(minSize, Math.round(nextH * aspectRatio));
      }
      nextY = bottom - nextH;
    }
  } else if (handle === 'nw') {
    nextX = Math.max(0, Math.min(right - minSize, startBox.x + deltaX));
    nextW = right - nextX;
    nextY = Math.max(0, Math.min(bottom - minSize, startBox.y + deltaY));
    nextH = bottom - nextY;
    if (aspectRatio) {
      nextH = Math.max(minSize, Math.round(nextW / aspectRatio));
      if (bottom - nextH < 0) {
        nextH = bottom;
        nextW = Math.max(minSize, Math.round(nextH * aspectRatio));
      }
      nextX = right - nextW;
      nextY = bottom - nextH;
    }
  }

  return clampCropBox(
    { x: nextX, y: nextY, width: nextW, height: nextH },
    canvasWidth,
    canvasHeight,
    minSize,
  );
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => `${c}${c}`).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return [r, g, b];
}

/**
 * Pure local algorithmic backdrop/chroma removal operating directly on RGBA pixels.
 * Zero downloads, works offline, and returns a new RGBA buffer (non-mutating).
 */
export function removeColorBackdropFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ColorBackdropRemovalOptions,
): { output: Uint8ClampedArray; removedPixels: number } {
  const output = new Uint8ClampedArray(rgba);
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return { output, removedPixels: 0 };
  }

  // Sample average of the 4 corners when no targetColorHex is explicitly provided
  let targetR: number;
  let targetG: number;
  let targetB: number;
  if (options.targetColorHex) {
    [targetR, targetG, targetB] = parseHexRgb(options.targetColorHex);
  } else {
    const corners = [
      0,
      (width - 1) * 4,
      ((height - 1) * width) * 4,
      ((height - 1) * width + (width - 1)) * 4,
    ];
    targetR = Math.round(corners.reduce((s, i) => s + rgba[i], 0) / 4);
    targetG = Math.round(corners.reduce((s, i) => s + rgba[i + 1], 0) / 4);
    targetB = Math.round(corners.reduce((s, i) => s + rgba[i + 2], 0) / 4);
  }

  const maxDist = Math.max(4, Math.min(441, (options.tolerance / 100) * 260));
  const featherDist = Math.max(0, (options.feather / 100) * 120);
  const outerDist = maxDist + featherDist;

  const pixelDist = (pixelIdx: number): number => {
    const off = pixelIdx * 4;
    const dr = rgba[off] - targetR;
    const dg = rgba[off + 1] - targetG;
    const db = rgba[off + 2] - targetB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  let removedPixels = 0;

  if (!options.edgeConnectedOnly) {
    const total = width * height;
    for (let i = 0; i < total; i += 1) {
      const dist = pixelDist(i);
      const alphaIdx = i * 4 + 3;
      if (dist <= maxDist) {
        output[alphaIdx] = 0;
        removedPixels += 1;
      } else if (featherDist > 0 && dist < outerDist) {
        const factor = (dist - maxDist) / featherDist;
        output[alphaIdx] = Math.round(output[alphaIdx] * factor);
      }
    }
    return { output, removedPixels };
  }

  // Edge-connected BFS flood fill starting from border pixels
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (pixelDist(idx) <= outerDist) {
      visited[idx] = 1;
      queue[tail] = idx;
      tail += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head];
    head += 1;
    const dist = pixelDist(idx);
    const alphaIdx = idx * 4 + 3;
    if (dist <= maxDist) {
      output[alphaIdx] = 0;
      removedPixels += 1;
    } else if (featherDist > 0 && dist < outerDist) {
      const factor = (dist - maxDist) / featherDist;
      output[alphaIdx] = Math.round(output[alphaIdx] * factor);
      continue; // stop expanding deeply past feathered edge
    }

    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < width) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < height) tryEnqueue(x, y + 1);
  }

  return { output, removedPixels };
}
