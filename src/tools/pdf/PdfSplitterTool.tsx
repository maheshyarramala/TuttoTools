import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput } from '../../services/fileService';
import { splitPdf } from '../../services/pdf/pdfManipulationService';
import { parseSplitRanges, type ParsedRangeGroup } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type SplitMode = 'ranges' | 'selected' | 'extract-selected' | 'all-pages';

export default function PdfSplitterTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<SplitMode>('ranges');
  const [rangeInput, setRangeInput] = useState('1-2');
  const [selectedPages, setSelectedPages] = useState<number[]>([]);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const thumbnailItems = useMemo<PdfThumbnailItem[]>(() => {
    const selectedSet = new Set(selectedPages);
    return Array.from({ length: pdfSource.pageCount }, (_, i) => ({
      id: `page-${i + 1}`,
      sourcePageNumber: i + 1,
      selected: selectedSet.has(i + 1),
    }));
  }, [pdfSource.pageCount, selectedPages]);

  const splitValidation = useMemo(() => {
    if (!pdfSource.bytes || pdfSource.pageCount < 1) {
      return { valid: false, groups: [] as ParsedRangeGroup[], error: null as string | null };
    }
    if (mode === 'all-pages') {
      const groups: ParsedRangeGroup[] = Array.from({ length: pdfSource.pageCount }, (_, idx) => ({
        label: `page-${idx + 1}`,
        pages: [idx + 1],
      }));
      return { valid: true, groups, error: null };
    }
    if (mode === 'selected' || mode === 'extract-selected') {
      const validSelected = selectedPages
        .filter((p) => p >= 1 && p <= pdfSource.pageCount)
        .sort((a, b) => a - b);
      if (validSelected.length === 0) {
        return {
          valid: false,
          groups: [],
          error: 'Click one or more page thumbnails to select pages to export.',
        };
      }
      if (mode === 'extract-selected') {
        return {
          valid: true,
          groups: [{ label: `selected-${validSelected.length}-pages`, pages: validSelected }],
          error: null,
        };
      }
      return {
        valid: true,
        groups: validSelected.map((p) => ({ label: `page-${p}`, pages: [p] })),
        error: null,
      };
    }

    const parsed = parseSplitRanges(rangeInput, pdfSource.pageCount);
    return {
      valid: parsed.valid,
      groups: parsed.groups,
      error: parsed.error ?? null,
    };
  }, [mode, pdfSource.bytes, pdfSource.pageCount, rangeInput, selectedPages]);

  const handleTogglePage = (itemId: string) => {
    const pageNum = Number.parseInt(itemId.replace('page-', ''), 10);
    if (Number.isNaN(pageNum)) return;
    setSelectedPages((prev) =>
      prev.includes(pageNum) ? prev.filter((p) => p !== pageNum) : [...prev, pageNum].sort((a, b) => a - b),
    );
    if (mode !== 'selected' && mode !== 'extract-selected') {
      setMode('selected');
    }
  };

  const handleSplit = () => {
    if (!pdfSource.bytes || !activeFile || !splitValidation.valid) return;
    const sourceBytes = pdfSource.bytes;
    const groups = splitValidation.groups;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const parts = await splitPdf(sourceBytes, groups, baseName, reportProgress, signal);
      return parts.map((part) =>
        createBlobOutput(new Uint8Array(part.bytes), {
          label: part.label,
          fileName: part.fileName,
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: { Pages: part.pageCount },
        }),
      );
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setSelectedPages([]);
    setRangeInput('1-2');
    setMode('ranges');
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setSelectedPages([]);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setSelectedPages([]);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to split"
      />

      {pdfSource.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {pdfSource.error}
        </div>
      )}

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Document Pages ({pdfSource.pageCount})
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('selected');
                  setSelectedPages(Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1));
                }}
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                Select all
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => setSelectedPages([])}
                className="font-semibold text-slate-600 hover:underline dark:text-slate-400"
              >
                Clear selection
              </button>
            </div>
          </div>

          <PdfThumbnailGrid
            pdfBytes={pdfSource.bytes}
            items={thumbnailItems}
            selectable
            onToggleSelect={handleTogglePage}
          />
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Split Options
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Split into custom ranges, individual selected pages, or every page as its own PDF.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Split mode">
        {[
          { id: 'ranges' as const, label: 'Custom page ranges', hint: 'Each range becomes one PDF (e.g. 1-3, 4-6)' },
          { id: 'extract-selected' as const, label: 'Extract selected into one PDF', hint: 'Combine checked thumbnails into a single new PDF' },
          { id: 'selected' as const, label: 'Selected pages individually', hint: 'Export each checked thumbnail as its own PDF' },
          { id: 'all-pages' as const, label: 'Split every page', hint: 'Export 1 separate PDF per page' },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={mode === option.id}
            onClick={() => setMode(option.id)}
            className={`min-h-11 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
              mode === option.id
                ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300'
            }`}
          >
            <span className="block text-xs font-semibold">{option.label}</span>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
              {option.hint}
            </span>
          </button>
        ))}
      </div>

      {mode === 'ranges' && (
        <div>
          <label
            htmlFor="split-range-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Page ranges (comma or line separated)
          </label>
          <textarea
            id="split-range-input"
            rows={3}
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="1-3, 4-6, 7"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {pdfSource.pageCount > 0 && (
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              Valid page numbers: 1 to {pdfSource.pageCount}
            </p>
          )}
        </div>
      )}

      {splitValidation.error && pdfSource.pageCount > 0 && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
          {splitValidation.error}
        </p>
      )}

      {splitValidation.valid && (
        <p className="border-t border-slate-200 pt-3 text-xs text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
          Ready to export{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            {splitValidation.groups.length}
          </strong>{' '}
          separate PDF {splitValidation.groups.length === 1 ? 'file' : 'files'}.
        </p>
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
      primaryActionLabel="Split PDF"
      primaryActionDisabled={!splitValidation.valid}
      supportsCancel
      supportsZipDownload
      zipFileName={activeFile ? `${activeFile.name.replace(/\.pdf$/i, '')}-split.zip` : 'split-pdfs.zip'}
      onPrimaryAction={handleSplit}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleSplit}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
