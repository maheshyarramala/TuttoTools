import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import type { Canvas, FabricImage, FabricObject, IText } from 'fabric';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Contrast,
  Crop,
  HardDrive,
  ImagePlus,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PhotoEditorAdjustmentsPanel } from '../../components/image/photoEditor/PhotoEditorAdjustmentsPanel';
import { PhotoEditorBatchPanel } from '../../components/image/photoEditor/PhotoEditorBatchPanel';
import { PhotoEditorCropTransformPanel } from '../../components/image/photoEditor/PhotoEditorCropTransformPanel';
import { PhotoEditorEffectsPanel } from '../../components/image/photoEditor/PhotoEditorEffectsPanel';
import { PhotoEditorExportPanel } from '../../components/image/photoEditor/PhotoEditorExportPanel';
import { PhotoEditorLayersPanel } from '../../components/image/photoEditor/PhotoEditorLayersPanel';
import { PhotoEditorLeftRail } from '../../components/image/photoEditor/PhotoEditorLeftRail';
import { PhotoEditorMaskPanel } from '../../components/image/photoEditor/PhotoEditorMaskPanel';
import { PhotoEditorShortcutsModal } from '../../components/image/photoEditor/PhotoEditorShortcutsModal';
import { PhotoEditorTopBar } from '../../components/image/photoEditor/PhotoEditorTopBar';
import {
  CROP_ASPECT_PRESETS,
  type BlendModeValue,
  type CropAspectPresetId,
  type CropSelectionBox,
  type EditorToolMode,
  type InspectorTab,
  type LayerMetaRecord,
  type LayerSummary,
  type ShapeKind,
  type StudioViewMode,
  type TextAlignmentValue,
} from '../../components/image/photoEditor/types';
import { downloadBlob, formatFileSize, readFileAsText } from '../../services/fileService';
import { canvasToBlob, createManagedCanvas, releaseCanvas, releaseCanvasCollection } from '../../services/image/imageCanvas';
import {
  DEFAULT_IMAGE_FILTERS,
  PHOTO_EFFECT_PRESETS,
  applyPixelFiltersToBuffer,
  hasActivePixelFilters,
  type ImageFilterConfig,
} from '../../services/image/imageFilters';
import type { SupportedExportMime } from '../../services/image/imageValidation';
import { removeBackgroundLocally } from '../../services/image/imageBackgroundRemoval';
import { loadImageSource } from '../../services/image/imageLoader';
import {
  alignLayerBounds,
  computeFitZoomPercent,
  computePinchZoomAndPan,
  distributeLayerBounds,
  removeColorBackdropFromRgba,
  resizeCropBoxFromHandle,
  type ColorBackdropRemovalOptions,
  type CropHandleKind,
  type LayerAlignKind,
  type LayerBoundsBox,
  type LayerDistributeAxis,
  type PinchGestureState,
  type Point2D,
} from '../../services/image/photoEditorProUtils';
import {
  DEFAULT_PHOTO_BORDER,
  DEFAULT_PHOTO_DROP_SHADOW,
  PHOTO_CANVAS_PRESETS,
  applyPhotoEditorFiltersInWorker,
  checkCanvasSvgExportEligibility,
  estimatePhotoExportSize,
  exportPhotoEditorCanvas,
  exportPhotoEditorSvg,
  parsePhotoEditorProject,
  serializePhotoEditorProject,
  validateAndDecodeEditorImageBlob,
  validatePhotoEditorDimensions,
  type PhotoBorderConfig,
  type PhotoDropShadowConfig,
  type PhotoExportOptions,
  type SerializedLayerMeta,
} from '../../services/image/photoEditorService';
import {
  DEFAULT_MASK_BRUSH,
  compositeImageBufferWithMask,
  createLayerMaskConfig,
  generateGradientMaskDataUrl,
  invertMaskDataUrl,
  loadMaskDataUrlToCanvas,
  paintMaskStrokeOnCanvas,
  type LayerMaskConfig,
  type MaskBrushOptions,
  type MaskGradientType,
} from '../../services/image/photoMaskService';
import {
  deleteLocalPhotoProject,
  isLocalProjectStorageSupported,
  listLocalPhotoProjects,
  loadLocalPhotoProject,
  saveLocalPhotoProject,
  type LocalPhotoProjectSummary,
} from '../../services/image/photoProjectStorage';
import type { ToolDefinition } from '../../types/tool';

interface PhotoEditorStudioToolProps {
  tool: ToolDefinition;
}

interface HistoryObjectState {
  object: FabricObject;
  values: Record<string, unknown>;
  meta: LayerMetaRecord;
}

interface HistorySnapshot {
  width: number;
  height: number;
  backgroundColor: string;
  objects: HistoryObjectState[];
}

const MAX_HISTORY_STEPS = 40;
const PREVIEW_MAX_EDGE = 1100;

const layerMetaStore = new WeakMap<FabricObject, LayerMetaRecord>();
const originalImageStore = new WeakMap<FabricImage, HTMLCanvasElement>();
const thumbnailCacheStore = new WeakMap<HTMLCanvasElement, string>();
const retainedOriginalCanvases = new Set<HTMLCanvasElement>();
let layerIdCounter = 1;

function applyTouchFriendlyControlStyle(object: FabricObject): void {
  const isTouchDevice = typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  object.set({
    cornerSize: isTouchDevice ? 26 : 16,
    touchCornerSize: 40,
    transparentCorners: false,
    cornerColor: '#2563eb',
    cornerStrokeColor: '#ffffff',
    borderColor: '#2563eb',
  } as Record<string, unknown>);
}

function nextLayerId(): string {
  layerIdCounter += 1;
  return `layer-${Date.now()}-${layerIdCounter}`;
}

function cloneMeta(meta: LayerMetaRecord): LayerMetaRecord {
  return {
    ...meta,
    filters: meta.filters ? { ...meta.filters } : undefined,
    mask: meta.mask ? { ...meta.mask } : undefined,
    border: meta.border ? { ...meta.border } : undefined,
    dropShadow: meta.dropShadow ? { ...meta.dropShadow } : undefined,
  };
}

function getLayerMeta(object: FabricObject): LayerMetaRecord {
  const existing = layerMetaStore.get(object);
  if (existing) return existing;
  const created: LayerMetaRecord = { layerId: nextLayerId(), layerKind: 'standard' };
  layerMetaStore.set(object, created);
  return created;
}

function isImageObject(object: FabricObject | null | undefined): object is FabricImage {
  if (!object) return false;
  return object instanceof fabric.FabricImage || (object.type || '').toLowerCase() === 'image';
}

function isTextObject(object: FabricObject | null | undefined): object is IText {
  if (!object) return false;
  const t = (object.type || '').toLowerCase();
  return object instanceof fabric.IText || t === 'i-text' || t === 'itext' || t === 'textbox';
}

function isGroupObject(object: FabricObject | null | undefined): boolean {
  if (!object) return false;
  return (object.type || '').toLowerCase() === 'group';
}

function isAdjustmentLayer(object: FabricObject | null | undefined): boolean {
  if (!object) return false;
  return getLayerMeta(object).layerKind === 'adjustment';
}

function objectLabel(object: FabricObject, index: number): string {
  const meta = getLayerMeta(object);
  const customName = meta.customName?.trim();
  if (customName) return customName;
  if (meta.layerKind === 'adjustment') return `Adjustment ${index + 1}`;
  if (isImageObject(object)) return `Image ${index + 1}`;
  if (isTextObject(object)) {
    const text = (object.text || '').trim().replace(/\s+/g, ' ');
    return text ? `Text: ${text.slice(0, 28)}` : 'Text';
  }
  if (isGroupObject(object)) return `Group ${index + 1}`;
  if ((object.type || '').toLowerCase() === 'path') return `Drawing ${index + 1}`;
  return `${object.type} ${index + 1}`;
}

function captureOriginalSource(img: FabricImage): HTMLCanvasElement | null {
  const cached = originalImageStore.get(img);
  if (cached && cached.width > 0 && cached.height > 0) return cached;
  const element = typeof img.getElement === 'function' ? img.getElement() : null;
  if (!element) return null;
  const w = (element as HTMLImageElement).naturalWidth
    || (element as HTMLCanvasElement).width
    || Math.round(img.width || 0);
  const h = (element as HTMLImageElement).naturalHeight
    || (element as HTMLCanvasElement).height
    || Math.round(img.height || 0);
  if (w < 1 || h < 1) return null;
  try {
    const { canvas, ctx } = createManagedCanvas(w, h);
    ctx.drawImage(element as CanvasImageSource, 0, 0, w, h);
    originalImageStore.set(img, canvas);
    retainedOriginalCanvases.add(canvas);
    return canvas;
  } catch {
    return null;
  }
}

function composeFiltersForImage(canvas: Canvas, imageObject: FabricImage): ImageFilterConfig {
  const objects = canvas.getObjects();
  const imageIndex = objects.indexOf(imageObject);
  const base: ImageFilterConfig = {
    ...DEFAULT_IMAGE_FILTERS,
    ...(getLayerMeta(imageObject).filters ?? {}),
  };

  if (imageIndex < 0) return base;

  // Stack any visible Adjustment Layers placed above this image layer
  for (let i = imageIndex + 1; i < objects.length; i += 1) {
    const candidate = objects[i];
    if (!candidate.visible || !isAdjustmentLayer(candidate)) continue;
    const adjFilters = getLayerMeta(candidate).filters;
    if (!adjFilters) continue;
    const weight = typeof candidate.opacity === 'number' ? Math.max(0, Math.min(1, candidate.opacity)) : 1;
    if (weight <= 0) continue;

    const numericKeys: Array<keyof ImageFilterConfig> = [
      'brightness',
      'contrast',
      'exposure',
      'saturation',
      'vibrance',
      'warmth',
      'tint',
      'highlights',
      'shadows',
      'whites',
      'blacks',
      'gamma',
      'hue',
      'sharpen',
      'clarity',
      'noiseReduction',
      'grayscale',
      'blackAndWhite',
      'colorBalanceR',
      'colorBalanceG',
      'colorBalanceB',
      'blur',
      'motionBlur',
      'vignette',
      'filmGrain',
      'sepia',
      'backgroundBlur',
    ];
    for (const key of numericKeys) {
      const val = adjFilters[key];
      const cur = base[key];
      if (typeof val === 'number' && typeof cur === 'number') {
        (base as unknown as Record<string, number>)[key] = cur + val * weight;
      }
    }
    if ((adjFilters.pixelate ?? 0) > 0) base.pixelate = Math.max(base.pixelate ?? 0, adjFilters.pixelate ?? 0);
    if ((adjFilters.posterize ?? 0) > 0) base.posterize = adjFilters.posterize ?? 0;
    if ((adjFilters.motionBlur ?? 0) > 0) base.motionBlurAngle = adjFilters.motionBlurAngle ?? 0;
    if ((adjFilters.backgroundBlur ?? 0) > 0) base.backgroundBlurFocus = adjFilters.backgroundBlurFocus ?? 45;
    if (adjFilters.duotoneEnabled) {
      base.duotoneEnabled = true;
      base.duotoneDark = adjFilters.duotoneDark;
      base.duotoneLight = adjFilters.duotoneLight;
    }
    if (adjFilters.colorPopEnabled) {
      base.colorPopEnabled = true;
      base.colorPopHue = adjFilters.colorPopHue;
      base.colorPopTolerance = adjFilters.colorPopTolerance;
    }
  }

  return base;
}

function drawBorderOnCanvas(
  sourceCanvas: HTMLCanvasElement,
  border: PhotoBorderConfig,
): HTMLCanvasElement {
  if (border.style === 'none') return sourceCanvas;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const thickness = Math.max(0, Math.min(Math.floor(Math.min(w, h) * 0.25), Math.round(border.width)));

  const { canvas: framed, ctx } = createManagedCanvas(w, h);

  if (border.style === 'rounded') {
    const r = Math.max(0, Math.min(Math.min(w, h) / 2, border.radius || thickness * 2));
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(w, 0, w, h, r);
    ctx.arcTo(w, h, 0, h, r);
    ctx.arcTo(0, h, 0, 0, r);
    ctx.arcTo(0, 0, w, 0, r);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();
    if (thickness > 0) {
      ctx.strokeStyle = border.color || '#ffffff';
      ctx.lineWidth = thickness * 2;
      ctx.stroke();
    }
    return framed;
  }

  if (border.style === 'polaroid') {
    const sidePad = Math.max(8, thickness);
    const bottomPad = Math.round(sidePad * 3.2);
    ctx.fillStyle = border.color || '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const innerW = Math.max(1, w - sidePad * 2);
    const innerH = Math.max(1, h - sidePad - bottomPad);
    ctx.drawImage(sourceCanvas, sidePad, sidePad, innerW, innerH);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sidePad, sidePad, innerW, innerH);
    return framed;
  }

  // solid or double
  ctx.drawImage(sourceCanvas, 0, 0);
  if (thickness > 0) {
    ctx.strokeStyle = border.color || '#ffffff';
    ctx.lineWidth = thickness * 2;
    ctx.strokeRect(0, 0, w, h);
    if (border.style === 'double' && thickness >= 6) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = Math.max(2, Math.round(thickness * 0.2));
      const inset = Math.round(thickness * 1.45);
      if (w > inset * 2 && h > inset * 2) {
        ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      }
    }
  }
  return framed;
}

function applyDropShadowToObject(object: FabricObject, shadow: PhotoDropShadowConfig): void {
  const ShadowCtor = (fabric as unknown as { Shadow?: new (opts: Record<string, unknown>) => unknown }).Shadow;
  if (!shadow.enabled) {
    object.set('shadow', null);
    return;
  }
  const hex = shadow.color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) || 0;
  const g = parseInt(hex.slice(2, 4), 16) || 0;
  const b = parseInt(hex.slice(4, 6), 16) || 0;
  const rgba = `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, shadow.opacity))})`;
  if (typeof ShadowCtor === 'function') {
    object.set('shadow', new ShadowCtor({
      color: rgba,
      blur: shadow.blur,
      offsetX: shadow.offsetX,
      offsetY: shadow.offsetY,
    }));
  } else {
    object.set('shadow', {
      color: rgba,
      blur: shadow.blur,
      offsetX: shadow.offsetX,
      offsetY: shadow.offsetY,
    });
  }
}

function captureObjectState(object: FabricObject): HistoryObjectState {
  const values: Record<string, unknown> = {};
  for (const property of [
    'left',
    'top',
    'width',
    'height',
    'scaleX',
    'scaleY',
    'angle',
    'skewX',
    'skewY',
    'opacity',
    'visible',
    'selectable',
    'evented',
    'lockMovementX',
    'lockMovementY',
    'lockScalingX',
    'lockScalingY',
    'lockRotation',
    'globalCompositeOperation',
    'flipX',
    'flipY',
    'fill',
    'stroke',
    'strokeWidth',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'textAlign',
    'textBackgroundColor',
    'charSpacing',
    'lineHeight',
    'text',
    'shadow',
  ]) {
    const val = object.get(property as keyof FabricObject);
    if (val !== undefined) values[property] = val;
  }
  return {
    object,
    values,
    meta: cloneMeta(getLayerMeta(object)),
  };
}

function generateThumbnailForObject(object: FabricObject): string | undefined {
  if (isImageObject(object)) {
    const original = originalImageStore.get(object);
    if (original) {
      const cached = thumbnailCacheStore.get(original);
      if (cached) return cached;
    }
    const el = original ?? (typeof object.getElement === 'function' ? object.getElement() : null);
    if (!el) return undefined;
    try {
      const { canvas, ctx } = createManagedCanvas(44, 44);
      ctx.drawImage(el as CanvasImageSource, 0, 0, 44, 44);
      const url = canvas.toDataURL('image/png');
      releaseCanvas(canvas);
      if (original) {
        thumbnailCacheStore.set(original, url);
      }
      return url;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const PhotoEditorStudioTool: React.FC<PhotoEditorStudioToolProps> = ({ tool }) => {
  const [viewMode, setViewMode] = useState<StudioViewMode>('editor');
  const [activeTool, setActiveTool] = useState<EditorToolMode>('select');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('layers');
  const [activePresetId, setActivePresetId] = useState('square');
  const [canvasWidth, setCanvasWidth] = useState(1080);
  const [canvasHeight, setCanvasHeight] = useState(1080);
  const [originalCanvasSize, setOriginalCanvasSize] = useState({ width: 1080, height: 1080 });
  const [backgroundColor, setBackgroundColor] = useState('transparent');
  const [zoomPercent, setZoomPercent] = useState(55);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [showMaskOverlay, setShowMaskOverlay] = useState(false);

  // Layer & Selection State
  const [layers, setLayers] = useState<LayerSummary[]>([]);
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [newText, setNewText] = useState('Your headline');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [brushColor, setBrushColor] = useState('#2563eb');
  const [brushSize, setBrushSize] = useState(8);
  const [maskBrushOptions, setMaskBrushOptions] = useState<MaskBrushOptions>({ ...DEFAULT_MASK_BRUSH });

  // Active Object & SVG Eligibility Reactive State
  const [selectedTick, setSelectedTick] = useState(0);
  const [activeObject, setActiveObject] = useState<FabricObject | null>(null);
  const [svgEligibility, setSvgEligibility] = useState<{
    eligible: boolean;
    reason?: string;
    rasterLayerCount: number;
    vectorLayerCount: number;
  }>({
    eligible: false,
    reason: 'Add at least one vector shape, text, or drawing path before exporting SVG.',
    rasterLayerCount: 0,
    vectorLayerCount: 0,
  });

  // Crop State
  const [cropActive, setCropActive] = useState(false);
  const [cropAspectId, setCropAspectId] = useState<CropAspectPresetId>('free');
  const [customRatioW, setCustomRatioW] = useState(4);
  const [customRatioH, setCustomRatioH] = useState(3);
  const [cropBox, setCropBox] = useState<CropSelectionBox>({ x: 90, y: 90, width: 900, height: 900 });

  // History State
  const [historyMeta, setHistoryMeta] = useState({ index: -1, length: 0 });
  const historyRef = useRef<HistorySnapshot[]>([]);
  const historyIndexRef = useRef(-1);
  const restoringHistoryRef = useRef(false);

  // Modals / Drawers / Status
  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [lastExportSummary, setLastExportSummary] = useState<{
    fileName: string;
    sizeBytes: number;
    width: number;
    height: number;
    mimeType: string;
  } | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [localDrafts, setLocalDrafts] = useState<LocalPhotoProjectSummary[]>([]);
  const [draftNameInput, setDraftNameInput] = useState('Studio Project');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(true);
  const [bgRemovalState, setBgRemovalState] = useState<{
    active: boolean;
    percent: number | null;
    message: string;
  }>({ active: false, percent: null, message: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Refs
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fabricCanvasRef = useRef<Canvas | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const renderTimerRef = useRef<number | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskPaintActiveRef = useRef(false);
  const lastMaskPointRef = useRef<{ x: number; y: number } | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const pinchStartRef = useRef<PinchGestureState | null>(null);
  const cropDragRef = useRef<{
    handle: CropHandleKind;
    startClientX: number;
    startClientY: number;
    startBox: CropSelectionBox;
  } | null>(null);
  const spacePanRef = useRef(false);
  const bgRemovalAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const snapToGridRef = useRef(snapToGrid);
  const showBeforeAfterRef = useRef(showBeforeAfter);
  const showMaskOverlayRef = useRef(showMaskOverlay);
  const multiSelectedIdsRef = useRef<string[]>(multiSelectedIds);
  const shortcutActionsRef = useRef<{
    duplicate: (index: number) => Promise<void>;
    remove: (index: number) => void;
    group: () => void;
    ungroup: () => void;
  }>({
    duplicate: async () => {},
    remove: () => {},
    group: () => {},
    ungroup: () => {},
  });

  useEffect(() => {
    snapToGridRef.current = snapToGrid;
  }, [snapToGrid]);

  useEffect(() => {
    showBeforeAfterRef.current = showBeforeAfter;
  }, [showBeforeAfter]);

  useEffect(() => {
    showMaskOverlayRef.current = showMaskOverlay;
  }, [showMaskOverlay]);

  useEffect(() => {
    multiSelectedIdsRef.current = multiSelectedIds;
  }, [multiSelectedIds]);

  const syncLayers = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const activeObj = canvas.getActiveObject() ?? null;
    const objects = canvas.getObjects();
    const summaries: LayerSummary[] = objects.map((obj, index) => {
      const meta = getLayerMeta(obj);
      return {
        id: meta.layerId,
        index,
        label: objectLabel(obj, index),
        type: obj.type || 'Object',
        layerKind: meta.layerKind ?? 'standard',
        isGroup: isGroupObject(obj),
        isImage: isImageObject(obj),
        visible: obj.visible !== false,
        locked: Boolean(meta.locked),
        opacity: typeof obj.opacity === 'number' ? obj.opacity : 1,
        blendMode: ((obj.get('globalCompositeOperation') as BlendModeValue | undefined) ?? 'source-over'),
        hasMask: Boolean(meta.mask),
        maskEnabled: Boolean(meta.mask?.enabled),
        active: obj === activeObj,
        multiSelected: multiSelectedIdsRef.current.includes(meta.layerId),
        thumbnailUrl: generateThumbnailForObject(obj),
      };
    });
    setActiveObject(activeObj);
    setSvgEligibility(checkCanvasSvgExportEligibility(canvas));
    setLayers(summaries);
    setSelectedTick((tick) => tick + 1);
  }, []);

  const pushHistory = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || restoringHistoryRef.current) return;
    const snapshot: HistorySnapshot = {
      width: Math.round(canvas.width),
      height: Math.round(canvas.height),
      backgroundColor: typeof canvas.backgroundColor === 'string' ? canvas.backgroundColor : 'transparent',
      objects: canvas.getObjects().map(captureObjectState),
    };
    const nextStack = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextStack.push(snapshot);
    if (nextStack.length > MAX_HISTORY_STEPS) {
      nextStack.shift();
    }
    historyRef.current = nextStack;
    historyIndexRef.current = nextStack.length - 1;
    setHistoryMeta({ index: historyIndexRef.current, length: nextStack.length });
  }, []);

  const renderImageLayerNonDestructive = useCallback(async (
    img: FabricImage,
    options: { preview: boolean; showOriginal: boolean; showOverlay: boolean; signal?: AbortSignal },
  ) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const original = captureOriginalSource(img);
    if (!original) return;

    const meta = getLayerMeta(img);
    const effectiveFilters = composeFiltersForImage(canvas, img);
    const hasFilters = hasActivePixelFilters(effectiveFilters);
    const hasActiveMask = Boolean(meta.mask && meta.mask.enabled);
    const hasBorder = Boolean(meta.border && meta.border.style !== 'none');

    const origW = original.width;
    const origH = original.height;
    let targetW = origW;
    let targetH = origH;

    if (options.preview && Math.max(origW, origH) > PREVIEW_MAX_EDGE) {
      const ratio = PREVIEW_MAX_EDGE / Math.max(origW, origH);
      targetW = Math.max(1, Math.round(origW * ratio));
      targetH = Math.max(1, Math.round(origH * ratio));
    }

    let workCanvas: HTMLCanvasElement | null = null;
    let maskCanvas: HTMLCanvasElement | null = null;
    let workerBitmap: ImageBitmap | null = null;

    try {
      const managed = createManagedCanvas(targetW, targetH);
      workCanvas = managed.canvas;
      const ctx = managed.ctx;
      ctx.drawImage(original, 0, 0, targetW, targetH);

      if (!options.showOriginal) {
        if (hasFilters) {
          if (!options.preview) {
            try {
              workerBitmap = await applyPhotoEditorFiltersInWorker(workCanvas, effectiveFilters, options.signal);
            } catch {
              workerBitmap = null;
            }
          }
          if (workerBitmap) {
            ctx.clearRect(0, 0, targetW, targetH);
            ctx.drawImage(workerBitmap, 0, 0, targetW, targetH);
          } else {
            const imgData = ctx.getImageData(0, 0, targetW, targetH);
            const filtered = applyPixelFiltersToBuffer(imgData.data, targetW, targetH, effectiveFilters);
            imgData.data.set(filtered);
            ctx.putImageData(imgData, 0, 0);
          }
        }

        if (hasActiveMask && meta.mask) {
          maskCanvas = await loadMaskDataUrlToCanvas(meta.mask.maskDataUrl, targetW, targetH);
          const maskCtx = maskCanvas.getContext('2d');
          if (maskCtx) {
            const imgData = ctx.getImageData(0, 0, targetW, targetH);
            const maskData = maskCtx.getImageData(0, 0, targetW, targetH);
            const composited = compositeImageBufferWithMask(
              imgData.data,
              maskData.data,
              targetW,
              targetH,
              options.showOverlay,
            );
            imgData.data.set(composited);
            ctx.putImageData(imgData, 0, 0);
          }
        }

        if (hasBorder && meta.border) {
          const framed = drawBorderOnCanvas(workCanvas, meta.border);
          if (framed !== workCanvas) {
            releaseCanvas(workCanvas);
            workCanvas = framed;
          }
        }
      }

      // Preserve displayed dimensions on canvas when element pixel dimensions differ (preview vs full-res)
      const displayedW = (img.width || targetW) * (img.scaleX || 1);
      const displayedH = (img.height || targetH) * (img.scaleY || 1);

      if (typeof img.setElement === 'function') {
        img.setElement(workCanvas);
      }
      img.set({
        width: workCanvas.width,
        height: workCanvas.height,
        scaleX: displayedW / Math.max(1, workCanvas.width),
        scaleY: displayedH / Math.max(1, workCanvas.height),
      });
      img.setCoords();
      workCanvas = null; // Owned now by FabricImage element
    } finally {
      workerBitmap?.close();
      releaseCanvas(maskCanvas);
      releaseCanvas(workCanvas);
    }
  }, []);

  const refreshAllImageLayers = useCallback(async (preview = true, signal?: AbortSignal) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    const images = canvas.getObjects().filter(isImageObject);
    for (const img of images) {
      await renderImageLayerNonDestructive(img, {
        preview,
        showOriginal: showBeforeAfterRef.current,
        showOverlay: showMaskOverlayRef.current && img === activeObj,
        signal,
      });
    }
    canvas.requestRenderAll();
  }, [renderImageLayerNonDestructive]);

  const schedulePreviewRefresh = useCallback(() => {
    if (renderTimerRef.current !== null) {
      window.clearTimeout(renderTimerRef.current);
    }
    renderTimerRef.current = window.setTimeout(() => {
      renderTimerRef.current = null;
      void refreshAllImageLayers(true);
    }, 55);
  }, [refreshAllImageLayers]);

  const applyHistorySnapshot = useCallback((snapshot: HistorySnapshot) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    restoringHistoryRef.current = true;
    try {
      canvas.setDimensions({ width: snapshot.width, height: snapshot.height });
      canvas.backgroundColor = snapshot.backgroundColor;
      setCanvasWidth(snapshot.width);
      setCanvasHeight(snapshot.height);
      setBackgroundColor(snapshot.backgroundColor);

      const currentObjects = [...canvas.getObjects()];
      if (currentObjects.length > 0) {
        canvas.remove(...currentObjects);
      }

      for (const entry of snapshot.objects) {
        entry.object.set(entry.values);
        layerMetaStore.set(entry.object, cloneMeta(entry.meta));
        canvas.add(entry.object);
        entry.object.setCoords();
      }
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      syncLayers();
      schedulePreviewRefresh();
    } finally {
      restoringHistoryRef.current = false;
    }
  }, [schedulePreviewRefresh, syncLayers]);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    setHistoryMeta({ index: historyIndexRef.current, length: historyRef.current.length });
    applyHistorySnapshot(historyRef.current[historyIndexRef.current]);
  }, [applyHistorySnapshot]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    setHistoryMeta({ index: historyIndexRef.current, length: historyRef.current.length });
    applyHistorySnapshot(historyRef.current[historyIndexRef.current]);
  }, [applyHistorySnapshot]);

  // Initialize Fabric canvas once
  useEffect(() => {
    const element = canvasElementRef.current;
    if (!element) return;

    const canvas = new fabric.Canvas(element, {
      width: 1080,
      height: 1080,
      backgroundColor: 'transparent',
      preserveObjectStacking: true,
      selection: true,
    });
    fabricCanvasRef.current = canvas;

    const brush = new fabric.PencilBrush(canvas);
    brush.color = '#2563eb';
    brush.width = 8;
    canvas.freeDrawingBrush = brush;

    const onObjectModified = () => {
      if (restoringHistoryRef.current) return;
      syncLayers();
      pushHistory();
    };
    const onSelectionChange = () => {
      syncLayers();
    };
    const onObjectMoving = (event: { target?: FabricObject }) => {
      if (!snapToGridRef.current || !event.target) return;
      const grid = 16;
      event.target.set({
        left: Math.round((event.target.left ?? 0) / grid) * grid,
        top: Math.round((event.target.top ?? 0) / grid) * grid,
      });
    };

    canvas.on('selection:created', onSelectionChange);
    canvas.on('selection:updated', onSelectionChange);
    canvas.on('selection:cleared', onSelectionChange);
    canvas.on('object:modified', onObjectModified);
    canvas.on('path:created', onObjectModified);
    canvas.on('object:moving', onObjectMoving as () => void);

    pushHistory();
    syncLayers();

    return () => {
      if (renderTimerRef.current !== null) {
        window.clearTimeout(renderTimerRef.current);
      }
      bgRemovalAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      releaseCanvas(maskCanvasRef.current);
      maskCanvasRef.current = null;
      releaseCanvasCollection(retainedOriginalCanvases);
      canvas.off();
      void canvas.dispose();
      fabricCanvasRef.current = null;
    };
  }, [pushHistory, syncLayers]);

  // Refresh local IndexedDB drafts list on mount
  useEffect(() => {
    if (!isLocalProjectStorageSupported()) return;
    listLocalPhotoProjects()
      .then(setLocalDrafts)
      .catch(() => setLocalDrafts([]));
  }, []);

  // Re-render previews whenever before/after or mask overlay toggle changes
  useEffect(() => {
    void refreshAllImageLayers(true);
  }, [showBeforeAfter, showMaskOverlay, refreshAllImageLayers]);

  // Sync Fabric drawing mode & brush styling with active tool
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const drawing = activeTool === 'brush';
    canvas.isDrawingMode = drawing;
    if (canvas.freeDrawingBrush) {
      canvas.freeDrawingBrush.color = brushColor;
      canvas.freeDrawingBrush.width = brushSize;
    }
  }, [activeTool, brushColor, brushSize]);

  const handleZoomFit = useCallback(() => {
    const vp = viewportRef.current;
    if (vp && vp.clientWidth > 80 && vp.clientHeight > 80) {
      setZoomPercent(computeFitZoomPercent(vp.clientWidth, vp.clientHeight, canvasWidth, canvasHeight));
    } else {
      setZoomPercent(55);
    }
    setPanOffset({ x: 0, y: 0 });
  }, [canvasWidth, canvasHeight]);

  // Keyboard shortcuts
  useEffect(() => {
    if (viewMode !== 'editor') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inField = target && (
        target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT'
        || target.isContentEditable
      );
      if (inField) return;

      if (event.key === ' ' && !event.repeat) {
        spacePanRef.current = true;
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (event.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        if (cropActive) {
          setCropActive(false);
          setActiveTool('select');
        }
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      const canvas = fabricCanvasRef.current;
      const currentObj = canvas?.getActiveObject() ?? null;

      if (mod && event.key.toLowerCase() === 'd' && canvas && currentObj) {
        event.preventDefault();
        const idx = canvas.getObjects().indexOf(currentObj);
        if (idx >= 0) void shortcutActionsRef.current.duplicate(idx);
        return;
      }

      if (mod && event.key.toLowerCase() === 'g') {
        event.preventDefault();
        if (event.shiftKey) shortcutActionsRef.current.ungroup();
        else shortcutActionsRef.current.group();
        return;
      }

      if ((event.key === 'Delete' || event.key === 'Backspace') && canvas && currentObj) {
        if (getLayerMeta(currentObj).locked) {
          setNotice('Unlock this layer before deleting it.');
          return;
        }
        const idx = canvas.getObjects().indexOf(currentObj);
        if (idx >= 0) {
          event.preventDefault();
          shortcutActionsRef.current.remove(idx);
        }
        return;
      }

      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
        && canvas
        && currentObj
        && !isAdjustmentLayer(currentObj)
      ) {
        if (getLayerMeta(currentObj).locked) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        currentObj.set({
          left: (currentObj.left ?? 0) + dx,
          top: (currentObj.top ?? 0) + dy,
        });
        currentObj.setCoords();
        canvas.requestRenderAll();
        syncLayers();
        pushHistory();
        return;
      }

      switch (event.key.toLowerCase()) {
        case 'v':
          setActiveTool('select');
          break;
        case 'h':
          setActiveTool('pan');
          break;
        case 'c':
          setActiveTool('crop');
          setInspectorTab('transform');
          setCropActive(true);
          break;
        case 'b':
          setActiveTool('brush');
          setInspectorTab('layers');
          break;
        case 'e':
          setActiveTool('mask-erase');
          setMaskBrushOptions((prev) => ({ ...prev, mode: 'erase' }));
          setInspectorTab('mask');
          break;
        case 'm':
          setActiveTool('mask-restore');
          setMaskBrushOptions((prev) => ({ ...prev, mode: 'restore' }));
          setInspectorTab('mask');
          break;
        case '=':
        case '+':
          setZoomPercent((z) => Math.min(300, z + 15));
          break;
        case '-':
          setZoomPercent((z) => Math.max(15, z - 15));
          break;
        case '0':
          handleZoomFit();
          break;
        default:
          break;
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ') spacePanRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [viewMode, handleRedo, handleUndo, handleZoomFit, cropActive, shortcutsOpen, pushHistory, syncLayers]);

  const activeMeta = useMemo(() => {
    void selectedTick;
    return activeObject ? getLayerMeta(activeObject) : null;
  }, [activeObject, selectedTick]);

  const activeIsImage = isImageObject(activeObject);
  const activeIsAdjustment = isAdjustmentLayer(activeObject);
  const activeCanAdjust = activeIsImage || activeIsAdjustment;

  const activeFilterValues: ImageFilterConfig = useMemo(() => {
    if (!activeMeta?.filters) return { ...DEFAULT_IMAGE_FILTERS };
    return { ...DEFAULT_IMAGE_FILTERS, ...activeMeta.filters };
  }, [activeMeta]);

  const activeDropShadow: PhotoDropShadowConfig = useMemo(() => {
    if (!activeMeta?.dropShadow) return { ...DEFAULT_PHOTO_DROP_SHADOW };
    return { ...DEFAULT_PHOTO_DROP_SHADOW, ...activeMeta.dropShadow };
  }, [activeMeta]);

  const activeBorder: PhotoBorderConfig = useMemo(() => {
    if (!activeMeta?.border) return { ...DEFAULT_PHOTO_BORDER };
    return { ...DEFAULT_PHOTO_BORDER, ...activeMeta.border };
  }, [activeMeta]);

  const selectedPropsForLayersPanel = useMemo(() => {
    void selectedTick;
    if (!activeObject) return null;
    const isTxt = isTextObject(activeObject);
    const isImg = isImageObject(activeObject);
    const isAdj = isAdjustmentLayer(activeObject);
    const isGrp = isGroupObject(activeObject);
    const isShape = !isTxt && !isImg && !isAdj && !isGrp;
    const fillVal = typeof activeObject.fill === 'string' && activeObject.fill.startsWith('#')
      ? activeObject.fill
      : '#2563eb';
    const strokeVal = typeof activeObject.stroke === 'string' && activeObject.stroke.startsWith('#')
      ? activeObject.stroke
      : '#0f172a';
    return {
      isText: isTxt,
      isShape,
      isImage: isImg,
      isAdjustment: isAdj,
      isGroup: isGrp,
      textContent: isTxt ? (activeObject.text || '') : '',
      fontFamily: isTxt ? String(activeObject.get('fontFamily') || 'Arial') : 'Arial',
      fontSize: isTxt ? Number(activeObject.get('fontSize') || 48) : 48,
      fontBold: isTxt ? String(activeObject.get('fontWeight') || '') === 'bold' : false,
      fontItalic: isTxt ? String(activeObject.get('fontStyle') || '') === 'italic' : false,
      textAlign: (isTxt ? String(activeObject.get('textAlign') || 'left') : 'left') as TextAlignmentValue,
      textBackgroundColor: isTxt ? String(activeObject.get('textBackgroundColor') || '') : '',
      charSpacing: isTxt ? Number(activeObject.get('charSpacing') || 0) : 0,
      lineHeight: isTxt ? Number(activeObject.get('lineHeight') || 1.16) : 1.16,
      angle: Number(activeObject.angle || 0),
      fillColor: fillVal,
      strokeColor: strokeVal,
      strokeWidth: Number(activeObject.strokeWidth || 0),
      opacity: typeof activeObject.opacity === 'number' ? activeObject.opacity : 1,
      blendMode: ((activeObject.get('globalCompositeOperation') as BlendModeValue | undefined) ?? 'source-over'),
    };
  }, [activeObject, selectedTick]);

  // Actions: Add Text, Shape, Adjustment Layer, Import Image
  const handleAddText = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const content = newText.trim() || 'Text';
    const textObj = new fabric.IText(content, {
      left: Math.round(canvas.width * 0.14),
      top: Math.round(canvas.height * 0.18),
      fontFamily: 'Arial',
      fontSize: Math.max(28, Math.round(Math.min(canvas.width, canvas.height) * 0.06)),
      fill: '#0f172a',
      textAlign: 'left',
      lineHeight: 1.16,
      charSpacing: 0,
    });
    applyTouchFriendlyControlStyle(textObj);
    getLayerMeta(textObj);
    canvas.add(textObj);
    canvas.setActiveObject(textObj);
    canvas.requestRenderAll();
    setActiveTool('select');
    syncLayers();
    pushHistory();
  };

  const handleAddShape = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const baseSize = Math.round(Math.min(canvas.width, canvas.height) * 0.25);
    const left = Math.round((canvas.width - baseSize) / 2);
    const top = Math.round((canvas.height - baseSize) / 2);

    const fabricNs = fabric as unknown as {
      Triangle?: new (opts: Record<string, unknown>) => FabricObject;
      Ellipse?: new (opts: Record<string, unknown>) => FabricObject;
    };

    let shape: FabricObject;
    if (shapeKind === 'circle') {
      shape = new fabric.Circle({
        left,
        top,
        radius: Math.round(baseSize / 2),
        fill: '#3b82f6',
        stroke: '#1e3a8a',
        strokeWidth: 2,
      });
    } else if (shapeKind === 'ellipse' && typeof fabricNs.Ellipse === 'function') {
      shape = new fabricNs.Ellipse({
        left,
        top,
        rx: Math.round(baseSize * 0.6),
        ry: Math.round(baseSize * 0.38),
        fill: '#3b82f6',
        stroke: '#1e3a8a',
        strokeWidth: 2,
      });
    } else if (shapeKind === 'triangle' && typeof fabricNs.Triangle === 'function') {
      shape = new fabricNs.Triangle({
        left,
        top,
        width: baseSize,
        height: baseSize,
        fill: '#3b82f6',
        stroke: '#1e3a8a',
        strokeWidth: 2,
      });
    } else if (shapeKind === 'line') {
      shape = new fabric.Line([left, top, left + baseSize, top], {
        stroke: '#0f172a',
        strokeWidth: 6,
      });
    } else {
      shape = new fabric.Rect({
        left,
        top,
        width: baseSize,
        height: Math.round(baseSize * 0.72),
        rx: shapeKind === 'rounded' ? 24 : 0,
        ry: shapeKind === 'rounded' ? 24 : 0,
        fill: '#3b82f6',
        stroke: '#1e3a8a',
        strokeWidth: 2,
      });
    }
    applyTouchFriendlyControlStyle(shape);
    getLayerMeta(shape);
    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.requestRenderAll();
    setActiveTool('select');
    syncLayers();
    pushHistory();
  };

  const handleAddAdjustmentLayer = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const adjObj = new fabric.Rect({
      left: 0,
      top: 0,
      width: canvas.width,
      height: canvas.height,
      fill: 'rgba(0,0,0,0)',
      stroke: null,
      strokeWidth: 0,
      selectable: false,
      evented: false,
      opacity: 1,
    });
    const meta = getLayerMeta(adjObj);
    meta.layerKind = 'adjustment';
    meta.customName = `Adjustment ${canvas.getObjects().length + 1}`;
    meta.filters = { ...DEFAULT_IMAGE_FILTERS };
    canvas.add(adjObj);
    canvas.setActiveObject(adjObj);
    canvas.requestRenderAll();
    setInspectorTab('adjust');
    syncLayers();
    pushHistory();
    setNotice('Added non-destructive Adjustment Layer. Adjust sliders to affect image layers below it.');
  };

  const handleImportImageFiles = async (fileList: FileList | File[], asBackground = false) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMessage(null);
    let importedCount = 0;
    let downscaledNote = '';

    for (const file of files) {
      let decoded: Awaited<ReturnType<typeof validateAndDecodeEditorImageBlob>> | null = null;
      try {
        decoded = await validateAndDecodeEditorImageBlob(file);
        const fabricImg = await fabric.FabricImage.fromURL(decoded.objectUrl);
        const scale = asBackground
          ? Math.max(canvas.width / Math.max(1, decoded.width), canvas.height / Math.max(1, decoded.height))
          : Math.min(
              1,
              (canvas.width * 0.9) / Math.max(1, decoded.width),
              (canvas.height * 0.9) / Math.max(1, decoded.height),
            );
        fabricImg.set({
          left: Math.round((canvas.width - decoded.width * scale) / 2),
          top: Math.round((canvas.height - decoded.height * scale) / 2),
          scaleX: scale,
          scaleY: scale,
        });
        applyTouchFriendlyControlStyle(fabricImg);
        const meta = getLayerMeta(fabricImg);
        meta.customName = asBackground
          ? `Background: ${file.name.replace(/\.[^/.]+$/, '').slice(0, 22)}`
          : file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || undefined;
        meta.filters = { ...DEFAULT_IMAGE_FILTERS };
        captureOriginalSource(fabricImg);

        canvas.add(fabricImg);
        if (asBackground) {
          canvas.moveObjectTo(fabricImg, 0);
        }
        canvas.setActiveObject(fabricImg);
        importedCount += 1;
        if (decoded.wasDownscaled) {
          downscaledNote = ` Large image scaled to ${decoded.width}×${decoded.height}px for browser memory safety.`;
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : `Could not import "${file.name}".`);
      } finally {
        decoded?.revoke();
      }
    }

    if (importedCount > 0) {
      canvas.requestRenderAll();
      syncLayers();
      pushHistory();
      setNotice(
        asBackground
          ? `Added background image layer at bottom of stack.${downscaledNote}`
          : `Imported ${importedCount} image layer${importedCount === 1 ? '' : 's'} locally.${downscaledNote}`,
      );
    }
  };

  // Layer Panel Handlers
  const handleSelectLayer = (index: number, multiToggle: boolean) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    const meta = getLayerMeta(obj);
    const prev = multiSelectedIdsRef.current;
    const nextSelected = multiToggle
      ? (prev.includes(meta.layerId) ? prev.filter((id) => id !== meta.layerId) : [...prev, meta.layerId])
      : [meta.layerId];
    multiSelectedIdsRef.current = nextSelected;
    setMultiSelectedIds(nextSelected);
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    syncLayers();
  };

  const handleToggleVisibility = (index: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    obj.set('visible', !obj.visible);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    if (isAdjustmentLayer(obj)) schedulePreviewRefresh();
  };

  const handleToggleLock = (index: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    const meta = getLayerMeta(obj);
    const nextLocked = !meta.locked;
    meta.locked = nextLocked;
    obj.set({
      lockMovementX: nextLocked,
      lockMovementY: nextLocked,
      lockScalingX: nextLocked,
      lockScalingY: nextLocked,
      lockRotation: nextLocked,
    });
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
  };

  const handleRenameLayer = (index: number, name: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    getLayerMeta(obj).customName = name.trim() || undefined;
    syncLayers();
    pushHistory();
  };

  const handleDuplicateLayer = async (index: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;

    try {
      let cloned: FabricObject | null = null;
      if (isImageObject(obj)) {
        const original = captureOriginalSource(obj);
        if (original) {
          const imageBlob = await canvasToBlob(original, 'image/png');
          const imageUrl = URL.createObjectURL(imageBlob);
          let imgClone: FabricImage;
          try {
            imgClone = await fabric.FabricImage.fromURL(imageUrl);
          } finally {
            URL.revokeObjectURL(imageUrl);
          }
          imgClone.set({
            left: (obj.left ?? 0) + 24,
            top: (obj.top ?? 0) + 24,
            scaleX: obj.scaleX ?? 1,
            scaleY: obj.scaleY ?? 1,
            angle: obj.angle ?? 0,
            opacity: obj.opacity ?? 1,
            flipX: obj.flipX ?? false,
            flipY: obj.flipY ?? false,
          });
          captureOriginalSource(imgClone);
          cloned = imgClone;
        }
      } else if (typeof (obj as { clone?: () => Promise<FabricObject> }).clone === 'function') {
        cloned = await (obj as { clone: () => Promise<FabricObject> }).clone();
        cloned.set({
          left: (obj.left ?? 0) + 24,
          top: (obj.top ?? 0) + 24,
        });
      } else if (isTextObject(obj)) {
        cloned = new fabric.IText(obj.text, {
          left: (obj.left ?? 0) + 24,
          top: (obj.top ?? 0) + 24,
          fontSize: obj.fontSize,
          fill: obj.fill,
        });
      } else {
        cloned = new fabric.Rect({
          left: (obj.left ?? 0) + 24,
          top: (obj.top ?? 0) + 24,
          width: obj.width,
          height: obj.height,
          fill: obj.fill,
        });
      }

      if (!cloned) return;
      const clonedMeta = cloneMeta(getLayerMeta(obj));
      clonedMeta.layerId = nextLayerId();
      clonedMeta.customName = `${objectLabel(obj, index)} copy`;
      layerMetaStore.set(cloned, clonedMeta);

      canvas.add(cloned);
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
      syncLayers();
      pushHistory();
      schedulePreviewRefresh();
    } catch {
      setErrorMessage('Could not duplicate the selected layer.');
    }
  };

  const handleDeleteLayer = (index: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    const wasAdj = isAdjustmentLayer(obj);
    const id = getLayerMeta(obj).layerId;
    canvas.remove(obj);
    const remaining = multiSelectedIdsRef.current.filter((item) => item !== id);
    multiSelectedIdsRef.current = remaining;
    setMultiSelectedIds(remaining);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    if (wasAdj) schedulePreviewRefresh();
  };

  const handleMoveLayer = (fromIndex: number, toIndex: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const objects = canvas.getObjects();
    if (fromIndex < 0 || fromIndex >= objects.length || toIndex < 0 || toIndex >= objects.length) return;
    const target = objects[fromIndex];
    canvas.moveObjectTo(target, toIndex);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
  };

  const handleGroupSelected = () => {
    const canvas = fabricCanvasRef.current;
    const GroupCtor = (fabric as unknown as { Group?: new (objs: FabricObject[]) => FabricObject }).Group;
    if (!canvas || typeof GroupCtor !== 'function') return;
    const selectedSet = new Set(multiSelectedIdsRef.current);
    const targets = canvas.getObjects().filter((obj) => (
      selectedSet.has(getLayerMeta(obj).layerId) && !isAdjustmentLayer(obj)
    ));
    if (targets.length < 2) return;
    for (const item of targets) {
      canvas.remove(item);
    }
    const group = new GroupCtor(targets);
    const meta = getLayerMeta(group);
    meta.customName = `Group ${canvas.getObjects().length + 1}`;
    canvas.add(group);
    canvas.setActiveObject(group);
    multiSelectedIdsRef.current = [meta.layerId];
    setMultiSelectedIds([meta.layerId]);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setNotice(`Grouped ${targets.length} layers.`);
  };

  const handleUngroupSelected = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject || !isGroupObject(activeObject)) return;
    const groupLike = activeObject as unknown as {
      removeAll?: () => FabricObject[];
      getObjects?: () => FabricObject[];
    };
    const children = typeof groupLike.removeAll === 'function'
      ? groupLike.removeAll()
      : typeof groupLike.getObjects === 'function'
        ? [...groupLike.getObjects()]
        : [];
    if (children.length === 0) return;
    canvas.remove(activeObject);
    const restoredIds: string[] = [];
    for (const child of children) {
      const m = getLayerMeta(child);
      restoredIds.push(m.layerId);
      canvas.add(child);
    }
    multiSelectedIdsRef.current = restoredIds;
    setMultiSelectedIds(restoredIds);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setNotice(`Ungrouped ${children.length} layers.`);
  };

  // Keep shortcut action handlers synced outside render
  useEffect(() => {
    shortcutActionsRef.current = {
      duplicate: handleDuplicateLayer,
      remove: handleDeleteLayer,
      group: handleGroupSelected,
      ungroup: handleUngroupSelected,
    };
  });

  const getAlignmentTargets = (): FabricObject[] => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return [];
    const selectedSet = new Set(multiSelectedIdsRef.current);
    const multiTargets = canvas.getObjects().filter((obj) => (
      selectedSet.has(getLayerMeta(obj).layerId) && !isAdjustmentLayer(obj) && !getLayerMeta(obj).locked
    ));
    if (multiTargets.length >= 2) return multiTargets;
    if (activeObject && !isAdjustmentLayer(activeObject) && !getLayerMeta(activeObject).locked) {
      return [activeObject];
    }
    return [];
  };

  const handleAlignLayers = (kind: LayerAlignKind) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const targets = getAlignmentTargets();
    if (targets.length === 0) return;

    const boxes: LayerBoundsBox[] = targets.map((obj) => ({
      id: getLayerMeta(obj).layerId,
      left: obj.left ?? 0,
      top: obj.top ?? 0,
      width: Math.max(1, (obj.width ?? 0) * (obj.scaleX ?? 1)),
      height: Math.max(1, (obj.height ?? 0) * (obj.scaleY ?? 1)),
    }));
    const aligned = alignLayerBounds(boxes, kind, canvas.width, canvas.height);
    const lookup = new Map(aligned.map((entry) => [entry.id, entry]));

    for (const obj of targets) {
      const next = lookup.get(getLayerMeta(obj).layerId);
      if (next) {
        obj.set({ left: next.left, top: next.top });
        obj.setCoords();
      }
    }
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
  };

  const handleDistributeLayers = (axis: LayerDistributeAxis) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const targets = getAlignmentTargets();
    if (targets.length < 3) return;

    const boxes: LayerBoundsBox[] = targets.map((obj) => ({
      id: getLayerMeta(obj).layerId,
      left: obj.left ?? 0,
      top: obj.top ?? 0,
      width: Math.max(1, (obj.width ?? 0) * (obj.scaleX ?? 1)),
      height: Math.max(1, (obj.height ?? 0) * (obj.scaleY ?? 1)),
    }));
    const distributed = distributeLayerBounds(boxes, axis);
    const lookup = new Map(distributed.map((entry) => [entry.id, entry]));

    for (const obj of targets) {
      const next = lookup.get(getLayerMeta(obj).layerId);
      if (next) {
        obj.set({ left: next.left, top: next.top });
        obj.setCoords();
      }
    }
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setNotice(`Distributed ${targets.length} layers ${axis === 'horizontal' ? 'horizontally' : 'vertically'}.`);
  };

  // Layer Opacity, Blend Mode, Text & Shape Properties
  const handleChangeOpacity = (opacity: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    activeObject.set('opacity', Math.max(0, Math.min(1, opacity)));
    canvas.requestRenderAll();
    syncLayers();
    if (isAdjustmentLayer(activeObject)) schedulePreviewRefresh();
  };

  const handleChangeBlendMode = (mode: BlendModeValue) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    activeObject.set('globalCompositeOperation', mode);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
  };

  const handleChangeTextStyle = (patch: Partial<{
    text: string;
    fontFamily: string;
    fontSize: number;
    fontBold: boolean;
    fontItalic: boolean;
    textAlign: TextAlignmentValue;
    textBackgroundColor: string;
    charSpacing: number;
    lineHeight: number;
    angle: number;
    fill: string;
    stroke: string;
    strokeWidth: number;
  }>) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !isTextObject(activeObject)) return;
    if (patch.text !== undefined) activeObject.set('text', patch.text);
    if (patch.fontFamily !== undefined) activeObject.set('fontFamily', patch.fontFamily);
    if (patch.fontSize !== undefined) activeObject.set('fontSize', patch.fontSize);
    if (patch.fontBold !== undefined) activeObject.set('fontWeight', patch.fontBold ? 'bold' : 'normal');
    if (patch.fontItalic !== undefined) activeObject.set('fontStyle', patch.fontItalic ? 'italic' : 'normal');
    if (patch.textAlign !== undefined) activeObject.set('textAlign', patch.textAlign);
    if (patch.textBackgroundColor !== undefined) activeObject.set('textBackgroundColor', patch.textBackgroundColor);
    if (patch.charSpacing !== undefined) activeObject.set('charSpacing', patch.charSpacing);
    if (patch.lineHeight !== undefined) activeObject.set('lineHeight', patch.lineHeight);
    if (patch.angle !== undefined) activeObject.set('angle', patch.angle);
    if (patch.fill !== undefined) activeObject.set('fill', patch.fill);
    if (patch.stroke !== undefined) activeObject.set('stroke', patch.stroke);
    if (patch.strokeWidth !== undefined) activeObject.set('strokeWidth', patch.strokeWidth);
    if (typeof activeObject.initDimensions === 'function') activeObject.initDimensions();
    activeObject.setCoords();
    canvas.requestRenderAll();
    syncLayers();
  };

  const handleChangeShapeStyle = (patch: Partial<{ fill: string; stroke: string; strokeWidth: number }>) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    if (patch.fill !== undefined) activeObject.set('fill', patch.fill);
    if (patch.stroke !== undefined) activeObject.set('stroke', patch.stroke);
    if (patch.strokeWidth !== undefined) activeObject.set('strokeWidth', patch.strokeWidth);
    canvas.requestRenderAll();
    syncLayers();
  };

  // Adjustments & Effects Handlers
  const handleChangeFilterKey = <K extends keyof ImageFilterConfig>(key: K, value: ImageFilterConfig[K]) => {
    if (!activeObject || !activeCanAdjust) return;
    const meta = getLayerMeta(activeObject);
    meta.filters = {
      ...DEFAULT_IMAGE_FILTERS,
      ...(meta.filters ?? {}),
      [key]: value,
    };
    setSelectedTick((t) => t + 1);
    schedulePreviewRefresh();
  };

  const handleApplyEffectPreset = (presetId: string) => {
    if (!activeObject || !activeCanAdjust) return;
    const preset = PHOTO_EFFECT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const meta = getLayerMeta(activeObject);
    meta.filters = {
      ...DEFAULT_IMAGE_FILTERS,
      ...preset.values,
    };
    setSelectedTick((t) => t + 1);
    schedulePreviewRefresh();
    pushHistory();
  };

  const handleResetAllAdjustments = () => {
    if (!activeObject || !activeCanAdjust) return;
    const meta = getLayerMeta(activeObject);
    meta.filters = { ...DEFAULT_IMAGE_FILTERS };
    setSelectedTick((t) => t + 1);
    schedulePreviewRefresh();
    pushHistory();
  };

  const handleChangeDropShadow = (patch: Partial<PhotoDropShadowConfig>) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    const meta = getLayerMeta(activeObject);
    const nextShadow: PhotoDropShadowConfig = {
      ...DEFAULT_PHOTO_DROP_SHADOW,
      ...(meta.dropShadow ?? {}),
      ...patch,
    };
    meta.dropShadow = nextShadow;
    applyDropShadowToObject(activeObject, nextShadow);
    canvas.requestRenderAll();
    setSelectedTick((t) => t + 1);
    pushHistory();
  };

  const handleChangeBorder = (patch: Partial<PhotoBorderConfig>) => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    meta.border = {
      ...DEFAULT_PHOTO_BORDER,
      ...(meta.border ?? {}),
      ...patch,
    };
    setSelectedTick((t) => t + 1);
    schedulePreviewRefresh();
    pushHistory();
  };

  // Non-Destructive Mask Handlers
  const handleCreateMask = () => {
    if (!activeObject || !activeIsImage) return;
    const original = captureOriginalSource(activeObject);
    const maskW = Math.min(1200, Math.max(64, original?.width ?? Math.round(activeObject.width || 512)));
    const maskH = Math.min(1200, Math.max(64, original?.height ?? Math.round(activeObject.height || 512)));
    const meta = getLayerMeta(activeObject);
    meta.mask = createLayerMaskConfig(maskW, maskH);
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
    setNotice('Non-destructive layer mask created. Choose Hide or Reveal brush to paint directly on the canvas.');
  };

  const handleToggleMaskEnabled = () => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    if (!meta.mask) return;
    meta.mask = { ...meta.mask, enabled: !meta.mask.enabled };
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
  };

  const handleInvertMask = async () => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    if (!meta.mask) return;
    const invertedUrl = await invertMaskDataUrl(meta.mask.maskDataUrl, meta.mask.width, meta.mask.height);
    meta.mask = { ...meta.mask, maskDataUrl: invertedUrl, inverted: !meta.mask.inverted };
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
  };

  const handleApplyGradientMask = (type: MaskGradientType) => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    if (!meta.mask) return;
    const nextUrl = generateGradientMaskDataUrl(meta.mask.width, meta.mask.height, type);
    meta.mask = { ...meta.mask, maskDataUrl: nextUrl, enabled: true };
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
  };

  const handleApplyMaskPermanently = async () => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    const original = captureOriginalSource(activeObject);
    if (!meta.mask || !original) return;

    let maskCanvas: HTMLCanvasElement | null = null;
    try {
      const { canvas: baked, ctx } = createManagedCanvas(original.width, original.height);
      ctx.drawImage(original, 0, 0);
      maskCanvas = await loadMaskDataUrlToCanvas(meta.mask.maskDataUrl, original.width, original.height);
      const maskCtx = maskCanvas.getContext('2d');
      if (maskCtx) {
        const imgData = ctx.getImageData(0, 0, original.width, original.height);
        const maskData = maskCtx.getImageData(0, 0, original.width, original.height);
        imgData.data.set(compositeImageBufferWithMask(imgData.data, maskData.data, original.width, original.height, false));
        ctx.putImageData(imgData, 0, 0);
      }
      releaseCanvas(original);
      retainedOriginalCanvases.delete(original);
      originalImageStore.set(activeObject, baked);
      retainedOriginalCanvases.add(baked);
      delete meta.mask;
      setShowMaskOverlay(false);
      syncLayers();
      pushHistory();
      schedulePreviewRefresh();
      setNotice('Mask applied permanently to this layer.');
    } finally {
      releaseCanvas(maskCanvas);
    }
  };

  const handleRemoveMask = () => {
    if (!activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    delete meta.mask;
    setShowMaskOverlay(false);
    if (activeTool === 'mask-erase' || activeTool === 'mask-restore') {
      setActiveTool('select');
    }
    syncLayers();
    pushHistory();
    schedulePreviewRefresh();
    setNotice('Layer mask removed; original image restored.');
  };

  // Convert an RGBA alpha channel into a non-destructive grayscale layer mask
  const attachAlphaMaskToImageLayer = (img: FabricImage, rgba: Uint8ClampedArray, w: number, h: number) => {
    let maskCanvas: HTMLCanvasElement | null = null;
    try {
      const managed = createManagedCanvas(w, h);
      maskCanvas = managed.canvas;
      const maskData = managed.ctx.createImageData(w, h);
      for (let i = 0; i < w * h; i += 1) {
        const off = i * 4;
        const alpha = rgba[off + 3];
        maskData.data[off] = alpha;
        maskData.data[off + 1] = alpha;
        maskData.data[off + 2] = alpha;
        maskData.data[off + 3] = 255;
      }
      managed.ctx.putImageData(maskData, 0, 0);
      const maskUrl = maskCanvas.toDataURL('image/png');
      const meta = getLayerMeta(img);
      meta.mask = {
        enabled: true,
        inverted: false,
        width: w,
        height: h,
        maskDataUrl: maskUrl,
      };
    } finally {
      releaseCanvas(maskCanvas);
    }
  };

  const handleRunColorBackdropRemoval = (options: ColorBackdropRemovalOptions) => {
    if (!activeObject || !activeIsImage) return;
    const original = captureOriginalSource(activeObject);
    if (!original) return;
    const maxEdge = 1200;
    const scale = Math.min(1, maxEdge / Math.max(1, original.width, original.height));
    const w = Math.max(1, Math.round(original.width * scale));
    const h = Math.max(1, Math.round(original.height * scale));
    let sampleCanvas: HTMLCanvasElement | null = null;
    try {
      const managed = createManagedCanvas(w, h);
      sampleCanvas = managed.canvas;
      managed.ctx.drawImage(original, 0, 0, w, h);
      const data = managed.ctx.getImageData(0, 0, w, h);
      const { output, removedPixels } = removeColorBackdropFromRgba(data.data, w, h, options);
      attachAlphaMaskToImageLayer(activeObject, output, w, h);
      syncLayers();
      pushHistory();
      schedulePreviewRefresh();
      setNotice(
        removedPixels > 0
          ? 'Backdrop keyed out as a non-destructive mask. Refine edges with Hide/Reveal brush or export transparent PNG.'
          : 'No matching backdrop pixels found. Try increasing tolerance or picking the exact backdrop color.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not key out backdrop.');
    } finally {
      releaseCanvas(sampleCanvas);
    }
  };

  const handleRunNeuralBackgroundRemoval = async () => {
    if (!activeObject || !activeIsImage) return;
    const original = captureOriginalSource(activeObject);
    if (!original) return;

    bgRemovalAbortRef.current?.abort();
    const controller = new AbortController();
    bgRemovalAbortRef.current = controller;
    setErrorMessage(null);
    setBgRemovalState({ active: true, percent: 5, message: 'Preparing layer for local segmentation...' });

    let extractCanvas: HTMLCanvasElement | null = null;
    try {
      const srcBlob = await canvasToBlob(original, 'image/png', 1);
      const result = await removeBackgroundLocally(srcBlob, {
        signal: controller.signal,
        onProgress: (prog) => {
          setBgRemovalState({
            active: true,
            percent: prog.percent,
            message: prog.message,
          });
        },
      });
      if (controller.signal.aborted) return;

      const loaded = await loadImageSource(result.blob, 'image/png');
      try {
        const w = Math.min(1200, loaded.width);
        const h = Math.max(1, Math.round((loaded.height / Math.max(1, loaded.width)) * w));
        const managed = createManagedCanvas(w, h);
        extractCanvas = managed.canvas;
        managed.ctx.drawImage(loaded.drawable, 0, 0, w, h);
        const imgData = managed.ctx.getImageData(0, 0, w, h);
        attachAlphaMaskToImageLayer(activeObject, imgData.data, w, h);
      } finally {
        loaded.dispose();
        releaseCanvas(extractCanvas);
      }

      syncLayers();
      pushHistory();
      schedulePreviewRefresh();
      setNotice('Background removed locally as a non-destructive mask. Original pixels remain intact.');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setNotice('Background removal cancelled.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Local background removal failed.');
      }
    } finally {
      setBgRemovalState({ active: false, percent: null, message: '' });
      if (bgRemovalAbortRef.current === controller) {
        bgRemovalAbortRef.current = null;
      }
    }
  };

  const handleCancelBackgroundRemoval = () => {
    bgRemovalAbortRef.current?.abort();
  };

  // Interactive Canvas Mask Painting (translates viewport pointer to layer-local mask coordinates)
  const mapPointerToImageMaskCoords = (
    event: React.PointerEvent<HTMLDivElement>,
    img: FabricImage,
    mask: LayerMaskConfig,
  ): { x: number; y: number } | null => {
    const stageEl = event.currentTarget;
    const rect = stageEl.getBoundingClientRect();
    const scale = zoomPercent / 100;
    const cx = (event.clientX - rect.left) / Math.max(0.05, scale);
    const cy = (event.clientY - rect.top) / Math.max(0.05, scale);

    const left = img.left ?? 0;
    const top = img.top ?? 0;
    const displayW = (img.width || 1) * (img.scaleX || 1);
    const displayH = (img.height || 1) * (img.scaleY || 1);

    // Undo rotation around layer's top-left anchor
    const rad = -((img.angle ?? 0) * Math.PI) / 180;
    const dx = cx - left;
    const dy = cy - top;
    const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
    const localY = dx * Math.sin(rad) + dy * Math.cos(rad);

    let nx = localX / Math.max(1, displayW);
    let ny = localY / Math.max(1, displayH);
    if (img.flipX) nx = 1 - nx;
    if (img.flipY) ny = 1 - ny;

    if (nx < -0.1 || nx > 1.1 || ny < -0.1 || ny > 1.1) return null;
    return {
      x: nx * mask.width,
      y: ny * mask.height,
    };
  };

  const isMaskPaintMode = (activeTool === 'mask-erase' || activeTool === 'mask-restore')
    && activeIsImage
    && Boolean(activeMeta?.mask);

  const activeCropRatio = useMemo(() => {
    const preset = CROP_ASPECT_PRESETS.find((p) => p.id === cropAspectId);
    if (cropAspectId === 'custom') return Math.max(0.05, customRatioW / Math.max(1, customRatioH));
    return preset?.ratio ?? null;
  }, [cropAspectId, customRatioW, customRatioH]);

  const handleViewportWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const step = event.deltaY < 0 ? 10 : -10;
    setZoomPercent((z) => Math.max(15, Math.min(300, z + step)));
  };

  const handleCropHandlePointerDown = (
    event: React.PointerEvent<HTMLElement>,
    handle: CropHandleKind,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    cropDragRef.current = {
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startBox: { ...cropBox },
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleCropHandlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!cropDragRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const scale = Math.max(0.05, zoomPercent / 100);
    const dx = (event.clientX - cropDragRef.current.startClientX) / scale;
    const dy = (event.clientY - cropDragRef.current.startClientY) / scale;
    const nextBox = resizeCropBoxFromHandle(
      cropDragRef.current.startBox,
      cropDragRef.current.handle,
      dx,
      dy,
      canvasWidth,
      canvasHeight,
      activeCropRatio,
    );
    setCropBox(nextBox);
  };

  const handleCropHandlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (!cropDragRef.current) return;
    event.stopPropagation();
    cropDragRef.current = null;
  };

  const handleStagePointerDown = async (event: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Two-finger pinch-to-zoom & pan on touchscreens
    if (activePointersRef.current.size === 2) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      pinchStartRef.current = {
        distance: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        midpoint: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        zoomPercent,
        panOffset: { ...panOffset },
      };
      panDragRef.current = null;
      return;
    }

    if (activeTool === 'pan' || spacePanRef.current) {
      panDragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        origX: panOffset.x,
        origY: panOffset.y,
      };
      return;
    }

    if (!isMaskPaintMode || !activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    if (!meta.mask) return;

    event.preventDefault();
    const pt = mapPointerToImageMaskCoords(event, activeObject, meta.mask);
    if (!pt) return;

    releaseCanvas(maskCanvasRef.current);
    maskCanvasRef.current = await loadMaskDataUrlToCanvas(meta.mask.maskDataUrl, meta.mask.width, meta.mask.height);
    maskPaintActiveRef.current = true;
    lastMaskPointRef.current = pt;

    const brushOpts: MaskBrushOptions = {
      ...maskBrushOptions,
      mode: activeTool === 'mask-erase' ? 'erase' : 'restore',
    };
    paintMaskStrokeOnCanvas(maskCanvasRef.current, pt.x, pt.y, pt.x, pt.y, brushOpts);
    meta.mask = { ...meta.mask, enabled: true, maskDataUrl: maskCanvasRef.current.toDataURL('image/png') };
    void renderImageLayerNonDestructive(activeObject, {
      preview: true,
      showOriginal: false,
      showOverlay: showMaskOverlayRef.current,
    }).then(() => fabricCanvasRef.current?.requestRenderAll());
  };

  const handleStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      event.preventDefault();
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const next = computePinchZoomAndPan(pinchStartRef.current, p1, p2);
      setZoomPercent(next.zoomPercent);
      setPanOffset(next.panOffset);
      return;
    }

    if (panDragRef.current && (activeTool === 'pan' || spacePanRef.current)) {
      setPanOffset({
        x: panDragRef.current.origX + (event.clientX - panDragRef.current.startX),
        y: panDragRef.current.origY + (event.clientY - panDragRef.current.startY),
      });
      return;
    }

    if (!maskPaintActiveRef.current || !maskCanvasRef.current || !activeObject || !activeIsImage) return;
    const meta = getLayerMeta(activeObject);
    if (!meta.mask) return;
    const pt = mapPointerToImageMaskCoords(event, activeObject, meta.mask);
    if (!pt) return;

    const prev = lastMaskPointRef.current ?? pt;
    const brushOpts: MaskBrushOptions = {
      ...maskBrushOptions,
      mode: activeTool === 'mask-erase' ? 'erase' : 'restore',
    };
    paintMaskStrokeOnCanvas(maskCanvasRef.current, prev.x, prev.y, pt.x, pt.y, brushOpts);
    lastMaskPointRef.current = pt;
    meta.mask = { ...meta.mask, maskDataUrl: maskCanvasRef.current.toDataURL('image/png') };
    schedulePreviewRefresh();
  };

  const handleStagePointerUp = (event?: React.PointerEvent<HTMLDivElement>) => {
    if (event) {
      activePointersRef.current.delete(event.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    panDragRef.current = null;
    if (maskPaintActiveRef.current) {
      maskPaintActiveRef.current = false;
      lastMaskPointRef.current = null;
      releaseCanvas(maskCanvasRef.current);
      maskCanvasRef.current = null;
      syncLayers();
      pushHistory();
    }
  };

  // Crop & Transform Handlers
  const computeCropForAspect = (aspectId: CropAspectPresetId, cw = customRatioW, ch = customRatioH) => {
    const preset = CROP_ASPECT_PRESETS.find((p) => p.id === aspectId);
    const ratio = aspectId === 'custom'
      ? Math.max(0.05, cw / Math.max(1, ch))
      : preset?.ratio ?? null;
    if (!ratio) {
      return {
        x: Math.round(canvasWidth * 0.08),
        y: Math.round(canvasHeight * 0.08),
        width: Math.max(32, Math.round(canvasWidth * 0.84)),
        height: Math.max(32, Math.round(canvasHeight * 0.84)),
      };
    }
    let w = canvasWidth;
    let h = Math.round(w / ratio);
    if (h > canvasHeight) {
      h = canvasHeight;
      w = Math.round(h * ratio);
    }
    return {
      x: Math.round((canvasWidth - w) / 2),
      y: Math.round((canvasHeight - h) / 2),
      width: Math.max(16, w),
      height: Math.max(16, h),
    };
  };

  const handleChangeCropAspect = (aspectId: CropAspectPresetId, cw?: number, ch?: number) => {
    const nextW = cw ?? customRatioW;
    const nextH = ch ?? customRatioH;
    setCropAspectId(aspectId);
    setCustomRatioW(nextW);
    setCustomRatioH(nextH);
    setCropBox(computeCropForAspect(aspectId, nextW, nextH));
    setCropActive(true);
  };

  const handleApplyCrop = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const x = Math.max(0, Math.min(canvasWidth - 16, Math.round(cropBox.x)));
    const y = Math.max(0, Math.min(canvasHeight - 16, Math.round(cropBox.y)));
    const w = Math.max(16, Math.min(canvasWidth - x, Math.round(cropBox.width)));
    const h = Math.max(16, Math.min(canvasHeight - y, Math.round(cropBox.height)));

    const check = validatePhotoEditorDimensions(w, h);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'Invalid crop dimensions.');
      return;
    }

    for (const obj of canvas.getObjects()) {
      if (isAdjustmentLayer(obj)) {
        obj.set({ left: 0, top: 0, width: w, height: h });
      } else {
        obj.set({
          left: (obj.left ?? 0) - x,
          top: (obj.top ?? 0) - y,
        });
      }
      obj.setCoords();
    }
    canvas.setDimensions({ width: w, height: h });
    setCanvasWidth(w);
    setCanvasHeight(h);
    setActivePresetId('custom');
    setCropActive(false);
    setActiveTool('select');
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setNotice(`Cropped canvas to ${w} × ${h} px.`);
  };

  const handleResizeCanvas = (nextW: number, nextH: number, scaleContent: boolean) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const check = validatePhotoEditorDimensions(nextW, nextH);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'Invalid canvas dimensions.');
      return;
    }
    const ratioX = nextW / Math.max(1, canvas.width);
    const ratioY = nextH / Math.max(1, canvas.height);

    for (const obj of canvas.getObjects()) {
      if (isAdjustmentLayer(obj)) {
        obj.set({ left: 0, top: 0, width: nextW, height: nextH });
      } else if (scaleContent) {
        obj.set({
          left: (obj.left ?? 0) * ratioX,
          top: (obj.top ?? 0) * ratioY,
          scaleX: (obj.scaleX ?? 1) * ratioX,
          scaleY: (obj.scaleY ?? 1) * ratioY,
        });
      }
      obj.setCoords();
    }
    canvas.setDimensions({ width: nextW, height: nextH });
    setCanvasWidth(nextW);
    setCanvasHeight(nextH);
    setActivePresetId('custom');
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setNotice(`Canvas updated to ${nextW} × ${nextH} px.`);
  };

  const handleSelectPreset = (presetId: string) => {
    setActivePresetId(presetId);
    const preset = PHOTO_CANVAS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    handleResizeCanvas(preset.width, preset.height, false);
    setOriginalCanvasSize({ width: preset.width, height: preset.height });
    setActivePresetId(presetId);
  };

  const handleChangeBackgroundColor = (color: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    setBackgroundColor(color);
    canvas.backgroundColor = color;
    canvas.requestRenderAll();
    pushHistory();
  };

  const handleRotateLayer = (angle: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    if (getLayerMeta(activeObject).locked) {
      setNotice('Unlock this layer before rotating it.');
      return;
    }
    activeObject.set('angle', angle);
    activeObject.setCoords();
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
  };

  const handleFlipLayer = (axis: 'x' | 'y') => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    if (getLayerMeta(activeObject).locked) {
      setNotice('Unlock this layer before flipping it.');
      return;
    }
    if (axis === 'x') activeObject.set('flipX', !activeObject.flipX);
    else activeObject.set('flipY', !activeObject.flipY);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
  };

  const handleChangePerspective = (patch: { skewX?: number; skewY?: number }) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !activeObject) return;
    if (getLayerMeta(activeObject).locked) return;
    if (patch.skewX !== undefined) activeObject.set('skewX', patch.skewX);
    if (patch.skewY !== undefined) activeObject.set('skewY', patch.skewY);
    activeObject.setCoords();
    canvas.requestRenderAll();
    syncLayers();
  };

  // Serialize / Save / Open Project (v1 & v2 compatible, preserving untouched originals!)
  const buildSerializedProjectJson = async (): Promise<string> => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) throw new Error('Canvas is not ready.');

    // Temporarily restore untouched original full-res elements on image layers before JSON export
    // so reopening restores lossless originals + editable non-destructive adjustments & masks!
    const images = canvas.getObjects().filter(isImageObject);
    for (const img of images) {
      await renderImageLayerNonDestructive(img, {
        preview: false,
        showOriginal: true,
        showOverlay: false,
      });
    }

    const metaList: SerializedLayerMeta[] = canvas.getObjects().map((obj) => {
      const m = getLayerMeta(obj);
      return {
        layerId: m.layerId,
        customName: m.customName,
        locked: m.locked,
        layerKind: m.layerKind,
        clipShape: m.clipShape,
        filters: m.filters,
        mask: m.mask,
        border: m.border,
        dropShadow: m.dropShadow,
      };
    });

    const json = serializePhotoEditorProject(canvas, backgroundColor, metaList);
    await refreshAllImageLayers(true);
    return json;
  };

  const handleSaveProjectFile = async (customName?: string) => {
    try {
      setErrorMessage(null);
      const json = await buildSerializedProjectJson();
      const blob = new Blob([json], { type: 'application/json' });
      const base = (customName || 'tuttotools-photo-project').replace(/\.json$/i, '');
      downloadBlob(blob, `${base}.json`);
      setNotice('Saved editable TuttoTools Project (.json) with all layers, masks, and adjustments.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save project file.');
    }
  };

  const loadProjectFromJson = async (rawJson: string, label?: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const parsed = parsePhotoEditorProject(rawJson);

    restoringHistoryRef.current = true;
    try {
      canvas.setDimensions({ width: parsed.width, height: parsed.height });
      canvas.backgroundColor = parsed.backgroundColor;
      setCanvasWidth(parsed.width);
      setCanvasHeight(parsed.height);
      setOriginalCanvasSize({ width: parsed.width, height: parsed.height });
      setBackgroundColor(parsed.backgroundColor);
      setActivePresetId('custom');

      await canvas.loadFromJSON(parsed.scene);
      const objects = canvas.getObjects();
      objects.forEach((obj, idx) => {
        const savedMeta = parsed.layerMeta?.[idx];
        const meta = getLayerMeta(obj);
        if (savedMeta) {
          meta.layerId = savedMeta.layerId || meta.layerId;
          meta.customName = savedMeta.customName;
          meta.locked = savedMeta.locked;
          meta.layerKind = savedMeta.layerKind ?? 'standard';
          meta.clipShape = savedMeta.clipShape;
          meta.filters = savedMeta.filters ? { ...DEFAULT_IMAGE_FILTERS, ...savedMeta.filters } : undefined;
          meta.mask = savedMeta.mask ? { ...savedMeta.mask } : undefined;
          meta.border = savedMeta.border ? { ...DEFAULT_PHOTO_BORDER, ...savedMeta.border } : undefined;
          meta.dropShadow = savedMeta.dropShadow ? { ...DEFAULT_PHOTO_DROP_SHADOW, ...savedMeta.dropShadow } : undefined;
          if (meta.dropShadow?.enabled) {
            applyDropShadowToObject(obj, meta.dropShadow);
          }
        }
        if (isImageObject(obj)) {
          captureOriginalSource(obj);
        }
      });

      canvas.requestRenderAll();
    } finally {
      restoringHistoryRef.current = false;
    }

    await refreshAllImageLayers(true);
    syncLayers();
    pushHistory();
    setNotice(label ? `Opened "${label}" (${parsed.width}×${parsed.height}).` : `Loaded project (${parsed.width}×${parsed.height}).`);
  };

  const handleOpenProjectFile = async (file: File) => {
    try {
      setErrorMessage(null);
      const text = await readFileAsText(file);
      await loadProjectFromJson(text, file.name);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not open project file.');
    }
  };

  const handleSaveLocalDraft = async () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    try {
      setErrorMessage(null);
      const json = await buildSerializedProjectJson();
      await saveLocalPhotoProject({
        name: draftNameInput,
        width: Math.round(canvas.width),
        height: Math.round(canvas.height),
        layerCount: canvas.getObjects().length,
        projectJson: json,
      });
      const updated = await listLocalPhotoProjects();
      setLocalDrafts(updated);
      setNotice(`Saved local browser draft "${draftNameInput}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save draft to IndexedDB.');
    }
  };

  const handleLoadLocalDraft = async (id: string) => {
    try {
      setErrorMessage(null);
      const record = await loadLocalPhotoProject(id);
      if (!record) return;
      await loadProjectFromJson(record.projectJson, record.name);
      setDraftsOpen(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not load saved draft.');
    }
  };

  const handleDeleteLocalDraft = async (id: string) => {
    try {
      await deleteLocalPhotoProject(id);
      setLocalDrafts(await listLocalPhotoProjects());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not delete draft.');
    }
  };

  // Export Handlers (full-resolution worker rendering + clean preview restoration)
  const handleEstimateExportSize = useCallback(async (
    mime: SupportedExportMime,
    quality: number,
    options: PhotoExportOptions,
  ): Promise<number | null> => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return null;
    try {
      return await estimatePhotoExportSize(canvas, mime, quality, options);
    } catch {
      return null;
    }
  }, []);

  const handleExportRaster = async (
    fileName: string,
    mime: SupportedExportMime,
    quality: number,
    options: PhotoExportOptions,
  ) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setErrorMessage(null);
    const prevBeforeAfter = showBeforeAfterRef.current;
    const prevOverlay = showMaskOverlayRef.current;
    try {
      showBeforeAfterRef.current = false;
      showMaskOverlayRef.current = false;
      await refreshAllImageLayers(false, controller.signal);
      if (controller.signal.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      const result = await exportPhotoEditorCanvas(canvas, mime, quality, options);
      if (controller.signal.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      const base = fileName.replace(/\.[^/.]+$/, '');
      const fullName = `${base}${result.extension}`;
      downloadBlob(result.blob, fullName);
      setLastExportSummary({
        fileName: fullName,
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
        mimeType: result.mimeType,
      });
      setNotice(`Exported ${fullName} (${result.width}×${result.height}, ${formatFileSize(result.sizeBytes)}).`);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setNotice('Image export cancelled.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Could not export image.');
      }
    } finally {
      showBeforeAfterRef.current = prevBeforeAfter;
      showMaskOverlayRef.current = prevOverlay;
      await refreshAllImageLayers(true);
      setIsExporting(false);
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleExportSvg = (fileName: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    try {
      setErrorMessage(null);
      const result = exportPhotoEditorSvg(canvas);
      const base = fileName.replace(/\.svg$/i, '');
      const fullName = `${base}.svg`;
      downloadBlob(result.blob, fullName);
      setLastExportSummary({
        fileName: fullName,
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
        mimeType: result.mimeType,
      });
      setNotice(`Exported vector SVG ${fullName} (${formatFileSize(result.sizeBytes)}).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not export SVG.');
    }
  };

  const handleClearCanvasConfirmed = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const objects = [...canvas.getObjects()];
    if (objects.length > 0) canvas.remove(...objects);
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    multiSelectedIdsRef.current = [];
    setMultiSelectedIds([]);
    setConfirmClearOpen(false);
    setCropActive(false);
    syncLayers();
    pushHistory();
    setNotice('Cleared all layers from canvas.');
  };

  const canGroupSelected = useMemo(() => {
    const nonAdj = layers.filter((l) => l.multiSelected && l.layerKind !== 'adjustment');
    return nonAdj.length >= 2;
  }, [layers]);

  const canAlignSelected = useMemo(() => {
    const multiCount = layers.filter((l) => l.multiSelected && l.layerKind !== 'adjustment' && !l.locked).length;
    if (multiCount >= 2) return true;
    return Boolean(activeObject && !activeIsAdjustment && !activeMeta?.locked);
  }, [layers, activeObject, activeIsAdjustment, activeMeta]);

  const canDistributeSelected = useMemo(() => {
    return layers.filter((l) => l.multiSelected && l.layerKind !== 'adjustment' && !l.locked).length >= 3;
  }, [layers]);

  const canUngroupSelected = isGroupObject(activeObject);

  const stageScale = zoomPercent / 100;
  const scaledW = Math.round(canvasWidth * stageScale);
  const scaledH = Math.round(canvasHeight * stageScale);

  return (
    <div className="toolora-photo-editor mx-auto max-w-[1600px] px-3 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-5 lg:px-6">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl dark:text-white">
            {tool.name}
          </h1>
          <p className="mt-1 max-w-3xl text-xs text-slate-600 sm:text-sm dark:text-slate-400">
            {tool.description}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>100% browser-local · No image uploads</span>
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-950">
        {/* Hidden File Inputs */}
        <input
          ref={imageInputRef}
          type="file"
          multiple
          accept="image/*,.svg"
          aria-label="Import image layers"
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void handleImportImageFiles(event.target.files, false);
            event.target.value = '';
          }}
        />
        <input
          ref={bgImageInputRef}
          type="file"
          accept="image/*,.svg"
          aria-label="Import background image layer"
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void handleImportImageFiles(event.target.files, true);
            event.target.value = '';
          }}
        />
        <input
          ref={projectInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Open TuttoTools photo project"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleOpenProjectFile(file);
            event.target.value = '';
          }}
        />

        {/* Top Studio Toolbar */}
        <PhotoEditorTopBar
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          zoomPercent={zoomPercent}
          onZoomIn={() => setZoomPercent((z) => Math.min(300, z + 15))}
          onZoomOut={() => setZoomPercent((z) => Math.max(15, z - 15))}
          onZoomFit={handleZoomFit}
          canUndo={historyMeta.index > 0}
          canRedo={historyMeta.index < historyMeta.length - 1}
          historyIndex={historyMeta.index}
          historyCount={historyMeta.length}
          onUndo={handleUndo}
          onRedo={handleRedo}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          snapToGrid={snapToGrid}
          onToggleSnap={() => setSnapToGrid((prev) => !prev)}
          showBeforeAfter={showBeforeAfter}
          onToggleBeforeAfter={() => setShowBeforeAfter((prev) => !prev)}
          hasLayers={layers.length > 0}
          onTriggerImageUpload={() => imageInputRef.current?.click()}
          onTriggerProjectOpen={() => projectInputRef.current?.click()}
          onSaveProjectFile={() => void handleSaveProjectFile()}
          onToggleLocalDrafts={() => setDraftsOpen((prev) => !prev)}
          onOpenExportPanel={() => setExportOpen(true)}
          onRequestClearCanvas={() => setConfirmClearOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          localDraftCount={localDrafts.length}
        />

        {/* Inline Confirmation / Notice / Error Strip */}
        {confirmClearOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <span>Clear all layers from the current canvas? You can still undo immediately afterward.</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleClearCanvasConfirmed}
                className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                Clear canvas
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorMessage(null)}
              className="rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {notice && !errorMessage && (
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
            <span>{notice}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Opt-in Local Browser Drafts Drawer */}
        {draftsOpen && viewMode === 'editor' && (
          <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Local Browser Drafts (IndexedDB — stays on this device)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="Local draft name"
                  value={draftNameInput}
                  onChange={(event) => setDraftNameInput(event.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={!isLocalProjectStorageSupported()}
                  onClick={() => void handleSaveLocalDraft()}
                  className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  Save draft locally
                </button>
                <button
                  type="button"
                  aria-label="Close drafts drawer"
                  onClick={() => setDraftsOpen(false)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            {localDrafts.length > 0 ? (
              <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {localDrafts.map((draft) => (
                  <li
                    key={draft.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">{draft.name}</div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {draft.width}×{draft.height} · {draft.layerCount} layers · {formatFileSize(draft.sizeBytes)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleLoadLocalDraft(draft.id)}
                        className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete draft ${draft.name}`}
                        onClick={() => void handleDeleteLocalDraft(draft.id)}
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No local browser drafts saved yet. Click “Save draft locally” to keep an editable copy on this device.
              </p>
            )}
          </div>
        )}

        {/* Main Workspace Body */}
        {viewMode === 'batch' ? (
          <PhotoEditorBatchPanel />
        ) : (
          <div className="flex flex-col lg:flex-row">
            {/* Left Tool Rail */}
            <PhotoEditorLeftRail
              activeTool={activeTool}
              onSelectTool={(nextTool) => {
                setActiveTool(nextTool);
                if (nextTool === 'crop') {
                  setCropBox(computeCropForAspect(cropAspectId));
                  setCropActive(true);
                  setInspectorTab('transform');
                } else {
                  setCropActive(false);
                }
                if (nextTool === 'mask-erase') {
                  setMaskBrushOptions((prev) => ({ ...prev, mode: 'erase' }));
                  setInspectorTab('mask');
                }
                if (nextTool === 'mask-restore') {
                  setMaskBrushOptions((prev) => ({ ...prev, mode: 'restore' }));
                  setInspectorTab('mask');
                }
                if (nextTool === 'text' || nextTool === 'shape' || nextTool === 'brush') {
                  setInspectorTab('layers');
                }
              }}
              onAddAdjustmentLayer={handleAddAdjustmentLayer}
            />

            {/* Center Canvas Viewport */}
            <div
              ref={viewportRef}
              onWheel={handleViewportWheel}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (event.dataTransfer.files?.length) {
                  void handleImportImageFiles(event.dataTransfer.files);
                }
              }}
              className="relative flex min-h-[24rem] flex-1 flex-col items-center justify-center overflow-hidden bg-slate-100/80 p-4 sm:min-h-[28rem] sm:p-6 lg:min-h-[38rem] dark:bg-slate-900/90"
            >
              {/* Empty Canvas Quick Import Hint (non-blocking) */}
              {layers.length === 0 && (
                <div className="pointer-events-auto absolute top-4 z-10 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-950/95">
                  <ImagePlus className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span className="text-slate-700 dark:text-slate-200">Drop images onto the canvas or</span>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    import a photo
                  </button>
                </div>
              )}

              {/* Before/After Indicator */}
              {showBeforeAfter && (
                <div className="pointer-events-none absolute top-4 left-4 z-10 rounded-md border border-amber-300 bg-amber-50/95 px-2.5 py-1 text-xs font-medium text-amber-900 shadow-xs dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200">
                  Viewing Original (Before Non-Destructive Edits)
                </div>
              )}

              {/* Mask Brush Mode Indicator */}
              {isMaskPaintMode && (
                <div className="pointer-events-none absolute top-4 right-4 z-10 rounded-md border border-blue-300 bg-blue-50/95 px-2.5 py-1 text-xs font-medium text-blue-900 shadow-xs dark:border-blue-800 dark:bg-blue-950/90 dark:text-blue-200">
                  Mask {activeTool === 'mask-erase' ? 'Hide' : 'Reveal'} Brush ({maskBrushOptions.size}px) — Paint directly on image
                </div>
              )}

              {/* Scaled Canvas Wrapper (touch-none prevents accidental page scroll during pinch/drag/paint) */}
              <div
                aria-label="Photo editor canvas"
                onPointerDown={(event) => void handleStagePointerDown(event)}
                onPointerMove={handleStagePointerMove}
                onPointerUp={(event) => handleStagePointerUp(event)}
                onPointerCancel={(event) => handleStagePointerUp(event)}
                onPointerLeave={(event) => handleStagePointerUp(event)}
                style={{
                  width: scaledW,
                  height: scaledH,
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
                }}
                className={`relative shrink-0 touch-none overflow-hidden rounded-xs border border-slate-300 shadow-md select-none dark:border-slate-700 ${
                  activeTool === 'pan'
                    ? 'cursor-grab active:cursor-grabbing'
                    : isMaskPaintMode
                      ? 'cursor-crosshair'
                      : ''
                }`}
              >
                {/* Checkerboard transparency backdrop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundColor: backgroundColor === 'transparent' ? '#ffffff' : backgroundColor,
                    backgroundImage: backgroundColor === 'transparent'
                      ? 'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)'
                      : undefined,
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                  }}
                />

                {/* Fabric Canvas scaled smoothly via CSS transform */}
                <div
                  style={{
                    width: canvasWidth,
                    height: canvasHeight,
                    transform: `scale(${stageScale})`,
                    transformOrigin: 'top left',
                    pointerEvents: activeTool === 'pan' || isMaskPaintMode || cropActive ? 'none' : 'auto',
                  }}
                >
                  <canvas ref={canvasElementRef} />
                </div>

                {/* Alignment Grid Overlay */}
                {showGrid && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(37,99,235,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.18) 1px, transparent 1px)',
                      backgroundSize: `${Math.max(8, Math.round(64 * stageScale))}px ${Math.max(8, Math.round(64 * stageScale))}px`,
                    }}
                  />
                )}

                {/* Interactive Touch-Friendly Visual Crop Overlay */}
                {cropActive && (
                  <div
                    aria-label="Crop selection overlay"
                    className="absolute inset-0 touch-none bg-slate-950/45"
                  >
                    <div
                      role="presentation"
                      onPointerDown={(event) => handleCropHandlePointerDown(event, 'move')}
                      onPointerMove={handleCropHandlePointerMove}
                      onPointerUp={handleCropHandlePointerUp}
                      onPointerCancel={handleCropHandlePointerUp}
                      style={{
                        left: `${(cropBox.x / Math.max(1, canvasWidth)) * 100}%`,
                        top: `${(cropBox.y / Math.max(1, canvasHeight)) * 100}%`,
                        width: `${(cropBox.width / Math.max(1, canvasWidth)) * 100}%`,
                        height: `${(cropBox.height / Math.max(1, canvasHeight)) * 100}%`,
                      }}
                      className="absolute cursor-move touch-none border-2 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]"
                    >
                      <span className="pointer-events-none absolute -top-6 left-0 rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white">
                        {Math.round(cropBox.width)} × {Math.round(cropBox.height)} px
                      </span>

                      {/* Rule-of-thirds guides */}
                      <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                        <div className="border-r border-b border-white/35" />
                        <div className="border-r border-b border-white/35" />
                        <div className="border-b border-white/35" />
                        <div className="border-r border-b border-white/35" />
                        <div className="border-r border-b border-white/35" />
                        <div className="border-b border-white/35" />
                        <div className="border-r border-white/35" />
                        <div className="border-r border-white/35" />
                        <div />
                      </div>

                      {/* Touch-friendly 44x44px corner handles */}
                      {(
                        [
                          { id: 'nw', label: 'Resize crop top-left', pos: '-top-5 -left-5 cursor-nwse-resize' },
                          { id: 'ne', label: 'Resize crop top-right', pos: '-top-5 -right-5 cursor-nesw-resize' },
                          { id: 'sw', label: 'Resize crop bottom-left', pos: '-bottom-5 -left-5 cursor-nesw-resize' },
                          { id: 'se', label: 'Resize crop bottom-right', pos: '-bottom-5 -right-5 cursor-nwse-resize' },
                        ] as const
                      ).map((corner) => (
                        <button
                          key={corner.id}
                          type="button"
                          aria-label={corner.label}
                          onPointerDown={(event) => handleCropHandlePointerDown(event, corner.id)}
                          onPointerMove={handleCropHandlePointerMove}
                          onPointerUp={handleCropHandlePointerUp}
                          onPointerCancel={handleCropHandlePointerUp}
                          className={`absolute flex h-11 w-11 touch-none items-center justify-center ${corner.pos}`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-blue-600 bg-white shadow-sm" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile Canvas Touch Tip */}
              <div className="pointer-events-none mt-2 text-center text-[11px] text-slate-500 lg:hidden dark:text-slate-400">
                Pinch to zoom · Two-finger drag to pan · Drag objects directly
              </div>
            </div>

            {/* Right Tabbed Inspector (Collapsible bottom drawer on mobile) */}
            <aside
              aria-label="Inspector panels"
              className="flex w-full flex-col border-t border-slate-200 bg-white lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-slate-800 dark:bg-slate-950"
            >
              {/* Mobile Collapsible Header */}
              <button
                type="button"
                aria-expanded={mobileInspectorOpen}
                onClick={() => setMobileInspectorOpen((prev) => !prev)}
                className="flex min-h-[44px] w-full items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <span>Inspector &amp; Editing Panels</span>
                {mobileInspectorOpen ? (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {/* Inspector Tabs */}
              <div
                role="tablist"
                aria-label="Inspector sections"
                className="grid grid-cols-5 border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60"
              >
                {(
                  [
                    { id: 'layers', label: 'Layers', icon: Layers },
                    { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
                    { id: 'effects', label: 'Effects', icon: Sparkles },
                    { id: 'mask', label: 'Mask', icon: Contrast },
                    { id: 'transform', label: 'Crop', icon: Crop },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = inspectorTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setInspectorTab(tab.id);
                        setMobileInspectorOpen(true);
                      }}
                      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-2 text-[11px] font-medium transition-colors lg:min-h-0 ${
                        active
                          ? 'border-blue-600 bg-white text-blue-700 dark:border-blue-400 dark:bg-slate-950 dark:text-blue-300'
                          : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Inspector Panel */}
              <div className={`${mobileInspectorOpen ? 'block' : 'hidden'} flex-1 p-3 lg:block`}>
                {inspectorTab === 'layers' && (
                  <PhotoEditorLayersPanel
                    layers={layers}
                    newText={newText}
                    onChangeNewText={setNewText}
                    shapeKind={shapeKind}
                    onChangeShapeKind={setShapeKind}
                    onAddText={handleAddText}
                    onAddShape={handleAddShape}
                    onAddAdjustmentLayer={handleAddAdjustmentLayer}
                    onSelectLayer={handleSelectLayer}
                    onToggleVisibility={handleToggleVisibility}
                    onToggleLock={handleToggleLock}
                    onRenameLayer={handleRenameLayer}
                    onDuplicateLayer={(idx) => void handleDuplicateLayer(idx)}
                    onDeleteLayer={handleDeleteLayer}
                    onMoveLayer={handleMoveLayer}
                    onGroupSelected={handleGroupSelected}
                    onUngroupSelected={handleUngroupSelected}
                    canGroupSelected={canGroupSelected}
                    canUngroupSelected={canUngroupSelected}
                    canAlignSelected={canAlignSelected}
                    canDistributeSelected={canDistributeSelected}
                    onAlignLayers={handleAlignLayers}
                    onDistributeLayers={handleDistributeLayers}
                    selectedProps={selectedPropsForLayersPanel}
                    onChangeOpacity={handleChangeOpacity}
                    onChangeBlendMode={handleChangeBlendMode}
                    onChangeTextStyle={handleChangeTextStyle}
                    onChangeShapeStyle={handleChangeShapeStyle}
                    brushColor={brushColor}
                    brushSize={brushSize}
                    onChangeBrushColor={setBrushColor}
                    onChangeBrushSize={setBrushSize}
                    isBrushActive={activeTool === 'brush'}
                  />
                )}

                {inspectorTab === 'adjust' && (
                  <PhotoEditorAdjustmentsPanel
                    canAdjust={activeCanAdjust}
                    targetLabel={activeObject ? objectLabel(activeObject, layers.findIndex((l) => l.active)) : ''}
                    isAdjustmentLayer={activeIsAdjustment}
                    values={activeFilterValues}
                    onChangeControl={(key, value) => handleChangeFilterKey(key, value)}
                    onResetAll={handleResetAllAdjustments}
                    showBeforeAfter={showBeforeAfter}
                    onToggleBeforeAfter={() => setShowBeforeAfter((prev) => !prev)}
                  />
                )}

                {inspectorTab === 'effects' && (
                  <PhotoEditorEffectsPanel
                    canApplyPixelEffects={activeCanAdjust}
                    hasSelectedLayer={Boolean(activeObject)}
                    values={activeFilterValues}
                    onChangeFilter={handleChangeFilterKey}
                    onApplyPreset={handleApplyEffectPreset}
                    onResetEffects={handleResetAllAdjustments}
                    dropShadow={activeDropShadow}
                    onChangeDropShadow={handleChangeDropShadow}
                    border={activeBorder}
                    onChangeBorder={handleChangeBorder}
                  />
                )}

                {inspectorTab === 'mask' && (
                  <PhotoEditorMaskPanel
                    canMask={activeIsImage}
                    targetLabel={activeObject ? objectLabel(activeObject, layers.findIndex((l) => l.active)) : ''}
                    mask={activeMeta?.mask ?? null}
                    brushOptions={maskBrushOptions}
                    isMaskPainting={isMaskPaintMode}
                    showMaskOverlay={showMaskOverlay}
                    backgroundColor={backgroundColor}
                    onChangeBackgroundColor={handleChangeBackgroundColor}
                    onImportBackgroundImage={() => bgImageInputRef.current?.click()}
                    onRunColorBackdropRemoval={handleRunColorBackdropRemoval}
                    onRunNeuralBackgroundRemoval={() => void handleRunNeuralBackgroundRemoval()}
                    onCancelBackgroundRemoval={handleCancelBackgroundRemoval}
                    bgRemovalState={bgRemovalState}
                    onCreateMask={handleCreateMask}
                    onToggleMaskEnabled={handleToggleMaskEnabled}
                    onInvertMask={() => void handleInvertMask()}
                    onToggleMaskOverlay={() => setShowMaskOverlay((prev) => !prev)}
                    onChangeBrushOptions={(patch) => setMaskBrushOptions((prev) => ({ ...prev, ...patch }))}
                    onActivateMaskBrush={(mode) => {
                      setMaskBrushOptions((prev) => ({ ...prev, mode }));
                      setActiveTool(mode === 'erase' ? 'mask-erase' : 'mask-restore');
                    }}
                    onApplyGradientMask={handleApplyGradientMask}
                    onApplyMaskPermanently={() => void handleApplyMaskPermanently()}
                    onRemoveMask={handleRemoveMask}
                  />
                )}

                {inspectorTab === 'transform' && (
                  <PhotoEditorCropTransformPanel
                    canvasWidth={canvasWidth}
                    canvasHeight={canvasHeight}
                    originalCanvasWidth={originalCanvasSize.width}
                    originalCanvasHeight={originalCanvasSize.height}
                    backgroundColor={backgroundColor}
                    onChangeBackgroundColor={handleChangeBackgroundColor}
                    cropActive={cropActive}
                    cropAspectId={cropAspectId}
                    customRatioW={customRatioW}
                    customRatioH={customRatioH}
                    cropBox={cropBox}
                    onStartCrop={() => {
                      setCropBox(computeCropForAspect(cropAspectId));
                      setCropActive(true);
                      setActiveTool('crop');
                    }}
                    onCancelCrop={() => {
                      setCropActive(false);
                      setActiveTool('select');
                    }}
                    onChangeCropAspect={handleChangeCropAspect}
                    onChangeCropBox={(patch) => setCropBox((prev) => ({ ...prev, ...patch }))}
                    onApplyCrop={handleApplyCrop}
                    hasSelectedLayer={Boolean(activeObject) && !activeIsAdjustment}
                    layerAngle={Number(activeObject?.angle ?? 0)}
                    layerSkewX={Number(activeObject?.get('skewX') ?? 0)}
                    layerSkewY={Number(activeObject?.get('skewY') ?? 0)}
                    onRotateLayer={handleRotateLayer}
                    onFlipLayer={handleFlipLayer}
                    onChangePerspective={handleChangePerspective}
                    onResizeCanvas={handleResizeCanvas}
                  />
                )}
              </div>
            </aside>
          </div>
        )}

        {/* Bottom Contextual Status Bar */}
        {viewMode === 'editor' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono tabular-nums">
                Canvas: {canvasWidth} × {canvasHeight} px
              </span>
              <span className="font-mono tabular-nums">Zoom: {zoomPercent}%</span>
              <span>Layers: {layers.length}</span>
              <span>Tool: {activeTool}</span>
            </div>
            <div>
              Processed locally in your browser · Press <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900">?</kbd> for shortcuts
            </div>
          </div>
        )}
      </div>

      {/* Keyboard Shortcuts & Touch Gestures Modal */}
      <PhotoEditorShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Dedicated Export Modal */}
      {exportOpen && (
        <PhotoEditorExportPanel
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          canvasBackgroundColor={backgroundColor}
          svgEligibility={svgEligibility}
          isExporting={isExporting}
          lastExportSummary={lastExportSummary}
          onEstimateSize={handleEstimateExportSize}
          onExportRaster={handleExportRaster}
          onExportSvg={handleExportSvg}
          onExportProjectJson={(name) => void handleSaveProjectFile(name)}
          onCancelExport={handleCancelExport}
        />
      )}
    </div>
  );
};

export default PhotoEditorStudioTool;
