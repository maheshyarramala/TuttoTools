import { AlertTriangle, Columns2, Info, Lock, Sparkles, Unlock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import { inspectPdfSecurity, unlockPdfWithPassword } from '../../services/pdf/pdfCryptoService';
import {
  compressPdf,
  estimatePdfCompression,
  type CompressionProfile,
  type PdfCompressionResult,
} from '../../services/pdf/pdfManipulationService';
import { MULTI_PDF_VALIDATION, SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

interface BatchLockEntry {
  isEncrypted: boolean;
  canUnlockLocally: boolean;
  encryptionLabel: string;
  guidance: string;
  lockedBytes?: Uint8Array;
  unlockedBytes?: Uint8Array;
  error?: string;
  unlocking?: boolean;
}

export default function PdfCompressorTool({ tool }: { tool: ToolDefinition }) {
  const [profile, setProfile] = useState<CompressionProfile>('smart-images');
  const [targetSizeKb, setTargetSizeKb] = useState(500);
  const [imageQualityPercent, setImageQualityPercent] = useState(72);
  const [grayscale, setGrayscale] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [comparePage, setComparePage] = useState(1);
  const [showCompare, setShowCompare] = useState(false);
  const [lastResult, setLastResult] = useState<PdfCompressionResult | null>(null);
  const [batchLockState, setBatchLockState] = useState<Record<string, BatchLockEntry>>({});
  const [batchPasswords, setBatchPasswords] = useState<Record<string, string>>({});

  const lifecycle = useProcessingLifecycle({
    validation: batchMode ? MULTI_PDF_VALIDATION : SINGLE_PDF_VALIDATION,
    multiple: batchMode,
  });

  const activeFile = lifecycle.files[0];
  const isBatchMode = batchMode && lifecycle.files.length > 1;
  const pdfSource = useSinglePdfSource(isBatchMode ? undefined : activeFile);

  useEffect(() => {
    if (!isBatchMode) return;
    let cancelled = false;
    const missing = lifecycle.files.filter((f) => !(f.id in batchLockState));
    if (missing.length === 0) return;

    const inspectBatch = async () => {
      const updates: Record<string, BatchLockEntry> = {};
      for (const f of missing) {
        try {
          const bytes = new Uint8Array(await readFileAsArrayBuffer(f.file));
          const sec = await inspectPdfSecurity(bytes);
          updates[f.id] = {
            isEncrypted: sec.isEncrypted,
            canUnlockLocally: sec.canUnlockLocally,
            encryptionLabel: sec.encryptionLabel,
            guidance: sec.guidance,
            lockedBytes: sec.isEncrypted && sec.canUnlockLocally ? bytes : undefined,
          };
        } catch {
          updates[f.id] = {
            isEncrypted: false,
            canUnlockLocally: false,
            encryptionLabel: '',
            guidance: '',
          };
        }
      }
      if (!cancelled) {
        setBatchLockState((prev) => ({ ...prev, ...updates }));
      }
    };
    void inspectBatch();
    return () => {
      cancelled = true;
    };
  }, [isBatchMode, lifecycle.files, batchLockState]);

  const handleUnlockBatchFile = async (fileId: string) => {
    const entry = batchLockState[fileId];
    const pwd = batchPasswords[fileId] ?? '';
    if (!entry?.lockedBytes || !pwd) return;

    setBatchLockState((prev) => ({
      ...prev,
      [fileId]: { ...prev[fileId], unlocking: true, error: undefined },
    }));
    try {
      const res = await unlockPdfWithPassword(entry.lockedBytes, pwd);
      if (!res.ok || !res.bytes) {
        setBatchLockState((prev) => ({
          ...prev,
          [fileId]: {
            ...prev[fileId],
            unlocking: false,
            error: res.message || 'Incorrect password.',
          },
        }));
        return;
      }
      setBatchLockState((prev) => ({
        ...prev,
        [fileId]: {
          ...prev[fileId],
          unlockedBytes: res.bytes,
          unlocking: false,
          error: undefined,
        },
      }));
      setBatchPasswords((prev) => {
        const next = { ...prev };
        delete next[fileId];
        return next;
      });
    } catch (err) {
      setBatchLockState((prev) => ({
        ...prev,
        [fileId]: {
          ...prev[fileId],
          unlocking: false,
          error: err instanceof Error ? err.message : 'Unable to unlock PDF.',
        },
      }));
    }
  };

  const hasLockedBatchFile =
    isBatchMode &&
    lifecycle.files.some((f) => {
      const st = batchLockState[f.id];
      return Boolean(st?.isEncrypted && !st?.unlockedBytes);
    });

  const estimate = useMemo(() => {
    if (!pdfSource.bytes || !activeFile) return null;
    return estimatePdfCompression(
      pdfSource.bytes.byteLength,
      Math.max(1, pdfSource.pageCount),
      profile,
      targetSizeKb,
    );
  }, [pdfSource.bytes, pdfSource.pageCount, activeFile, profile, targetSizeKb]);

  const handleCompress = () => {
    if (lifecycle.files.length === 0) return;

    if (isBatchMode) {
      if (hasLockedBatchFile) return;
      const filesSnapshot = [...lifecycle.files];
      const lockSnapshot = { ...batchLockState };
      void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
        const outputs = [];
        let totalOrig = 0;
        let totalOut = 0;
        let lastBatchRes: PdfCompressionResult | null = null;

        for (let i = 0; i < filesSnapshot.length; i += 1) {
          if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
          const f = filesSnapshot[i];
          const bytes =
            lockSnapshot[f.id]?.unlockedBytes ??
            new Uint8Array(await readFileAsArrayBuffer(f.file));
          const res = await compressPdf(
            bytes,
            profile,
            (p) =>
              reportProgress({
                percent: Math.round(((i + (p.percent ?? 0) / 100) / filesSnapshot.length) * 100),
                message: `(${i + 1}/${filesSnapshot.length}) ${f.name}: ${p.message}`,
              }),
            signal,
            {
              targetSizeKb: profile === 'target-kb' ? targetSizeKb : undefined,
              imageQuality:
                profile === 'smart-images' ||
                profile === 'balanced-raster' ||
                profile === 'extreme-raster'
                  ? imageQualityPercent / 100
                  : undefined,
              grayscale,
            },
          );
          totalOrig += res.originalSize;
          totalOut += res.outputSize;
          lastBatchRes = res;
          outputs.push(
            createBlobOutput(new Uint8Array(res.bytes), {
              label: f.name,
              fileName: generateOutputFilename(f.name, 'compressed', '.pdf'),
              mimeType: 'application/pdf',
              kind: 'file',
              metadata: {
                Original: formatFileSize(res.originalSize),
                Optimized: formatFileSize(res.outputSize),
                Change:
                  res.savedBytes > 0
                    ? `-${res.percentReduction}%`
                    : `${res.percentReduction}%`,
              },
            }),
          );
        }

        if (lastBatchRes) {
          const batchSaved = totalOrig - totalOut;
          const batchPct =
            totalOrig > 0 ? Math.round((batchSaved / totalOrig) * 1000) / 10 : 0;
          setLastResult({
            ...lastBatchRes,
            originalSize: totalOrig,
            outputSize: totalOut,
            savedBytes: batchSaved,
            percentReduction: batchPct,
            reduced: totalOut < totalOrig,
            explanation: `Batch optimized ${filesSnapshot.length} PDF files (${formatFileSize(totalOrig)} → ${formatFileSize(totalOut)}).`,
          });
        }
        return outputs;
      });
      return;
    }

    if (!pdfSource.bytes || !activeFile) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const result = await compressPdf(sourceBytes, profile, reportProgress, signal, {
        targetSizeKb: profile === 'target-kb' ? targetSizeKb : undefined,
        imageQuality:
          profile === 'smart-images' ||
          profile === 'balanced-raster' ||
          profile === 'extreme-raster'
            ? imageQualityPercent / 100
            : undefined,
        grayscale,
      });
      setLastResult(result);
      setComparePage(1);

      const modeLabel =
        profile === 'standard'
          ? 'Standard lossless'
          : profile === 'strip-metadata'
            ? 'Lossless + strip metadata'
            : profile === 'smart-images'
              ? 'Smart Hybrid (text preserved)'
              : profile === 'balanced-raster'
                ? 'Balanced image (125 DPI)'
                : profile === 'extreme-raster'
                  ? 'Maximum image (88 DPI)'
                  : `Target ≤ ${targetSizeKb} KB`;

      return [
        createBlobOutput(new Uint8Array(result.bytes), {
          label: 'Optimized PDF',
          fileName: generateOutputFilename(baseName, 'optimized', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: result.pageCount,
            Original: formatFileSize(result.originalSize),
            Optimized: formatFileSize(result.outputSize),
            Mode: modeLabel,
            Change:
              result.savedBytes > 0
                ? `-${result.percentReduction}% (-${formatFileSize(result.savedBytes)})`
                : 'Already optimal',
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setLastResult(null);
    setShowCompare(false);
    setComparePage(1);
    setBatchLockState({});
    setBatchPasswords({});
  };

  const showQualitySlider =
    profile === 'smart-images' || profile === 'balanced-raster' || profile === 'extreme-raster';
  const showGrayscaleToggle =
    profile === 'smart-images' ||
    profile === 'balanced-raster' ||
    profile === 'extreme-raster' ||
    profile === 'target-kb';

  const inputPanel = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {batchMode
            ? 'Batch Mode: Compress multiple PDFs and download as a ZIP archive.'
            : 'Single PDF Mode: Includes live side-by-side visual quality comparison.'}
        </span>
        <button
          type="button"
          onClick={() => {
            setBatchMode((prev) => !prev);
            handleReset();
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-950 dark:text-indigo-300"
        >
          {batchMode ? 'Switch to Single PDF' : 'Batch Mode (Multiple PDFs)'}
        </button>
      </div>

      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setLastResult(null);
          setShowCompare(false);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setLastResult(null);
          setBatchLockState((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }}
        onClearAll={handleReset}
        validationRules={batchMode ? MULTI_PDF_VALIDATION : SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={batchMode}
        isValidating={lifecycle.status === 'validating'}
        title={batchMode ? 'Select multiple PDF files to compress' : 'Select a PDF file to optimize'}
        description={
          batchMode
            ? 'Drop multiple PDFs to optimize them in one batch ZIP archive.'
            : 'Drop a PDF for Smart Hybrid compression and live side-by-side inspection.'
        }
      />

      {!isBatchMode && <PdfInlineUnlockBanner source={pdfSource} />}

      {isBatchMode &&
        lifecycle.files.some((f) => batchLockState[f.id]?.isEncrypted && !batchLockState[f.id]?.unlockedBytes) && (
          <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/90 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950 dark:text-amber-100">
              <Lock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              <span>Unlock password-protected PDFs before batch compression</span>
            </div>
            {lifecycle.files.map((f) => {
              const st = batchLockState[f.id];
              if (!st?.isEncrypted || st.unlockedBytes) return null;
              return (
                <div key={f.id} className="space-y-1.5 rounded-lg border border-amber-200 bg-white/80 p-2.5 dark:border-amber-800/60 dark:bg-slate-950/60">
                  <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {f.name} ({st.encryptionLabel})
                  </p>
                  {st.canUnlockLocally ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        aria-label={`Password for ${f.name}`}
                        value={batchPasswords[f.id] ?? ''}
                        onChange={(e) =>
                          setBatchPasswords((prev) => ({ ...prev, [f.id]: e.target.value }))
                        }
                        placeholder="Enter PDF password…"
                        className="min-w-[160px] flex-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-amber-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={!batchPasswords[f.id] || st.unlocking}
                        onClick={() => void handleUnlockBatchFile(f.id)}
                        className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Unlock className="h-3 w-3" aria-hidden="true" />
                        {st.unlocking ? 'Unlocking…' : 'Unlock'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-rose-700 dark:text-rose-400">{st.guidance}</p>
                  )}
                  {st.error && (
                    <p role="alert" className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                      {st.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

      {lastResult && (
        <section
          aria-label="Optimization Result"
          className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Optimization Result
            </h3>
            {!isBatchMode && pdfSource.bytes && (
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                {showCompare ? 'Hide Side-by-Side Compare' : 'Compare Quality Side-by-Side'}
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Original size
              </p>
              <p className="mt-1 font-display text-lg font-bold text-slate-950 tabular-nums dark:text-white">
                {formatFileSize(lastResult.originalSize)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Output size
              </p>
              <p className="mt-1 font-display text-lg font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                {formatFileSize(lastResult.outputSize)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Actual change
              </p>
              <p
                className={`mt-1 font-display text-lg font-bold tabular-nums ${
                  lastResult.reduced
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {lastResult.reduced
                  ? `-${lastResult.percentReduction}%`
                  : `${lastResult.percentReduction}%`}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <p>{lastResult.explanation}</p>
          </div>

          {showCompare && !isBatchMode && pdfSource.bytes && (
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Visual Quality Comparison (Page {comparePage} of {lastResult.pageCount})
                </span>
                {lastResult.pageCount > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={comparePage <= 1}
                      onClick={() => setComparePage((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-200 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-700"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={comparePage >= lastResult.pageCount}
                      onClick={() => setComparePage((p) => Math.min(lastResult.pageCount, p + 1))}
                      className="rounded border border-slate-200 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-700"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Original ({formatFileSize(lastResult.originalSize)})
                  </p>
                  <PdfPageCanvas
                    pdfBytes={pdfSource.bytes}
                    pageNumber={comparePage}
                    fitMode="width"
                    maxWidthPx={360}
                  />
                </div>
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                    Optimized ({formatFileSize(lastResult.outputSize)})
                  </p>
                  <PdfPageCanvas
                    pdfBytes={lastResult.bytes}
                    pageNumber={comparePage}
                    fitMode="width"
                    maxWidthPx={360}
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {lastResult && !isBatchMode && !showCompare && (
        <PdfOutputPreview
          bytes={lastResult.bytes}
          pageCount={lastResult.pageCount}
          title="Optimized PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Compression Level
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Choose Smart Hybrid to shrink embedded photos while keeping vector text 100% selectable, or
          raster/target-KB modes for heavy scans.
        </p>
      </div>

      <div className="space-y-2">
        {[
          {
            id: 'smart-images' as const,
            badge: 'Recommended',
            title: 'Smart Hybrid (Keep Selectable Text)',
            desc: 'Recompresses oversized embedded JPEG images in place while preserving crisp vector text, links, and bookmarks.',
          },
          {
            id: 'standard' as const,
            title: 'Standard Lossless Rebuild',
            desc: 'Removes orphaned objects and packs compressed streams with zero visual change.',
          },
          {
            id: 'strip-metadata' as const,
            title: 'Lossless + Strip Metadata',
            desc: 'Removes author, creator, and subject metadata alongside stream optimization.',
          },
          {
            id: 'balanced-raster' as const,
            title: 'Balanced Scan Compression (125 DPI)',
            desc: 'Recompresses every page as a clean JPEG for heavy scanned PDFs. Text becomes raster.',
          },
          {
            id: 'extreme-raster' as const,
            title: 'Maximum Compression (88 DPI)',
            desc: 'Smallest practical file size for email or upload portals. Softens fine print.',
          },
          {
            id: 'target-kb' as const,
            title: 'Target File Size (KB)',
            desc: 'Tries lossless & Smart Hybrid first, then steps down quality automatically to hit your KB cap.',
          },
        ].map((item) => (
          <label
            key={item.id}
            className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
              profile === item.id
                ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
            }`}
          >
            <input
              type="radio"
              name="compression-profile"
              checked={profile === item.id}
              onChange={() => {
                setProfile(item.id);
                if (item.id === 'smart-images') setImageQualityPercent(72);
                if (item.id === 'balanced-raster') setImageQualityPercent(72);
                if (item.id === 'extreme-raster') setImageQualityPercent(48);
              }}
              className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </span>
                {item.badge && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    {item.badge}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {item.desc}
              </p>
            </div>
          </label>
        ))}
      </div>

      {showQualitySlider && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="pdf-compress-quality" className="font-semibold text-slate-800 dark:text-slate-200">
              JPEG image quality
            </label>
            <span className="font-mono font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
              {imageQualityPercent}%
            </span>
          </div>
          <input
            id="pdf-compress-quality"
            type="range"
            min={35}
            max={92}
            step={1}
            value={imageQualityPercent}
            onChange={(e) => setImageQualityPercent(Number(e.target.value))}
            className="mt-2 w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>Smaller file</span>
            <span>Higher detail</span>
          </div>
        </div>
      )}

      {profile === 'target-kb' && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <label
            htmlFor="pdf-target-kb"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            Target max size (KB)
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="pdf-target-kb"
              type="number"
              min={50}
              max={50000}
              step={50}
              value={targetSizeKb}
              onChange={(e) => setTargetSizeKb(Math.max(50, Number(e.target.value) || 500))}
              className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-900"
            />
            <span className="shrink-0 text-xs font-semibold text-slate-500">KB</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[200, 500, 1024, 2048].map((kb) => (
              <button
                key={kb}
                type="button"
                onClick={() => setTargetSizeKb(kb)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}
              </button>
            ))}
          </div>
        </div>
      )}

      {showGrayscaleToggle && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
          <input
            type="checkbox"
            checked={grayscale}
            onChange={(e) => setGrayscale(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-indigo-600"
          />
          <span>
            <strong className="text-slate-900 dark:text-slate-100">Convert images to grayscale</strong>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
              Cuts scanned document &amp; receipt sizes by an extra 30–50%.
            </span>
          </span>
        </label>
      )}

      {estimate && !isBatchMode && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Estimated output range</span>
            <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatFileSize(estimate.estimatedMinBytes)} – {formatFileSize(estimate.estimatedMaxBytes)}
            </span>
          </div>
          {estimate.warning && (
            <div className="flex items-start gap-2 rounded-md border border-amber-300/70 bg-amber-50 p-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{estimate.warning}</span>
            </div>
          )}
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
      primaryActionLabel={isBatchMode ? `Optimize ${lifecycle.files.length} PDFs` : 'Optimize PDF'}
      primaryActionDisabled={
        isBatchMode ? lifecycle.files.length === 0 || hasLockedBatchFile : !pdfSource.bytes
      }
      supportsCancel
      supportsZipDownload={isBatchMode}
      onPrimaryAction={handleCompress}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleCompress}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
