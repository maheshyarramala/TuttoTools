import { Cpu, Pipette, ShieldCheck, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSingleImageSource } from '../../hooks/useSingleImageSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import {
  refineCutoutBlob,
  removeBackgroundLocally,
  removeBackgroundSmartEdge,
} from '../../services/image/imageBackgroundRemoval';
import { RASTER_ONLY_SINGLE_VALIDATION } from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

type BackdropStyle = 'checkerboard' | 'light' | 'dark' | 'blue';
type RemovalEngine = 'neural' | 'smart-edge';

const EXPORT_BG_PRESETS = [
  { id: 'transparent', label: 'Transparent' },
  { id: '#ffffff', label: 'White' },
  { id: '#0b1120', label: 'Navy' },
  { id: '#2563eb', label: 'Blue' },
] as const;

export default function BackgroundRemovalTool({ tool }: { tool: ToolDefinition }) {
  const [engine, setEngine] = useState<RemovalEngine>('neural');
  const [model, setModel] = useState<'isnet_quint8' | 'isnet_fp16'>('isnet_quint8');

  // Instant Offline Smart Edge controls
  const [tolerance, setTolerance] = useState(26);
  const [feather, setFeather] = useState(3);
  const [removeInterior, setRemoveInterior] = useState(false);
  const [seedPoint, setSeedPoint] = useState<{ x: number; y: number } | null>(null);
  const [seedColorHex, setSeedColorHex] = useState<string | null>(null);

  // Preview & Post-Cutout Polish controls
  const [backdrop, setBackdrop] = useState<BackdropStyle>('checkerboard');
  const [haloCleanup, setHaloCleanup] = useState(0);
  const [exportBackground, setExportBackground] = useState<'transparent' | string>('transparent');

  const [rawCutoutBlob, setRawCutoutBlob] = useState<Blob | null>(null);
  const [rawCutoutMeta, setRawCutoutMeta] = useState<{
    width: number;
    height: number;
    engineLabel: string;
  } | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [refinedOutputs, setRefinedOutputs] = useState<ReturnType<typeof createBlobOutput>[] | null>(
    null,
  );
  const [isRefining, setIsRefining] = useState(false);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: RASTER_ONLY_SINGLE_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const source = useSingleImageSource(activeFile);

  // Clean up local comparison URL on change or unmount
  useEffect(() => {
    return () => {
      if (resultUrl) {
        URL.revokeObjectURL(resultUrl);
      }
    };
  }, [resultUrl]);

  // Clean up refined output object URLs when replaced or unmounted
  useEffect(() => {
    return () => {
      refinedOutputs?.forEach((item) => {
        if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
      });
    };
  }, [refinedOutputs]);

  const buildOutputItem = useCallback(
    (blob: Blob, width: number, height: number, engineLabel: string, bg: string) => {
      const fileName = activeFile
        ? generateOutputFilename(activeFile.name, 'no-bg', '.png')
        : 'cutout-no-bg.png';
      return createBlobOutput(blob, {
        label: bg === 'transparent' ? 'Transparent PNG Cutout' : 'PNG Cutout (Custom Backdrop)',
        fileName,
        mimeType: 'image/png',
        kind: 'image',
        metadata: {
          Format: bg === 'transparent' ? 'PNG (Alpha Transparency)' : `PNG (${bg} Backdrop)`,
          Dimensions: width > 0 && height > 0 ? `${width} × ${height} px` : 'Preserved',
          Engine: engineLabel,
          Size: formatFileSize(blob.size),
        },
      });
    },
    [activeFile],
  );

  // Re-apply post-cutout halo cleanup & solid background fill without re-running ONNX
  const applyRefinement = useCallback(
    async (nextHalo: number, nextBg: 'transparent' | string) => {
      if (!rawCutoutBlob || !rawCutoutMeta) return;
      setIsRefining(true);
      try {
      const refined = await refineCutoutBlob(rawCutoutBlob, {
        haloCleanup: nextHalo,
        backgroundColor: nextBg,
      });
      const nextUrl = URL.createObjectURL(refined.blob);
      setResultUrl(nextUrl);
      const outputItem = buildOutputItem(
        refined.blob,
        refined.width || rawCutoutMeta.width,
        refined.height || rawCutoutMeta.height,
        rawCutoutMeta.engineLabel,
        nextBg,
      );
      setRefinedOutputs([outputItem]);
    } finally {
      setIsRefining(false);
    }
  }, [rawCutoutBlob, rawCutoutMeta, buildOutputItem]);

  const runRemoval = (overrideEngine?: RemovalEngine) => {
    if (!activeFile) return;
    const activeEngine = overrideEngine ?? engine;
    setRefinedOutputs(null);

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const removed =
        activeEngine === 'smart-edge'
          ? await removeBackgroundSmartEdge(activeFile.file, {
              tolerance,
              feather,
              removeInterior,
              seedPoint,
              onProgress: reportProgress,
              signal,
            })
          : await removeBackgroundLocally(activeFile.file, {
              model,
              onProgress: reportProgress,
              signal,
            });

      const engineLabel =
        activeEngine === 'smart-edge'
          ? `Instant Smart Backdrop (Tolerance ${tolerance})`
          : model === 'isnet_fp16'
            ? 'ISNet FP16 (High Precision)'
            : 'ISNet Quantized (Fast)';

      setRawCutoutBlob(removed.blob);
      setRawCutoutMeta({
        width: removed.width,
        height: removed.height,
        engineLabel,
      });

      const finalResult =
        haloCleanup > 0 || exportBackground !== 'transparent'
          ? await refineCutoutBlob(removed.blob, {
              haloCleanup,
              backgroundColor: exportBackground,
            })
          : removed;

      const nextUrl = URL.createObjectURL(finalResult.blob);
      setResultUrl(nextUrl);

      return [
        buildOutputItem(
          finalResult.blob,
          finalResult.width || removed.width,
          finalResult.height || removed.height,
          engineLabel,
          exportBackground,
        ),
      ];
    });
  };

  const handleSampleBackgroundClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (engine !== 'smart-edge') return;
    const img = sourceImgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setSeedPoint({ x: normX, y: normY });

    // Best-effort pixel color swatch sampling for UI feedback
    let sampleCanvas: HTMLCanvasElement | null = null;
    try {
      sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = img.naturalWidth || 1;
      sampleCanvas.height = img.naturalHeight || 1;
      const ctx = sampleCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const px = Math.min(sampleCanvas.width - 1, Math.round(normX * (sampleCanvas.width - 1)));
        const py = Math.min(sampleCanvas.height - 1, Math.round(normY * (sampleCanvas.height - 1)));
        const pixel = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[pixel[0], pixel[1], pixel[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')}`;
        setSeedColorHex(hex);
      }
    } catch {
      setSeedColorHex(null);
    } finally {
      if (sampleCanvas) {
        sampleCanvas.width = 0;
        sampleCanvas.height = 0;
      }
    }
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setResultUrl(null);
    setRefinedOutputs(null);
    setRawCutoutBlob(null);
    setRawCutoutMeta(null);
    setSeedPoint(null);
    setSeedColorHex(null);
    setHaloCleanup(0);
    setExportBackground('transparent');
  };

  const backdropClass =
    backdrop === 'checkerboard'
      ? 'bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]'
      : backdrop === 'light'
        ? 'bg-white'
        : backdrop === 'dark'
          ? 'bg-slate-950'
          : 'bg-blue-600';

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setResultUrl(null);
          setRefinedOutputs(null);
          setRawCutoutBlob(null);
          setRawCutoutMeta(null);
          setSeedPoint(null);
          setSeedColorHex(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={() => handleReset()}
        onClearAll={handleReset}
        validationRules={RASTER_ONLY_SINGLE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Upload a photo to remove its background"
        description="Accepts PNG, JPEG, WebP, AVIF, GIF, or BMP. Your image stays 100% on your device."
      />

      {source.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {source.error}
        </div>
      )}

      {lifecycle.status === 'failed' && engine === 'neural' && activeFile && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-blue-900 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200">
          <span>
            Need an immediate cutout without downloading ONNX model weights? Switch to our zero-download offline engine.
          </span>
          <button
            type="button"
            onClick={() => {
              setEngine('smart-edge');
              runRemoval('smart-edge');
            }}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            Try Instant Offline Mode
          </button>
        </div>
      )}

      {source.previewUrl && activeFile && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              {resultUrl ? 'Before & After Comparison' : 'Source Image Preview'}
            </h2>

            {resultUrl && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Preview:
                </span>
                {(
                  [
                    { id: 'checkerboard', label: 'Transparent' },
                    { id: 'light', label: 'White' },
                    { id: 'dark', label: 'Dark' },
                    { id: 'blue', label: 'Blue' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBackdrop(opt.id)}
                    className={`min-h-[30px] rounded border px-2 text-[11px] font-semibold transition-colors ${
                      backdrop === opt.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-sky-400 dark:bg-blue-950/60 dark:text-sky-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={`grid grid-cols-1 gap-4 ${resultUrl ? 'sm:grid-cols-2' : ''}`}>
            <figure className="space-y-1.5">
              <figcaption className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span>
                  Original ({source.width} × {source.height} px)
                </span>
                {engine === 'smart-edge' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-sky-400">
                    <Pipette className="h-3 w-3" aria-hidden="true" />
                    Click backdrop to pick color
                  </span>
                )}
              </figcaption>
              <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-2 dark:border-slate-700 dark:bg-slate-950">
                <img
                  ref={sourceImgRef}
                  src={source.previewUrl}
                  alt={`Original image ${activeFile.name}`}
                  onClick={handleSampleBackgroundClick}
                  className={`max-h-full max-w-full object-contain ${
                    engine === 'smart-edge' ? 'cursor-crosshair' : ''
                  }`}
                />
              </div>
            </figure>

            {resultUrl && (
              <figure className="space-y-1.5">
                <figcaption className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span>
                    {exportBackground === 'transparent'
                      ? 'Background Removed (Transparent PNG)'
                      : 'Cutout with Custom Backdrop'}
                  </span>
                  {isRefining && (
                    <span className="text-[11px] text-slate-500">Refining edges…</span>
                  )}
                </figcaption>
                <div
                  className={`flex h-64 items-center justify-center overflow-hidden rounded-lg border border-slate-200 p-2 dark:border-slate-700 ${backdropClass}`}
                >
                  <img
                    src={resultUrl}
                    alt={`Transparent background-removed cutout of ${activeFile.name}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              </figure>
            )}
          </div>

          {resultUrl && rawCutoutBlob && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                Edge Polish &amp; Export Backdrop
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Halo Edge Cleanup</span>
                    <span className="font-mono text-[11px] text-slate-500">{haloCleanup}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={2}
                    value={haloCleanup}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setHaloCleanup(next);
                      void applyRefinement(next, exportBackground);
                    }}
                    className="w-full accent-blue-600"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Removes faint gray or white edge haze without re-running the AI model.
                  </p>
                </label>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Export File Background
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EXPORT_BG_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setExportBackground(preset.id);
                          void applyRefinement(haloCleanup, preset.id);
                        }}
                        className={`min-h-[30px] rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                          exportBackground === preset.id
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <label
                      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      title="Pick custom export background color"
                    >
                      <span>Custom</span>
                      <input
                        type="color"
                        aria-label="Custom export background color"
                        value={exportBackground === 'transparent' ? '#ffffff' : exportBackground}
                        onChange={(e) => {
                          setExportBackground(e.target.value);
                          void applyRefinement(haloCleanup, e.target.value);
                        }}
                        className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Removal Engine
        </h2>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setEngine('neural')}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              engine === 'neural'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            AI Neural (Photos)
          </button>
          <button
            type="button"
            onClick={() => setEngine('smart-edge')}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              engine === 'smart-edge'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Instant Offline
          </button>
        </div>
      </div>

      {engine === 'neural' ? (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Local Segmentation Model
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Powered by an open-source ONNX segmentation model running directly inside your browser via WebAssembly. Oversized photos are automatically normalized for stable performance.
          </p>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => setModel('isnet_quint8')}
              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                model === 'isnet_quint8'
                  ? 'border-blue-600 bg-blue-50 dark:border-sky-400 dark:bg-blue-950/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Balanced &amp; Fast (ISNet Quantized)
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Smaller download (~40 MB cached once in browser) and faster local inference on laptops and phones.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setModel('isnet_fp16')}
              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                model === 'isnet_fp16'
                  ? 'border-blue-600 bg-blue-50 dark:border-sky-400 dark:bg-blue-950/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                High Precision (ISNet FP16)
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Higher-precision edges for hair and fine details (~80 MB model download cached locally).
              </p>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Smart Edge Backdrop Removal
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Zero download and instant execution. Best for logos, product photos, studio backdrops, and graphics.
            </p>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Color Tolerance</span>
              <span className="font-mono text-[11px]">{tolerance}</span>
            </div>
            <input
              type="range"
              min={5}
              max={85}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Edge Feathering</span>
              <span className="font-mono text-[11px]">{feather} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={feather}
              onChange={(e) => setFeather(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={removeInterior}
              onChange={(e) => setRemoveInterior(e.target.checked)}
              className="h-4 w-4 rounded accent-blue-600"
            />
            <span>Remove enclosed holes (letters, handles)</span>
          </label>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/60">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              {seedColorHex ? (
                <>
                  <span
                    className="inline-block h-3.5 w-3.5 rounded border border-slate-300"
                    style={{ backgroundColor: seedColorHex }}
                  />
                  Picked: <strong className="font-mono">{seedColorHex}</strong>
                </>
              ) : (
                'Auto-detect dominant border color'
              )}
            </span>
            {seedPoint && (
              <button
                type="button"
                onClick={() => {
                  setSeedPoint(null);
                  setSeedColorHex(null);
                }}
                className="font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                Auto
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          Zero Image Upload
        </div>
        <p className="leading-relaxed">
          Your photo never leaves your device. AI Neural mode caches open-source ONNX weights locally (with automatic CDN fallback), while Instant Offline mode requires zero downloads.
        </p>
        <div className="flex items-center gap-2 pt-1 font-semibold text-slate-900 dark:text-slate-100">
          <Cpu className="h-4 w-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          Output Format
        </div>
        <p className="leading-relaxed">
          Exported as lossless PNG with full alpha transparency or your chosen solid backdrop.
        </p>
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
      outputs={refinedOutputs ?? lifecycle.outputs}
      primaryActionLabel="Remove Background Locally"
      primaryActionDisabled={!activeFile || source.loading || Boolean(source.error)}
      supportsCancel={true}
      supportsZipDownload={false}
      onPrimaryAction={() => runRemoval()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={() => runRemoval()}
      onReset={handleReset}
      onRemoveOutput={(id) => {
        setRefinedOutputs(null);
        lifecycle.removeOutput(id);
      }}
    />
  );
}
