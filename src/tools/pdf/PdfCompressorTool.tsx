import { AlertTriangle, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import {
  compressPdf,
  estimatePdfCompression,
  type CompressionProfile,
  type PdfCompressionResult,
} from '../../services/pdf/pdfManipulationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function PdfCompressorTool({ tool }: { tool: ToolDefinition }) {
  const [profile, setProfile] = useState<CompressionProfile>('standard');
  const [targetSizeKb, setTargetSizeKb] = useState<number>(300);
  const [rasterQuality, setRasterQuality] = useState<number>(72);
  const [result, setResult] = useState<PdfCompressionResult | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const preflightEstimate = useMemo(() => {
    if (!pdfSource.bytes) return null;
    return estimatePdfCompression(
      pdfSource.bytes.byteLength,
      Math.max(1, pdfSource.pageCount),
      profile,
      targetSizeKb,
    );
  }, [pdfSource.bytes, pdfSource.pageCount, profile, targetSizeKb]);

  const handleCompress = () => {
    if (!pdfSource.bytes || !activeFile) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const compressed = await compressPdf(sourceBytes, profile, reportProgress, signal, {
        targetSizeKb: profile === 'target-kb' ? targetSizeKb : undefined,
        imageQuality:
          profile === 'balanced-raster' || profile === 'extreme-raster'
            ? rasterQuality / 100
            : undefined,
      });
      setResult(compressed);

      const deltaText =
        compressed.savedBytes > 0
          ? `-${compressed.percentReduction}% (${formatFileSize(compressed.savedBytes)} saved)`
          : compressed.savedBytes < 0
            ? `+${Math.abs(compressed.percentReduction)}% (already optimal)`
            : '0% change';

      return [
        createBlobOutput(new Uint8Array(compressed.bytes), {
          label: 'Optimized PDF',
          fileName: generateOutputFilename(baseName, 'optimized', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Original: formatFileSize(compressed.originalSize),
            Optimized: formatFileSize(compressed.outputSize),
            Delta: deltaText,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setResult(null);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setResult(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setResult(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to optimize"
      />

      {pdfSource.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {pdfSource.error}
        </div>
      )}

      {/* Honest Size Comparison Summary */}
      {result && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
            Optimization Result
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Original size</p>
              <p className="font-display mt-1 text-lg font-bold text-slate-950 tabular-nums dark:text-white">
                {formatFileSize(result.originalSize)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Output size</p>
              <p className="font-display mt-1 text-lg font-bold text-slate-950 tabular-nums dark:text-white">
                {formatFileSize(result.outputSize)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Actual change</p>
              <p
                className={`font-display mt-1 text-lg font-bold tabular-nums ${
                  result.reduced
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {result.savedBytes > 0
                  ? `-${result.percentReduction}%`
                  : result.savedBytes < 0
                    ? `+${Math.abs(result.percentReduction)}%`
                    : '0%'}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <p>{result.explanation}</p>
          </div>

          {(!result.reduced || result.targetMet === false) && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                {result.targetMet === false
                  ? `Could not reach ≤ ${result.targetSizeKb} KB without making pages unreadable. Consider raising the target KB or splitting the PDF into smaller files.`
                  : 'No further size reduction was achieved with this profile. Your original PDF is already well compressed.'}
              </p>
            </div>
          )}
        </div>
      )}

      {result && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={result.bytes}
          pageCount={result.pageCount}
          title="Optimized PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Optimization Profile
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Choose lossless structural optimization to keep vector text sharp, or opt-in image recompression to shrink scanned/photo PDFs and meet strict portal KB limits.
        </p>
      </div>

      <div className="space-y-2" role="radiogroup" aria-label="Compression profile">
        {[
          {
            id: 'standard' as const,
            badge: 'Lossless',
            label: 'Standard Structural Rebuild',
            desc: 'Removes orphaned objects and repacks streams while keeping crisp vector text and basic metadata.',
          },
          {
            id: 'strip-metadata' as const,
            badge: 'Lossless',
            label: 'Rebuild + Strip Metadata',
            desc: 'Maximum lossless cleanup by also stripping optional author, creator, and keyword metadata.',
          },
          {
            id: 'balanced-raster' as const,
            badge: 'Scanned PDFs',
            label: 'Balanced Image Compression (125 DPI)',
            desc: 'Recompresses pages as crisp JPEG images for major size savings on scanned or photo-heavy PDFs.',
          },
          {
            id: 'extreme-raster' as const,
            badge: 'Smallest',
            label: 'Maximum Compression (88 DPI)',
            desc: 'Aggressive downsampling for multi-MB scans and email/portal attachments.',
          },
          {
            id: 'target-kb' as const,
            badge: 'Portal Limit',
            label: 'Target File Size (KB)',
            desc: 'Automatically hits your exact KB limit (tries lossless first, then steps DPI/JPEG down only if needed).',
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={profile === item.id}
            onClick={() => {
              setProfile(item.id);
              if (item.id === 'balanced-raster') setRasterQuality(72);
              if (item.id === 'extreme-raster') setRasterQuality(48);
            }}
            className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
              profile === item.id
                ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300'
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">{item.label}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {item.badge}
              </span>
            </span>
            <span className="mt-1 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {item.desc}
            </span>
          </button>
        ))}
      </div>

      {(profile === 'balanced-raster' || profile === 'extreme-raster') && (
        <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
            <label htmlFor="pdf-image-quality">Embedded Page Image Quality</label>
            <span className="font-mono tabular-nums">{rasterQuality}%</span>
          </div>
          <input
            id="pdf-image-quality"
            type="range"
            min={35}
            max={95}
            step={1}
            value={rasterQuality}
            onChange={(e) => setRasterQuality(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Smaller file (35%)</span>
            <span>Balanced (72%)</span>
            <span>Sharper (95%)</span>
          </div>
        </div>
      )}

      {profile === 'target-kb' && (
        <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pdf-target-kb"
              className="text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Target Max Size (KB)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="pdf-target-kb"
                type="number"
                min={50}
                max={50000}
                step={50}
                value={targetSizeKb}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setTargetSizeKb(Math.max(50, Math.min(50000, Math.round(val))));
                  }
                }}
                className="min-h-10 w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">KB</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[100, 200, 300, 500, 1024].map((kb) => (
              <button
                key={kb}
                type="button"
                onClick={() => setTargetSizeKb(kb)}
                className={`min-h-9 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  targetSizeKb === kb
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {kb === 1024 ? '≤ 1 MB' : `≤ ${kb} KB`}
              </button>
            ))}
          </div>
        </div>
      )}

      {(preflightEstimate?.warning ||
        profile === 'balanced-raster' ||
        profile === 'extreme-raster' ||
        profile === 'target-kb') && (
        <p className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          {preflightEstimate?.warning ??
            'Note: Image compression profiles flatten pages into JPEG images to achieve large reductions, which makes embedded text non-selectable. Keep Standard Rebuild for pure text PDFs.'}
        </p>
      )}

      {activeFile && (
        <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
          <div className="flex justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Original file size</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">
              {activeFile.formattedSize}
            </dd>
          </div>
          {pdfSource.pageCount > 0 && (
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Pages</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                {pdfSource.pageCount}
              </dd>
            </div>
          )}
          {preflightEstimate && (
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Estimated output</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                ~{formatFileSize(preflightEstimate.estimatedMinBytes)} –{' '}
                {formatFileSize(preflightEstimate.estimatedMaxBytes)}
              </dd>
            </div>
          )}
        </dl>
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
      primaryActionLabel="Optimize PDF"
      primaryActionDisabled={!pdfSource.bytes}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleCompress}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleCompress}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
