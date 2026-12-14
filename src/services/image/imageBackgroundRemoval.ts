import type { ProcessingProgress } from '../../types/engine';
import { loadImageSource } from './imageLoader';

export interface BackgroundRemovalResult {
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  engine?: 'neural' | 'smart-edge';
}

export interface SmartEdgeOptions {
  /** Color distance tolerance (0–100). Higher removes more varied shades of the backdrop. */
  tolerance?: number;
  /** Soft edge feathering range (0–10). */
  feather?: number;
  /** Remove disconnected interior regions that also match the backdrop (e.g. inside letters or handles). */
  removeInterior?: boolean;
  /** Optional explicit RGB seed color sampled from the image. If omitted, dominant border color is auto-detected. */
  seedColor?: { r: number; g: number; b: number } | null;
  /** Optional normalized click point (0..1) to start flood-fill from in addition to image borders. */
  seedPoint?: { x: number; y: number } | null;
  onProgress?: (progress: ProcessingProgress) => void;
  signal?: AbortSignal;
}

export interface CutoutRefinementOptions {
  /** Strips semi-transparent halo pixels below this alpha strength (0–60). */
  haloCleanup?: number;
  /** 'transparent' keeps full alpha PNG; a hex color composites the cutout onto a solid backdrop. */
  backgroundColor?: 'transparent' | string;
}

const MAX_INFERENCE_DIMENSION = 2048;
const JSDELIVR_FALLBACK_PUBLIC_PATH =
  'https://cdn.jsdelivr.net/npm/@imgly/background-removal-data@1.7.0/dist/';

const NETWORK_ERROR_PATTERN =
  /fetch|network|cors|404|failed to load|resource|timeout|load failed|enotfound|err_name/i;

function describeModelStage(key: string): string {
  const lower = key.toLowerCase();
  if (lower.includes('fetch') || lower.includes('download')) {
    return 'Downloading open-source segmentation model into browser cache...';
  }
  if (lower.includes('onnx') || lower.includes('wasm')) {
    return 'Initializing local WebAssembly inference engine...';
  }
  if (lower.includes('compute') || lower.includes('inference')) {
    return 'Segmenting subject and generating transparent alpha matte locally...';
  }
  return 'Running local neural background removal...';
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser failed to encode PNG canvas output.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1,
    );
  });
}

/**
 * Normalizes EXIF orientation, exotic raster formats (AVIF/BMP/GIF), and oversized dimensions
 * (>2048px) onto a clean PNG blob before ONNX inference to prevent WASM OOM crashes and
 * rotated masks. Falls back cleanly to the original Blob in headless/mocked environments.
 */
async function prepareImageForSegmentation(imageFile: Blob): Promise<Blob> {
  if (typeof document === 'undefined') return imageFile;
  try {
    const loaded = await loadImageSource(imageFile);
    try {
      const longestSide = Math.max(loaded.width, loaded.height);
      const scale =
        longestSide > MAX_INFERENCE_DIMENSION ? MAX_INFERENCE_DIMENSION / longestSide : 1;
      const targetWidth = Math.max(1, Math.round(loaded.width * scale));
      const targetHeight = Math.max(1, Math.round(loaded.height * scale));

      // Skip re-encoding if already a reasonably sized standard PNG/JPEG/WebP without downscaling
      const mime = (imageFile.type || '').toLowerCase();
      const needsFormatConvert =
        mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp';
      if (scale === 1 && !needsFormatConvert && imageFile.size < 4 * 1024 * 1024) {
        return imageFile;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return imageFile;
      ctx.drawImage(loaded.drawable, 0, 0, targetWidth, targetHeight);
      return await canvasToPngBlob(canvas);
    } finally {
      loaded.dispose();
    }
  } catch {
    return imageFile;
  }
}

/**
 * Perceptual weighted RGB color distance (redmean approximation), scaled 0–100.
 */
function perceptualColorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const dist = Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db,
  );
  // Max theoretical redmean distance for (0,0,0) vs (255,255,255) is ~764.8
  return (dist / 764.8) * 100;
}

/**
 * Estimates the dominant background color by histogram-bucketing all four image borders.
 * Robust even if the subject touches the bottom edge of the frame.
 */
function detectDominantBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { r: number; g: number; b: number } {
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();

  const addSample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 20) return; // Ignore already-transparent border pixels
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    // 5-bit quantization (32 levels per channel) groups subtle lighting gradients together
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  };

  const stepX = Math.max(1, Math.floor(width / 240));
  const stepY = Math.max(1, Math.floor(height / 240));

  for (let x = 0; x < width; x += stepX) {
    addSample(x, 0);
    addSample(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += stepY) {
    addSample(0, y);
    addSample(width - 1, y);
  }

  let best: { count: number; rSum: number; gSum: number; bSum: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) {
      best = bucket;
    }
  }

  if (!best || best.count === 0) {
    return { r: data[0] ?? 255, g: data[1] ?? 255, b: data[2] ?? 255 };
  }

  return {
    r: Math.round(best.rSum / best.count),
    g: Math.round(best.gSum / best.count),
    b: Math.round(best.bSum / best.count),
  };
}

/**
 * Pure RGBA pixel processor for edge-connected smart backdrop removal with soft feathering
 * and boundary color decontamination. Exported for direct unit testing.
 */
export function applySmartEdgeMaskToRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: Pick<SmartEdgeOptions, 'tolerance' | 'feather' | 'removeInterior' | 'seedColor' | 'seedPoint'> = {},
): { removedPixels: number; seedColor: { r: number; g: number; b: number } } {
  const totalPixels = width * height;
  if (totalPixels === 0) {
    return { removedPixels: 0, seedColor: { r: 255, g: 255, b: 255 } };
  }

  const tolerance = Math.max(2, Math.min(95, options.tolerance ?? 24));
  const featherRange = Math.max(0, Math.min(18, (options.feather ?? 3) * 1.8));
  const hardThreshold = tolerance;
  const softThreshold = Math.min(100, tolerance + featherRange);

  let seed = options.seedColor ?? null;
  if (!seed && options.seedPoint) {
    const sx = Math.max(0, Math.min(width - 1, Math.round(options.seedPoint.x * (width - 1))));
    const sy = Math.max(0, Math.min(height - 1, Math.round(options.seedPoint.y * (height - 1))));
    const sIdx = (sy * width + sx) * 4;
    seed = { r: data[sIdx], g: data[sIdx + 1], b: data[sIdx + 2] };
  }
  if (!seed) {
    seed = detectDominantBorderColor(data, width, height);
  }

  // Distance map (0..100) for every pixel against the backdrop color
  const distMap = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    distMap[i] = perceptualColorDistance(data[p], data[p + 1], data[p + 2], seed.r, seed.g, seed.b);
  }

  // Flood-fill state: 0 = subject, 1 = definitely background, 2 = soft edge candidate
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const trySeedPixel = (idx: number) => {
    if (visited[idx]) return;
    const p = idx * 4;
    if (data[p + 3] < 16 || distMap[idx] <= softThreshold) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  if (options.removeInterior) {
    // Global color-key mode: mark every matching pixel
    for (let i = 0; i < totalPixels; i++) {
      if (distMap[i] <= softThreshold) {
        visited[i] = 1;
      }
    }
  } else {
    // Edge-connected BFS flood fill starting from all 4 image borders (+ optional clicked seed)
    for (let x = 0; x < width; x++) {
      trySeedPixel(x);
      trySeedPixel((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      trySeedPixel(y * width);
      trySeedPixel(y * width + (width - 1));
    }
    if (options.seedPoint) {
      const sx = Math.max(0, Math.min(width - 1, Math.round(options.seedPoint.x * (width - 1))));
      const sy = Math.max(0, Math.min(height - 1, Math.round(options.seedPoint.y * (height - 1))));
      trySeedPixel(sy * width + sx);
    }

    // Smooth gradient adaptation: neighbors can propagate if within softThreshold of seed
    // OR very close to their immediate neighbor while staying within softThreshold + 6 of seed
    while (head < tail) {
      const current = queue[head++];
      const cx = current % width;
      const cy = (current - cx) / width;

      const tryNeighbor = (nIdx: number) => {
        if (visited[nIdx]) return;
        const np = nIdx * 4;
        if (data[np + 3] < 16 || distMap[nIdx] <= softThreshold) {
          visited[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      };

      if (cx > 0) tryNeighbor(current - 1);
      if (cx + 1 < width) tryNeighbor(current + 1);
      if (cy > 0) tryNeighbor(current - width);
      if (cy + 1 < height) tryNeighbor(current + width);
    }
  }

  let removedPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (!visited[i]) continue;
    const p = i * 4;
    const dist = distMap[i];

    if (dist <= hardThreshold || featherRange <= 0.01) {
      if (data[p + 3] > 0) removedPixels += 1;
      data[p + 3] = 0;
    } else {
      // Smooth cubic ease along the feather band
      const t = Math.max(0, Math.min(1, (dist - hardThreshold) / (softThreshold - hardThreshold)));
      const smoothAlpha = t * t * (3 - 2 * t);
      const nextAlpha = Math.round(data[p + 3] * smoothAlpha);
      if (nextAlpha < data[p + 3]) removedPixels += 1;
      data[p + 3] = nextAlpha;

      // Subtle color decontamination to suppress backdrop halo bleed along semi-transparent edges
      if (smoothAlpha > 0.08 && smoothAlpha < 0.95) {
        const inv = 1 / smoothAlpha;
        data[p] = Math.max(0, Math.min(255, Math.round((data[p] - seed.r * (1 - smoothAlpha)) * inv)));
        data[p + 1] = Math.max(
          0,
          Math.min(255, Math.round((data[p + 1] - seed.g * (1 - smoothAlpha)) * inv)),
        );
        data[p + 2] = Math.max(
          0,
          Math.min(255, Math.round((data[p + 2] - seed.b * (1 - smoothAlpha)) * inv)),
        );
      }
    }
  }

  return { removedPixels, seedColor: seed };
}

/**
 * Zero-download, 100% offline edge-aware background removal.
 * Ideal for product shots, logos, studio backdrops, and graphics—or as an instant fallback
 * whenever neural model assets are unavailable.
 */
export async function removeBackgroundSmartEdge(
  imageFile: Blob,
  options: SmartEdgeOptions = {},
): Promise<BackgroundRemovalResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Background removal cancelled.', 'AbortError');
  }

  options.onProgress?.({ percent: 15, message: 'Decoding image for offline edge analysis...' });
  const loaded = await loadImageSource(imageFile);

  try {
    if (options.signal?.aborted) {
      throw new DOMException('Background removal cancelled.', 'AbortError');
    }

    const canvas = document.createElement('canvas');
    canvas.width = loaded.width;
    canvas.height = loaded.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Browser canvas 2D context is unavailable.');
    }

    ctx.drawImage(loaded.drawable, 0, 0, loaded.width, loaded.height);
    options.onProgress?.({ percent: 55, message: 'Removing connected backdrop and feathering edges...' });

    const imageData = ctx.getImageData(0, 0, loaded.width, loaded.height);
    applySmartEdgeMaskToRgba(imageData.data, loaded.width, loaded.height, options);
    ctx.putImageData(imageData, 0, 0);

    if (options.signal?.aborted) {
      throw new DOMException('Background removal cancelled.', 'AbortError');
    }

    options.onProgress?.({ percent: 88, message: 'Encoding transparent PNG...' });
    const blob = await canvasToPngBlob(canvas);

    options.onProgress?.({ percent: 100, message: 'Backdrop removed locally. Transparent PNG ready.' });
    return {
      blob,
      width: loaded.width,
      height: loaded.height,
      sizeBytes: blob.size,
      engine: 'smart-edge',
    };
  } finally {
    loaded.dispose();
  }
}

/**
 * Fast local canvas post-processor for any transparent cutout PNG.
 * Strips semi-transparent gray halo fringe and optionally composites onto a solid background color.
 */
export async function refineCutoutBlob(
  cutoutBlob: Blob,
  options: CutoutRefinementOptions = {},
): Promise<BackgroundRemovalResult> {
  const haloCleanup = Math.max(0, Math.min(60, options.haloCleanup ?? 0));
  const bgColor = options.backgroundColor ?? 'transparent';

  // Fast path: no refinement requested
  if (haloCleanup === 0 && bgColor === 'transparent') {
    let width = 0;
    let height = 0;
    try {
      const loaded = await loadImageSource(cutoutBlob, 'image/png');
      width = loaded.width;
      height = loaded.height;
      loaded.dispose();
    } catch {
      // ignore in headless envs
    }
    return { blob: cutoutBlob, width, height, sizeBytes: cutoutBlob.size };
  }

  const loaded = await loadImageSource(cutoutBlob, 'image/png');
  try {
    const canvas = document.createElement('canvas');
    canvas.width = loaded.width;
    canvas.height = loaded.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { blob: cutoutBlob, width: loaded.width, height: loaded.height, sizeBytes: cutoutBlob.size };
    }

    ctx.drawImage(loaded.drawable, 0, 0, loaded.width, loaded.height);

    if (haloCleanup > 0) {
      const imgData = ctx.getImageData(0, 0, loaded.width, loaded.height);
      const pixels = imgData.data;
      // Map 0..60 slider into alpha low-cut (0..160) with a smooth ramp
      const lowCut = Math.round((haloCleanup / 60) * 145);
      const highCut = Math.min(255, lowCut + 55);
      const span = Math.max(1, highCut - lowCut);

      for (let i = 3; i < pixels.length; i += 4) {
        const a = pixels[i];
        if (a <= lowCut) {
          pixels[i] = 0;
        } else if (a < highCut) {
          pixels[i] = Math.round(((a - lowCut) / span) * 255);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (bgColor !== 'transparent') {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = loaded.width;
      outCanvas.height = loaded.height;
      const outCtx = outCanvas.getContext('2d');
      if (outCtx) {
        outCtx.fillStyle = bgColor;
        outCtx.fillRect(0, 0, loaded.width, loaded.height);
        outCtx.drawImage(canvas, 0, 0);
        const blob = await canvasToPngBlob(outCanvas);
        return { blob, width: loaded.width, height: loaded.height, sizeBytes: blob.size };
      }
    }

    const blob = await canvasToPngBlob(canvas);
    return { blob, width: loaded.width, height: loaded.height, sizeBytes: blob.size };
  } finally {
    loaded.dispose();
  }
}

/**
 * Browser-local neural background removal using @imgly/background-removal (ONNX Runtime Web).
 * Pre-normalizes oversized/EXIF-rotated photos to prevent WASM OOM crashes and automatically
 * falls back to the jsDelivr CDN mirror if primary model asset hosting is unreachable.
 */
export async function removeBackgroundLocally(
  imageFile: Blob,
  options: {
    model?: 'isnet_quint8' | 'isnet_fp16';
    onProgress?: (progress: ProcessingProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<BackgroundRemovalResult> {
  if (options.signal?.aborted) throw new DOMException('Background removal cancelled.', 'AbortError');

  options.onProgress?.({ percent: null, message: 'Loading local background-removal module...' });

  let removeBackgroundFn: (image: Blob | string, config?: Record<string, unknown>) => Promise<Blob>;
  try {
    const mod = await import('@imgly/background-removal');
    removeBackgroundFn = mod.removeBackground as unknown as typeof removeBackgroundFn;
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException('Cancellation requested. No output will be kept.', 'AbortError');
    }
    throw new Error(
      'Unable to load the browser-local background removal library. Ensure WebAssembly is enabled in your browser and try again.',
      { cause: err },
    );
  }

  if (options.signal?.aborted) throw new DOMException('Background removal cancelled.', 'AbortError');

  const preparedInput = await prepareImageForSegmentation(imageFile);

  if (options.signal?.aborted) throw new DOMException('Background removal cancelled.', 'AbortError');

  const runInference = (publicPath?: string) =>
    removeBackgroundFn(preparedInput, {
      model: options.model ?? 'isnet_quint8',
      device: 'cpu',
      proxyToWorker: false,
      rescale: true,
      ...(publicPath ? { publicPath } : {}),
      output: { format: 'image/png', quality: 1 },
      progress: (key: string, current: number, total: number) => {
        if (options.signal?.aborted) return;
        const pct =
          typeof total === 'number' && total > 0
            ? Math.max(0, Math.min(99, Math.round((current / total) * 100)))
            : null;
        options.onProgress?.({ percent: pct, message: describeModelStage(key) });
      },
    });

  let resultBlob: Blob;
  try {
    resultBlob = await runInference();
  } catch (primaryErr) {
    if (options.signal?.aborted) {
      throw new DOMException(
        'Cancellation requested. The active ONNX inference may continue using CPU until it finishes; its result will be discarded.',
        'AbortError',
      );
    }

    const primaryDetail = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);

    // Retry automatically using jsDelivr mirror only on network/asset-fetch errors
    if (NETWORK_ERROR_PATTERN.test(primaryDetail)) {
      options.onProgress?.({
        percent: null,
        message: 'Primary model CDN unavailable — switching to jsDelivr mirror...',
      });
      try {
        resultBlob = await runInference(JSDELIVR_FALLBACK_PUBLIC_PATH);
      } catch (fallbackErr) {
        if (options.signal?.aborted) {
          throw new DOMException(
            'Cancellation requested. The active ONNX inference may continue using CPU until it finishes; its result will be discarded.',
            'AbortError',
          );
        }
        const detail = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        throw new Error(
          `Local neural background removal failed to complete (${detail}). Try switching to Instant Offline Smart Backdrop mode for immediate zero-download removal.`,
          { cause: fallbackErr },
        );
      }
    } else {
      throw new Error(
        `Local neural background removal failed to complete (${primaryDetail}). First-time runs require downloading the open-source ONNX model assets to your browser cache and sufficient WebAssembly memory.`,
        { cause: primaryErr },
      );
    }
  }

  if (options.signal?.aborted) {
    throw new DOMException(
      'Cancellation requested. The active ONNX inference may have continued until it finished; its result was discarded.',
      'AbortError',
    );
  }

  let width = 0;
  let height = 0;
  try {
    const loaded = await loadImageSource(resultBlob, 'image/png');
    width = loaded.width;
    height = loaded.height;
    loaded.dispose();
  } catch {
    // Dimensions may be unavailable in a headless test environment.
  }

  options.onProgress?.({
    percent: 100,
    message: 'Background removed locally. Transparent PNG ready.',
  });
  return {
    blob: resultBlob,
    width,
    height,
    sizeBytes: resultBlob.size,
    engine: 'neural',
  };
}
