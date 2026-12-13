import { Crop } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSingleImageSource } from '../../hooks/useSingleImageSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { cropImage, type CropRect } from '../../services/image/imageTransforms';
import {
  getSupportedExportFormats,
  SINGLE_IMAGE_VALIDATION,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

interface AspectPreset {
  id: string;
  label: string;
  ratio: number | null; // width / height, null = free
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: 'Square (1:1)', ratio: 1 },
  { id: '4:5', label: 'Portrait (4:5)', ratio: 4 / 5 },
  { id: '9:16', label: 'Vertical (9:16)', ratio: 9 / 16 },
  { id: '16:9', label: 'Landscape (16:9)', ratio: 16 / 9 },
  { id: '4:3', label: 'Classic (4:3)', ratio: 4 / 3 },
  { id: '3:2', label: 'Photo (3:2)', ratio: 3 / 2 },
];

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

function fitRectWithAspect(
  imgW: number,
  imgH: number,
  ratio: number | null,
): NormalizedRect {
  if (!ratio || imgW <= 0 || imgH <= 0) {
    return { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
  }
  const maxPxW = imgW * 0.85;
  const maxPxH = imgH * 0.85;
  let pxW = maxPxW;
  let pxH = pxW / ratio;
  if (pxH > maxPxH) {
    pxH = maxPxH;
    pxW = pxH * ratio;
  }
  const w = Math.min(1, pxW / imgW);
  const h = Math.min(1, pxH / imgH);
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  };
}

export default function ImageCropperTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const [presetId, setPresetId] = useState<string>('free');
  const [normRect, setNormRect] = useState<NormalizedRect>({
    x: 0.1,
    y: 0.1,
    w: 0.8,
    h: 0.8,
  });
  const [outputMime, setOutputMime] = useState<SupportedExportMime>('image/png');
  const [quality, setQuality] = useState<number>(92);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startRect: NormalizedRect;
    stageWidth: number;
    stageHeight: number;
  } | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_IMAGE_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const source = useSingleImageSource(activeFile);
  const activePreset = ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0];
  const selectedFormat = formats.find((f) => f.mime === outputMime) ?? formats[0];

  const pixelRect: CropRect = useMemo(() => {
    if (source.width <= 0 || source.height <= 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }
    const x = Math.max(0, Math.min(source.width - 1, Math.round(normRect.x * source.width)));
    const y = Math.max(0, Math.min(source.height - 1, Math.round(normRect.y * source.height)));
    const width = Math.max(
      1,
      Math.min(source.width - x, Math.round(normRect.w * source.width)),
    );
    const height = Math.max(
      1,
      Math.min(source.height - y, Math.round(normRect.h * source.height)),
    );
    return { x, y, width, height };
  }, [source.width, source.height, normRect]);

  const handleSelectPreset = (nextId: string) => {
    setPresetId(nextId);
    const preset = ASPECT_PRESETS.find((p) => p.id === nextId);
    if (preset && source.width > 0 && source.height > 0) {
      setNormRect(fitRectWithAspect(source.width, source.height, preset.ratio));
    }
  };

  const handlePixelInputChange = (field: keyof CropRect, rawValue: string) => {
    if (source.width <= 0 || source.height <= 0) return;
    const val = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(val)) return;

    const next = { ...pixelRect, [field]: Math.max(field === 'width' || field === 'height' ? 1 : 0, val) };
    const clampedX = Math.max(0, Math.min(source.width - 1, next.x));
    const clampedY = Math.max(0, Math.min(source.height - 1, next.y));
    const clampedW = Math.max(1, Math.min(source.width - clampedX, next.width));
    const clampedH = Math.max(1, Math.min(source.height - clampedY, next.height));

    setPresetId('free');
    setNormRect({
      x: clampedX / source.width,
      y: clampedY / source.height,
      w: clampedW / source.width,
      h: clampedH / source.height,
    });
  };

  const startDrag = (handle: DragHandle, e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: normRect,
      stageWidth: bounds.width,
      stageHeight: bounds.height,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();

    const dx = (e.clientX - drag.startClientX) / drag.stageWidth;
    const dy = (e.clientY - drag.startClientY) / drag.stageHeight;
    const minSize = 0.05;
    const s = drag.startRect;

    if (drag.handle === 'move') {
      const nextX = Math.max(0, Math.min(1 - s.w, s.x + dx));
      const nextY = Math.max(0, Math.min(1 - s.h, s.y + dy));
      setNormRect({ ...s, x: nextX, y: nextY });
      return;
    }

    let x = s.x;
    let y = s.y;
    let w = s.w;
    let h = s.h;

    if (drag.handle === 'se') {
      w = Math.max(minSize, Math.min(1 - s.x, s.w + dx));
      h = Math.max(minSize, Math.min(1 - s.y, s.h + dy));
    } else if (drag.handle === 'sw') {
      const newX = Math.max(0, Math.min(s.x + s.w - minSize, s.x + dx));
      w = s.x + s.w - newX;
      x = newX;
      h = Math.max(minSize, Math.min(1 - s.y, s.h + dy));
    } else if (drag.handle === 'ne') {
      w = Math.max(minSize, Math.min(1 - s.x, s.w + dx));
      const newY = Math.max(0, Math.min(s.y + s.h - minSize, s.y + dy));
      h = s.y + s.h - newY;
      y = newY;
    } else if (drag.handle === 'nw') {
      const newX = Math.max(0, Math.min(s.x + s.w - minSize, s.x + dx));
      const newY = Math.max(0, Math.min(s.y + s.h - minSize, s.y + dy));
      w = s.x + s.w - newX;
      h = s.y + s.h - newY;
      x = newX;
      y = newY;
    }

    // Lock aspect ratio if a preset is active
    if (activePreset.ratio && source.width > 0 && source.height > 0) {
      const imgAspect = source.width / source.height;
      const desiredNormH = (w * imgAspect) / activePreset.ratio;
      if (y + desiredNormH <= 1 && desiredNormH >= minSize) {
        h = desiredNormH;
      } else {
        const clampedH = Math.max(minSize, Math.min(1 - y, h));
        const desiredNormW = (clampedH * activePreset.ratio) / imgAspect;
        if (x + desiredNormW <= 1 && desiredNormW >= minSize) {
          h = clampedH;
          w = desiredNormW;
        }
      }
    }

    setNormRect({ x, y, w, h });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleCrop = () => {
    if (!activeFile || source.width <= 0 || source.height <= 0) return;

    void lifecycle.startProcessing(async ({ reportProgress }) => {
      reportProgress({ message: 'Cropping image pixels...', percent: 35 });

      const cropped = await cropImage(activeFile.file, {
        rect: pixelRect,
        outputMime,
        quality: quality / 100,
      });

      reportProgress({ message: 'Crop complete.', percent: 100 });

      return [
        createBlobOutput(cropped.blob, {
          label: `Cropped Image (${cropped.width}×${cropped.height})`,
          fileName: generateOutputFilename(
            activeFile.name,
            `cropped-${cropped.width}x${cropped.height}`,
            cropped.extension,
          ),
          mimeType: cropped.mimeType,
          kind: 'image',
          metadata: {
            'Crop Box': `X:${pixelRect.x}, Y:${pixelRect.y}`,
            Output: `${cropped.width} × ${cropped.height} px`,
            Size: formatFileSize(cropped.sizeBytes),
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPresetId('free');
    setNormRect({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPresetId('free');
          setNormRect({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={() => handleReset()}
        onClearAll={handleReset}
        validationRules={SINGLE_IMAGE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select an image to crop"
        description="Drag the crop frame or resize its corners with mouse or touch."
      />

      {source.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {source.error}
        </div>
      )}

      {source.previewUrl && activeFile && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
              <Crop className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Interactive Crop Area
            </span>
            <span>
              Original: {source.width} × {source.height} px · Selection:{' '}
              <strong className="text-indigo-700 dark:text-indigo-400">
                {pixelRect.width} × {pixelRect.height} px
              </strong>
            </span>
          </div>

          <div className="flex justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-950/90 p-3 dark:border-slate-700">
            <div
              ref={stageRef}
              className="relative inline-block max-h-[420px] select-none touch-none"
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <img
                src={source.previewUrl}
                alt={`Crop canvas for ${activeFile.name}`}
                draggable={false}
                className="block max-h-[400px] max-w-full object-contain pointer-events-none"
              />

              {/* Darkened outside scrim using CSS box-shadow around the crop frame */}
              <div
                role="region"
                aria-label="Draggable crop selection box"
                tabIndex={0}
                onPointerDown={(e) => startDrag('move', e)}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 0.05 : 0.01;
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setNormRect((prev) => ({ ...prev, x: Math.max(0, prev.x - step) }));
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setNormRect((prev) => ({ ...prev, x: Math.min(1 - prev.w, prev.x + step) }));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setNormRect((prev) => ({ ...prev, y: Math.max(0, prev.y - step) }));
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setNormRect((prev) => ({ ...prev, y: Math.min(1 - prev.h, prev.y + step) }));
                  }
                }}
                style={{
                  left: `${normRect.x * 100}%`,
                  top: `${normRect.y * 100}%`,
                  width: `${normRect.w * 100}%`,
                  height: `${normRect.h * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)',
                }}
                className="absolute cursor-move border-2 border-white touch-none focus-visible:outline-2 focus-visible:outline-indigo-400"
              >
                {/* Subtle rule-of-thirds grid */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-white/30" />
                  <div className="border-r border-b border-white/30" />
                  <div className="border-b border-white/30" />
                  <div className="border-r border-b border-white/30" />
                  <div className="border-r border-b border-white/30" />
                  <div className="border-b border-white/30" />
                  <div className="border-r border-white/30" />
                  <div className="border-r border-white/30" />
                  <div />
                </div>

                {/* Corner handles with WCAG 2.2 AA 44x44 touch targets and keyboard resizing */}
                {(
                  [
                    { handle: 'nw', pos: '-top-5 -left-5 cursor-nwse-resize', label: 'Resize top-left corner' },
                    { handle: 'ne', pos: '-top-5 -right-5 cursor-nesw-resize', label: 'Resize top-right corner' },
                    { handle: 'sw', pos: '-bottom-5 -left-5 cursor-nesw-resize', label: 'Resize bottom-left corner' },
                    { handle: 'se', pos: '-bottom-5 -right-5 cursor-nwse-resize', label: 'Resize bottom-right corner' },
                  ] as const
                ).map((corner) => (
                  <div
                    key={corner.handle}
                    role="slider"
                    aria-label={corner.label}
                    aria-valuemin={1}
                    aria-valuemax={Math.max(1, source.width)}
                    aria-valuenow={pixelRect.width}
                    aria-valuetext={`${pixelRect.width} by ${pixelRect.height} pixels`}
                    tabIndex={0}
                    onPointerDown={(e) => startDrag(corner.handle, e)}
                    onKeyDown={(e) => {
                      const delta = e.shiftKey ? 0.05 : 0.015;
                      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        e.stopPropagation();
                        setNormRect((prev) => ({
                          ...prev,
                          w: Math.min(1 - prev.x, prev.w + delta),
                          h: Math.min(1 - prev.y, prev.h + delta),
                        }));
                      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        e.stopPropagation();
                        setNormRect((prev) => ({
                          ...prev,
                          w: Math.max(0.08, prev.w - delta),
                          h: Math.max(0.08, prev.h - delta),
                        }));
                      }
                    }}
                    className={`absolute ${corner.pos} flex h-11 w-11 items-center justify-center touch-none`}
                  >
                    <span className="h-4 w-4 rounded-sm border-2 border-indigo-700 bg-white shadow-sm" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Aspect Ratio Presets
        </h2>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {ASPECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                presetId === preset.id
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Exact Crop Coordinates (px)
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="crop-x" className="block text-[11px] text-slate-500 dark:text-slate-400">
              Left (X)
            </label>
            <input
              id="crop-x"
              type="number"
              min={0}
              max={Math.max(0, source.width - 1)}
              disabled={source.width <= 0}
              value={pixelRect.x}
              onChange={(e) => handlePixelInputChange('x', e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm tabular-nums text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="crop-y" className="block text-[11px] text-slate-500 dark:text-slate-400">
              Top (Y)
            </label>
            <input
              id="crop-y"
              type="number"
              min={0}
              max={Math.max(0, source.height - 1)}
              disabled={source.height <= 0}
              value={pixelRect.y}
              onChange={(e) => handlePixelInputChange('y', e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm tabular-nums text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="crop-w" className="block text-[11px] text-slate-500 dark:text-slate-400">
              Width
            </label>
            <input
              id="crop-w"
              type="number"
              min={1}
              max={Math.max(1, source.width)}
              disabled={source.width <= 0}
              value={pixelRect.width}
              onChange={(e) => handlePixelInputChange('width', e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm tabular-nums text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="crop-h" className="block text-[11px] text-slate-500 dark:text-slate-400">
              Height
            </label>
            <input
              id="crop-h"
              type="number"
              min={1}
              max={Math.max(1, source.height)}
              disabled={source.height <= 0}
              value={pixelRect.height}
              onChange={(e) => handlePixelInputChange('height', e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm tabular-nums text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <label
          htmlFor="crop-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output Format
        </label>
        <select
          id="crop-format"
          value={outputMime}
          onChange={(e) => setOutputMime(e.target.value as SupportedExportMime)}
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {formats.map((fmt) => (
            <option key={fmt.mime} value={fmt.mime} disabled={!fmt.supportedByBrowser}>
              {fmt.label}
              {!fmt.supportedByBrowser ? ' (Unsupported)' : ''}
            </option>
          ))}
        </select>

        {selectedFormat.supportsQuality && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <label htmlFor="crop-quality">Export Quality</label>
              <span className="font-mono tabular-nums">{quality}%</span>
            </div>
            <input
              id="crop-quality"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel="Crop & Export Image"
      primaryActionDisabled={!activeFile || source.width <= 0 || source.loading}
      supportsCancel={false}
      supportsZipDownload={false}
      onPrimaryAction={handleCrop}
      onRetry={handleCrop}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
