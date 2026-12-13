import { Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { yieldToMainThread } from '../../services/image/imageCanvas';
import { convertImageFormat } from '../../services/image/imageTransforms';
import {
  formatSupportsTransparency,
  getSupportedExportFormats,
  MULTI_IMAGE_VALIDATION,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

export default function ImageConverterTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const [outputMime, setOutputMime] = useState<SupportedExportMime>('image/webp');
  const [quality, setQuality] = useState<number>(92);
  const [backgroundHex, setBackgroundHex] = useState<string>('#ffffff');

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_IMAGE_VALIDATION,
    multiple: true,
  });

  // Fallback safely if the browser doesn't support encoding WebP
  const effectiveMime: SupportedExportMime = useMemo(() => {
    const match = formats.find((f) => f.mime === outputMime);
    if (match && match.supportedByBrowser) return outputMime;
    return 'image/png';
  }, [formats, outputMime]);

  const selectedFormat = formats.find((f) => f.mime === effectiveMime) ?? formats[0];
  const supportsAlpha = formatSupportsTransparency(effectiveMime);

  const hasGifInput = lifecycle.files.some(
    (f) => f.mimeType === 'image/gif' || f.name.toLowerCase().endsWith('.gif'),
  );
  const hasSvgInput = lifecycle.files.some(
    (f) => f.mimeType === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg'),
  );

  const handleConvert = () => {
    if (lifecycle.files.length === 0) return;
    const batch = [...lifecycle.files];

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const outputs = [];

      for (let i = 0; i < batch.length; i += 1) {
        if (signal.aborted) {
          throw new DOMException('Conversion cancelled.', 'AbortError');
        }
        const item = batch[i];
        reportProgress({
          message: `Converting ${item.name} (${i + 1} of ${batch.length})...`,
          percent: Math.round((i / batch.length) * 100),
        });

        const converted = await convertImageFormat(item.file, {
          outputMime: effectiveMime,
          quality: quality / 100,
          backgroundHex,
        });

        outputs.push(
          createBlobOutput(converted.blob, {
            label: `${item.name} → ${converted.extension.toUpperCase().slice(1)}`,
            fileName: generateOutputFilename(item.name, 'converted', converted.extension),
            mimeType: converted.mimeType,
            kind: 'image',
            metadata: {
              Dimensions: `${converted.width} × ${converted.height} px`,
              Format: converted.mimeType.replace('image/', '').toUpperCase(),
              Transparency: converted.transparencyPreserved ? 'Preserved' : `Flattened (${backgroundHex})`,
              Size: formatFileSize(converted.sizeBytes),
            },
          }),
        );

        await yieldToMainThread();
      }

      reportProgress({
        message: `Converted ${batch.length} image${batch.length === 1 ? '' : 's'}.`,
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
        title="Drop images to convert"
        description="Accepts PNG, JPEG, WebP, AVIF, GIF, BMP, and SVG (up to 25 files per batch)."
      />

      {(hasGifInput || hasSvgInput) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs leading-relaxed text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            {hasGifInput && (
              <p>
                <strong>GIF notice:</strong> Animated GIFs are converted using their first static frame via the browser Canvas API.
              </p>
            )}
            {hasSvgInput && (
              <p>
                <strong>SVG notice:</strong> SVG files are strictly sanitized to strip scripts and rasterized cleanly at their intrinsic dimensions.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Target Format
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Browser support for AVIF/WebP encoding is detected automatically.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {formats.map((fmt) => {
            const active = effectiveMime === fmt.mime;
            return (
              <button
                key={fmt.mime}
                type="button"
                disabled={!fmt.supportedByBrowser}
                onClick={() => setOutputMime(fmt.mime)}
                className={`min-h-[44px] rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <div className="text-xs font-bold">{fmt.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {!fmt.supportedByBrowser
                    ? 'Unavailable in browser'
                    : fmt.supportsTransparency
                      ? 'Supports alpha'
                      : 'Opaque (no alpha)'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {selectedFormat.supportsQuality ? (
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="convert-quality">Output Quality</label>
            <span className="font-mono tabular-nums">{quality}%</span>
          </div>
          <input
            id="convert-quality"
            type="range"
            min={10}
            max={100}
            step={1}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="mt-2 w-full accent-indigo-600"
          />
        </div>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          PNG is exported losslessly with full transparency support.
        </p>
      )}

      {!supportsAlpha && (
        <div>
          <label
            htmlFor="convert-matte"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Background Fill for Transparent Pixels
          </label>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              id="convert-matte"
              type="color"
              value={backgroundHex}
              onChange={(e) => setBackgroundHex(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
            />
            <span className="font-mono text-xs text-slate-600 uppercase dark:text-slate-300">
              {backgroundHex}
            </span>
          </div>
        </div>
      )}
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
          ? `Convert ${lifecycle.files.length} Images to ${selectedFormat.extension.slice(1).toUpperCase()}`
          : `Convert to ${selectedFormat.extension.slice(1).toUpperCase()}`
      }
      primaryActionDisabled={lifecycle.files.length === 0}
      supportsCancel={true}
      supportsZipDownload={true}
      zipFileName="tuttotools-converted-images.zip"
      onPrimaryAction={handleConvert}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleConvert}
      onReset={lifecycle.resetWorkspace}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
