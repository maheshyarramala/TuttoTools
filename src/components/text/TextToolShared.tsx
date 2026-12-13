import { Check, Copy, Download, Sparkles, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { downloadBlob, readFileAsText, sanitizeFilename } from '../../services/fileService';

export function TextActionToolbar({
  onCopy,
  copyDisabled = false,
  onDownload,
  downloadDisabled = false,
  downloadFileName = 'tuttotools-text.txt',
  onUploadText,
  onLoadExample,
  onClear,
}: {
  onCopy?: () => string;
  copyDisabled?: boolean;
  onDownload?: () => string;
  downloadDisabled?: boolean;
  downloadFileName?: string;
  onUploadText?: (content: string) => void;
  onLoadExample?: () => void;
  onClear?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopy = async () => {
    if (!onCopy) return;
    const text = onCopy();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleDownload = () => {
    if (!onDownload) return;
    const text = onDownload();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, sanitizeFilename(downloadFileName, 'tuttotools-text.txt'));
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadText) return;
    if (file.size > 5 * 1024 * 1024) return;
    try {
      const content = await readFileAsText(file);
      onUploadText(content);
    } catch {
      // ignore unreadable file
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center gap-2">
        {onLoadExample && (
          <button
            type="button"
            onClick={onLoadExample}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Load Example
          </button>
        )}
        {onUploadText && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.log,text/plain"
              className="sr-only"
              onChange={(e) => void handleFileChange(e)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import .txt
            </button>
          </>
        )}
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onCopy && (
          <button
            type="button"
            disabled={copyDisabled}
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy Result'}
          </button>
        )}
        {onDownload && (
          <button
            type="button"
            disabled={downloadDisabled}
            onClick={handleDownload}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download .txt
          </button>
        )}
      </div>
    </div>
  );
}
