import {
  createManagedCanvas,
  exportCanvasImage,
  fillCanvasBackgroundIfOpaque,
  releaseCanvas,
  type EncodedCanvasResult,
} from './imageCanvas';
import { loadImageSource } from './imageLoader';
import {
  formatSupportsTransparency,
  validateOutputDimensions,
  type SupportedExportMime,
} from './imageValidation';

export interface CompressImageOptions {
  outputMime: SupportedExportMime;
  /** 0.05 to 1.0 (applies to JPEG, WebP, AVIF; PNG is lossless). */
  quality: number;
  backgroundHex?: string;
  /** Optional maximum width in pixels (preserves aspect ratio; never upscales). */
  maxWidth?: number;
  /** Optional maximum height in pixels (preserves aspect ratio; never upscales). */
  maxHeight?: number;
  /** Optional target file size in kilobytes (e.g., 50 for 50 KB). */
  targetSizeKb?: number;
  /** Allow progressive downscaling when quality alone cannot meet targetSizeKb. */
  allowDownscaleForTarget?: boolean;
}

export interface CompressImageResult extends EncodedCanvasResult {
  originalSize: number;
  savedBytes: number;
  percentChange: number; // positive means smaller, negative means larger
  reduced: boolean;
  explanation: string;
  achievedQuality?: number;
  targetSizeKb?: number;
  targetMet?: boolean;
  resizedForTarget?: boolean;
}

async function encodeScaledImage(
  drawable: CanvasImageSource,
  width: number,
  height: number,
  outputMime: SupportedExportMime,
  quality: number,
  backgroundHex: string,
): Promise<EncodedCanvasResult> {
  const { canvas, ctx } = createManagedCanvas(width, height);
  try {
    fillCanvasBackgroundIfOpaque(ctx, width, height, outputMime, backgroundHex);
    ctx.drawImage(drawable, 0, 0, width, height);
    return await exportCanvasImage(canvas, outputMime, quality);
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * Tool 13: Genuine browser-local image compression with optional max dimensions and Target-KB/MB binary search.
 */
export async function compressImage(
  file: Blob,
  options: CompressImageOptions,
): Promise<CompressImageResult> {
  const loaded = await loadImageSource(file);
  const bgHex = options.backgroundHex ?? '#ffffff';
  const targetKb =
    typeof options.targetSizeKb === 'number' && Number.isFinite(options.targetSizeKb) && options.targetSizeKb > 0
      ? Math.max(5, Math.min(20480, Math.round(options.targetSizeKb)))
      : undefined;

  // Apply optional maxWidth / maxHeight bounding box without upscaling
  let baseWidth = loaded.width;
  let baseHeight = loaded.height;
  const maxW =
    typeof options.maxWidth === 'number' && Number.isFinite(options.maxWidth) && options.maxWidth > 0
      ? Math.round(options.maxWidth)
      : undefined;
  const maxH =
    typeof options.maxHeight === 'number' && Number.isFinite(options.maxHeight) && options.maxHeight > 0
      ? Math.round(options.maxHeight)
      : undefined;
  if (maxW || maxH) {
    const scaleW = maxW ? maxW / Math.max(1, loaded.width) : 1;
    const scaleH = maxH ? maxH / Math.max(1, loaded.height) : 1;
    const capScale = Math.min(1, scaleW, scaleH);
    if (capScale < 1) {
      baseWidth = Math.max(1, Math.round(loaded.width * capScale));
      baseHeight = Math.max(1, Math.round(loaded.height * capScale));
    }
  }

  try {
    let encoded: EncodedCanvasResult;
    let achievedQuality = options.quality;
    let targetMet: boolean | undefined;
    let resizedForTarget = baseWidth !== loaded.width || baseHeight !== loaded.height;

    if (targetKb && options.outputMime !== 'image/png') {
      const targetBytes = targetKb * 1024;
      const scaleFactors =
        options.allowDownscaleForTarget !== false
          ? [1, 0.85, 0.72, 0.58, 0.45, 0.34, 0.25, 0.18]
          : [1];

      let bestUnder: { result: EncodedCanvasResult; quality: number; resized: boolean } | null = null;
      let smallestOverall: { result: EncodedCanvasResult; quality: number; resized: boolean } | null = null;

      for (const scale of scaleFactors) {
        const w = Math.max(32, Math.round(baseWidth * scale));
        const h = Math.max(32, Math.round(baseHeight * scale));
        const isResized = w !== loaded.width || h !== loaded.height;

        // Fast check at max quality (0.94)
        const highProbe = await encodeScaledImage(loaded.drawable, w, h, options.outputMime, 0.94, bgHex);
        if (!smallestOverall || highProbe.sizeBytes < smallestOverall.result.sizeBytes) {
          smallestOverall = { result: highProbe, quality: 0.94, resized: isResized };
        }
        if (highProbe.sizeBytes <= targetBytes) {
          bestUnder = { result: highProbe, quality: 0.94, resized: isResized };
          break;
        }

        // Fast check at low quality (0.12) to see if this scale can reach targetBytes at all
        const lowProbe = await encodeScaledImage(loaded.drawable, w, h, options.outputMime, 0.12, bgHex);
        if (!smallestOverall || lowProbe.sizeBytes < smallestOverall.result.sizeBytes) {
          smallestOverall = { result: lowProbe, quality: 0.12, resized: isResized };
        }
        if (lowProbe.sizeBytes > targetBytes) {
          // Even at low quality this dimension is too large; try next smaller scale
          continue;
        }

        // Binary search between 0.12 and 0.94 for highest visual quality within targetBytes
        let lo = 0.12;
        let hi = 0.94;
        bestUnder = { result: lowProbe, quality: lo, resized: isResized };

        for (let iter = 0; iter < 6; iter += 1) {
          const mid = Math.round(((lo + hi) / 2) * 100) / 100;
          const probe = await encodeScaledImage(loaded.drawable, w, h, options.outputMime, mid, bgHex);
          if (!smallestOverall || probe.sizeBytes < smallestOverall.result.sizeBytes) {
            smallestOverall = { result: probe, quality: mid, resized: isResized };
          }
          if (probe.sizeBytes <= targetBytes) {
            bestUnder = { result: probe, quality: mid, resized: isResized };
            lo = mid;
          } else {
            hi = mid;
          }
        }
        break;
      }

      const chosen = bestUnder ?? smallestOverall!;
      encoded = chosen.result;
      achievedQuality = chosen.quality;
      resizedForTarget = chosen.resized;
      targetMet = encoded.sizeBytes <= targetBytes;
    } else {
      encoded = await encodeScaledImage(
        loaded.drawable,
        baseWidth,
        baseHeight,
        options.outputMime,
        options.quality,
        bgHex,
      );
      if (targetKb) {
        targetMet = encoded.sizeBytes <= targetKb * 1024;
      }
    }

    const originalSize = file.size;
    const savedBytes = originalSize - encoded.sizeBytes;
    const percentChange =
      originalSize > 0
        ? Math.round(((originalSize - encoded.sizeBytes) / originalSize) * 1000) / 10
        : 0;
    const reduced = encoded.sizeBytes < originalSize;

    let explanation: string;
    if (targetKb && options.outputMime === 'image/png') {
      explanation =
        'PNG is lossless and cannot step quality down to hit a target KB budget. Switch to JPEG or WebP for exact target-KB compression.';
    } else if (targetKb && targetMet) {
      explanation = `Hit your ≤ ${targetKb} KB target at ${Math.round(achievedQuality * 100)}% quality${
        resizedForTarget ? ` (resized to ${encoded.width} × ${encoded.height} px)` : ' at original dimensions'
      }.`;
    } else if (targetKb && !targetMet) {
      explanation = `Reached the smallest practical size (${Math.ceil(encoded.sizeBytes / 1024)} KB) for this format. Enable smart downscaling or raise the target slightly.`;
    } else if (reduced) {
      explanation = `Reduced file size by ${percentChange}% locally while encoding to ${encoded.extension.toUpperCase().slice(1)}.`;
    } else if (options.outputMime === 'image/png') {
      explanation =
        'PNG uses lossless compression, so re-encoding already-compressed photos or JPEGs as PNG often produces a larger file. Switch to WebP or JPEG for smaller file sizes.';
    } else {
      explanation =
        'This image is already tightly compressed at the chosen quality setting. Try lowering the quality slider or switching output format to WebP.';
    }

    return {
      ...encoded,
      originalSize,
      savedBytes,
      percentChange,
      reduced,
      explanation,
      achievedQuality,
      targetSizeKb: targetKb,
      targetMet,
      resizedForTarget,
    };
  } finally {
    loaded.dispose();
  }
}

export interface ResizeImageOptions {
  mode: 'dimensions' | 'percentage';
  width?: number;
  height?: number;
  percentage?: number; // e.g. 50 for 50%
  maintainAspectRatio?: boolean;
  outputMime: SupportedExportMime;
  quality?: number;
  backgroundHex?: string;
}

export function computeTargetResizeDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: Pick<ResizeImageOptions, 'mode' | 'width' | 'height' | 'percentage' | 'maintainAspectRatio'>,
): { width: number; height: number } {
  if (options.mode === 'percentage') {
    const pct = Math.max(1, Math.min(500, options.percentage ?? 100));
    return {
      width: Math.max(1, Math.round((sourceWidth * pct) / 100)),
      height: Math.max(1, Math.round((sourceHeight * pct) / 100)),
    };
  }

  const keepRatio = options.maintainAspectRatio ?? true;
  const aspect = sourceWidth / Math.max(1, sourceHeight);
  const reqW = options.width && options.width > 0 ? Math.round(options.width) : undefined;
  const reqH = options.height && options.height > 0 ? Math.round(options.height) : undefined;

  if (reqW && reqH) {
    if (!keepRatio) {
      return { width: reqW, height: reqH };
    }
    // Fit inside requested box while preserving exact source aspect ratio
    const byWidthH = Math.max(1, Math.round(reqW / aspect));
    if (byWidthH <= reqH) {
      return { width: reqW, height: byWidthH };
    }
    return { width: Math.max(1, Math.round(reqH * aspect)), height: reqH };
  }

  if (reqW) {
    return {
      width: reqW,
      height: keepRatio ? Math.max(1, Math.round(reqW / aspect)) : sourceHeight,
    };
  }

  if (reqH) {
    return {
      width: keepRatio ? Math.max(1, Math.round(reqH * aspect)) : sourceWidth,
      height: reqH,
    };
  }

  return { width: sourceWidth, height: sourceHeight };
}

/**
 * Tool 14: Resize images by exact pixels, locked aspect ratio, or percentage.
 */
export async function resizeImage(
  file: Blob,
  options: ResizeImageOptions,
): Promise<EncodedCanvasResult & { sourceWidth: number; sourceHeight: number }> {
  const loaded = await loadImageSource(file);
  const target = computeTargetResizeDimensions(loaded.width, loaded.height, options);
  const check = validateOutputDimensions(target.width, target.height);
  if (!check.valid) {
    loaded.dispose();
    throw new Error(check.error ?? 'Target dimensions are invalid.');
  }

  const { canvas, ctx } = createManagedCanvas(target.width, target.height);
  try {
    fillCanvasBackgroundIfOpaque(
      ctx,
      target.width,
      target.height,
      options.outputMime,
      options.backgroundHex ?? '#ffffff',
    );
    ctx.drawImage(loaded.drawable, 0, 0, target.width, target.height);
    const encoded = await exportCanvasImage(canvas, options.outputMime, options.quality ?? 0.9);
    return {
      ...encoded,
      sourceWidth: loaded.width,
      sourceHeight: loaded.height,
    };
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropImageOptions {
  rect: CropRect;
  outputMime: SupportedExportMime;
  quality?: number;
  backgroundHex?: string;
}

/**
 * Tool 15: Crop an image to an exact clamped pixel rectangle.
 */
export async function cropImage(
  file: Blob,
  options: CropImageOptions,
): Promise<EncodedCanvasResult> {
  const loaded = await loadImageSource(file);
  const clampedX = Math.max(0, Math.min(loaded.width - 1, Math.round(options.rect.x)));
  const clampedY = Math.max(0, Math.min(loaded.height - 1, Math.round(options.rect.y)));
  const clampedW = Math.max(1, Math.min(loaded.width - clampedX, Math.round(options.rect.width)));
  const clampedH = Math.max(1, Math.min(loaded.height - clampedY, Math.round(options.rect.height)));

  const { canvas, ctx } = createManagedCanvas(clampedW, clampedH);
  try {
    fillCanvasBackgroundIfOpaque(
      ctx,
      clampedW,
      clampedH,
      options.outputMime,
      options.backgroundHex ?? '#ffffff',
    );
    ctx.drawImage(
      loaded.drawable,
      clampedX,
      clampedY,
      clampedW,
      clampedH,
      0,
      0,
      clampedW,
      clampedH,
    );
    return await exportCanvasImage(canvas, options.outputMime, options.quality ?? 0.92);
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}

export interface ConvertImageOptions {
  outputMime: SupportedExportMime;
  quality?: number;
  backgroundHex?: string;
}

/**
 * Tool 16: Convert images between browser-supported formats while preserving transparency when supported.
 */
export async function convertImageFormat(
  file: Blob,
  options: ConvertImageOptions,
): Promise<EncodedCanvasResult & { transparencyPreserved: boolean }> {
  const loaded = await loadImageSource(file);
  const { canvas, ctx } = createManagedCanvas(loaded.width, loaded.height);
  try {
    fillCanvasBackgroundIfOpaque(
      ctx,
      loaded.width,
      loaded.height,
      options.outputMime,
      options.backgroundHex ?? '#ffffff',
    );
    ctx.drawImage(loaded.drawable, 0, 0, loaded.width, loaded.height);
    const encoded = await exportCanvasImage(canvas, options.outputMime, options.quality ?? 0.92);
    return {
      ...encoded,
      transparencyPreserved: formatSupportsTransparency(encoded.mimeType),
    };
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}

export interface RotateFlipOptions {
  rotationDegrees: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  outputMime: SupportedExportMime;
  quality?: number;
  backgroundHex?: string;
}

/**
 * Tool 17: Rotate 90/180/270 degrees and flip horizontally/vertically losslessly on pixel grid.
 */
export async function rotateAndFlipImage(
  file: Blob,
  options: RotateFlipOptions,
): Promise<EncodedCanvasResult> {
  const loaded = await loadImageSource(file);
  const swapAxes = options.rotationDegrees === 90 || options.rotationDegrees === 270;
  const outW = swapAxes ? loaded.height : loaded.width;
  const outH = swapAxes ? loaded.width : loaded.height;

  const { canvas, ctx } = createManagedCanvas(outW, outH);
  try {
    fillCanvasBackgroundIfOpaque(
      ctx,
      outW,
      outH,
      options.outputMime,
      options.backgroundHex ?? '#ffffff',
    );

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((options.rotationDegrees * Math.PI) / 180);
    ctx.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
    ctx.drawImage(loaded.drawable, -loaded.width / 2, -loaded.height / 2, loaded.width, loaded.height);
    ctx.restore();

    return await exportCanvasImage(canvas, options.outputMime, options.quality ?? 0.95);
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}

export type ImageWatermarkPosition =
  | 'center'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'tiled';

export interface ImageWatermarkOptions {
  kind: 'text' | 'image';
  text?: string;
  fontSize?: number;
  colorHex?: string;
  logoBlob?: Blob | null;
  logoScalePercent?: number; // 5..60% of base image width
  opacity: number; // 0.05..1
  rotationDegrees: number; // -180..180
  position: ImageWatermarkPosition;
  marginPx: number;
  outputMime: SupportedExportMime;
  quality?: number;
}

/**
 * Tool 18: Stamp text or uploaded logo image watermark onto an image with tiled or positioned placement.
 */
export async function applyImageWatermark(
  file: Blob,
  options: ImageWatermarkOptions,
): Promise<EncodedCanvasResult> {
  if (options.kind === 'text' && !(options.text ?? '').trim()) {
    throw new Error('Enter watermark text before exporting.');
  }
  if (options.kind === 'image' && !options.logoBlob) {
    throw new Error('Upload a watermark logo image before exporting.');
  }

  const base = await loadImageSource(file);
  const logo = options.kind === 'image' && options.logoBlob ? await loadImageSource(options.logoBlob) : null;
  const { canvas, ctx } = createManagedCanvas(base.width, base.height);

  try {
    fillCanvasBackgroundIfOpaque(ctx, base.width, base.height, options.outputMime, '#ffffff');
    ctx.drawImage(base.drawable, 0, 0, base.width, base.height);

    const alpha = Math.max(0.05, Math.min(1, options.opacity));
    const radians = (options.rotationDegrees * Math.PI) / 180;
    const margin = Math.max(0, Math.min(200, options.marginPx));

    const drawStampAt = (cx: number, cy: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(radians);

      if (options.kind === 'text') {
        const size = Math.max(10, Math.min(240, options.fontSize ?? 36));
        ctx.font = `700 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillStyle = options.colorHex ?? '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
        ctx.shadowBlur = Math.max(2, size * 0.08);
        ctx.fillText((options.text ?? '').trim(), 0, 0);
      } else if (logo) {
        const scalePct = Math.max(5, Math.min(60, options.logoScalePercent ?? 20)) / 100;
        const targetW = Math.max(16, base.width * scalePct);
        const targetH = targetW * (logo.height / Math.max(1, logo.width));
        ctx.drawImage(logo.drawable, -targetW / 2, -targetH / 2, targetW, targetH);
      }
      ctx.restore();
    };

    // Estimate stamp footprint for accurate corner margins & tile spacing
    let stampW = 160;
    let stampH = 48;
    if (options.kind === 'text') {
      const size = Math.max(10, Math.min(240, options.fontSize ?? 36));
      ctx.font = `700 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
      stampW = Math.max(40, ctx.measureText((options.text ?? '').trim()).width);
      stampH = size * 1.2;
    } else if (logo) {
      const scalePct = Math.max(5, Math.min(60, options.logoScalePercent ?? 20)) / 100;
      stampW = Math.max(16, base.width * scalePct);
      stampH = stampW * (logo.height / Math.max(1, logo.width));
    }

    if (options.position === 'tiled') {
      const stepX = Math.max(80, Math.round(stampW + Math.max(60, margin * 2)));
      const stepY = Math.max(70, Math.round(stampH + Math.max(60, margin * 2)));
      for (let y = stepY / 2; y < base.height + stepY; y += stepY) {
        for (let x = stepX / 2; x < base.width + stepX; x += stepX) {
          drawStampAt(x, y);
        }
      }
    } else {
      let cx = base.width / 2;
      let cy = base.height / 2;
      if (options.position === 'top-left') {
        cx = margin + stampW / 2;
        cy = margin + stampH / 2;
      } else if (options.position === 'top-right') {
        cx = Math.max(stampW / 2, base.width - margin - stampW / 2);
        cy = margin + stampH / 2;
      } else if (options.position === 'bottom-left') {
        cx = margin + stampW / 2;
        cy = Math.max(stampH / 2, base.height - margin - stampH / 2);
      } else if (options.position === 'bottom-right') {
        cx = Math.max(stampW / 2, base.width - margin - stampW / 2);
        cy = Math.max(stampH / 2, base.height - margin - stampH / 2);
      }
      drawStampAt(cx, cy);
    }

    return await exportCanvasImage(canvas, options.outputMime, options.quality ?? 0.92);
  } finally {
    base.dispose();
    logo?.dispose();
    releaseCanvas(canvas);
  }
}
