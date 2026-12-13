import type { Canvas, FabricObject } from 'fabric';
import { canvasToBlob, createManagedCanvas, releaseCanvas } from './imageCanvas';
import type { ImageFilterConfig } from './imageFilters';
import { loadImageSource } from './imageLoader';
import {
  MAX_SAFE_IMAGE_DIMENSION,
  SINGLE_IMAGE_VALIDATION,
  formatSupportsTransparency,
  getExtensionForMime,
  sanitizeSvgText,
  validateOutputDimensions,
  type SupportedExportMime,
} from './imageValidation';
import type { LayerMaskConfig } from './photoMaskService';
import { validateFiles } from '../fileValidationService';

export const PHOTO_EDITOR_PROJECT_FORMAT = 'toolora-photo-project';
export const PHOTO_EDITOR_PROJECT_VERSION = 1;
export const PHOTO_EDITOR_PROJECT_V2 = 2;
export const MAX_PHOTO_EDITOR_OBJECTS = 500;
export const MAX_PHOTO_EDITOR_PROJECT_BYTES = 100 * 1024 * 1024;
export const MAX_GROUP_NESTING_DEPTH = 8;

export const PHOTO_CANVAS_PRESETS = [
  { id: 'square', label: 'Instagram Post', width: 1080, height: 1080 },
  { id: 'portrait', label: 'Portrait Post (4:5)', width: 1080, height: 1350 },
  { id: 'story', label: 'Story / Reel (9:16)', width: 1080, height: 1920 },
  { id: 'thumbnail', label: 'YouTube Thumbnail', width: 1280, height: 720 },
  { id: 'landscape', label: 'X / Twitter Post', width: 1600, height: 900 },
  { id: 'linkedin', label: 'LinkedIn Banner', width: 1584, height: 396 },
  { id: 'pinterest', label: 'Pinterest Pin', width: 1000, height: 1500 },
  { id: 'cover', label: 'Social Cover', width: 1500, height: 500 },
] as const;

export interface PhotoExportPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  mimeType: SupportedExportMime;
  quality: number;
  description: string;
}

export const PHOTO_EXPORT_PRESETS: readonly PhotoExportPreset[] = [
  {
    id: 'custom',
    label: 'Custom / Canvas Size',
    width: 0,
    height: 0,
    mimeType: 'image/png',
    quality: 0.92,
    description: 'Uses current canvas dimensions and your selected format.',
  },
  {
    id: 'instagram-post',
    label: 'Instagram Post',
    width: 1080,
    height: 1080,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1080 × 1080 square JPEG at 90% quality.',
  },
  {
    id: 'instagram-portrait',
    label: 'Instagram Portrait',
    width: 1080,
    height: 1350,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1080 × 1350 4:5 portrait JPEG at 90% quality.',
  },
  {
    id: 'instagram-story',
    label: 'Instagram Story / Reel',
    width: 1080,
    height: 1920,
    mimeType: 'image/jpeg',
    quality: 0.88,
    description: '1080 × 1920 9:16 vertical JPEG.',
  },
  {
    id: 'youtube-thumbnail',
    label: 'YouTube Thumbnail',
    width: 1280,
    height: 720,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1280 × 720 16:9 HD thumbnail.',
  },
  {
    id: 'facebook-post',
    label: 'Facebook Post',
    width: 1200,
    height: 630,
    mimeType: 'image/jpeg',
    quality: 0.88,
    description: '1200 × 630 social feed image.',
  },
  {
    id: 'linkedin-banner',
    label: 'LinkedIn Banner',
    width: 1584,
    height: 396,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1584 × 396 LinkedIn profile cover banner.',
  },
  {
    id: 'x-post',
    label: 'X / Twitter Post',
    width: 1600,
    height: 900,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1600 × 900 16:9 social feed card.',
  },
  {
    id: 'pinterest-pin',
    label: 'Pinterest Pin',
    width: 1000,
    height: 1500,
    mimeType: 'image/jpeg',
    quality: 0.9,
    description: '1000 × 1500 2:3 vertical Pinterest pin.',
  },
  {
    id: 'website-image',
    label: 'Website Image (WebP)',
    width: 1600,
    height: 900,
    mimeType: 'image/webp',
    quality: 0.84,
    description: 'Optimized 1600 × 900 WebP for fast page loads.',
  },
  {
    id: 'product-image',
    label: 'Product Image (PNG)',
    width: 2000,
    height: 2000,
    mimeType: 'image/png',
    quality: 1,
    description: 'Crisp 2000 × 2000 lossless PNG with transparency support.',
  },
];

export type PhotoBorderStyle = 'none' | 'solid' | 'polaroid' | 'double' | 'rounded';

export interface PhotoBorderConfig {
  style: PhotoBorderStyle;
  width: number;
  color: string;
  radius: number;
}

export const DEFAULT_PHOTO_BORDER: PhotoBorderConfig = {
  style: 'none',
  width: 0,
  color: '#ffffff',
  radius: 0,
};

export interface PhotoDropShadowConfig {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
}

export const DEFAULT_PHOTO_DROP_SHADOW: PhotoDropShadowConfig = {
  enabled: false,
  color: '#000000',
  blur: 18,
  offsetX: 0,
  offsetY: 8,
  opacity: 0.45,
};

export interface SerializedLayerMeta {
  layerId?: string;
  customName?: string;
  locked?: boolean;
  layerKind?: 'standard' | 'adjustment';
  clipShape?: 'none' | 'circle' | 'rounded';
  filters?: Partial<ImageFilterConfig>;
  mask?: LayerMaskConfig;
  border?: PhotoBorderConfig;
  dropShadow?: PhotoDropShadowConfig;
}

export interface PhotoEditorProject {
  format: typeof PHOTO_EDITOR_PROJECT_FORMAT;
  version: typeof PHOTO_EDITOR_PROJECT_VERSION | typeof PHOTO_EDITOR_PROJECT_V2;
  width: number;
  height: number;
  backgroundColor: string;
  scene: Record<string, unknown>;
  layerMeta?: SerializedLayerMeta[];
  savedAt?: string;
}

export interface PhotoExportOptions {
  targetWidth?: number;
  targetHeight?: number;
  transparentBackground?: boolean;
  backgroundColor?: string;
}

export interface PhotoEditorExportResult {
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
  sizeBytes: number;
}

export interface PhotoEditorSvgEligibility {
  eligible: boolean;
  reason?: string;
  rasterLayerCount: number;
  vectorLayerCount: number;
}

export interface DecodedEditorImage {
  dataUrl: string;
  width: number;
  height: number;
  mimeType: string;
  fileName: string;
}

export interface DecodedEditorImageBlob {
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  mimeType: string;
  fileName: string;
  wasDownscaled: boolean;
  originalWidth: number;
  originalHeight: number;
  revoke: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectRemoteReferences(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(rejectRemoteReferences);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, nested] of Object.entries(value)) {
    if (
      ['src', 'href', 'url', 'source', 'maskDataUrl'].includes(key.toLowerCase())
      && typeof nested === 'string'
      && /^(?:https?:|blob:|file:|javascript:|vbscript:)/i.test(nested.trim())
    ) {
      throw new Error('Photo projects may only reference embedded local assets.');
    }
    rejectRemoteReferences(nested);
  }
}

export async function applyPhotoEditorFiltersInWorker(
  source: CanvasImageSource,
  config: ImageFilterConfig,
  signal?: AbortSignal,
): Promise<ImageBitmap | null> {
  if (
    typeof Worker === 'undefined'
    || typeof OffscreenCanvas === 'undefined'
    || typeof createImageBitmap === 'undefined'
  ) return null;
  if (signal?.aborted) throw new DOMException('Operation was cancelled.', 'AbortError');

  const bitmap = await createImageBitmap(source);
  if (signal?.aborted) {
    bitmap.close();
    throw new DOMException('Operation was cancelled.', 'AbortError');
  }

  let worker: Worker;
  try {
    worker = new Worker(
      new URL('../../workers/photoEditorFilter.worker.ts', import.meta.url),
      { type: 'module' },
    );
  } catch (error) {
    bitmap.close();
    throw error;
  }
  return new Promise<ImageBitmap>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      signal?.removeEventListener('abort', handleAbort);
      worker.terminate();
    };
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      action();
    };
    const handleMessage = (event: MessageEvent<{ bitmap?: ImageBitmap; error?: string }>) => {
      const result = event.data.bitmap;
      if (result) {
        finish(() => resolve(result));
      } else {
        finish(() => reject(new Error(event.data.error ?? 'Image filter worker returned no image.')));
      }
    };
    const handleError = (event: ErrorEvent) => {
      finish(() => reject(new Error(event.message || 'Image filter worker failed.')));
    };
    const handleAbort = () => {
      finish(() => reject(new DOMException('Operation was cancelled.', 'AbortError')));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    signal?.addEventListener('abort', handleAbort, { once: true });
    try {
      worker.postMessage({ bitmap, config }, [bitmap]);
    } catch (error) {
      bitmap.close();
      finish(() => reject(error instanceof Error ? error : new Error('Could not send image to the filter worker.')));
    }
  });
}

export function validatePhotoEditorDimensions(
  width: number,
  height: number,
): { valid: boolean; error?: string } {
  return validateOutputDimensions(width, height);
}

const ALLOWED_V1_OBJECT_TYPES = new Set(['Image', 'IText', 'Textbox', 'Rect', 'Circle', 'Line', 'Path']);
const ALLOWED_V2_OBJECT_TYPES = new Set([
  'Image',
  'IText',
  'Textbox',
  'Rect',
  'Circle',
  'Triangle',
  'Polygon',
  'Ellipse',
  'Line',
  'Path',
  'Group',
]);

function validateSceneObjects(
  objects: unknown[],
  allowedTypes: Set<string>,
  allowGroups: boolean,
  depth: number,
  counters: { count: number; embeddedImageBytes: number },
): void {
  if (depth > MAX_GROUP_NESTING_DEPTH) {
    throw new Error('Project group nesting exceeds the maximum allowed depth.');
  }
  for (const object of objects) {
    counters.count += 1;
    if (counters.count > MAX_PHOTO_EDITOR_OBJECTS) {
      throw new Error(`Projects may contain up to ${MAX_PHOTO_EDITOR_OBJECTS} layers.`);
    }
    if (!isRecord(object) || typeof object.type !== 'string' || !allowedTypes.has(object.type)) {
      throw new Error('Project contains an unsupported layer type.');
    }
    if (object.type === 'Group') {
      if (!allowGroups || !Array.isArray(object.objects)) {
        throw new Error('Project contains an invalid group layer.');
      }
      validateSceneObjects(object.objects, allowedTypes, allowGroups, depth + 1, counters);
      continue;
    }
    if (object.type === 'Image') {
      if (typeof object.src !== 'string' || !/^data:image\/(?:png|jpeg|webp|avif|gif|bmp);base64,/i.test(object.src)) {
        throw new Error('Photo projects may only contain embedded local image layers.');
      }
      counters.embeddedImageBytes += object.src.length;
      if (counters.embeddedImageBytes > MAX_PHOTO_EDITOR_PROJECT_BYTES) {
        throw new Error('Embedded images exceed the 100 MB project limit.');
      }
    }
  }
}

function validateLayerMeta(layerMeta: unknown, counters: { embeddedImageBytes: number }): SerializedLayerMeta[] | undefined {
  if (layerMeta === undefined) return undefined;
  if (!Array.isArray(layerMeta) || layerMeta.length > MAX_PHOTO_EDITOR_OBJECTS) {
    throw new Error('Project layer metadata is invalid.');
  }
  const validated: SerializedLayerMeta[] = [];
  for (const entry of layerMeta) {
    if (!isRecord(entry)) {
      throw new Error('Project layer metadata entry is invalid.');
    }
    if (entry.mask !== undefined) {
      if (!isRecord(entry.mask)) {
        throw new Error('Project mask metadata is invalid.');
      }
      const maskUrl = entry.mask.maskDataUrl;
      if (typeof maskUrl !== 'string' || !/^data:image\/png;base64,/i.test(maskUrl)) {
        throw new Error('Project layer masks must be embedded PNG data URLs.');
      }
      counters.embeddedImageBytes += maskUrl.length;
      if (counters.embeddedImageBytes > MAX_PHOTO_EDITOR_PROJECT_BYTES) {
        throw new Error('Embedded project assets exceed the 100 MB limit.');
      }
    }
    validated.push(entry as SerializedLayerMeta);
  }
  return validated;
}

export function parsePhotoEditorProject(raw: string): PhotoEditorProject {
  if (new Blob([raw]).size > MAX_PHOTO_EDITOR_PROJECT_BYTES) {
    throw new Error('Photo editor projects cannot exceed 100 MB.');
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error('This is not a valid TuttoTools Photo Editor project.', { cause: error });
  }

  if (
    !isRecord(value)
    || value.format !== PHOTO_EDITOR_PROJECT_FORMAT
    || (value.version !== PHOTO_EDITOR_PROJECT_VERSION && value.version !== PHOTO_EDITOR_PROJECT_V2)
  ) {
    throw new Error('This project is not a supported TuttoTools Photo Editor project.');
  }

  if (!Number.isInteger(value.width) || !Number.isInteger(value.height)) {
    throw new Error('Project canvas dimensions must be whole pixels.');
  }
  const dimensionCheck = validatePhotoEditorDimensions(Number(value.width), Number(value.height));
  if (!dimensionCheck.valid) throw new Error(dimensionCheck.error);

  if (
    typeof value.backgroundColor !== 'string'
    || (!/^#[\da-f]{3,8}$/i.test(value.backgroundColor) && value.backgroundColor !== 'transparent')
  ) {
    throw new Error('Project background color is invalid.');
  }

  if (!isRecord(value.scene) || !Array.isArray(value.scene.objects)) {
    throw new Error('Project layers are missing or invalid.');
  }
  rejectRemoteReferences(value.scene);
  if (value.layerMeta !== undefined) {
    rejectRemoteReferences(value.layerMeta);
  }

  const isV2 = value.version === PHOTO_EDITOR_PROJECT_V2;
  const counters = { count: 0, embeddedImageBytes: 0 };
  validateSceneObjects(
    value.scene.objects,
    isV2 ? ALLOWED_V2_OBJECT_TYPES : ALLOWED_V1_OBJECT_TYPES,
    isV2,
    0,
    counters,
  );
  const validatedMeta = isV2 ? validateLayerMeta(value.layerMeta, counters) : undefined;

  return {
    format: PHOTO_EDITOR_PROJECT_FORMAT,
    version: value.version,
    width: Number(value.width),
    height: Number(value.height),
    backgroundColor: value.backgroundColor,
    scene: value.scene,
    ...(validatedMeta ? { layerMeta: validatedMeta } : {}),
    ...(typeof value.savedAt === 'string' ? { savedAt: value.savedAt } : {}),
  };
}

export function serializePhotoEditorProject(
  canvas: Canvas,
  backgroundColor: string,
  layerMeta?: SerializedLayerMeta[],
): string {
  const project: PhotoEditorProject = {
    format: PHOTO_EDITOR_PROJECT_FORMAT,
    version: PHOTO_EDITOR_PROJECT_V2,
    width: Math.round(canvas.width),
    height: Math.round(canvas.height),
    backgroundColor,
    scene: canvas.toJSON(),
    ...(layerMeta ? { layerMeta } : {}),
    savedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(project);
  if (new Blob([serialized]).size > MAX_PHOTO_EDITOR_PROJECT_BYTES) {
    throw new Error('This project exceeds the 100 MB local project file limit.');
  }
  return serialized;
}

function inspectObjectsForSvg(objects: FabricObject[]): { rasterCount: number; vectorCount: number } {
  let rasterCount = 0;
  let vectorCount = 0;
  for (const obj of objects) {
    const type = (obj.type || '').toLowerCase();
    if (type === 'image') {
      rasterCount += 1;
    } else if (type === 'group') {
      const groupLike = obj as unknown as { getObjects?: () => FabricObject[] };
      const children = typeof groupLike.getObjects === 'function' ? groupLike.getObjects() : [];
      const nested = inspectObjectsForSvg(children);
      rasterCount += nested.rasterCount;
      vectorCount += nested.vectorCount;
    } else {
      vectorCount += 1;
    }
  }
  return { rasterCount, vectorCount };
}

/**
 * Honestly checks whether the canvas is strictly vector-only and eligible for true editable SVG export.
 * Refuses to disguise raster photo layers as vector SVG.
 */
export function checkCanvasSvgExportEligibility(canvas: Canvas): PhotoEditorSvgEligibility {
  const objects = canvas.getObjects();
  const { rasterCount, vectorCount } = inspectObjectsForSvg(objects);
  if (objects.length === 0) {
    return {
      eligible: false,
      reason: 'Add at least one vector shape, text, or drawing path before exporting SVG.',
      rasterLayerCount: 0,
      vectorLayerCount: 0,
    };
  }
  if (rasterCount > 0) {
    return {
      eligible: false,
      reason: `SVG export is available for vector-only compositions (text, shapes, and paths). This document contains ${rasterCount} raster image layer${rasterCount === 1 ? '' : 's'}—export as PNG, WebP, JPEG, or TuttoTools Project JSON instead.`,
      rasterLayerCount: rasterCount,
      vectorLayerCount: vectorCount,
    };
  }
  return {
    eligible: true,
    rasterLayerCount: 0,
    vectorLayerCount: vectorCount,
  };
}

export function exportPhotoEditorSvg(canvas: Canvas): PhotoEditorExportResult {
  const eligibility = checkCanvasSvgExportEligibility(canvas);
  if (!eligibility.eligible) {
    throw new Error(eligibility.reason ?? 'SVG export is only supported for vector-only compositions.');
  }
  const toSvgFn = (canvas as unknown as { toSVG?: () => string }).toSVG;
  if (typeof toSvgFn !== 'function') {
    throw new Error('SVG serialization is not available in this canvas instance.');
  }
  const rawSvg = toSvgFn.call(canvas);
  const cleanSvg = sanitizeSvgText(rawSvg);
  const blob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
  return {
    blob,
    width: Math.round(canvas.width),
    height: Math.round(canvas.height),
    mimeType: 'image/svg+xml',
    extension: '.svg',
    sizeBytes: blob.size,
  };
}

export async function exportPhotoEditorCanvas(
  canvas: Canvas,
  mimeType: SupportedExportMime,
  quality = 0.92,
  options?: PhotoExportOptions,
): Promise<PhotoEditorExportResult> {
  const srcWidth = Math.round(canvas.width);
  const srcHeight = Math.round(canvas.height);
  const targetWidth = Math.round(options?.targetWidth ?? srcWidth);
  const targetHeight = Math.round(options?.targetHeight ?? srcHeight);

  const dimensionCheck = validatePhotoEditorDimensions(targetWidth, targetHeight);
  if (!dimensionCheck.valid) throw new Error(dimensionCheck.error);

  const rendered = canvas.toCanvasElement();
  let outputCanvas: HTMLCanvasElement | null = null;
  try {
    const needsResize = targetWidth !== rendered.width || targetHeight !== rendered.height;
    const supportsAlpha = formatSupportsTransparency(mimeType);
    const wantsTransparent = options?.transparentBackground ?? (
      supportsAlpha && (canvas.backgroundColor === 'transparent' || !canvas.backgroundColor)
    );
    const needsOpaqueFill = !supportsAlpha || (!wantsTransparent && Boolean(options?.backgroundColor));

    let exportCanvas = rendered;
    if (needsResize || needsOpaqueFill) {
      const managed = createManagedCanvas(targetWidth, targetHeight);
      outputCanvas = managed.canvas;
      const ctx = managed.ctx;
      if (needsOpaqueFill) {
        const bg = options?.backgroundColor
          ?? (typeof canvas.backgroundColor === 'string' && canvas.backgroundColor !== 'transparent'
            ? canvas.backgroundColor
            : '#ffffff');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rendered, 0, 0, targetWidth, targetHeight);
      exportCanvas = outputCanvas;
    }

    const blob = await canvasToBlob(exportCanvas, mimeType, quality);
    const actualMime = blob.type || mimeType;
    const extension = getExtensionForMime(actualMime);
    return {
      blob,
      width: targetWidth,
      height: targetHeight,
      mimeType: actualMime,
      extension,
      sizeBytes: blob.size,
    };
  } finally {
    releaseCanvas(rendered);
    releaseCanvas(outputCanvas);
  }
}

export async function estimatePhotoExportSize(
  canvas: Canvas,
  mimeType: SupportedExportMime,
  quality = 0.92,
  options?: PhotoExportOptions,
): Promise<number> {
  const result = await exportPhotoEditorCanvas(canvas, mimeType, quality, options);
  return result.sizeBytes;
}

/**
 * Validates an uploaded image file by extension, size, and magic bytes,
 * sanitizes SVG input safely, decodes it in the browser, and returns a clean PNG data URL
 * capped to safe pixel dimensions for non-destructive Photo Editor Studio layers.
 */
export async function validateAndDecodeEditorImage(file: File): Promise<DecodedEditorImage> {
  const validation = await validateFiles([file], [], SINGLE_IMAGE_VALIDATION);
  if (!validation.valid || validation.accepted.length === 0) {
    throw new Error(validation.errors[0]?.message ?? `Unsupported or invalid image file "${file.name}".`);
  }

  const loaded = await loadImageSource(file, file.type);
  let canvas: HTMLCanvasElement | null = null;
  try {
    let targetW = loaded.width;
    let targetH = loaded.height;
    const maxEdge = Math.min(MAX_SAFE_IMAGE_DIMENSION, 4096);
    if (targetW > maxEdge || targetH > maxEdge) {
      const scale = Math.min(maxEdge / targetW, maxEdge / targetH);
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

/**
 * Memory-efficient Object URL decoder for importing images into Photo Editor Studio
 * without creating redundant multi-megabyte Base64 copies in JS heap memory.
 * Callers must invoke `result.revoke()` once the image is loaded into the canvas.
 */
export async function validateAndDecodeEditorImageBlob(file: File): Promise<DecodedEditorImageBlob> {
  const validation = await validateFiles([file], [], SINGLE_IMAGE_VALIDATION);
  if (!validation.valid || validation.accepted.length === 0) {
    throw new Error(validation.errors[0]?.message ?? `Unsupported or invalid image file "${file.name}".`);
  }

  const loaded = await loadImageSource(file, file.type);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const originalWidth = loaded.width;
    const originalHeight = loaded.height;
    let targetW = originalWidth;
    let targetH = originalHeight;
    const maxEdge = Math.min(MAX_SAFE_IMAGE_DIMENSION, 4096);
    let wasDownscaled = false;
    if (targetW > maxEdge || targetH > maxEdge) {
      const scale = Math.min(maxEdge / targetW, maxEdge / targetH);
      targetW = Math.max(1, Math.round(targetW * scale));
      targetH = Math.max(1, Math.round(targetH * scale));
      wasDownscaled = true;
    }

    const managed = createManagedCanvas(targetW, targetH);
    canvas = managed.canvas;
    managed.ctx.drawImage(loaded.drawable, 0, 0, targetW, targetH);
    const blob = await canvasToBlob(canvas, 'image/png', 1);
    const objectUrl = URL.createObjectURL(blob);
    let revoked = false;
    return {
      blob,
      objectUrl,
      width: targetW,
      height: targetH,
      mimeType: loaded.mimeType,
      fileName: file.name,
      wasDownscaled,
      originalWidth,
      originalHeight,
      revoke: () => {
        if (!revoked) {
          revoked = true;
          URL.revokeObjectURL(objectUrl);
        }
      },
    };
  } finally {
    loaded.dispose();
    releaseCanvas(canvas);
  }
}
