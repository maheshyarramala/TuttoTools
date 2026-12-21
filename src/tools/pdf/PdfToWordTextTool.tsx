import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine';
import type { ToolWorkspaceProps } from '../../types/tool';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import {
  downloadBlob,
  formatFileSize,
  readFileAsArrayBuffer,
  sanitizeFilename,
} from '../../services/fileService';
import type { PdfLoadError } from '../../services/pdf/pdfJsService';
import { validateSingleFile } from '../../services/fileValidationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import { DOCX_THEMES, type DocxThemeId } from '../../services/documents/docxService';
import {
  exportExtractedPdfToDocx,
  exportPdfPagesAsVisualDocx,
  extractPdfToStructuredText,
  formatExtractedPdfAsMarkdown,
  formatExtractedPdfAsText,
  type ExtractedPdfDocument,
  type ExtractedPdfParagraph,
} from '../../services/documents/pdfToWordService';

const THEME_LIST = Object.values(DOCX_THEMES);

const PdfToWordTextTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [extracted, setExtracted] = useState<ExtractedPdfDocument | null>(null);
  const [editedTextOverride, setEditedTextOverride] = useState<string | null>(null);
  const [pageTextOverrides, setPageTextOverrides] = useState<Record<number, string>>({});
  const [pageRange, setPageRange] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [needsPassword, setNeedsPassword] = useState<boolean>(false);

  const [previewFormat, setPreviewFormat] = useState<'text' | 'markdown'>('text');
  const [includePageHeaders, setIncludePageHeaders] = useState<boolean>(true);
  const [pageBreakBetweenPages, setPageBreakBetweenPages] = useState<boolean>(true);
  const [docxTheme, setDocxTheme] = useState<DocxThemeId>('blue');
  const [wordLayoutMode, setWordLayoutMode] = useState<'visual' | 'editable'>('editable');
  const [selectedPageFilter, setSelectedPageFilter] = useState<'all' | number>('all');

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isRunningOcr, setIsRunningOcr] = useState<boolean>(false);
  const [isExportingDocx, setIsExportingDocx] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const runExtraction = useCallback(
    async (
      bytes: Uint8Array,
      fileName: string,
      opts: { password?: string; pageRange?: string } = {},
    ) => {
      setIsExtracting(true);
      setError(null);
      setStatusMessage(null);
      setEditedTextOverride(null);
      setProgress({ percent: 5, message: 'Reading PDF pages…' });
      setPageTextOverrides({});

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
      const validation = await validateSingleFile(file, {
        ...SINGLE_PDF_VALIDATION,
        maxFileSizeBytes: 60 * 1024 * 1024,
      });
      if (!validation.valid) {
        setError(validation.errors[0]?.message ?? `"${file.name}" is not a valid PDF file.`);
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

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => void handleLoadPdfFile(handoff.file));
    }
  }, [tool.slug, handleLoadPdfFile]);

  const handleReExtract = async () => {
    if (!sourceBytes || !sourceFile) return;
    await runExtraction(sourceBytes, sourceFile.name, {
      password: password || undefined,
      pageRange: pageRange.trim() || undefined,
    });
  };

  const handleRunInlineOcr = async () => {
    if (!sourceBytes || !extracted || extracted.scannedPages.length === 0) return;
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setIsRunningOcr(true);
    setError(null);
    setProgress({ percent: 8, message: 'Loading local OCR engine for scanned pages…' });

    try {
      const { recognizePdfTextDetailed } = await import('../../services/pdf/pdfStudioService');
      const targetPages = extracted.scannedPages.slice(0, 20);
      const ocrResult = await recognizePdfTextDetailed(sourceBytes, 'eng', {
        pageNumbers: targetPages,
        signal: controller.signal,
        onProgress: (pageIdx, total, message) => {
          const pct = Math.min(95, Math.round(10 + (pageIdx / Math.max(1, total)) * 85));
          setProgress({ percent: pct, message });
        },
      });
      if (controller.signal.aborted) return;

      const ocrMap = new Map(ocrResult.pages.map((p) => [p.pageNumber, p.text.trim()]));
      const updatedPages = extracted.pages.map((page) => {
        const recognized = ocrMap.get(page.pageNumber);
        if (!recognized) return page;
        const paras = recognized
          .split(/\r?\n\r?\n+/)
          .map((chunk) => chunk.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .map((text) => ({ kind: 'paragraph' as const, text }));
        const plainText = paras.map((p) => p.text).join('\n\n');
        const wordCount = plainText ? plainText.split(/\s+/).length : 0;
        return {
          ...page,
          paragraphs: paras,
          plainText,
          wordCount,
          likelyScanned: wordCount === 0,
        };
      });

      const totalWords = updatedPages.reduce((sum, p) => sum + p.wordCount, 0);
      const remainingScanned = updatedPages.filter((p) => p.likelyScanned).map((p) => p.pageNumber);
      setExtracted({
        ...extracted,
        pages: updatedPages,
        totalWords,
        scannedPages: remainingScanned,
      });
      setEditedTextOverride(null);
      setPageTextOverrides({});
      setStatusMessage(
        `Local OCR recognized ${ocrResult.pages.length} scanned page(s) (${ocrResult.averageConfidence}% avg confidence). Ready to export as Word (.docx) or Text.`,
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Local OCR failed on scanned pages.');
      }
    } finally {
      if (ocrAbortRef.current === controller) ocrAbortRef.current = null;
      setIsRunningOcr(false);
      setProgress(null);
    }
  };

  const parseTextBlocksToParagraphs = useCallback((rawText: string): ExtractedPdfParagraph[] => {
    return rawText
      .split(/\r?\n\r?\n+/)
      .map((block) => block.trim())
      .filter((block) => block && !/^[-=]{2,}\s*Page\s+\d+\s*[-=]{2,}$/i.test(block) && !/^##\s+Page\s+\d+$/i.test(block))
      .map((text) => ({
        kind: (text.startsWith('### ') || text.startsWith('## ') ? 'heading' : 'paragraph') as
          | 'heading'
          | 'paragraph',
        text: text.replace(/^#{1,3}\s+/, ''),
      }));
  }, []);

  const effectiveDoc = useMemo<ExtractedPdfDocument | null>(() => {
    if (!extracted) return null;
    const pageKeys = Object.keys(pageTextOverrides);
    if (pageKeys.length === 0) return extracted;
    const pages = extracted.pages.map((p) => {
      const override = pageTextOverrides[p.pageNumber];
      if (override === undefined) return p;
      const paragraphs = parseTextBlocksToParagraphs(override);
      const plainText = paragraphs.map((item) => item.text).join('\n\n');
      const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
      return {
        ...p,
        paragraphs,
        plainText,
        wordCount,
        likelyScanned: wordCount === 0,
      };
    });
    return {
      ...extracted,
      pages,
      totalWords: pages.reduce((sum, p) => sum + p.wordCount, 0),
    };
  }, [extracted, pageTextOverrides, parseTextBlocksToParagraphs]);

  const filteredDoc = useMemo<ExtractedPdfDocument | null>(() => {
    if (!effectiveDoc) return null;
    if (selectedPageFilter === 'all') return effectiveDoc;
    const only = effectiveDoc.pages.filter((p) => p.pageNumber === selectedPageFilter);
    return {
      ...effectiveDoc,
      pages: only,
    };
  }, [effectiveDoc, selectedPageFilter]);

  const computedPreviewText = useMemo(() => {
    if (!filteredDoc) return '';
    return previewFormat === 'markdown'
      ? formatExtractedPdfAsMarkdown(filteredDoc, includePageHeaders)
      : formatExtractedPdfAsText(filteredDoc, includePageHeaders);
  }, [filteredDoc, previewFormat, includePageHeaders]);

  const activeText =
    selectedPageFilter === 'all'
      ? editedTextOverride ?? computedPreviewText
      : pageTextOverrides[selectedPageFilter] ?? computedPreviewText;

  const hasAnyEdits =
    editedTextOverride !== null || Object.keys(pageTextOverrides).length > 0;

  const stats = useMemo(() => {
    const trimmed = activeText.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = activeText.length;
    const readMin = Math.max(1, Math.ceil(words / 220));
    return { words, chars, readMin };
  }, [activeText]);

  const handleDownloadWord = async () => {
    if (!effectiveDoc) return;
    setIsExportingDocx(true);
    setError(null);
    try {
      if (wordLayoutMode === 'visual' && editedTextOverride === null && sourceBytes) {
        const result = await exportPdfPagesAsVisualDocx(sourceBytes, effectiveDoc.fileName, {
          password: password || undefined,
          pageRange: pageRange.trim() || undefined,
          onProgress: (percent, message) => setProgress({ percent, message }),
        });
        downloadBlob(result.blob, result.fileName);
        setStatusMessage(`Downloaded layout-preserving Word document ${result.fileName} (${formatFileSize(result.blob.size)}). Each PDF page is retained as a high-resolution image so tables, borders, QR codes and placement remain visually intact.`);
        return;
      }
      let docForExport = effectiveDoc;
      if (editedTextOverride !== null) {
        const paras = parseTextBlocksToParagraphs(editedTextOverride);
        docForExport = {
          ...effectiveDoc,
          pages: [
            {
              pageNumber: 1,
              widthPoints: effectiveDoc.pages[0]?.widthPoints ?? 595.28,
              heightPoints: effectiveDoc.pages[0]?.heightPoints ?? 841.89,
              paragraphs: paras,
              plainText: editedTextOverride,
              wordCount: stats.words,
              likelyScanned: false,
            },
          ],
        };
      }
      const result = await exportExtractedPdfToDocx(docForExport, {
        includePageHeaders: editedTextOverride !== null ? false : includePageHeaders,
        pageBreakBetweenPages,
        theme: docxTheme,
        documentTitle: effectiveDoc.fileName.replace(/\.pdf$/i, ''),
      });
      downloadBlob(result.blob, result.fileName);
      setStatusMessage(
        `Downloaded Word document ${result.fileName} (${formatFileSize(result.blob.size)}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Word (.docx) file.');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleDownloadTextOrMd = (ext: '.txt' | '.md') => {
    if (!effectiveDoc) return;
    const content =
      editedTextOverride !== null
        ? editedTextOverride
        : ext === '.md'
          ? formatExtractedPdfAsMarkdown(effectiveDoc, includePageHeaders)
          : formatExtractedPdfAsText(effectiveDoc, includePageHeaders);
    const stem = sanitizeFilename(effectiveDoc.fileName.replace(/\.pdf$/i, ''), 'converted-pdf');
    const fileName = `${stem}${ext}`;
    const blob = new Blob([content], {
      type: ext === '.md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    downloadBlob(blob, fileName);
    setStatusMessage(`Downloaded ${fileName} (${formatFileSize(blob.size)}).`);
  };

  const handleCopyText = async () => {
    if (!activeText) return;
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard copy failed. Select the text manually to copy.');
    }
  };

  const handleClear = () => {
    ocrAbortRef.current?.abort();
    setSourceFile(null);
    setSourceBytes(null);
    setExtracted(null);
    setEditedTextOverride(null);
    setPageTextOverrides({});
    setPageRange('');
    setPassword('');
    setNeedsPassword(false);
    setError(null);
    setStatusMessage(null);
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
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
              Reconstructs headings and paragraphs locally using PDF.js — with 1-click local OCR
              fallback for scanned PDFs (up to 60 MB).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isExtracting || isRunningOcr}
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
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleReExtract();
            }}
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  No embedded text layer was found on page(s){' '}
                  <strong>{extracted.scannedPages.slice(0, 12).join(', ')}</strong>
                  {extracted.scannedPages.length > 12 ? '…' : ''}. Run local OCR right here to
                  extract text from scanned pages.
                </p>
              </div>
              {isRunningOcr ? (
                <button
                  type="button"
                  onClick={() => ocrAbortRef.current?.abort()}
                  className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
                >
                  Cancel OCR
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRunInlineOcr()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Run Local OCR ({Math.min(20, extracted.scannedPages.length)}p)
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
              <div className="border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {extracted.fileName}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {extracted.extractedPageCount}/{extracted.totalPages} pages ·{' '}
                  {stats.words.toLocaleString()} words · ~{stats.readMin} min read
                </p>
              </div>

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
                <span className="font-medium text-slate-700 dark:text-slate-300">Word Layout Mode</span>
                <select aria-label="Word layout mode" value={wordLayoutMode} onChange={(e) => setWordLayoutMode(e.target.value as 'visual' | 'editable')} className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                  <option value="visual">Preserve Original PDF Layout (Page Images)</option>
                  <option value="editable">Editable Text & Detected Tables (Recommended)</option>
                </select>
                <span className="block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Editable mode is the default: text remains editable and aligned column groups are rebuilt as real Word tables. Complex graphics and exact page artwork are best preserved with the visual fallback, where each page is embedded as an image.
                </span>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Word Document Theme
                </span>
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
                    onChange={(e) => {
                      setIncludePageHeaders(e.target.checked);
                      setEditedTextOverride(null);
                    }}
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

            <div className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter preview by page"
                    value={selectedPageFilter}
                    onChange={(e) => {
                      setSelectedPageFilter(
                        e.target.value === 'all' ? 'all' : Number(e.target.value),
                      );
                    }}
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
                      onClick={() => {
                        setPreviewFormat('text');
                        setEditedTextOverride(null);
                      }}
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
                      onClick={() => {
                        setPreviewFormat('markdown');
                        setEditedTextOverride(null);
                      }}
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

                <div className="flex items-center gap-1.5">
                  {hasAnyEdits && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditedTextOverride(null);
                        setPageTextOverrides({});
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Revert edits
                    </button>
                  )}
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
              </div>

              <div className="flex-1 p-4">
                <textarea
                  rows={18}
                  aria-label="Extracted PDF text preview"
                  value={activeText}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (selectedPageFilter === 'all') {
                      setEditedTextOverride(nextVal);
                    } else {
                      setEditedTextOverride(null);
                      setPageTextOverrides((prev) => ({
                        ...prev,
                        [selectedPageFilter]: nextVal,
                      }));
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:bg-white focus:text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950 dark:focus:text-slate-100"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  Tip: You can edit the extracted text directly above before downloading .DOCX, .TXT, or .MD ({stats.chars.toLocaleString()} characters).
                </p>
              </div>
            </div>
          </div>
        </>
      )}
        </div>
      }
    />
  );
};

export default PdfToWordTextTool;
