import {
  Archive,
  Check,
  Copy,
  Download,
  File as FileIcon,
  RotateCcw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import {
  createZipFromOutputs,
  downloadBlob,
  formatFileSize,
} from '../../services/fileService';
import { detectInAppBrowser } from '../../services/inAppBrowserService';
import { getHandoffDestinationsForOutput } from '../../services/toolHandoffService';
import type { ToolOutputItem } from '../../types/engine';
import { SendToToolMenu } from './SendToToolMenu';

export interface OutputPanelProps {
  outputs: ToolOutputItem[];
  supportsZipDownload?: boolean;
  zipFileName?: string;
  onRemoveOutput?: (outputId: string) => void;
  onReset?: () => void;
}

export function OutputPanel({
  outputs,
  supportsZipDownload = true,
  zipFileName = 'tuttotools-outputs.zip',
  onRemoveOutput,
  onReset,
}: OutputPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const { showToast } = useToast();
  const inRouter = useInRouterContext();

  if (outputs.length === 0) {
    return null;
  }

  const downloadableOutputs = outputs.filter((item) => Boolean(item.blob));

  const handleDownloadSingle = (item: ToolOutputItem) => {
    if (!item.blob) return;
    const finalName = downloadBlob(item.blob, item.fileName ?? item.label);
    if (!detectInAppBrowser().isInApp) {
      showToast({
        title: 'Download started',
        description: finalName,
        variant: 'success',
      });
    }
  };

  const handleCopyText = async (item: ToolOutputItem) => {
    if (typeof item.textContent !== 'string') return;
    try {
      await navigator.clipboard.writeText(item.textContent);
      setCopiedId(item.id);
      showToast({
        title: 'Copied to clipboard',
        description: `${item.label} copied cleanly.`,
        variant: 'success',
      });
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Select and copy the output text manually.',
        variant: 'error',
      });
    }
  };

  const handleDownloadAllZip = async () => {
    if (downloadableOutputs.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const { blob, fileName } = await createZipFromOutputs(downloadableOutputs, zipFileName);
      downloadBlob(blob, fileName);
      if (!detectInAppBrowser().isInApp) {
        showToast({
          title: 'ZIP archive ready',
          description: `Bundled ${downloadableOutputs.length} files into ${fileName}.`,
          variant: 'success',
        });
      }
    } catch {
      showToast({
        title: 'Could not create ZIP archive',
        description: 'Try downloading files individually.',
        variant: 'error',
      });
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <section
      aria-label="Generated outputs"
      className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-slate-800">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Output {outputs.length > 1 ? `(${outputs.length} files)` : ''}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-slate-400">
            Generated locally in your browser. Temporary preview URLs are cleared automatically on reset.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {supportsZipDownload && downloadableOutputs.length > 1 && (
            <button
              type="button"
              disabled={isZipping}
              onClick={handleDownloadAllZip}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              {isZipping ? 'Creating ZIP...' : 'Download All as ZIP'}
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {outputs.map((item) => (
          <div
            key={item.id}
            className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-4 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400">
                  <FileIcon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.fileName ?? item.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {item.mimeType} · {formatFileSize(item.sizeBytes)}
                    {item.metadata &&
                      Object.entries(item.metadata).map(([key, value]) => (
                        <span key={key}>
                          {' '}
                          · {key}: {value}
                        </span>
                      ))}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {typeof item.textContent === 'string' && (
                  <button
                    type="button"
                    onClick={() => void handleCopyText(item)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                )}

                {item.blob && (
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(item)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </button>
                )}

                {onRemoveOutput && (
                  <button
                    type="button"
                    onClick={() => onRemoveOutput(item.id)}
                    aria-label={`Remove output ${item.fileName ?? item.label}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Safe Image Preview */}
            {item.kind === 'image' && item.objectUrl && (
              <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                <img
                  src={item.objectUrl}
                  alt={item.label}
                  className="mx-auto max-h-72 w-auto rounded object-contain"
                />
              </div>
            )}

            {/* Safe Plain-Text / JSON Preview (never renders raw HTML) */}
            {(item.kind === 'text' || item.kind === 'json') &&
              typeof item.textContent === 'string' && (
                <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  {item.textContent}
                </pre>
              )}

            {/* Cross-Tool Handoff ("Continue in…" + "Send to…") */}
            {inRouter && (item.blob || typeof item.textContent === 'string') && (
              <OutputHandoffRow item={item} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function OutputHandoffRow({ item }: { item: ToolOutputItem }) {
  const location = useLocation();
  const fileName = item.fileName ?? item.label;
  const mimeType = item.mimeType || 'application/octet-stream';
  const currentSlug = location.pathname.startsWith('/tools/')
    ? location.pathname.replace('/tools/', '').split('/')[0]
    : undefined;

  const destinations = getHandoffDestinationsForOutput(mimeType, fileName, currentSlug);
  if (destinations.length === 0) return null;

  const getPayload = () => {
    if (item.blob) {
      return { blob: item.blob, fileName, mimeType };
    }
    if (typeof item.textContent === 'string') {
      return {
        blob: new Blob([item.textContent], { type: mimeType }),
        fileName,
        mimeType,
      };
    }
    return null;
  };

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        Continue in:
      </span>
      <SendToToolMenu
        getFilePayload={getPayload}
        mimeType={mimeType}
        fileName={fileName}
        currentSlug={currentSlug}
        inlineCount={3}
        buttonLabel="Send to…"
        compact
      />
    </div>
  );
}
