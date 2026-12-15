import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  RotateCcw,
  Trash2,
  Undo2,
  Redo2,
  Lock,
} from 'lucide-react';
import {
  hitTestTopLayer,
  hitTestTransformHandle,
  preloadDocumentImages,
  renderThumbnailToContext,
  type ImageElementCache,
} from '../../../services/image/thumbnail/thumbnailRenderer';
import {
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
  type SelectedLayerTarget,
  type ThumbnailDocument,
  type ThumbnailLayer,
  type TransformHandle,
} from '../../../services/image/thumbnail/thumbnailTypes';

interface ThumbnailCanvasStageProps {
  doc: ThumbnailDocument;
  selectedTarget: SelectedLayerTarget;
  showSafeZones: boolean;
  canUndo: boolean;
  canRedo: boolean;
  imageCache: ImageElementCache;
  onSelectTarget: (target: SelectedLayerTarget) => void;
  onUpdateLayerLive: (layerId: string, patch: Partial<ThumbnailLayer>) => void;
  onCommitHistory: () => void;
  onToggleSafeZones: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onResetDesign: () => void;
}

interface DragGesture {
  mode: 'move' | 'resize' | 'rotate';
  layerId: string;
  handle?: TransformHandle;
  startPointerX: number;
  startPointerY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  origRotation: number;
  preserveAspect: boolean;
  moved: boolean;
}

interface PinchGesture {
  layerId: string;
  startDist: number;
  startAngle: number;
  origW: number;
  origH: number;
  origRotation: number;
  moved: boolean;
}

function snapAngle(deg: number): number {
  const normalized = ((deg + 180) % 360 + 360) % 360 - 180;
  const targets = [-180, -90, -45, 0, 45, 90, 180];
  for (const t of targets) {
    if (Math.abs(normalized - t) <= 3.5) return t;
  }
  return Math.round(normalized);
}

export default function ThumbnailCanvasStage({
  doc,
  selectedTarget,
  showSafeZones,
  canUndo,
  canRedo,
  imageCache,
  onSelectTarget,
  onUpdateLayerLive,
  onCommitHistory,
  onToggleSafeZones,
  onUndo,
  onRedo,
  onDuplicateSelected,
  onDeleteSelected,
  onResetDesign,
}: ThumbnailCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragGesture | null>(null);
  const pinchRef = useRef<PinchGesture | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const [renderTick, setRenderTick] = useState(0);

  const selectedLayer =
    selectedTarget && selectedTarget !== 'background'
      ? doc.layers.find((l) => l.id === selectedTarget) ?? null
      : null;

  // Preload photographic background & subject PNGs into cache, then trigger repaint
  useEffect(() => {
    let cancelled = false;
    void preloadDocumentImages(doc, imageCache).then(() => {
      if (!cancelled) {
        setRenderTick((t) => t + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [doc, imageCache]);

  // Render full-resolution 1280x720 canvas preview whenever doc, selection, or loaded images change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderThumbnailToContext(ctx, doc, imageCache, {
      selectedTarget,
      showSelectionOverlay: true,
      showSafeZones,
    });
  }, [doc, selectedTarget, showSafeZones, imageCache, renderTick]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * THUMBNAIL_WIDTH,
      y: ((clientY - rect.top) / rect.height) * THUMBNAIL_HEIGHT,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    activePointersRef.current.set(e.pointerId, pt);
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic test environments
      }
    }

    // Two-finger mobile pinch-to-resize & rotate
    if (activePointersRef.current.size === 2 && selectedLayer && !selectedLayer.locked) {
      const pts = Array.from(activePointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      dragRef.current = null;
      pinchRef.current = {
        layerId: selectedLayer.id,
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startAngle: Math.atan2(dy, dx),
        origW: selectedLayer.width,
        origH: selectedLayer.height,
        origRotation: selectedLayer.rotation,
        moved: false,
      };
      return;
    }

    // Check transform handles on currently selected layer first
    if (selectedLayer && !selectedLayer.locked) {
      const handle = hitTestTransformHandle(pt.x, pt.y, selectedLayer);
      if (handle) {
        dragRef.current = {
          mode: handle === 'rotate' ? 'rotate' : 'resize',
          layerId: selectedLayer.id,
          handle,
          startPointerX: pt.x,
          startPointerY: pt.y,
          origX: selectedLayer.x,
          origY: selectedLayer.y,
          origW: selectedLayer.width,
          origH: selectedLayer.height,
          origRotation: selectedLayer.rotation,
          preserveAspect: selectedLayer.type === 'subject',
          moved: false,
        };
        return;
      }
    }

    // Hit-test topmost visible layer
    const hit = hitTestTopLayer(pt.x, pt.y, doc.layers);
    if (hit) {
      onSelectTarget(hit.id);
      if (!hit.locked) {
        dragRef.current = {
          mode: 'move',
          layerId: hit.id,
          startPointerX: pt.x,
          startPointerY: pt.y,
          origX: hit.x,
          origY: hit.y,
          origW: hit.width,
          origH: hit.height,
          origRotation: hit.rotation,
          preserveAspect: hit.type === 'subject',
          moved: false,
        };
      }
    } else {
      onSelectTarget('background');
      dragRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, pt);
    }

    // Handle active 2-finger touch pinch & rotate
    if (pinchRef.current && activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      const scale = Math.max(0.25, Math.min(3, dist / pinchRef.current.startDist));
      const deltaDeg = ((angle - pinchRef.current.startAngle) * 180) / Math.PI;
      pinchRef.current.moved = true;
      onUpdateLayerLive(pinchRef.current.layerId, {
        width: Math.max(48, Math.round(pinchRef.current.origW * scale)),
        height: Math.max(36, Math.round(pinchRef.current.origH * scale)),
        rotation: snapAngle(pinchRef.current.origRotation + deltaDeg),
      });
      return;
    }

    const gesture = dragRef.current;
    if (!gesture) return;

    if (gesture.mode === 'move') {
      const dx = pt.x - gesture.startPointerX;
      const dy = pt.y - gesture.startPointerY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        gesture.moved = true;
      }
      onUpdateLayerLive(gesture.layerId, {
        x: Math.round(Math.max(-200, Math.min(THUMBNAIL_WIDTH + 200, gesture.origX + dx))),
        y: Math.round(Math.max(-200, Math.min(THUMBNAIL_HEIGHT + 200, gesture.origY + dy))),
      });
    } else if (gesture.mode === 'rotate') {
      const angleRad = Math.atan2(pt.y - gesture.origY, pt.x - gesture.origX);
      const deg = (angleRad * 180) / Math.PI + 90;
      gesture.moved = true;
      onUpdateLayerLive(gesture.layerId, {
        rotation: snapAngle(deg),
      });
    } else if (gesture.mode === 'resize') {
      const startDist = Math.max(
        20,
        Math.hypot(gesture.startPointerX - gesture.origX, gesture.startPointerY - gesture.origY),
      );
      const currDist = Math.max(18, Math.hypot(pt.x - gesture.origX, pt.y - gesture.origY));
      const scale = Math.max(0.2, Math.min(3.5, currDist / startDist));
      gesture.moved = true;

      if (gesture.preserveAspect) {
        onUpdateLayerLive(gesture.layerId, {
          width: Math.max(56, Math.round(gesture.origW * scale)),
          height: Math.max(56, Math.round(gesture.origH * scale)),
        });
      } else {
        const dx = Math.abs(pt.x - gesture.origX) * 2;
        const dy = Math.abs(pt.y - gesture.origY) * 2;
        onUpdateLayerLive(gesture.layerId, {
          width: Math.max(72, Math.round(Math.min(1240, dx))),
          height: Math.max(36, Math.round(Math.min(680, dy))),
        });
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    const canvas = canvasRef.current;
    if (canvas && typeof canvas.releasePointerCapture === 'function') {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }
    }

    if (pinchRef.current && activePointersRef.current.size < 2) {
      if (pinchRef.current.moved) {
        onCommitHistory();
      }
      pinchRef.current = null;
    }

    if (dragRef.current) {
      if (dragRef.current.moved) {
        onCommitHistory();
      }
      dragRef.current = null;
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Canvas Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>
          <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedLayer}
            title="Duplicate selected layer"
            aria-label="Duplicate layer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Copy className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Duplicate</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedLayer || selectedLayer.locked}
            title="Delete selected layer"
            aria-label="Delete selected layer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Delete</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSafeZones}
            aria-pressed={showSafeZones}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              showSafeZones
                ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/60 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {showSafeZones ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>Safe Zones</span>
          </button>
          <button
            type="button"
            onClick={onResetDesign}
            title="Reset template to defaults"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Live 16:9 Interactive Canvas Container */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-300 bg-slate-950 shadow-sm dark:border-slate-700">
        <canvas
          ref={canvasRef}
          width={THUMBNAIL_WIDTH}
          height={THUMBNAIL_HEIGHT}
          aria-label="YouTube thumbnail live 1280 by 720 editable canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          className="block aspect-video w-full cursor-move touch-none select-none"
        />
      </div>

      {/* Clean unboxed footer hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <span>
          1280 × 720 HD (16:9) ·{' '}
          {selectedTarget === 'background'
            ? 'Selected: Background'
            : selectedLayer
              ? `Selected: ${selectedLayer.name}`
              : 'Tap any layer to edit'}
          {selectedLayer?.locked ? (
            <span className="ml-1.5 inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
              <Lock className="h-3 w-3" /> Locked
            </span>
          ) : null}
        </span>
        <span className="hidden sm:inline">
          Drag to move · Corner dots resize · Top dot rotates · Pinch on touch
        </span>
      </div>
    </div>
  );
}
