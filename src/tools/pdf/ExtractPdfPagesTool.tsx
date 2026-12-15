import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, generateOutputFilename } from '../../services/fileService';
import { extractPdfPages } from '../../services/pdf/pdfManipulationService';
import { parsePageSelection } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolOutputItem } from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';

function formatPagesAsCompactRanges(pages: number[]): string {
  if (pages.length === 0) return '';
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? `${start}` : `${start}-${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  parts.push(start === end ? `${start}` : `${start}-${end}`);
  return parts.join(', ');
}

export default function ExtractPdfPagesTool({ tool }: { tool: ToolDefinition }) {
  const [rangeText, setRangeText] = useState('1');
  const [actionMode, setActionMode] = useState<'extract' | 'delete'>('extract');
  const [outputMode, setOutputMode] = useState<'combined' | 'separate'>('combined');
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const parsedSelection = useMemo(() => {
    if (!pdfSource.bytes || pdfSource.pageCount < 1) {
      return { valid: false, pages: [] as number[], error: undefined as string | undefined };
    }
    return parsePageSelection(rangeText, pdfSource.pageCount);
  }, [pdfSource.bytes, pdfSource.pageCount, rangeText]);

  const effectivePages = useMemo(() => {
    if (!parsedSelection.valid || pdfSource.pageCount < 1) return [] as number[];
    if (actionMode === 'extract') return parsedSelection.pages;
    const removeSet = new Set(parsedSelection.pages);
    return Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter(
      (page) => !removeSet.has(page),
    );
  }, [actionMode, parsedSelection.pages, parsedSelection.valid, pdfSource.pageCount]);

  const actionError = useMemo(() => {
    if (parsedSelection.error) return parsedSelection.error;
    if (actionMode === 'delete' && parsedSelection.valid && effectivePages.length === 0) {
      return 'At least one page must remain in the PDF when deleting selected pages.';
    }
    return undefined;
  }, [actionMode, effectivePages.length, parsedSelection.error, parsedSelection.valid]);

  const thumbnailItems = useMemo<PdfThumbnailItem[]>(() => {
    const selectedSet = new Set(parsedSelection.pages);
    return Array.from({ length: pdfSource.pageCount }, (_, i) => ({
      id: `extract-page-${i + 1}`,
      sourcePageNumber: i + 1,
      selected: selectedSet.has(i + 1),
    }));
  }, [parsedSelection.pages, pdfSource.pageCount]);

  const handleToggleThumbnail = (itemId: string) => {
    const pageNum = Number.parseInt(itemId.replace('extract-page-', ''), 10);
    if (Number.isNaN(pageNum)) return;
    const current = parsedSelection.valid ? parsedSelection.pages : [];
    const next = current.includes(pageNum)
      ? current.filter((p) => p !== pageNum)
      : [...current, pageNum];
    setRangeText(formatPagesAsCompactRanges(next));
  };

  const handleInvertSelection = () => {
    if (pdfSource.pageCount < 1) return;
    const currentSet = new Set(parsedSelection.valid ? parsedSelection.pages : []);
    const inverted = Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter(
      (p) => !currentSet.has(p),
    );
    setRangeText(formatPagesAsCompactRanges(inverted));
  };

  const handleExtract = () => {
    if (!pdfSource.bytes || !activeFile || effectivePages.length === 0 || actionError) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;
    const pages = effectivePages;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      if (outputMode === 'separate') {
        const outputs: ToolOutputItem[] = [];
        for (let i = 0; i < pages.length; i += 1) {
          if (signal.aborted) {
            throw new DOMException('Cancelled by user.', 'AbortError');
          }
          const pageNumber = pages[i];
          reportProgress({
            percent: Math.round((i / pages.length) * 95),
            message: `Exporting page ${pageNumber} (${i + 1} of ${pages.length})...`,
          });
          const single = await extractPdfPages(sourceBytes, [pageNumber], undefined, signal);
          if (i === 0) {
            setPreviewBytes(single.bytes);
            setPreviewPages(single.pageCount);
          }
          outputs.push(
            createBlobOutput(new Uint8Array(single.bytes), {
              label: `Page ${pageNumber}`,
              fileName: generateOutputFilename(baseName, `page-${pageNumber}`, '.pdf'),
              mimeType: 'application/pdf',
              kind: 'file',
              metadata: {
                Page: pageNumber,
                'Source pages': pdfSource.pageCount,
              },
            }),
          );
        }
        reportProgress({ percent: 100, message: `Exported ${outputs.length} separate PDF files.` });
        return outputs;
      }

      const extracted = await extractPdfPages(sourceBytes, pages, reportProgress, signal);
      setPreviewBytes(extracted.bytes);
      setPreviewPages(extracted.pageCount);
      return [
        createBlobOutput(new Uint8Array(extracted.bytes), {
          label: actionMode === 'extract' ? 'Extracted PDF' : 'Trimmed PDF',
          fileName: generateOutputFilename(
            baseName,
            actionMode === 'extract' ? 'extracted-pages' : 'pages-removed',
            '.pdf',
          ),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            'Output pages': extracted.pageCount,
            'Source pages': pdfSource.pageCount,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setRangeText('1');
    setActionMode('extract');
    setOutputMode('combined');
    setPreviewBytes(null);
    setPreviewPages(0);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewBytes(null);
          setRangeText('1');
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setPreviewBytes(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF to extract or delete pages from"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Visual Page Picker ({pdfSource.pageCount} pages)
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  setRangeText(
                    formatPagesAsCompactRanges(
                      Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter(
                        (p) => p % 2 === 1,
                      ),
                    ),
                  )
                }
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                Odd pages
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() =>
                  setRangeText(
                    formatPagesAsCompactRanges(
                      Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter(
                        (p) => p % 2 === 0,
                      ),
                    ),
                  )
                }
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                Even pages
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={handleInvertSelection}
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                Invert
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => setRangeText('')}
                className="font-semibold text-slate-600 hover:underline dark:text-slate-400"
              >
                Clear
              </button>
            </div>
          </div>

          <PdfThumbnailGrid
            pdfBytes={pdfSource.bytes}
            items={thumbnailItems}
            selectable
            onToggleSelect={handleToggleThumbnail}
          />
        </div>
      )}

      {previewBytes && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title={outputMode === 'separate' ? 'First Exported Page Preview' : 'Extracted PDF Preview'}
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Pages to Extract or Remove
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Enter page numbers or ranges like <code className="font-mono">1, 3, 5-8</code>, or click
          thumbnails on the left.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setActionMode('extract')}
          className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
            actionMode === 'extract'
              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
          }`}
        >
          Keep selected
        </button>
        <button
          type="button"
          onClick={() => setActionMode('delete')}
          className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
            actionMode === 'delete'
              ? 'border-rose-600 bg-rose-50 text-rose-900 dark:border-rose-400 dark:bg-rose-950/50 dark:text-rose-200'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
          }`}
        >
          Delete selected
        </button>
      </div>

      <div>
        <label
          htmlFor="extract-pages-input"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Page numbers and ranges
        </label>
        <input
          id="extract-pages-input"
          type="text"
          value={rangeText}
          onChange={(e) => setRangeText(e.target.value)}
          placeholder="1, 3, 5-8"
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        {pdfSource.pageCount > 0 && (
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            Document range: 1–{pdfSource.pageCount}
          </p>
        )}
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Output packaging
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setOutputMode('combined')}
            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
              outputMode === 'combined'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            Single PDF
          </button>
          <button
            type="button"
            onClick={() => setOutputMode('separate')}
            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
              outputMode === 'separate'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            Separate PDFs (ZIP)
          </button>
        </div>
      </div>

      {actionError && pdfSource.pageCount > 0 && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
          {actionError}
        </p>
      )}

      {effectivePages.length > 0 && !actionError && (
        <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
          <div className="flex justify-between">
            <dt className="text-slate-500 dark:text-slate-400">
              {actionMode === 'extract' ? 'Selected pages' : 'Remaining pages'}
            </dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">
              {effectivePages.length}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Output files</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">
              {outputMode === 'separate' ? `${effectivePages.length} PDFs` : '1 PDF'}
            </dd>
          </div>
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
      primaryActionLabel={
        actionMode === 'extract' ? 'Extract Selected Pages' : 'Export Remaining Pages'
      }
      primaryActionDisabled={effectivePages.length === 0 || Boolean(actionError)}
      supportsCancel
      supportsZipDownload={outputMode === 'separate'}
      zipFileName={activeFile ? `${activeFile.name.replace(/\.pdf$/i, '')}-pages.zip` : 'extracted-pages.zip'}
      onPrimaryAction={handleExtract}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleExtract}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
