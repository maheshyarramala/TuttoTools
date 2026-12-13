import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ToolWorkspaceProps } from '../../types/tool';
import {
  downloadBlob,
  formatFileSize,
  readFileAsArrayBuffer,
  sanitizeFilename,
} from '../../services/fileService';
import type { PdfLoadError } from '../../services/pdf/pdfJsService';
import { DOCX_THEMES, type DocxThemeId } from '../../services/documents/docxService';
import {
  exportExtractedPdfToDocx,
  extractPdfToStructuredText,
  formatExtractedPdfAsMarkdown,
  formatExtractedPdfAsText,
  type ExtractedPdfDocument,
} from '../../services/documents/pdfToWordService';

const THEME_LIST = Object.values(DOCX_THEMES);

const PdfToWordTextTool: React.FC<ToolWorkspaceProps> = ({ tool: _tool }) => {
  void _tool;

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [extracted, setExtracted] = useState<ExtractedPdfDocument | null>(null);
  const [pageRange, setPageRange] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [needsPassword, setNeedsPassword] = useState<boolean>(false);

  const [previewFormat, setPreviewFormat] = useState<'text' | 'markdown'>('text');
  const [includePageHeaders, setIncludePageHeaders] = useState<boolean>(true);
  const [pageBreakBetweenPages, setPageBreakBetweenPages] = useState<boolean>(true);
  const [docxTheme, setDocxTheme] = useState<DocxThemeId>('blue');
  const [selectedPageFilter, setSelectedPageFilter] = useState<'all' | number>('all');

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isExportingDocx, setIsExportingDocx] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runExtraction = useCallback(
    async (
      bytes: Uint8Array,
      fileName: string,
      opts: { password?: string; pageRange?: string } = {},
    ) => {
      setIsExtracting(true);
      setError(null);
      setStatusMessage(null);
      setProgress({ percent: 5, message: 'Reading PDF pages…' });

      try {
        const doc = await extractPdfToStructuredText(bytes, fileName, {
          password: opts.password,
          pageRange: opts.pageRange,
          onProgress: (percent, message) => setProgress({ percent, message }),
        });
        setExtracted(doc);
        setSelectedPageFilter('all');
        setNeedsPassword(false);
        setStatusMessage(
          `Extracted ${doc.totalWords.toLocaleString()} words across ${doc.extractedPageCount} of ${doc.totalPages} ${doc.totalPages === 1 ? 'page' : 'pages'}.`,
        );
      } catch (err) {
        const pdfErr = err as PdfLoadError | Error;
        if ('code' in pdfErr && (pdfErr.code === 'NEED_PASSWORD' || pdfErr.code === 'INCORRECT_PASSWORD')) {
          setNeedsPassword(true);
        }
        setError(pdfErr instanceof Error ? pdfErr.message : 'Unable to extract text from PDF.');
      } finally {
        setIsExtracting(false);
        setProgress(null);
      }
    },
    [],
  );

  const handleLoadPdfFile = useCallback(
    async (file: File) => {
      setError(null);
      setStatusMessage(null);
      if (file.size === 0) {
        setError(`"${file.name}" is empty (0 bytes).`);
        return;
      }
      if (file.size > 60 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 60 MB local PDF extraction limit.`);
        return;
      }
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        setError(`"${file.name}" is not a PDF file.`);
        return;
      }

      const buf = await readFileAsArrayBuffer(file);
      const bytes = new Uint8Array(buf);
      setSourceFile(file);
      setSourceBytes(bytes);
      setPageRange('');
      setPassword('');
      setNeedsPassword(false);
      await runExtraction(bytes, file.name, {});
    },
    [runExtraction],
  );

  const handleReExtract = async () => {
    if (!sourceBytes || !sourceFile) return;
    await runExtraction(sourceBytes, sourceFile.name, {
      password: password || undefined,
      pageRange: pageRange.trim() || undefined,
    });
  };

  const filteredDoc = useMemo<ExtractedPdfDocument | null>(() => {
    if (!extracted) return null;
    if (selectedPageFilter === 'all') return extracted;
    const only = extracted.pages.filter((p) => p.pageNumber === selectedPageFilter);
    return {
      ...extracted,
      pages: only,
    };
  }, [extracted, selectedPageFilter]);

  const previewText = useMemo(() => {
    if (!filteredDoc) return '';
    return previewFormat === 'markdown'
      ? formatExtractedPdfAsMarkdown(filteredDoc, includePageHeaders)
      : formatExtractedPdfAsText(filteredDoc, includePageHeaders);
  }, [filteredDoc, previewFormat, includePageHeaders]);

  const handleDownloadWord = async () => {
    if (!extracted) return;
    setIsExportingDocx(true);
    setError(null);
    try {
      const result = await exportExtractedPdfToDocx(extracted, {
        includePageHeaders,
        pageBreakBetweenPages,
        theme: docxTheme,
        documentTitle: extracted.fileName.replace(/\.pdf$/i, ''),
      });
      downloadBlob(result.blob, result.fileName);
      setStatusMessage(`Downloaded Word document ${result.fileName} (${formatFileSize(result.blob.size)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Word (.docx) file.');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleDownloadTextOrMd = (ext: '.txt' | '.md') => {
    if (!extracted) return;
    const content =
      ext === '.md'
        ? formatExtractedPdfAsMarkdown(extracted, includePageHeaders)
        : formatExtractedPdfAsText(extracted, includePageHeaders);
    const stem = sanitizeFilename(extracted.fileName.replace(/\.pdf$/i, ''), 'converted-pdf');
    const fileName = `${stem}${ext}`;
    const blob = new Blob([content], {
      type: ext === '.md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    downloadBlob(blob, fileName);
    setStatusMessage(`Downloaded ${fileName} (${formatFileSize(blob.size)}).`);
  };

  const handleCopyText = async () => {
    if (!previewText) return;
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard copy failed. Select the text manually to copy.');
    }
  };

  const handleClear = () => {
    setSourceFile(null);
    setSourceBytes(null);
    setExtracted(null);
    setPageRange('');
    setPassword('');
    setNeedsPassword(false);
    setError(null);
    setStatusMessage(null);
  };

  return (
    <div className="space-y-5">
      {/* PDF Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleLoadPdfFile(file);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Upload PDF file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleLoadPdfFile(file);
            e.target.value = '';
          }}
        />
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop a PDF file here to convert to Word (.docx) or Text (.txt / .md)
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Reconstructs headings and paragraphs locally using PDF.js — your PDF never leaves your device (up to 60 MB).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isExtracting ? 'Extracting PDF…' : 'Choose PDF File'}</span>
            </button>
            {sourceFile && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Password prompt for encrypted PDFs */}
      {needsPassword && sourceFile && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <Lock className="h-4 w-4" />
            <span>Password required for {sourceFile.name}</span>
          </div>
          <input
            type="password"
            aria-label="PDF password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter PDF open password"
            className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-amber-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={isExtracting}
            onClick={() => void handleReExtract()}
            className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Unlock &amp; Extract
          </button>
        </div>
      )}

      {progress && (
        <div
          role="status"
          className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 dark:border-blue-900/60 dark:bg-blue-950/30"
        >
          <div className="flex items-center justify-between text-xs font-medium text-blue-800 dark:text-blue-200">
            <span>{progress.message}</span>
            <span className="font-mono tabular-nums">{progress.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900/60">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      {extracted && (
        <>
          {extracted.scannedPages.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                No embedded text layer was found on page(s){' '}
                <strong>{extracted.scannedPages.slice(0, 12).join(', ')}</strong>
                {extracted.scannedPages.length > 12 ? '…' : ''}. Those pages may be scanned images — use TuttoTools’s{' '}
                <strong>Advanced PDF Studio</strong> OCR mode if you need text recognition from scanned pages.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Export & Page Range Controls */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
              <div className="border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {extracted.fileName}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {extracted.extractedPageCount}/{extracted.totalPages} pages ·{' '}
                  {extracted.totalWords.toLocaleString()} words
                </p>
              </div>

              {/* Optional Page Range Re-extract */}
              <div className="space-y-1.5">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Page Range (blank = all pages)
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      aria-label="PDF page range"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      placeholder={`e.g. 1-${Math.min(3, extracted.totalPages)}`}
                      className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={isExtracting}
                      onClick={() => void handleReExtract()}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Apply
                    </button>
                  </div>
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Word Document Theme</span>
                <select
                  aria-label="Word export theme"
                  value={docxTheme}
                  onChange={(e) => setDocxTheme(e.target.value as DocxThemeId)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includePageHeaders}
                    onChange={(e) => setIncludePageHeaders(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Include page headers (Page 1, Page 2…)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pageBreakBetweenPages}
                    onChange={(e) => setPageBreakBetweenPages(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Insert Word page break after each PDF page</span>
                </label>
              </div>

              {/* Export Action Buttons */}
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isExportingDocx}
                  onClick={() => void handleDownloadWord()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>{isExportingDocx ? 'Building Word (.docx)…' : 'Download Word (.docx)'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadTextOrMd('.txt')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadTextOrMd('.md')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .MD</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Extracted Preview Panel */}
            <div className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter preview by page"
                    value={selectedPageFilter}
                    onChange={(e) =>
                      setSelectedPageFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                    }
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Extracted Pages ({extracted.pages.length})</option>
                    {extracted.pages.map((p) => (
                      <option key={p.pageNumber} value={p.pageNumber}>
                        Page {p.pageNumber} ({p.wordCount} words)
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewFormat('text')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        previewFormat === 'text'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Plain Text
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFormat('markdown')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        previewFormat === 'markdown'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Markdown
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Text'}</span>
                </button>
              </div>

              <div className="flex-1 p-4">
                <textarea
                  readOnly
                  rows={18}
                  aria-label="Extracted PDF text preview"
                  value={previewText}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:bg-white focus:text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950 dark:focus:text-slate-100"
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PdfToWordTextTool;
