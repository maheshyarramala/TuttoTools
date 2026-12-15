import { CopyPlus, FilePlus2, Redo2, RotateCcw, RotateCw, Scissors, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, downloadBlob, generateOutputFilename } from '../../services/fileService';
import { reorderPdf } from '../../services/pdf/pdfManipulationService';
import { parsePdfPageSelection } from '../../services/pdf/pdfStudioService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

interface PageCardState {
  id: string;
  kind: 'source' | 'blank';
  sourcePageNumber: number;
  rotationDelta: number;
}

function buildDefaultOrder(pageCount: number): PageCardState[] {
  return Array.from({ length: pageCount }, (_, i) => ({
    id: `reorder-page-${i + 1}`,
    kind: 'source',
    sourcePageNumber: i + 1,
    rotationDelta: 0,
  }));
}

export default function PdfPageReorderTool({ tool }: { tool: ToolDefinition }) {
  const [editedFileId, setEditedFileId] = useState<string | null>(null);
  const [customOrder, setCustomOrder] = useState<PageCardState[]>([]);
  const [history, setHistory] = useState<PageCardState[][]>([]);
  const [redoHistory, setRedoHistory] = useState<PageCardState[][]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);
  const nextIdRef = useRef(1);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const currentOrder = useMemo<PageCardState[]>(() => {
    if (!activeFile || pdfSource.pageCount < 1) return [];
    if (editedFileId === activeFile.id) {
      return customOrder;
    }
    return buildDefaultOrder(pdfSource.pageCount);
  }, [activeFile, customOrder, editedFileId, pdfSource.pageCount]);

  const commitChange = (updater: (current: PageCardState[]) => PageCardState[]) => {
    if (!activeFile) return;
    const base = editedFileId === activeFile.id ? customOrder : buildDefaultOrder(pdfSource.pageCount);
    const next = updater(base);
    if (next === base) return;
    setHistory((prev) => [...prev.slice(-24), base]);
    setRedoHistory([]);
    setEditedFileId(activeFile.id);
    setCustomOrder(next);
  };

  const handleReorder = (fromIndex: number, toIndex: number) => {
    commitChange((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleRotate = (itemId: string, delta: number) => {
    commitChange((prev) =>
      prev.map((item) =>
        item.id === itemId && item.kind === 'source'
          ? { ...item, rotationDelta: (((item.rotationDelta + delta) % 360) + 360) % 360 }
          : item,
      ),
    );
  };

  const handleDuplicate = (itemId: string) => {
    commitChange((prev) => {
      const idx = prev.findIndex((item) => item.id === itemId);
      if (idx < 0) return prev;
      nextIdRef.current += 1;
      const copy: PageCardState = { ...prev[idx], id: `dup-${nextIdRef.current}` };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const handleInsertBlank = () => {
    commitChange((prev) => {
      nextIdRef.current += 1;
      return [
        ...prev,
        { id: `blank-${nextIdRef.current}`, kind: 'blank', sourcePageNumber: 0, rotationDelta: 0 },
      ];
    });
  };

  const handleDelete = (itemId: string) => {
    commitChange((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.id !== itemId);
    });
    setSelectedIds((prev) => prev.filter((id) => id !== itemId));
  };

  const handleToggleSelect = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  };

  const handleQuickSelect = (mode: 'odd' | 'even' | 'invert' | 'clear') => {
    if (mode === 'clear') {
      setSelectedIds([]);
      return;
    }
    if (mode === 'odd') {
      setSelectedIds(currentOrder.filter((_, idx) => idx % 2 === 0).map((item) => item.id));
      return;
    }
    if (mode === 'even') {
      setSelectedIds(currentOrder.filter((_, idx) => idx % 2 === 1).map((item) => item.id));
      return;
    }
    const selectedSet = new Set(selectedIds);
    setSelectedIds(currentOrder.filter((item) => !selectedSet.has(item.id)).map((item) => item.id));
  };

  const handleSelectRange = () => {
    setRangeError(null);
    if (currentOrder.length === 0) return;
    try {
      const positions = parsePdfPageSelection(rangeInput, currentOrder.length);
      setSelectedIds(positions.map((pos) => currentOrder[pos - 1].id));
    } catch (error) {
      setRangeError(error instanceof Error ? error.message : 'Invalid page range.');
    }
  };

  const handleBulkRotate = (delta: number) => {
    const targetSet = new Set(selectedIds);
    if (targetSet.size === 0) return;
    commitChange((prev) =>
      prev.map((item) =>
        targetSet.has(item.id) && item.kind === 'source'
          ? { ...item, rotationDelta: (((item.rotationDelta + delta) % 360) + 360) % 360 }
          : item,
      ),
    );
  };

  const handleBulkDuplicate = () => {
    const targetSet = new Set(selectedIds);
    if (targetSet.size === 0) return;
    commitChange((prev) => {
      const next: PageCardState[] = [];
      for (const item of prev) {
        next.push(item);
        if (targetSet.has(item.id)) {
          nextIdRef.current += 1;
          next.push({ ...item, id: `dup-${nextIdRef.current}` });
        }
      }
      return next;
    });
  };

  const handleBulkDelete = () => {
    const targetSet = new Set(selectedIds);
    if (targetSet.size === 0) return;
    commitChange((prev) => {
      const remaining = prev.filter((item) => !targetSet.has(item.id));
      if (remaining.length === 0) {
        setRangeError('A PDF must retain at least one page.');
        return prev;
      }
      setSelectedIds([]);
      return remaining;
    });
  };

  const handleExtractSelected = async () => {
    if (!pdfSource.bytes || !activeFile || selectedIds.length === 0) return;
    setRangeError(null);
    const selectedSet = new Set(selectedIds);
    const chosen = currentOrder.filter((item) => selectedSet.has(item.id));
    if (chosen.length === 0) return;
    try {
      const output = await reorderPdf(
        pdfSource.bytes,
        chosen.map((item) => ({
          kind: item.kind,
          sourcePageNumber: item.sourcePageNumber,
          rotationDelta: item.rotationDelta,
        })),
      );
      downloadBlob(
        new Blob([output.bytes.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, `extracted-${chosen.length}`, '.pdf'),
      );
    } catch (error) {
      setRangeError(error instanceof Error ? error.message : 'Could not extract selected pages.');
    }
  };

  const handleUndo = () => {
    if (!activeFile || history.length === 0) return;
    const previous = history[history.length - 1];
    setRedoHistory((prev) => [...prev.slice(-24), currentOrder]);
    setHistory((prev) => prev.slice(0, -1));
    setEditedFileId(activeFile.id);
    setCustomOrder(previous);
  };

  const handleRedo = () => {
    if (!activeFile || redoHistory.length === 0) return;
    const next = redoHistory[redoHistory.length - 1];
    setHistory((prev) => [...prev.slice(-24), currentOrder]);
    setRedoHistory((prev) => prev.slice(0, -1));
    setEditedFileId(activeFile.id);
    setCustomOrder(next);
  };

  const handleRestoreOriginal = () => {
    if (!activeFile || pdfSource.pageCount < 1) return;
    commitChange(() => buildDefaultOrder(pdfSource.pageCount));
    setSelectedIds([]);
  };

  const handleReverseOrder = () => {
    commitChange((prev) => [...prev].reverse());
  };

  const handleExport = () => {
    if (!pdfSource.bytes || !activeFile || currentOrder.length === 0) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;
    const specs = currentOrder.map((item) => ({
      kind: item.kind,
      sourcePageNumber: item.sourcePageNumber,
      rotationDelta: item.rotationDelta,
    }));

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const output = await reorderPdf(sourceBytes, specs, reportProgress, signal);
      setPreviewBytes(output.bytes);
      setPreviewPages(output.pageCount);
      return [
        createBlobOutput(new Uint8Array(output.bytes), {
          label: 'Reordered PDF',
          fileName: generateOutputFilename(baseName, 'reordered', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            'Output pages': output.pageCount,
            'Original pages': pdfSource.pageCount,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setEditedFileId(null);
    setCustomOrder([]);
    setHistory([]);
    setRedoHistory([]);
    setSelectedIds([]);
    setRangeInput('');
    setRangeError(null);
    setPreviewBytes(null);
    setPreviewPages(0);
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const thumbnailItems: PdfThumbnailItem[] = currentOrder.map((item) => ({
    id: item.id,
    kind: item.kind,
    sourcePageNumber: item.sourcePageNumber,
    rotationDelta: item.rotationDelta,
    selected: selectedSet.has(item.id),
  }));

  const sourceKeptCount = currentOrder.filter((item) => item.kind === 'source').length;
  const blankAddedCount = currentOrder.filter((item) => item.kind === 'blank').length;
  const deletedCount = Math.max(0, pdfSource.pageCount - sourceKeptCount);

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setEditedFileId(null);
          setCustomOrder([]);
          setHistory([]);
          setRedoHistory([]);
          setSelectedIds([]);
          setPreviewBytes(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setEditedFileId(null);
          setCustomOrder([]);
          setHistory([]);
          setRedoHistory([]);
          setSelectedIds([]);
          setPreviewBytes(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to organize pages"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && currentOrder.length > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Drag grip handles or use controls to arrange pages
            </h2>
            <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {currentOrder.length} of {pdfSource.pageCount} pages kept
              {blankAddedCount > 0 ? ` (+${blankAddedCount} blank)` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Quick select:</span>
            <button
              type="button"
              onClick={() => handleQuickSelect('odd')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            >
              Odd
            </button>
            <button
              type="button"
              onClick={() => handleQuickSelect('even')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            >
              Even
            </button>
            <button
              type="button"
              onClick={() => handleQuickSelect('invert')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            >
              Invert
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => handleQuickSelect('clear')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
              >
                Clear ({selectedIds.length})
              </button>
            )}
          </div>

          {deletedCount > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              {deletedCount} page(s) removed from the export plan. Your original PDF file is
              untouched, and you can click Undo anytime.
            </p>
          )}

          <PdfThumbnailGrid
            pdfBytes={pdfSource.bytes}
            items={thumbnailItems}
            selectable
            reorderable
            rotatable
            duplicatable
            deletable
            onToggleSelect={handleToggleSelect}
            onReorderItems={handleReorder}
            onRotateItem={handleRotate}
            onDuplicateItem={handleDuplicate}
            onDeleteItem={handleDelete}
          />
        </div>
      )}

      {previewBytes && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title="Reordered PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Page Organizer
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Touch-friendly drag-and-drop reordering, rotation, duplication, blank-page insertion, and
          page-range selection.
        </p>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
        <label
          htmlFor="reorder-range-select"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Select by page range
        </label>
        <div className="flex gap-1.5">
          <input
            id="reorder-range-select"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="e.g. 1-3, 5"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            disabled={currentOrder.length === 0}
            onClick={handleSelectRange}
            className="min-h-11 rounded-lg bg-indigo-700 px-3 text-xs font-semibold text-white disabled:opacity-40"
          >
            Select
          </button>
        </div>
        {selectedIds.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleBulkRotate(90)}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Rotate ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={handleBulkDuplicate}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" /> Duplicate
            </button>
            <button
              type="button"
              onClick={() => void handleExtractSelected()}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2 text-xs font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" /> Extract PDF
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
            </button>
          </div>
        )}
        {rangeError && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
            {rangeError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            Undo Last Change ({history.length})
          </button>
          <button
            type="button"
            disabled={redoHistory.length === 0}
            onClick={handleRedo}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
            Redo ({redoHistory.length})
          </button>
        </div>

        <button
          type="button"
          disabled={!pdfSource.bytes}
          onClick={handleInsertBlank}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          Add Blank A4 Page
        </button>

        <button
          type="button"
          disabled={currentOrder.length < 2}
          onClick={handleReverseOrder}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Reverse Page Order
        </button>

        <button
          type="button"
          disabled={!pdfSource.bytes || history.length === 0}
          onClick={handleRestoreOriginal}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Restore Original Order
        </button>
      </div>

      <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Pages in output</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {currentOrder.length}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Deleted pages</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">{deletedCount}</dd>
        </div>
      </dl>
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
      primaryActionLabel="Export Reordered PDF"
      primaryActionDisabled={!pdfSource.bytes || currentOrder.length === 0}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleExport}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleExport}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
