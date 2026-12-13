import { Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { yieldToMainThread } from '../../services/image/imageCanvas';
import { compressImage, type CompressImageResult } from '../../services/image/imageTransforms';
import {
  formatSupportsTransparency,
  getSupportedExportFormats,
  MULTI_IMAGE_VALIDATION,
  sanitizeSvgText,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

interface CompressionEntry {
  id: string;
  fileName: string;
  sourceFile: File;
  result: CompressImageResult;
  outputUrl: string;
}

export default function ImageCompressorTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const defaultFormat: SupportedExportMime = formats.find(
    (f) => f.mime === 'image/webp' && f.supportedByBrowser,
  )
    ? 'image/webp'
    : 'image/jpeg';

  const [outputMime, setOutputMime] = useState<SupportedExportMime>(defaultFormat);
  const [compressionMode, setCompressionMode] = useState<'quality' | 'target-kb'>('quality');
  const [quality, setQuality] = useState<number>(80);
  const [targetSizeValue, setTargetSizeValue] = useState<number>(100);
  const [targetSizeUnit, setTargetSizeUnit] = useState<'KB' | 'MB'>('KB');
  const [maxWidthInput, setMaxWidthInput] = useState<string>('');
  const [maxHeightInput, setMaxHeightInput] = useState<string>('');
  const [allowDownscale, setAllowDownscale] = useState<boolean>(true);
  const [backgroundHex, setBackgroundHex] = useState<string>('#ffffff');
  const [entries, setEntries] = useState<CompressionEntry[]>([]);
  const [selectedCompareId, setSelectedCompareId] = useState<string | null>(null);
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(null);

  const effectiveTargetSizeKb = Math.max(
    5,
    Math.min(20480, Math.round(targetSizeUnit === 'MB' ? targetSizeValue * 1024 : targetSizeValue)),
  );

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_IMAGE_VALIDATION,
    multiple: true,
  });

  const selectedFormat = formats.find((f) => f.mime === outputMime) ?? formats[0];
  const supportsAlpha = formatSupportsTransparency(outputMime);

  const activeEntry =
    entries.find((e) => e.id === selectedCompareId) ?? entries[0] ?? null;

  // Manage preview URL for the selected original image safely
  useEffect(() => {
    if (!activeEntry) {
      return;
    }
    let cancelled = false;
    let url: string | null = null;

    const buildPreview = async () => {
      try {
        let blob: Blob = activeEntry.sourceFile;
        if (
          activeEntry.sourceFile.type === 'image/svg+xml' ||
          activeEntry.sourceFile.name.toLowerCase().endsWith('.svg')
        ) {
          const safe = sanitizeSvgText(await activeEntry.sourceFile.text());
          blob = new Blob([safe], { type: 'image/svg+xml' });
        }
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setOriginalPreviewUrl(url);
      } catch {
        if (!cancelled) {
          setOriginalPreviewUrl(null);
        }
      }
    };

    void buildPreview();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [activeEntry]);

  // Revoke any compression comparison output URLs when replaced or unmounted
  useEffect(() => {
    return () => {
      entries.forEach((entry) => URL.revokeObjectURL(entry.outputUrl));
    };
  }, [entries]);

  const handleCompress = () => {
    if (lifecycle.files.length === 0) return;
    const batch = [...lifecycle.files];

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const nextEntries: CompressionEntry[] = [];
      const outputs = [];

      for (let i = 0; i < batch.length; i += 1) {
        if (signal.aborted) {
          nextEntries.forEach((e) => URL.revokeObjectURL(e.outputUrl));
          throw new DOMException('Compression cancelled.', 'AbortError');
        }

        const item = batch[i];
        reportProgress({
          message: `Compressing ${item.name} (${i + 1} of ${batch.length})...`,
          percent: Math.round((i / batch.length) * 100),
        });

        const parsedMaxW = Number.parseInt(maxWidthInput, 10);
        const parsedMaxH = Number.parseInt(maxHeightInput, 10);
        const compressed = await compressImage(item.file, {
          outputMime,
          quality: quality / 100,
          backgroundHex,
          maxWidth: Number.isFinite(parsedMaxW) && parsedMaxW > 0 ? parsedMaxW : undefined,
          maxHeight: Number.isFinite(parsedMaxH) && parsedMaxH > 0 ? parsedMaxH : undefined,
          ...(compressionMode === 'target-kb'
            ? { targetSizeKb: effectiveTargetSizeKb, allowDownscaleForTarget: allowDownscale }
            : {}),
        });

        const compareUrl = URL.createObjectURL(compressed.blob);
        nextEntries.push({
          id: item.id,
          fileName: item.name,
          sourceFile: item.file,
          result: compressed,
          outputUrl: compareUrl,
        });

        const deltaLabel =
          compressed.savedBytes > 0
            ? `-${compressed.percentChange}% (${formatFileSize(compressed.savedBytes)} saved)`
            : compressed.savedBytes < 0
              ? `+${Math.abs(compressed.percentChange)}% larger`
              : '0% change';

        outputs.push(
          createBlobOutput(compressed.blob, {
            label: `${item.name} → ${compressed.extension.toUpperCase().slice(1)}`,
            fileName: generateOutputFilename(item.name, 'compressed', compressed.extension),
            mimeType: compressed.mimeType,
            kind: 'image',
            metadata: {
              Dimensions: `${compressed.width} × ${compressed.height} px`,
              Original: formatFileSize(compressed.originalSize),
              Compressed: formatFileSize(compressed.sizeBytes),
              Change: deltaLabel,
              ...(compressed.targetSizeKb
                ? {
                    Target: `${compressed.targetMet ? 'Met' : 'Best effort'} (≤ ${compressed.targetSizeKb} KB)`,
                  }
                : {}),
            },
          }),
        );

        await yieldToMainThread();
      }

      reportProgress({
        message: `Compressed ${batch.length} image${batch.length === 1 ? '' : 's'}.`,
        percent: 100,
      });

      setEntries(nextEntries);
      setSelectedCompareId(nextEntries[0]?.id ?? null);
      return outputs;
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setEntries([]);
    setSelectedCompareId(null);
    setOriginalPreviewUrl(null);
  };

  const totalOriginal = entries.reduce((sum, e) => sum + e.result.originalSize, 0);
  const totalCompressed = entries.reduce((sum, e) => sum + e.result.sizeBytes, 0);
  const totalDeltaPct =
    totalOriginal > 0
      ? Math.round(((totalOriginal - totalCompressed) / totalOriginal) * 1000) / 10
      : 0;

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setEntries([]);
          setSelectedCompareId(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setEntries((prev) => prev.filter((e) => e.id !== id));
        }}
        onClearAll={handleReset}
        validationRules={MULTI_IMAGE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={true}
        isValidating={lifecycle.status === 'validating'}
        title="Drop images to compress"
        description="Select one or up to 25 images (PNG, JPEG, WebP, AVIF, GIF, BMP, or SVG). Everything stays locally in your browser."
      />

      {entries.length > 0 && activeEntry && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Compression Summary &amp; Preview
            </h2>
            <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
              Total: {formatFileSize(totalOriginal)} → {formatFileSize(totalCompressed)} (
              <span
                className={
                  totalDeltaPct > 0
                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                    : totalDeltaPct < 0
                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                      : 'font-semibold'
                }
              >
                {totalDeltaPct > 0
                  ? `-${totalDeltaPct}% saved`
                  : totalDeltaPct < 0
                    ? `+${Math.abs(totalDeltaPct)}% larger`
                    : '0% change'}
              </span>
              )
            </p>
          </div>

          {entries.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedCompareId(entry.id)}
                  className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    entry.id === activeEntry.id
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {entry.fileName}
                </button>
              ))}
            </div>
          )}

          {/* Metrics Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Original Size</p>
              <p className="font-display mt-0.5 text-base font-bold text-slate-950 tabular-nums dark:text-white">
                {formatFileSize(activeEntry.result.originalSize)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Compressed Size</p>
              <p className="font-display mt-0.5 text-base font-bold text-slate-950 tabular-nums dark:text-white">
                {formatFileSize(activeEntry.result.sizeBytes)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Actual Change</p>
              <p
                className={`font-display mt-0.5 text-base font-bold tabular-nums ${
                  activeEntry.result.reduced
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {activeEntry.result.savedBytes > 0
                  ? `-${activeEntry.result.percentChange}%`
                  : activeEntry.result.savedBytes < 0
                    ? `+${Math.abs(activeEntry.result.percentChange)}%`
                    : '0%'}
              </p>
            </div>
          </div>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{activeEntry.result.explanation}</span>
          </p>

          {/* Side-by-side Original vs Compressed preview */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <figure className="space-y-2">
              <figcaption className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Original</span>
                <span className="font-normal text-slate-500 tabular-nums">
                  {formatFileSize(activeEntry.result.originalSize)}
                </span>
              </figcaption>
              <div className="flex h-52 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
                {originalPreviewUrl ? (
                  <img
                    src={originalPreviewUrl}
                    alt={`Original preview of ${activeEntry.fileName}`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-500">Loading preview...</span>
                )}
              </div>
            </figure>

            <figure className="space-y-2">
              <figcaption className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Compressed ({activeEntry.result.extension.toUpperCase().slice(1)})</span>
                <span className="font-normal text-slate-500 tabular-nums">
                  {formatFileSize(activeEntry.result.sizeBytes)}
                </span>
              </figcaption>
              <div className="flex h-52 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
                <img
                  src={activeEntry.outputUrl}
                  alt={`Compressed preview of ${activeEntry.fileName}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            </figure>
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Compression Settings
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Choose format and quality. Already-compressed images may not shrink further at high quality settings.
        </p>
      </div>

      <div>
        <label
          htmlFor="compress-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output Format
        </label>
        <select
          id="compress-format"
          value={outputMime}
          onChange={(e) => setOutputMime(e.target.value as SupportedExportMime)}
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {formats.map((fmt) => (
            <option key={fmt.mime} value={fmt.mime} disabled={!fmt.supportedByBrowser}>
              {fmt.label}
              {!fmt.supportedByBrowser ? ' (Unsupported in this browser)' : ''}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {supportsAlpha
            ? 'Transparency (alpha channel) is preserved in this output format.'
            : 'JPEG does not support transparency; transparent areas will be filled with the background color below.'}
        </p>
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Compression Mode
        </span>
        <div
          role="tablist"
          aria-label="Image compression mode"
          className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={compressionMode === 'quality'}
            onClick={() => setCompressionMode('quality')}
            className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors ${
              compressionMode === 'quality'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Quality Slider
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={compressionMode === 'target-kb'}
            onClick={() => {
              setCompressionMode('target-kb');
              if (outputMime === 'image/png') {
                setOutputMime('image/jpeg');
              }
            }}
            className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors ${
              compressionMode === 'target-kb'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Target Size (KB)
          </button>
        </div>
      </div>

      {compressionMode === 'target-kb' ? (
        <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="compress-target-kb"
              className="text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Max File Size ({targetSizeUnit})
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="compress-target-kb"
                type="number"
                min={targetSizeUnit === 'MB' ? 0.1 : 5}
                max={targetSizeUnit === 'MB' ? 20 : 20480}
                step={targetSizeUnit === 'MB' ? 0.1 : 5}
                value={targetSizeValue}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setTargetSizeValue(
                      targetSizeUnit === 'MB'
                        ? Math.max(0.1, Math.min(20, Math.round(val * 10) / 10))
                        : Math.max(5, Math.min(20480, Math.round(val))),
                    );
                  }
                }}
                className="min-h-10 w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <select
                aria-label="Target file size unit"
                value={targetSizeUnit}
                onChange={(e) => {
                  const nextUnit = e.target.value as 'KB' | 'MB';
                  if (nextUnit === targetSizeUnit) return;
                  if (nextUnit === 'MB') {
                    setTargetSizeValue(Math.max(0.1, Math.round((targetSizeValue / 1024) * 10) / 10));
                  } else {
                    setTargetSizeValue(Math.max(5, Math.round(targetSizeValue * 1024)));
                  }
                  setTargetSizeUnit(nextUnit);
                }}
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="KB">KB</option>
                <option value="MB">MB</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '≤ 20 KB', val: 20, unit: 'KB' as const },
              { label: '≤ 50 KB', val: 50, unit: 'KB' as const },
              { label: '≤ 100 KB', val: 100, unit: 'KB' as const },
              { label: '≤ 200 KB', val: 200, unit: 'KB' as const },
              { label: '≤ 500 KB', val: 500, unit: 'KB' as const },
              { label: '≤ 1 MB', val: 1, unit: 'MB' as const },
              { label: '≤ 2 MB', val: 2, unit: 'MB' as const },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setTargetSizeUnit(preset.unit);
                  setTargetSizeValue(preset.val);
                }}
                className={`min-h-8 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  targetSizeUnit === preset.unit && targetSizeValue === preset.val
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowDownscale}
              onChange={(e) => setAllowDownscale(e.target.checked)}
              className="mt-0.5 rounded accent-indigo-600"
            />
            <span>
              Allow smart downscaling if quality alone cannot fit under {targetSizeValue} {targetSizeUnit}.
            </span>
          </label>

          {outputMime === 'image/png' && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Tip: PNG is lossless. Pick JPEG or WebP above so TuttoTools can optimize directly to ≤ {targetSizeValue} {targetSizeUnit}.
            </p>
          )}
        </div>
      ) : selectedFormat.supportsQuality ? (
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="compress-quality">Compression Quality</label>
            <span className="font-mono tabular-nums">{quality}%</span>
          </div>
          <input
            id="compress-quality"
            type="range"
            min={10}
            max={100}
            step={1}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="mt-2 w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Smaller file (10%)</span>
            <span>Balanced (75–85%)</span>
            <span>Max quality (100%)</span>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          PNG uses lossless compression, so a lossy quality slider does not apply. Use WebP or JPEG for stronger file-size reduction.
        </div>
      )}

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Optional Dimension Limit (px)
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          Leave blank to keep original pixels. Preserves aspect ratio and never upscales.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="compress-max-width" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Max Width
            </label>
            <input
              id="compress-max-width"
              type="number"
              min={64}
              max={8000}
              placeholder="Original"
              value={maxWidthInput}
              onChange={(e) => setMaxWidthInput(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="compress-max-height" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Max Height
            </label>
            <input
              id="compress-max-height"
              type="number"
              min={64}
              max={8000}
              placeholder="Original"
              value={maxHeightInput}
              onChange={(e) => setMaxHeightInput(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {!supportsAlpha && (
        <div>
          <label
            htmlFor="compress-bg-color"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Transparency Matte Color
          </label>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              id="compress-bg-color"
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
          ? `Compress ${lifecycle.files.length} Images`
          : 'Compress Image'
      }
      primaryActionDisabled={lifecycle.files.length === 0}
      supportsCancel={true}
      supportsZipDownload={true}
      zipFileName="tuttotools-compressed-images.zip"
      onPrimaryAction={handleCompress}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleCompress}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
