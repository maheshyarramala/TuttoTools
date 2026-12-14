import { Cpu, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSingleImageSource } from '../../hooks/useSingleImageSource';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { removeBackgroundLocally } from '../../services/image/imageBackgroundRemoval';
import { RASTER_ONLY_SINGLE_VALIDATION } from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

type BackdropStyle = 'checkerboard' | 'light' | 'dark' | 'indigo';

export default function BackgroundRemovalTool({ tool }: { tool: ToolDefinition }) {
  const [model, setModel] = useState<'isnet_quint8' | 'isnet_fp16'>('isnet_quint8');
  const [backdrop, setBackdrop] = useState<BackdropStyle>('checkerboard');
  const [resultUrl, setResultUrl] = useState<string | null>(null);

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

  const handleRemoveBackground = () => {
    if (!activeFile) return;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const removed = await removeBackgroundLocally(activeFile.file, {
        model,
        onProgress: reportProgress,
        signal,
      });

      const nextUrl = URL.createObjectURL(removed.blob);
      setResultUrl(nextUrl);

      return [
        createBlobOutput(removed.blob, {
          label: 'Transparent PNG Cutout',
          fileName: generateOutputFilename(activeFile.name, 'no-bg', '.png'),
          mimeType: 'image/png',
          kind: 'image',
          metadata: {
            Format: 'PNG (Alpha Transparency)',
            Dimensions:
              removed.width > 0 && removed.height > 0
                ? `${removed.width} × ${removed.height} px`
                : 'Preserved',
            Model: model === 'isnet_fp16' ? 'ISNet FP16 (High Precision)' : 'ISNet Quantized (Fast)',
            Size: formatFileSize(removed.sizeBytes),
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setResultUrl(null);
  };

  const backdropClass =
    backdrop === 'checkerboard'
      ? 'bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]'
      : backdrop === 'light'
        ? 'bg-white'
        : backdrop === 'dark'
          ? 'bg-slate-950'
          : 'bg-indigo-600';

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setResultUrl(null);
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

      {source.previewUrl && activeFile && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {resultUrl ? 'Before & After Comparison' : 'Source Image Preview'}
            </h2>

            {resultUrl && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Backdrop:
                </span>
                {(
                  [
                    { id: 'checkerboard', label: 'Transparent' },
                    { id: 'light', label: 'White' },
                    { id: 'dark', label: 'Dark' },
                    { id: 'indigo', label: 'Color' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBackdrop(opt.id)}
                    className={`min-h-[30px] rounded border px-2 text-[11px] font-semibold transition-colors ${
                      backdrop === opt.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${resultUrl ? 'sm:grid-cols-2' : ''}`}
          >
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Original ({source.width} × {source.height} px)
              </figcaption>
              <div className="flex h-64 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-2 dark:border-slate-700 dark:bg-slate-950">
                <img
                  src={source.previewUrl}
                  alt={`Original image ${activeFile.name}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            </figure>

            {resultUrl && (
              <figure className="space-y-1.5">
                <figcaption className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Background Removed (Transparent PNG)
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
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Local Segmentation Model
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Powered by an open-source ONNX segmentation model running directly inside your browser via WebAssembly.
        </p>

        <div className="mt-3 space-y-2">
          <button
            type="button"
            onClick={() => setModel('isnet_quint8')}
            className={`w-full rounded-lg border p-3 text-left transition-colors ${
              model === 'isnet_quint8'
                ? 'border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/50'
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
                ? 'border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/50'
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

      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          Zero Image Upload
        </div>
        <p className="leading-relaxed">
          On your first run, the browser downloads open-source ONNX model weights into local cache. Your photo never leaves your device and is never sent to any paid API.
        </p>
        <div className="flex items-center gap-2 pt-1 font-semibold text-slate-900 dark:text-slate-100">
          <Cpu className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          Output Format
        </div>
        <p className="leading-relaxed">
          Always exported as a lossless PNG with full alpha transparency.
        </p>
        <div className="pt-1 font-semibold text-slate-900 dark:text-slate-100">
          About cancellation
        </div>
        <p className="leading-relaxed">
          Cancel discards the result and stops progress updates. If ONNX inference is already running, the browser may continue using CPU until that operation finishes because the model library does not expose immediate inference cancellation.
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
      outputs={lifecycle.outputs}
      primaryActionLabel="Remove Background Locally"
      primaryActionDisabled={!activeFile || source.loading || Boolean(source.error)}
      supportsCancel={true}
      supportsZipDownload={false}
      onPrimaryAction={handleRemoveBackground}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleRemoveBackground}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
