import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, formatFileSize } from '../../services/fileService';
import { splitPdf, splitPdfByMaxSize } from '../../services/pdf/pdfManipulationService';
import { parseSplitRanges, type ParsedRangeGroup } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type SplitMode =
  | 'ranges'
  | 'selected'
  | 'every-page'
  | 'every-n'
  | 'equal-parts'
  | 'max-mb'
  | 'odd-even'
  | 'visual-cuts';

function buildGroupsFromCuts(totalPages: number, cutAfterPages: number[]): ParsedRangeGroup[] {
  const sortedCuts = [...new Set(cutAfterPages)]
    .filter((c) => c >= 1 && c < totalPages)
    .sort((a, b) => a - b);

  const groups: ParsedRangeGroup[] = [];
  let start = 1;
  for (const cut of sortedCuts) {
    const pages = Array.from({ length: cut - start + 1 }, (_, i) => start + i);
    groups.push({
      label: start === cut ? `p${start}` : `p${start}-${cut}`,
      pages,
    });
    start = cut + 1;
  }
  if (start <= totalPages) {
    const pages = Array.from({ length: totalPages - start + 1 }, (_, i) => start + i);
    groups.push({
      label: start === totalPages ? `p${start}` : `p${start}-${totalPages}`,
      pages,
    });
  }
  return groups;
}

const SPLIT_MODES: Array<{ id: SplitMode; label: string; hint: string }> = [
  { id: 'ranges', label: 'Custom ranges', hint: 'e.g. 1-3, 4-6' },
  { id: 'selected', label: 'Extract selected into one PDF', hint: 'Click thumbnails below' },
  { id: 'every-page', label: 'Every page as a separate PDF', hint: '1 PDF per page' },
  { id: 'every-n', label: 'Split every N pages', hint: 'Fixed page chunks' },
  { id: 'equal-parts', label: 'Split into N equal parts', hint: 'Balanced splits' },
  { id: 'max-mb', label: 'Split by maximum file size (MB)', hint: 'Email / upload limits' },
  { id: 'odd-even', label: 'Split into Odd & Even pages', hint: '2 output PDFs' },
  { id: 'visual-cuts', label: 'Visual scissors cuts', hint: 'Click Cut After markers' },
];

export default function PdfSplitterTool({ tool }: { tool: ToolDefinition }) {
  const [splitMode, setSplitMode] = useState<SplitMode>('ranges');
  const [rangeInput, setRangeInput] = useState('1-2');
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [everyN, setEveryN] = useState(2);
  const [equalParts, setEqualParts] = useState(2);
  const [maxSizeMb, setMaxSizeMb] = useState(2);
  const [cutAfterPages, setCutAfterPages] = useState<number[]>([]);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);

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

  const parsedGroups = useMemo(() => {
    const count = pdfSource.pageCount;
    if (!pdfSource.bytes || count < 1) {
      return { valid: false, groups: [] as ParsedRangeGroup[], error: undefined as string | undefined };
    }

    if (splitMode === 'selected') {
      const sorted = [...new Set(selectedPages)]
        .filter((p) => p >= 1 && p <= count)
        .sort((a, b) => a - b);
      if (sorted.length === 0) {
        return {
          valid: false,
          groups: [] as ParsedRangeGroup[],
          error: 'Click page thumbnails on the left to select pages to combine.',
        };
      }
      return {
        valid: true,
        groups: [{ label: `selected-${sorted.length}p`, pages: sorted }],
        error: undefined,
      };
    }

    if (splitMode === 'max-mb') {
      return { valid: maxSizeMb >= 0.1, groups: [] as ParsedRangeGroup[], error: undefined };
    }

    if (splitMode === 'every-page') {
      return {
        valid: true,
        groups: Array.from({ length: count }, (_, i) => ({
          label: `page-${i + 1}`,
          pages: [i + 1],
        })),
        error: undefined,
      };
    }

    if (splitMode === 'every-n') {
      const step = Math.max(1, Math.floor(everyN));
      const groups: ParsedRangeGroup[] = [];
      for (let start = 1; start <= count; start += step) {
        const end = Math.min(count, start + step - 1);
        groups.push({
          label: start === end ? `p${start}` : `p${start}-${end}`,
          pages: Array.from({ length: end - start + 1 }, (_, i) => start + i),
        });
      }
      return { valid: true, groups, error: undefined };
    }

    if (splitMode === 'equal-parts') {
      const parts = Math.max(2, Math.min(count, Math.floor(equalParts)));
      const baseSize = Math.floor(count / parts);
      const remainder = count % parts;
      const groups: ParsedRangeGroup[] = [];
      let cursor = 1;
      for (let i = 0; i < parts; i += 1) {
        const size = baseSize + (i < remainder ? 1 : 0);
        if (size <= 0) continue;
        const end = cursor + size - 1;
        groups.push({
          label: `part-${i + 1}-p${cursor}-${end}`,
          pages: Array.from({ length: size }, (_, idx) => cursor + idx),
        });
        cursor = end + 1;
      }
      return { valid: groups.length > 0, groups, error: undefined };
    }

    if (splitMode === 'odd-even') {
      const odds = Array.from({ length: count }, (_, i) => i + 1).filter((p) => p % 2 === 1);
      const evens = Array.from({ length: count }, (_, i) => i + 1).filter((p) => p % 2 === 0);
      const groups: ParsedRangeGroup[] = [];
      if (odds.length > 0) groups.push({ label: 'odd-pages', pages: odds });
      if (evens.length > 0) groups.push({ label: 'even-pages', pages: evens });
      return { valid: groups.length > 0, groups, error: undefined };
    }

    if (splitMode === 'visual-cuts') {
      if (cutAfterPages.length === 0) {
        return {
          valid: false,
          groups: [] as ParsedRangeGroup[],
          error: 'Click "Cut After" below any page thumbnail to mark where to split.',
        };
      }
      return {
        valid: true,
        groups: buildGroupsFromCuts(count, cutAfterPages),
        error: undefined,
      };
    }

    return parseSplitRanges(rangeInput, count);
  }, [
    pdfSource.bytes,
    pdfSource.pageCount,
    splitMode,
    selectedPages,
    rangeInput,
    everyN,
    equalParts,
    maxSizeMb,
    cutAfterPages,
  ]);

  const handleToggleSelectPage = (itemId: string) => {
    const pageNum = Number.parseInt(itemId.replace('page-', ''), 10);
    if (Number.isNaN(pageNum)) return;
    setSelectedPages((prev) =>
      prev.includes(pageNum) ? prev.filter((p) => p !== pageNum) : [...prev, pageNum],
    );
  };

  const handleToggleCut = (pageNumber: number) => {
    setSplitMode('visual-cuts');
    setCutAfterPages((prev) =>
      prev.includes(pageNumber) ? prev.filter((p) => p !== pageNumber) : [...prev, pageNumber],
    );
  };

  const handleSplit = () => {
    if (!pdfSource.bytes || !activeFile || !parsedGroups.valid) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const parts =
        splitMode === 'max-mb'
          ? await splitPdfByMaxSize(
              sourceBytes,
              Math.round(maxSizeMb * 1024 * 1024),
              baseName,
              reportProgress,
              signal,
            )
          : await splitPdf(sourceBytes, parsedGroups.groups, baseName, reportProgress, signal);

      if (parts[0]) {
        setPreviewBytes(parts[0].bytes);
        setPreviewPages(parts[0].pageCount);
      }

      return parts.map((part) =>
        createBlobOutput(new Uint8Array(part.bytes), {
          label: part.label,
          fileName: part.fileName,
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: part.pageCount,
            Size: formatFileSize(part.bytes.byteLength),
          },
        }),
      );
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPreviewBytes(null);
    setPreviewPages(0);
    setSelectedPages([]);
    setCutAfterPages([]);
    setRangeInput('1-2');
    setSplitMode('ranges');
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewBytes(null);
          setSelectedPages([]);
          setCutAfterPages([]);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setPreviewBytes(null);
          setSelectedPages([]);
          setCutAfterPages([]);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to split"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Document Pages ({pdfSource.pageCount})
            </h2>
            {pdfSource.pageCount > 1 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {splitMode === 'selected'
                  ? 'Click page thumbnails to pick pages for your combined PDF.'
                  : 'Tip: Click "Cut After" on any page to split visually.'}
              </span>
            )}
          </div>
          <PdfThumbnailGrid
            pdfBytes={pdfSource.bytes}
            items={thumbnailItems}
            selectable={splitMode === 'selected'}
            onToggleSelect={handleToggleSelectPage}
            showCutButtons={splitMode !== 'selected' && pdfSource.pageCount > 1}
            cutAfterPages={cutAfterPages}
            onToggleCutAfterPage={handleToggleCut}
          />
        </div>
      )}

      {previewBytes && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title="First Split Part Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Split Configuration
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Split by custom ranges, selected pages, fixed chunks, equal parts, max file size (MB),
          odd/even, or visual scissors cuts.
        </p>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Split method
        </legend>
        <div className="space-y-1.5 pt-1">
          {SPLIT_MODES.map((opt) => (
            <label
              key={opt.id}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                splitMode === opt.id
                  ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="pdf-split-mode"
                  checked={splitMode === opt.id}
                  onChange={() => setSplitMode(opt.id)}
                  className="h-3.5 w-3.5 accent-indigo-600"
                />
                {opt.label}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">{opt.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {splitMode === 'ranges' && (
        <div>
          <label
            htmlFor="split-range-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Page ranges
          </label>
          <input
            id="split-range-input"
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="e.g. 1-3, 4-6, 7"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {pdfSource.pageCount > 0 && (
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              Valid page numbers: 1–{pdfSource.pageCount}
            </p>
          )}
        </div>
      )}

      {splitMode === 'every-n' && (
        <div>
          <label
            htmlFor="split-every-n"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Pages per output PDF
          </label>
          <input
            id="split-every-n"
            type="number"
            min={1}
            max={Math.max(1, pdfSource.pageCount)}
            value={everyN}
            onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      )}

      {splitMode === 'equal-parts' && (
        <div>
          <label
            htmlFor="split-equal-parts"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Number of equal PDF files
          </label>
          <input
            id="split-equal-parts"
            type="number"
            min={2}
            max={Math.max(2, pdfSource.pageCount)}
            value={equalParts}
            onChange={(e) => setEqualParts(Math.max(2, Number(e.target.value) || 2))}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      )}

      {splitMode === 'max-mb' && (
        <div>
          <label
            htmlFor="split-max-mb"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Maximum size per output PDF (MB)
          </label>
          <input
            id="split-max-mb"
            type="number"
            min={0.1}
            max={100}
            step={0.5}
            value={maxSizeMb}
            onChange={(e) => setMaxSizeMb(Math.max(0.1, Number(e.target.value) || 1))}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Ideal for email attachments (e.g. 5 MB or 10 MB portals). Pages are packed up to your
            limit without degrading quality.
          </p>
        </div>
      )}

      {splitMode === 'visual-cuts' && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
          {cutAfterPages.length === 0 ? (
            'Click "Cut After" under any thumbnail to insert a visual split point.'
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span>
                {cutAfterPages.length} cut{cutAfterPages.length === 1 ? '' : 's'} →{' '}
                <strong>{parsedGroups.groups.length} PDFs</strong>
              </span>
              <button
                type="button"
                onClick={() => setCutAfterPages([])}
                className="font-semibold underline"
              >
                Clear cuts
              </button>
            </div>
          )}
        </div>
      )}

      {parsedGroups.error && pdfSource.pageCount > 0 && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
          {parsedGroups.error}
        </p>
      )}

      {parsedGroups.valid && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 tabular-nums dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          Ready to export{' '}
          {splitMode === 'max-mb' ? (
            <>chunks under <strong>{maxSizeMb} MB</strong> each.</>
          ) : (
            <>
              <strong>{parsedGroups.groups.length}</strong>{' '}
              {parsedGroups.groups.length === 1 ? 'PDF file' : 'PDF files'}.
            </>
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
      primaryActionLabel="Split PDF"
      primaryActionDisabled={!parsedGroups.valid}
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
