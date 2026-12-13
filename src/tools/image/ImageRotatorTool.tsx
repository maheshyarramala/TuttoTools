import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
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
import { rotateAndFlipImage } from '../../services/image/imageTransforms';
import {
  getSupportedExportFormats,
  MULTI_IMAGE_VALIDATION,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

type RightAngle = 0 | 90 | 180 | 270;

export default function ImageRotatorTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const [rotation, setRotation] = useState<RightAngle>(0);
  const [flipHorizontal, setFlipHorizontal] = useState<boolean>(false);
  const [flipVertical, setFlipVertical] = useState<boolean>(false);
  const [outputMime, setOutputMime] = useState<SupportedExportMime>('image/png');
  const [quality, setQuality] = useState<number>(95);

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_IMAGE_VALIDATION,
    multiple: true,
  });

  const firstFile = lifecycle.files[0];
  const firstSource = useSingleImageSource(firstFile);
  const selectedFormat = formats.find((f) => f.mime === outputMime) ?? formats[0];

  const rotateBy = (delta: number) => {
    setRotation((prev) => (((prev + delta) % 360 + 360) % 360) as RightAngle);
  };

  const resetTransforms = () => {
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
  };

  const handleResetAll = () => {
    lifecycle.resetWorkspace();
    resetTransforms();
  };

  const handleApply = () => {
    if (lifecycle.files.length === 0) return;
    const batch = [...lifecycle.files];

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const outputs = [];

      for (let i = 0; i < batch.length; i += 1) {
        if (signal.aborted) {
          throw new DOMException('Image rotation cancelled.', 'AbortError');
        }
        const item = batch[i];
        reportProgress({
          message: `Transforming ${item.name} (${i + 1} of ${batch.length})...`,
          percent: Math.round((i / batch.length) * 100),
        });

        const transformed = await rotateAndFlipImage(item.file, {
          rotationDegrees: rotation,
          flipHorizontal,
          flipVertical,
          outputMime,
          quality: quality / 100,
        });

        const ops: string[] = [];
        if (rotation !== 0) ops.push(`${rotation}°`);
        if (flipHorizontal) ops.push('Flip H');
        if (flipVertical) ops.push('Flip V');

        outputs.push(
          createBlobOutput(transformed.blob, {
            label: `${item.name} (${ops.length > 0 ? ops.join(' + ') : 'Original'})`,
            fileName: generateOutputFilename(item.name, 'rotated', transformed.extension),
            mimeType: transformed.mimeType,
            kind: 'image',
            metadata: {
              Dimensions: `${transformed.width} × ${transformed.height} px`,
              Transform: ops.length > 0 ? ops.join(', ') : 'None (0°)',
              Size: formatFileSize(transformed.sizeBytes),
            },
          }),
        );

        await yieldToMainThread();
      }

      reportProgress({
        message: `Processed ${batch.length} image${batch.length === 1 ? '' : 's'}.`,
        percent: 100,
      });

      return outputs;
    });
  };

  const previewTransformCss = `rotate(${rotation}deg) scale(${flipHorizontal ? -1 : 1}, ${flipVertical ? -1 : 1})`;

  const swapped = rotation === 90 || rotation === 270;
  const outPreviewW = swapped ? firstSource.height : firstSource.width;
  const outPreviewH = swapped ? firstSource.width : firstSource.height;

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={handleResetAll}
        validationRules={MULTI_IMAGE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={true}
        isValidating={lifecycle.status === 'validating'}
        title="Drop images to rotate or flip"
        description="Apply the exact rotation and mirror settings to one or up to 25 images."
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
              Live Transform Preview: {firstFile.name}
            </span>
            <span>
              Output: {outPreviewW} × {outPreviewH} px · Rotation {rotation}°
              {flipHorizontal ? ' · Flip H' : ''}
              {flipVertical ? ' · Flip V' : ''}
            </span>
          </div>

          <div className="mt-4 flex h-72 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-4 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
            <img
              src={firstSource.previewUrl}
              alt={`Rotated preview of ${firstFile.name}`}
              style={{ transform: previewTransformCss }}
              className="max-h-56 max-w-56 object-contain transition-transform duration-200"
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
          Rotation Controls
        </h2>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => rotateBy(-90)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Rotate 270° (Left)
          </button>
          <button
            type="button"
            onClick={() => rotateBy(90)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Rotate 90° (Right)
          </button>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {([0, 90, 180, 270] as RightAngle[]).map((deg) => (
            <button
              key={deg}
              type="button"
              onClick={() => setRotation(deg)}
              className={`min-h-[38px] rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                rotation === deg
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {deg}°
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Flip / Mirror
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setFlipHorizontal((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              flipHorizontal
                ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
            Flip Horizontal
          </button>
          <button
            type="button"
            onClick={() => setFlipVertical((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              flipVertical
                ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <FlipVertical2 className="h-4 w-4" aria-hidden="true" />
            Flip Vertical
          </button>
        </div>

        {(rotation !== 0 || flipHorizontal || flipVertical) && (
          <button
            type="button"
            onClick={resetTransforms}
            className="mt-2.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
          >
            Reset angle &amp; flips to 0°
          </button>
        )}
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <label
          htmlFor="rotator-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output Format
        </label>
        <select
          id="rotator-format"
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
              <label htmlFor="rotator-quality">Export Quality</label>
              <span className="font-mono tabular-nums">{quality}%</span>
            </div>
            <input
              id="rotator-quality"
              type="range"
              min={50}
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
        lifecycle.files.length > 1
          ? `Apply to ${lifecycle.files.length} Images`
          : 'Apply Rotation & Export'
      }
      primaryActionDisabled={lifecycle.files.length === 0}
      supportsCancel={true}
      supportsZipDownload={true}
      zipFileName="tuttotools-rotated-images.zip"
      onPrimaryAction={handleApply}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleApply}
      onReset={handleResetAll}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
