import { AlertCircle, Download, FileImage, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize } from '../../services/fileService';
import {
  decodeBase64ToImage,
  type DecodedBase64ImageResult,
} from '../../services/image/imageBase64';
import type { ToolDefinition } from '../../types/tool';

// Valid tiny 4x4 indigo PNG Data URI for instant testing
const SAMPLE_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8DAwMDAxAAJAAn8AQH3t3t0AAAAAElFTkSuQmCC';

export default function Base64ToImageTool({ tool }: { tool: ToolDefinition }) {
  const [input, setInput] = useState<string>('');
  const [decoded, setDecoded] = useState<DecodedBase64ImageResult | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [decodedDims, setDecodedDims] = useState<{ width: number; height: number } | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const { showToast } = useToast();

  // Revoke any active Blob preview URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const replacePreviewUrl = (nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  };

  const handleDecode = (rawText?: string) => {
    const candidate = rawText ?? input;
    try {
      const result = decodeBase64ToImage(candidate);
      const nextUrl = URL.createObjectURL(result.blob);
      setDecoded(result);
      replacePreviewUrl(nextUrl);
      setDecodeError(null);
      setDecodedDims(null);
    } catch (err) {
      setDecoded(null);
      replacePreviewUrl(null);
      setDecodedDims(null);
      setDecodeError(
        err instanceof Error ? err.message : 'Unable to decode the provided Base64 string.',
      );
    }
  };

  const handleLoadSample = () => {
    setInput(SAMPLE_PNG_DATA_URI);
    handleDecode(SAMPLE_PNG_DATA_URI);
  };

  const handleClear = () => {
    setInput('');
    setDecoded(null);
    replacePreviewUrl(null);
    setDecodeError(null);
    setDecodedDims(null);
  };

  const handleDownload = () => {
    if (!decoded) return;
    const fileName = `tuttotools-decoded-image${decoded.extension}`;
    downloadBlob(decoded.blob, fileName);
    showToast({
      title: 'Image downloaded',
      description: `Saved ${fileName} (${formatFileSize(decoded.sizeBytes)}).`,
      variant: 'success',
    });
  };

  const inputPanel = (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="base64-input"
            className="font-display text-sm font-bold text-slate-950 dark:text-white"
          >
            Paste Base64 String or Data URI
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Load Sample PNG
            </button>
            {input && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>

        <textarea
          id="base64-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={8}
          placeholder="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA... or raw Base64 payload"
          className="mt-3 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:bg-white focus:text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900 dark:focus:text-slate-100"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Supports raw Base64 or full Data URIs for PNG, JPEG, WebP, GIF, BMP, AVIF, and sanitized SVG.
          </span>
          <span className="font-mono tabular-nums">{input.trim().length.toLocaleString()} chars</span>
        </div>
      </div>

      {decodeError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unable to decode Base64 image</p>
            <p className="mt-0.5 text-xs leading-relaxed">{decodeError}</p>
          </div>
        </div>
      )}

      {decoded && previewUrl && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold text-slate-950 dark:text-white">
              <FileImage className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Decoded Image Preview
            </h2>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download {decoded.extension.toUpperCase()}
            </button>
          </div>

          <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-4 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
            <img
              src={previewUrl}
              alt="Decoded Base64 image preview"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setDecodedDims({ width: img.naturalWidth, height: img.naturalHeight });
                }
              }}
              className="max-h-80 max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
        Decoded File Details
      </h2>

      {decoded ? (
        <dl className="space-y-2.5 text-xs tabular-nums">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Detected Format</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">{decoded.format}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">MIME Type</dt>
            <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {decoded.mimeType}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">File Extension</dt>
            <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {decoded.extension}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Decoded Size</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">
              {formatFileSize(decoded.sizeBytes)}
            </dd>
          </div>
          {decodedDims && (
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Dimensions</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                {decodedDims.width} × {decodedDims.height} px
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Paste a Base64 string or Data URI and click <strong>Decode Image</strong>. Binary signatures are checked locally and SVG payloads are sanitized before previewing.
        </p>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      primaryActionLabel="Decode Base64 to Image"
      primaryActionDisabled={input.trim().length === 0}
      onPrimaryAction={() => handleDecode()}
      onReset={input || decoded ? handleClear : undefined}
      supportsZipDownload={false}
    />
  );
}
