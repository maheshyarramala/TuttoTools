import {
  canvasToBlob,
  createManagedCanvas,
  fillCanvasBackgroundIfOpaque,
  releaseCanvas,
} from './imageCanvas';
import {
  DEFAULT_IMAGE_FILTERS,
  applyPixelFiltersToBuffer,
  hasActivePixelFilters,
  type ImageFilterConfig,
} from './imageFilters';
import { loadImageSource } from './imageLoader';
import {
  SINGLE_IMAGE_VALIDATION,
  getExtensionForMime,
  validateOutputDimensions,
  type SupportedExportMime,
} from './imageValidation';
import { applyPhotoEditorFiltersInWorker } from './photoEditorService';
import { validateFiles } from '../fileValidationService';

export type BatchAspectRatio = 'none' | '1:1' | '4:5' | '16:9' | '9:16' | '4:3' | '3:2';
export type BatchResizeMode = 'none' | 'max-dimension' | 'percentage' | 'exact';
export type BatchWatermarkPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'center';

export interface BatchImageJobConfig {
  resizeMode: BatchResizeMode;
  maxDimension: number;
  percentage: number;
  exactWidth: number;
  exactHeight: number;
  lockAspectRatio: boolean;
  aspectRatio: BatchAspectRatio;
  outputMime: SupportedExportMime;
  quality: number;
  backgroundColor: string;
  renamePattern: string;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkColor: string;
  watermarkPosition: BatchWatermarkPosition;
  watermarkScale: number;
  filters: ImageFilterConfig;
}

export const DEFAULT_BATCH_JOB_CONFIG: BatchImageJobConfig = {
  resizeMode: 'none',
  maxDimension: 1920,
  percentage: 100,
  exactWidth: 1200,
  exactHeight: 1200,
  lockAspectRatio: true,
  aspectRatio: 'none',
  outputMime: 'image/webp',
  quality: 0.86,
  backgroundColor: '#ffffff',
  renamePattern: '{name}_edited',
  watermarkEnabled: false,
  watermarkText: 'TuttoTools',
  watermarkOpacity: 0.45,
  watermarkColor: '#ffffff',
  watermarkPosition: 'bottom-right',
  watermarkScale: 4,
  filters: { ...DEFAULT_IMAGE_FILTERS },
};

export interface BatchImageOutput {
  blob: Blob;
  fileName: string;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  mimeType: string;
  originalBytes: number;
  outputBytes: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ASPECT_RATIO_VALUES: Record<Exclude<BatchAspectRatio, 'none'>, number> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
};

export function computeBatchCropRect(
  srcWidth: number,
  srcHeight: number,
  aspectRatio: BatchAspectRatio,
): CropRect {
  if (aspectRatio === 'none' || srcWidth <= 0 || srcHeight <= 0) {
    return { x: 0, y: 0, width: srcWidth, height: srcHeight };
  }
  const targetRatio = ASPECT_RATIO_VALUES[aspectRatio];
  const srcRatio = srcWidth / srcHeight;

  if (Math.abs(srcRatio - targetRatio) < 0.001) {
    return { x: 0, y: 0, width: srcWidth, height: srcHeight };
  }

  if (srcRatio > targetRatio) {
    const width = Math.max(1, Math.round(srcHeight * targetRatio));
    const x = Math.floor((srcWidth - width) / 2);
    return { x, y: 0, width, height: srcHeight };
  }

  const height = Math.max(1, Math.round(srcWidth / targetRatio));
  const y = Math.floor((srcHeight - height) / 2);
  return { x: 0, y, width: srcWidth, height };
}

export function computeBatchTargetSize(
  cropWidth: number,
  cropHeight: number,
  config: BatchImageJobConfig,
): { width: number; height: number } {
  let width = cropWidth;
  let height = cropHeight;

  if (config.resizeMode === 'percentage') {
    const pct = Math.max(5, Math.min(400, config.percentage)) / 100;
    width = Math.max(1, Math.round(cropWidth * pct));
    height = Math.max(1, Math.round(cropHeight * pct));
  } else if (config.resizeMode === 'max-dimension') {
    const limit = Math.max(16, Math.round(config.maxDimension));
    const longest = Math.max(cropWidth, cropHeight);
    if (longest > limit) {
      const scale = limit / longest;
      width = Math.max(1, Math.round(cropWidth * scale));
      height = Math.max(1, Math.round(cropHeight * scale));
    }
  } else if (config.resizeMode === 'exact') {
    const desiredW = Math.max(1, Math.round(config.exactWidth));
    const desiredH = Math.max(1, Math.round(config.exactHeight));
    if (config.lockAspectRatio) {
      const scale = Math.min(desiredW / cropWidth, desiredH / cropHeight);
      width = Math.max(1, Math.round(cropWidth * scale));
      height = Math.max(1, Math.round(cropHeight * scale));
    } else {
      width = desiredW;
      height = desiredH;
    }
  }

  return { width, height };
}

export function formatBatchOutputName(
  originalName: string,
  pattern: string,
  index: number,
  extension: string,
): string {
  const baseName = originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'image';
  const cleanPattern = pattern.trim() || '{name}';
  const formatted = cleanPattern
    .replace(/\{name\}/gi, baseName)
    .replace(/\{index\}/gi, String(index + 1).padStart(2, '0'))
    .replace(/\{n\}/gi, String(index + 1))
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `${baseName}-${index + 1}`;
  const cleanExt = extension.startsWith('.') ? extension : `.${extension}`;
  return formatted.toLowerCase().endsWith(cleanExt.toLowerCase()) ? formatted : `${formatted}${cleanExt}`;
}

function drawTextWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: BatchImageJobConfig,
): void {
  const text = config.watermarkText.trim();
  if (!config.watermarkEnabled || !text) return;

  const fontSize = Math.max(12, Math.round(Math.min(width, height) * (Math.max(1, Math.min(18, config.watermarkScale)) / 100)));
  const padding = Math.max(12, Math.round(fontSize * 0.75));

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, config.watermarkOpacity));
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = config.watermarkColor || '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = Math.max(2, Math.round(fontSize * 0.18));
  ctx.shadowOffsetY = 1;

  let x = width - padding;
  let y = height - padding;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';

  if (config.watermarkPosition === 'bottom-left') {
    x = padding;
    y = height - padding;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
  } else if (config.watermarkPosition === 'top-right') {
    x = width - padding;
    y = padding;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
  } else if (config.watermarkPosition === 'top-left') {
    x = padding;
    y = padding;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  } else if (config.watermarkPosition === 'center') {
    x = width / 2;
    y = height / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  ctx.fillText(text, x, y, width - padding * 2);
  ctx.restore();
}

export async function processBatchImageFile(
  file: File,
  config: BatchImageJobConfig,
  index: number,
  signal?: AbortSignal,
): Promise<BatchImageOutput> {
  if (signal?.aborted) {
    throw new DOMException('Batch processing cancelled.', 'AbortError');
  }

  const validation = await validateFiles([file], [], SINGLE_IMAGE_VALIDATION);
  if (!validation.valid || validation.accepted.length === 0) {
    throw new Error(validation.errors[0]?.message ?? `Invalid image file "${file.name}".`);
  }

  const loaded = await loadImageSource(file, file.type);
  let workCanvas: HTMLCanvasElement | null = null;
  let filteredBitmap: ImageBitmap | null = null;

  try {
    if (signal?.aborted) {
      throw new DOMException('Batch processing cancelled.', 'AbortError');
    }

    const crop = computeBatchCropRect(loaded.width, loaded.height, config.aspectRatio);
    const target = computeBatchTargetSize(crop.width, crop.height, config);
    const dimCheck = validateOutputDimensions(target.width, target.height);
    if (!dimCheck.valid) {
      throw new Error(dimCheck.error ?? 'Target dimensions exceed browser limits.');
    }

    const managed = createManagedCanvas(target.width, target.height);
    workCanvas = managed.canvas;
    const ctx = managed.ctx;

    fillCanvasBackgroundIfOpaque(ctx, target.width, target.height, config.outputMime, config.backgroundColor);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      loaded.drawable,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      target.width,
      target.height,
    );

    if (hasActivePixelFilters(config.filters)) {
      try {
        filteredBitmap = await applyPhotoEditorFiltersInWorker(workCanvas, config.filters, signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        filteredBitmap = null;
      }

      if (filteredBitmap) {
        ctx.clearRect(0, 0, target.width, target.height);
        fillCanvasBackgroundIfOpaque(ctx, target.width, target.height, config.outputMime, config.backgroundColor);
        ctx.drawImage(filteredBitmap, 0, 0, target.width, target.height);
      } else {
        const imageData = ctx.getImageData(0, 0, target.width, target.height);
        const processed = applyPixelFiltersToBuffer(imageData.data, target.width, target.height, config.filters);
        imageData.data.set(processed);
        ctx.putImageData(imageData, 0, 0);
      }
    }

    if (signal?.aborted) {
      throw new DOMException('Batch processing cancelled.', 'AbortError');
    }

    drawTextWatermark(ctx, target.width, target.height, config);

    const blob = await canvasToBlob(workCanvas, config.outputMime, config.quality);
    const actualMime = blob.type || config.outputMime;
    const extension = getExtensionForMime(actualMime);
    const fileName = formatBatchOutputName(file.name, config.renamePattern, index, extension);

    return {
      blob,
      fileName,
      originalWidth: loaded.width,
      originalHeight: loaded.height,
      width: target.width,
      height: target.height,
      mimeType: actualMime,
      originalBytes: file.size,
      outputBytes: blob.size,
    };
  } finally {
    filteredBitmap?.close();
    loaded.dispose();
    releaseCanvas(workCanvas);
  }
}
