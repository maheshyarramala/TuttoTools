import { AlertCircle, Link2, Unlink2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSingleImageSource } from '../../hooks/useSingleImageSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { yieldToMainThread } from '../../services/image/imageCanvas';
import {
  computeTargetResizeDimensions,
  resizeImage,
} from '../../services/image/imageTransforms';
import {
  getSupportedExportFormats,
  MAX_SAFE_IMAGE_DIMENSION,
  MULTI_IMAGE_VALIDATION,
  validateOutputDimensions,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

interface DimensionPreset {
  label: string;
  group: 'social' | 'standard';
  width: number;
  height: number;
}

const DIMENSION_PRESETS: DimensionPreset[] = [
  { label: 'Instagram Post (1080×1080)', group: 'social', width: 1080, height: 1080 },
  { label: 'Instagram Story / Reel (1080×1920)', group: 'social', width: 1080, height: 1920 },
  { label: 'YouTube Thumbnail (1280×720)', group: 'social', width: 1280, height: 720 },
  { label: 'Facebook Cover (820×312)', group: 'social', width: 820, height: 312 },
  { label: 'X / Twitter Header (1500×500)', group: 'social', width: 1500, height: 500 },
  { label: 'LinkedIn Banner (1584×396)', group: 'social', width: 1584, height: 396 },
  { label: 'WhatsApp DP (500×500)', group: 'social', width: 500, height: 500 },
  { label: 'Full HD (1920×1080)', group: 'standard', width: 1920, height: 1080 },
  { label: 'HD (1280×720)', group: 'standard', width: 1280, height: 720 },
  { label: 'Avatar (512×512)', group: 'standard', width: 512, height: 512 },
  { label: 'Thumb (640×360)', group: 'standard', width: 640, height: 360 },
];

export default function ImageResizerTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const [mode, setMode] = useState<'dimensions' | 'percentage'>('dimensions');
  const [widthInput, setWidthInput] = useState<string>('1280');
  const [heightInput, setHeightInput] = useState<string>('720');
  const [percentage, setPercentage] = useState<number>(50);
  const [maintainAspectRatio, setMaintainAspectRatio] = useState<boolean>(true);
  const [outputMime, setOutputMime] = useState<SupportedExportMime>('image/png');
  const [quality, setQuality] = useState<number>(90);

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_IMAGE_VALIDATION,
    multiple: true,
  });

  const firstFile = lifecycle.files[0];
  const firstSource = useSingleImageSource(firstFile);
  const selectedFormat = formats.find((f) => f.mime === outputMime) ?? formats[0];

  const parsedWidth = Number.parseInt(widthInput, 10);
  const parsedHeight = Number.parseInt(heightInput, 10);

  const handleWidthChange = (raw: string) => {
    setWidthInput(raw);
    const nextW = Number.parseInt(raw, 10);
    if (
      maintainAspectRatio &&
      firstSource.width > 0 &&
      firstSource.height > 0 &&
      Number.isFinite(nextW) &&
      nextW > 0
    ) {
      const nextH = Math.max(1, Math.round((nextW * firstSource.height) / firstSource.width));
      setHeightInput(String(nextH));
    }
  };

  const handleHeightChange = (raw: string) => {
    setHeightInput(raw);
    const nextH = Number.parseInt(raw, 10);
    if (
      maintainAspectRatio &&
      firstSource.width > 0 &&
      firstSource.height > 0 &&
      Number.isFinite(nextH) &&
      nextH > 0
    ) {
      const nextW = Math.max(1, Math.round((nextH * firstSource.width) / firstSource.height));
      setWidthInput(String(nextW));
    }
  };

  const applyPreset = (preset: DimensionPreset) => {
    setMode('dimensions');
    setWidthInput(String(preset.width));
    setHeightInput(String(preset.height));
  };

  const previewDimensions = useMemo(() => {
    if (firstSource.width <= 0 || firstSource.height <= 0) return null;
    return computeTargetResizeDimensions(firstSource.width, firstSource.height, {
      mode,
      width: Number.isFinite(parsedWidth) && parsedWidth > 0 ? parsedWidth : undefined,
      height: Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : undefined,
      percentage,
      maintainAspectRatio,
    });
  }, [
    firstSource.width,
    firstSource.height,
    mode,
    parsedWidth,
    parsedHeight,
    percentage,
    maintainAspectRatio,
  ]);

  const dimensionValidation = useMemo(() => {
    if (mode === 'percentage') {
      if (percentage < 1 || percentage > 400) {
        return { valid: false, error: 'Percentage scale must be between 1% and 400%.' };
      }
      if (previewDimensions) {
        return validateOutputDimensions(previewDimensions.width, previewDimensions.height);
      }
      return { valid: true };
    }

    const w = Number.isFinite(parsedWidth) ? parsedWidth : 0;
    const h = Number.isFinite(parsedHeight) ? parsedHeight : 0;
    if (w <= 0 && h <= 0) {
      return { valid: false, error: 'Enter at least a valid width or height in pixels.' };
    }
    if (w > 0 && h > 0) {
      return validateOutputDimensions(w, h);
    }
    if (w > MAX_SAFE_IMAGE_DIMENSION || h > MAX_SAFE_IMAGE_DIMENSION) {
      return {
        valid: false,
        error: `Dimensions cannot exceed ${MAX_SAFE_IMAGE_DIMENSION}px on either side.`,
      };
    }
    if (previewDimensions) {
      return validateOutputDimensions(previewDimensions.width, previewDimensions.height);
    }
    return { valid: true };
  }, [mode, percentage, parsedWidth, parsedHeight, previewDimensions]);

  const handleResize = () => {
    if (lifecycle.files.length === 0 || !dimensionValidation.valid) return;
    const batch = [...lifecycle.files];

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const outputs = [];

      for (let i = 0; i < batch.length; i += 1) {
        if (signal.aborted) {
          throw new DOMException('Resizing cancelled.', 'AbortError');
        }
        const item = batch[i];
        reportProgress({
          message: `Resizing ${item.name} (${i + 1} of ${batch.length})...`,
          percent: Math.round((i / batch.length) * 100),
        });

        const resized = await resizeImage(item.file, {
          mode,
          width: Number.isFinite(parsedWidth) && parsedWidth > 0 ? parsedWidth : undefined,
          height: Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : undefined,
          percentage,
          maintainAspectRatio,
          outputMime,
          quality: quality / 100,
        });

        outputs.push(
          createBlobOutput(resized.blob, {
            label: `${item.name} (${resized.width}×${resized.height})`,
            fileName: generateOutputFilename(
              item.name,
              `${resized.width}x${resized.height}`,
              resized.extension,
            ),
            mimeType: resized.mimeType,
            kind: 'image',
            metadata: {
              Original: `${resized.sourceWidth} × ${resized.sourceHeight} px`,
              Resized: `${resized.width} × ${resized.height} px`,
              Size: formatFileSize(resized.sizeBytes),
            },
          }),
        );

        await yieldToMainThread();
      }

      reportProgress({
        message: `Resized ${batch.length} image${batch.length === 1 ? '' : 's'}.`,
        percent: 100,
      });

      return outputs;
    });
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={lifecycle.resetWorkspace}
        validationRules={MULTI_IMAGE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={true}
        isValidating={lifecycle.status === 'validating'}
        title="Drop images to resize"
        description="Upload a single image or a batch of up to 25 images. Supports PNG, JPEG, WebP, AVIF, GIF, BMP, and SVG."
      />

      {firstSource.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {firstSource.error}
        </div>
      )}

      {firstSource.previewUrl && firstFile && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Preview{lifecycle.files.length > 1 ? ` (First of ${lifecycle.files.length})` : ''}:{' '}
              {firstFile.name}
            </span>
            <span>
              Original: {firstSource.width} × {firstSource.height} px
              {previewDimensions && (
                <>
                  {' · '}Target:{' '}
                  <strong className="text-indigo-700 dark:text-indigo-400">
                    {previewDimensions.width} × {previewDimensions.height} px
                  </strong>
                </>
              )}
            </span>
          </div>
          <div className="mt-3 flex h-60 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
            <img
              src={firstSource.previewUrl}
              alt={`Source preview of ${firstFile.name}`}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Resize Options
        </h2>
        <div className="mt-3 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setMode('dimensions')}
            className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
              mode === 'dimensions'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            By Pixels
          </button>
          <button
            type="button"
            onClick={() => setMode('percentage')}
            className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
              mode === 'percentage'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            By Percentage
          </button>
        </div>
      </div>

      {mode === 'dimensions' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="resize-width"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Width (px)
              </label>
              <input
                id="resize-width"
                type="number"
                min={1}
                max={MAX_SAFE_IMAGE_DIMENSION}
                value={widthInput}
                onChange={(e) => handleWidthChange(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="resize-height"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Height (px)
              </label>
              <input
                id="resize-height"
                type="number"
                min={1}
                max={MAX_SAFE_IMAGE_DIMENSION}
                value={heightInput}
                onChange={(e) => handleHeightChange(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMaintainAspectRatio((prev) => !prev)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              {maintainAspectRatio ? (
                <Link2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              ) : (
                <Unlink2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
              Maintain Aspect Ratio
            </span>
            <span
              className={
                maintainAspectRatio
                  ? 'text-indigo-700 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {maintainAspectRatio ? 'Locked' : 'Free'}
            </span>
          </button>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Social Media Presets
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DIMENSION_PRESETS.filter((p) => p.group === 'social').map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="min-h-[36px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Standard Presets
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DIMENSION_PRESETS.filter((p) => p.group === 'standard').map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="min-h-[36px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="resize-percent">Scale Percentage</label>
            <span className="font-mono tabular-nums">{percentage}%</span>
          </div>
          <input
            id="resize-percent"
            type="range"
            min={10}
            max={300}
            step={5}
            value={percentage}
            onChange={(e) => setPercentage(Number(e.target.value))}
            className="mt-2 w-full accent-indigo-600"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[25, 50, 75, 100, 150, 200].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setPercentage(pct)}
                className={`min-h-[34px] rounded-md border px-2.5 text-xs font-semibold tabular-nums ${
                  percentage === pct
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
      )}

      {!dimensionValidation.valid && dimensionValidation.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{dimensionValidation.error}</span>
        </div>
      )}

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <label
          htmlFor="resize-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output Format
        </label>
        <select
          id="resize-format"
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
              <label htmlFor="resize-quality">Export Quality</label>
              <span className="font-mono tabular-nums">{quality}%</span>
            </div>
            <input
              id="resize-quality"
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
      primaryActionLabel={
        lifecycle.files.length > 1 ? `Resize ${lifecycle.files.length} Images` : 'Resize Image'
      }
      primaryActionDisabled={lifecycle.files.length === 0 || !dimensionValidation.valid}
      supportsCancel={true}
      supportsZipDownload={true}
      zipFileName="tuttotools-resized-images.zip"
      onPrimaryAction={handleResize}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleResize}
      onReset={lifecycle.resetWorkspace}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
