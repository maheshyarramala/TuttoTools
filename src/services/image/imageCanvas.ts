import {
  formatSupportsTransparency,
  getExtensionForMime,
  validateOutputDimensions,
  type SupportedExportMime,
} from './imageValidation';

export interface EncodedCanvasResult {
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
  sizeBytes: number;
}

export function createManagedCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const w = Math.round(width);
  const h = Math.round(height);
  const check = validateOutputDimensions(w, h);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid canvas dimensions.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Could not acquire 2D Canvas rendering context in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

export function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

export function fillCanvasBackgroundIfOpaque(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  targetMime: string,
  backgroundHex = '#ffffff',
): void {
  if (!formatSupportsTransparency(targetMime)) {
    ctx.save();
    ctx.fillStyle = backgroundHex;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: SupportedExportMime,
  quality = 0.85,
): Promise<Blob> {
  const normalizedQuality = Math.max(0.05, Math.min(1, quality));

  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (result) => resolve(result),
        mimeType,
        mimeType === 'image/png' ? undefined : normalizedQuality,
      );
    });
    if (blob) {
      return blob;
    }
  }

  // Legacy fallback: decode through the browser instead of creating a second
  // Base64-sized binary string and Uint8Array copy in JavaScript memory.
  const dataUrl = canvas.toDataURL(
    mimeType,
    mimeType === 'image/png' ? undefined : normalizedQuality,
  );
  const response = await fetch(dataUrl);
  if (!response.ok) {
    throw new Error('Could not encode this image in the current browser. Try a smaller export.');
  }
  const blob = await response.blob();
  if (blob.size === 0) {
    throw new Error('The browser returned an empty image export. Try a different format.');
  }
  return blob;
}

export async function exportCanvasImage(
  canvas: HTMLCanvasElement,
  mimeType: SupportedExportMime,
  quality = 0.85,
): Promise<EncodedCanvasResult> {
  const blob = await canvasToBlob(canvas, mimeType, quality);
  const actualMime = blob.type || mimeType;
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    mimeType: actualMime,
    extension: getExtensionForMime(actualMime),
    sizeBytes: blob.size,
  };
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

/** Releases every retained working canvas and empties its ownership set. */
export function releaseCanvasCollection(canvases: Set<HTMLCanvasElement>): void {
  for (const canvas of canvases) releaseCanvas(canvas);
  canvases.clear();
}
