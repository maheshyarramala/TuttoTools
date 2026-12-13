import React, { useState } from 'react';
import {
  Check,
  Eraser,
  Eye,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Palette,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { ColorBackdropRemovalOptions } from '../../../services/image/photoEditorProUtils';
import type {
  LayerMaskConfig,
  MaskBrushOptions,
  MaskGradientType,
} from '../../../services/image/photoMaskService';

interface PhotoEditorMaskPanelProps {
  canMask: boolean;
  targetLabel: string;
  mask: LayerMaskConfig | null;
  brushOptions: MaskBrushOptions;
  isMaskPainting: boolean;
  showMaskOverlay: boolean;
  backgroundColor: string;
  onChangeBackgroundColor: (color: string) => void;
  onImportBackgroundImage?: () => void;
  onRunColorBackdropRemoval?: (options: ColorBackdropRemovalOptions) => void;
  onRunNeuralBackgroundRemoval?: () => void;
  onCancelBackgroundRemoval?: () => void;
  bgRemovalState?: { active: boolean; percent: number | null; message: string };
  onCreateMask: () => void;
  onToggleMaskEnabled: () => void;
  onInvertMask: () => void;
  onToggleMaskOverlay: () => void;
  onChangeBrushOptions: (patch: Partial<MaskBrushOptions>) => void;
  onActivateMaskBrush: (mode: 'erase' | 'restore') => void;
  onApplyGradientMask: (type: MaskGradientType) => void;
  onApplyMaskPermanently: () => void;
  onRemoveMask: () => void;
}

export const PhotoEditorMaskPanel: React.FC<PhotoEditorMaskPanelProps> = ({
  canMask,
  targetLabel,
  mask,
  brushOptions,
  isMaskPainting,
  showMaskOverlay,
  backgroundColor,
  onChangeBackgroundColor,
  onImportBackgroundImage,
  onRunColorBackdropRemoval,
  onRunNeuralBackgroundRemoval,
  onCancelBackgroundRemoval,
  bgRemovalState,
  onCreateMask,
  onToggleMaskEnabled,
  onInvertMask,
  onToggleMaskOverlay,
  onChangeBrushOptions,
  onActivateMaskBrush,
  onApplyGradientMask,
  onApplyMaskPermanently,
  onRemoveMask,
}) => {
  const [confirmAction, setConfirmAction] = useState<'apply' | 'remove' | null>(null);
  const [chromaUseAutoCorner, setChromaUseAutoCorner] = useState(true);
  const [chromaColor, setChromaColor] = useState('#ffffff');
  const [chromaTolerance, setChromaTolerance] = useState(28);
  const [chromaFeather, setChromaFeather] = useState(10);
  const [chromaEdgeOnly, setChromaEdgeOnly] = useState(true);

  const bgSwatches = ['transparent', '#ffffff', '#0f172a', '#2563eb', '#10b981', '#f59e0b', '#f43f5e'];

  const backgroundReplacementSection = (
    <section className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Palette className="h-3.5 w-3.5" aria-hidden="true" />
          Canvas Backdrop
        </h3>
        {onImportBackgroundImage && (
          <button
            type="button"
            onClick={onImportBackgroundImage}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ImagePlus className="h-3 w-3" aria-hidden="true" />
            BG Image
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {bgSwatches.map((swatch) => {
          const active = backgroundColor === swatch;
          const isTransparent = swatch === 'transparent';
          return (
            <button
              key={swatch}
              type="button"
              aria-label={isTransparent ? 'Transparent canvas background' : `Set background color ${swatch}`}
              aria-pressed={active}
              onClick={() => onChangeBackgroundColor(swatch)}
              style={
                isTransparent
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                      backgroundSize: '8px 8px',
                      backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
                    }
                  : { backgroundColor: swatch }
              }
              className={`h-7 w-7 rounded-md border transition-transform ${
                active
                  ? 'scale-105 border-blue-600 ring-2 ring-blue-500/40'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
          );
        })}
        <input
          type="color"
          aria-label="Custom backdrop color"
          value={backgroundColor === 'transparent' ? '#ffffff' : backgroundColor}
          onChange={(event) => onChangeBackgroundColor(event.target.value)}
          className="h-7 w-8 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
        />
      </div>
      <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
        Choose transparent checkerboard for alpha PNG/WebP export, a solid backdrop, or import a background image layer.
      </p>
    </section>
  );

  if (!canMask) {
    return (
      <div className="flex flex-col gap-3">
        {backgroundReplacementSection}
        <div className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          Select an image layer to remove its background or paint non-destructive layer masks. Original pixels are preserved until applied.
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-h-[30rem] flex-col gap-3 overflow-y-auto pr-0.5">
      {/* Background Removal Tools */}
      {(onRunColorBackdropRemoval || onRunNeuralBackgroundRemoval) && (
        <section className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
          <h3 className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            Background Removal (Local)
          </h3>

          {onRunNeuralBackgroundRemoval && (
            <div className="mb-2.5 rounded-md border border-indigo-200 bg-indigo-50/50 p-2 dark:border-indigo-900/50 dark:bg-indigo-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-indigo-950 dark:text-indigo-200">
                  Local Subject Cutout (ONNX)
                </span>
                {bgRemovalState?.active ? (
                  <button
                    type="button"
                    onClick={onCancelBackgroundRemoval}
                    className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRunNeuralBackgroundRemoval}
                    className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                  >
                    <Wand2 className="h-3 w-3" aria-hidden="true" />
                    Remove BG
                  </button>
                )}
              </div>
              {bgRemovalState?.active && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-indigo-800 dark:text-indigo-300">
                    <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden="true" />
                    <span className="truncate">{bgRemovalState.message}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/80 dark:bg-indigo-900/60">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{ width: `${bgRemovalState.percent ?? 35}%` }}
                    />
                  </div>
                </div>
              )}
              <p className="mt-1.5 text-[10px] leading-relaxed text-indigo-800/90 dark:text-indigo-300/90">
                Runs locally via WebAssembly (no uploads). First run caches open-source ONNX model assets (~40 MB) in your browser; requires sufficient device RAM.
              </p>
            </div>
          )}

          {onRunColorBackdropRemoval && (
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Instant Color / Backdrop Key
                </span>
                <button
                  type="button"
                  onClick={() => onRunColorBackdropRemoval({
                    targetColorHex: chromaUseAutoCorner ? undefined : chromaColor,
                    tolerance: chromaTolerance,
                    feather: chromaFeather,
                    edgeConnectedOnly: chromaEdgeOnly,
                  })}
                  className="rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  Key out BG
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={chromaUseAutoCorner}
                    onChange={(event) => setChromaUseAutoCorner(event.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  Auto corner sample
                </label>
                {!chromaUseAutoCorner && (
                  <input
                    type="color"
                    aria-label="Backdrop key color"
                    value={chromaColor}
                    onChange={(event) => setChromaColor(event.target.value)}
                    className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                  />
                )}
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={chromaEdgeOnly}
                    onChange={(event) => setChromaEdgeOnly(event.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  Outer edges only
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-0.5 text-[10px] text-slate-600 dark:text-slate-400">
                  <span>Tolerance ({chromaTolerance}%)</span>
                  <input
                    type="range"
                    aria-label="Backdrop color tolerance"
                    min={5}
                    max={85}
                    value={chromaTolerance}
                    onChange={(event) => setChromaTolerance(Number(event.target.value))}
                    className="accent-blue-600"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-[10px] text-slate-600 dark:text-slate-400">
                  <span>Feather ({chromaFeather}%)</span>
                  <input
                    type="range"
                    aria-label="Backdrop edge feather"
                    min={0}
                    max={30}
                    value={chromaFeather}
                    onChange={(event) => setChromaFeather(Number(event.target.value))}
                    className="accent-blue-600"
                  />
                </label>
              </div>
            </div>
          )}
        </section>
      )}

      {backgroundReplacementSection}

      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {targetLabel}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {mask
                ? mask.enabled
                  ? 'Non-destructive layer mask active'
                  : 'Layer mask paused (hidden)'
                : 'No mask attached yet'}
            </div>
          </div>
          {!mask && (
            <button
              type="button"
              onClick={onCreateMask}
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add mask
            </button>
          )}
        </div>
      </div>

      {mask && (
        <>
          {/* Mask Controls */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              aria-pressed={mask.enabled}
              onClick={onToggleMaskEnabled}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                mask.enabled
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {mask.enabled ? 'Disable mask' : 'Enable mask'}
            </button>

            <button
              type="button"
              onClick={onInvertMask}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
              Invert mask
            </button>

            <button
              type="button"
              aria-pressed={showMaskOverlay}
              onClick={onToggleMaskOverlay}
              className={`col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                showMaskOverlay
                  ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {showMaskOverlay ? 'Hide rubylith mask preview' : 'Preview mask overlay (Rubylith)'}
            </button>
          </div>

          {/* Brush Painting */}
          <section className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Mask Brush (Paint on Canvas)
            </h3>
            <div className="mb-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={isMaskPainting && brushOptions.mode === 'erase'}
                onClick={() => onActivateMaskBrush('erase')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium ${
                  isMaskPainting && brushOptions.mode === 'erase'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Hide (Black)
              </button>
              <button
                type="button"
                aria-pressed={isMaskPainting && brushOptions.mode === 'restore'}
                onClick={() => onActivateMaskBrush('restore')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium ${
                  isMaskPainting && brushOptions.mode === 'restore'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Reveal (White)
              </button>
            </div>

            <div className="space-y-2">
              <label className="flex flex-col gap-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Brush Size</span>
                  <span className="font-mono tabular-nums">{brushOptions.size}px</span>
                </div>
                <input
                  type="range"
                  aria-label="Mask brush size"
                  min={4}
                  max={240}
                  value={brushOptions.size}
                  onChange={(event) => onChangeBrushOptions({ size: Number(event.target.value) })}
                  className="accent-blue-600"
                />
              </label>

              <label className="flex flex-col gap-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Hardness</span>
                  <span className="font-mono tabular-nums">{Math.round(brushOptions.hardness * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Mask brush hardness"
                  min={0}
                  max={100}
                  value={Math.round(brushOptions.hardness * 100)}
                  onChange={(event) => onChangeBrushOptions({ hardness: Number(event.target.value) / 100 })}
                  className="accent-blue-600"
                />
              </label>

              <label className="flex flex-col gap-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Brush Opacity</span>
                  <span className="font-mono tabular-nums">{Math.round(brushOptions.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Mask brush opacity"
                  min={5}
                  max={100}
                  value={Math.round(brushOptions.opacity * 100)}
                  onChange={(event) => onChangeBrushOptions({ opacity: Number(event.target.value) / 100 })}
                  className="accent-blue-600"
                />
              </label>
            </div>
          </section>

          {/* Gradient Masks */}
          <section className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Gradient Mask Presets
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'linear-horizontal', label: 'Linear Horizontal' },
                  { id: 'linear-vertical', label: 'Linear Vertical' },
                  { id: 'radial-center', label: 'Radial Spotlight' },
                  { id: 'radial-vignette', label: 'Radial Edge Fade' },
                ] as const
              ).map((grad) => (
                <button
                  key={grad.id}
                  type="button"
                  onClick={() => onApplyGradientMask(grad.id)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {grad.label}
                </button>
              ))}
            </div>
          </section>

          {/* Destructive Mask Actions with Confirmation */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setConfirmAction(confirmAction === 'apply' ? null : 'apply')}
              className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Apply mask
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(confirmAction === 'remove' ? null : 'remove')}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove mask
            </button>
          </div>

          {confirmAction && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/40">
              <p className="mb-2 text-amber-900 dark:text-amber-200">
                {confirmAction === 'apply'
                  ? 'Baking this mask permanently clips hidden pixels into the layer source. Continue?'
                  : 'Remove the mask and restore full layer visibility?'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const action = confirmAction;
                    setConfirmAction(null);
                    if (action === 'apply') onApplyMaskPermanently();
                    else onRemoveMask();
                  }}
                  className="inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
