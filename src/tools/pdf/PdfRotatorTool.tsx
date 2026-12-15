import { Redo2, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, generateOutputFilename } from '../../services/fileService';
import { rotatePdf } from '../../services/pdf/pdfManipulationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function PdfRotatorTool({ tool }: { tool: ToolDefinition }) {
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [undoStack, setUndoStack] = useState<Array<Record<number, number>>>([]);
  const [redoStack, setRedoStack] = useState<Array<Record<number, number>>>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile, { includeMetadata: true });

  const items = useMemo<PdfThumbnailItem[]>(() => {
    const selectedSet = new Set(selectedPages);
    return Array.from({ length: pdfSource.pageCount }, (_, i) => {
      const pageNum = i + 1;
      return {
        id: `page-${pageNum}`,
        sourcePageNumber: pageNum,
        rotationDelta: rotations[pageNum] ?? 0,
        selected: selectedSet.has(pageNum),
      };
    });
  }, [pdfSource.pageCount, rotations, selectedPages]);

  const modifiedPageCount = Object.values(rotations).filter((deg) => ((deg % 360) + 360) % 360 !== 0).length;

  const commitRotations = useCallback(
    (updater: (prev: Record<number, number>) => Record<number, number>) => {
      setRotations((prev) => {
        const next = updater(prev);
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        setRedoStack([]);
        return next;
      });
    },
    [],
  );

  const rotateTargets = useCallback(
    (targets: number[], delta: number) => {
      if (targets.length === 0) return;
      commitRotations((prev) => {
        const next = { ...prev };
        for (const pageNum of targets) {
          next[pageNum] = (((next[pageNum] ?? 0) + delta) % 360 + 360) % 360;
        }
        return next;
      });
    },
    [commitRotations],
  );

  const handleRotateSingle = (itemId: string, delta: number) => {
    const pageNum = Number.parseInt(itemId.replace('page-', ''), 10);
    if (!Number.isNaN(pageNum)) {
      rotateTargets([pageNum], delta);
    }
  };

  const handleToggleSelect = (itemId: string) => {
    const pageNum = Number.parseInt(itemId.replace('page-', ''), 10);
    if (Number.isNaN(pageNum)) return;
    setSelectedPages((prev) =>
      prev.includes(pageNum) ? prev.filter((p) => p !== pageNum) : [...prev, pageNum],
    );
  };

  const handleApplyBulkRotation = useCallback(
    (delta: number) => {
      if (pdfSource.pageCount < 1) return;
      const targets =
        selectedPages.length > 0
          ? selectedPages
          : Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1);
      rotateTargets(targets, delta);
    },
    [pdfSource.pageCount, rotateTargets, selectedPages],
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((stack) => [...stack.slice(-24), rotations]);
    setUndoStack((stack) => stack.slice(0, -1));
    setRotations(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((stack) => [...stack.slice(-24), rotations]);
    setRedoStack((stack) => stack.slice(0, -1));
    setRotations(next);
  };

  const handleSelectByOrientation = (orientation: 'landscape' | 'portrait' | 'odd' | 'even' | 'all' | 'none') => {
    if (orientation === 'none') {
      setSelectedPages([]);
      return;
    }
    const allPages = Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1);
    if (orientation === 'all') {
      setSelectedPages(allPages);
      return;
    }
    if (orientation === 'odd') {
      setSelectedPages(allPages.filter((p) => p % 2 === 1));
      return;
    }
    if (orientation === 'even') {
      setSelectedPages(allPages.filter((p) => p % 2 === 0));
      return;
    }
    const pages = pdfSource.metadata?.pages ?? [];
    const matched = pages
      .filter((pg) => {
        const swapped = Math.abs(pg.rotation) % 180 === 90;
        const visW = swapped ? pg.heightPt : pg.widthPt;
        const visH = swapped ? pg.widthPt : pg.heightPt;
        return orientation === 'landscape' ? visW > visH : visH >= visW;
      })
      .map((pg) => pg.pageNumber);
    setSelectedPages(matched);
  };

  useEffect(() => {
    if (!pdfSource.bytes) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        handleApplyBulkRotation(90);
      } else if (event.key === 'l' || event.key === 'L') {
        event.preventDefault();
        handleApplyBulkRotation(270);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleApplyBulkRotation, pdfSource.bytes]);

  const handleExport = () => {
    if (!pdfSource.bytes || !activeFile) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;
    const rotationSnapshot = { ...rotations };

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const output = await rotatePdf(sourceBytes, rotationSnapshot, reportProgress, signal);
      setPreviewBytes(output.bytes);
      return [
        createBlobOutput(new Uint8Array(output.bytes), {
          label: 'Rotated PDF',
          fileName: generateOutputFilename(baseName, 'rotated', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: output.pageCount,
            'Rotated pages': output.rotatedCount,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setRotations({});
    setUndoStack([]);
    setRedoStack([]);
    setSelectedPages([]);
    setPreviewBytes(null);
  };

  const landscapeCount =
    pdfSource.metadata?.pages.filter((pg) => {
      const swapped = Math.abs(pg.rotation) % 180 === 90;
      const visW = swapped ? pg.heightPt : pg.widthPt;
      const visH = swapped ? pg.widthPt : pg.heightPt;
      return visW > visH;
    }).length ?? 0;
  const portraitCount =
    pdfSource.metadata?.pages.filter((pg) => {
      const swapped = Math.abs(pg.rotation) % 180 === 90;
      const visW = swapped ? pg.heightPt : pg.widthPt;
      const visH = swapped ? pg.widthPt : pg.heightPt;
      return visH >= visW;
    }).length ?? 0;

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setRotations({});
          setUndoStack([]);
          setRedoStack([]);
          setSelectedPages([]);
          setPreviewBytes(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setRotations({});
          setUndoStack([]);
          setRedoStack([]);
          setSelectedPages([]);
          setPreviewBytes(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to rotate"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Click pages to select, or rotate individually ({pdfSource.pageCount} pages)
            </h2>
            <button
              type="button"
              onClick={() => commitRotations(() => ({}))}
              disabled={modifiedPageCount === 0}
              className="text-xs font-semibold text-slate-600 hover:underline disabled:opacity-40 dark:text-slate-400"
            >
              Reset all rotations
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Quick select:</span>
            {[
              { id: 'landscape' as const, label: `Landscape (${landscapeCount})`, disabled: landscapeCount === 0 },
              { id: 'portrait' as const, label: `Portrait (${portraitCount})`, disabled: portraitCount === 0 },
              { id: 'odd' as const, label: 'Odd', disabled: false },
              { id: 'even' as const, label: 'Even', disabled: pdfSource.pageCount < 2 },
              { id: 'all' as const, label: 'All', disabled: false },
              { id: 'none' as const, label: 'Clear', disabled: selectedPages.length === 0 },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                disabled={chip.disabled}
                onClick={() => handleSelectByOrientation(chip.id)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <PdfThumbnailGrid
            pdfBytes={pdfSource.bytes}
            items={items}
            selectable
            rotatable
            onToggleSelect={handleToggleSelect}
            onRotateItem={handleRotateSingle}
          />
        </div>
      )}

      {previewBytes && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={pdfSource.pageCount}
          title="Rotated PDF Preview"
        />
      )}
    </div>
  );

  const scopeLabel =
    selectedPages.length > 0
      ? `${selectedPages.length} selected ${selectedPages.length === 1 ? 'page' : 'pages'}`
      : 'all pages';

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Rotation Controls
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Bulk buttons apply to{' '}
          <strong className="text-slate-800 dark:text-slate-200">{scopeLabel}</strong>. Original
          page content and dimensions are preserved losslessly. Shortcuts: <kbd className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">R</kbd> CW / <kbd className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">L</kbd> CCW.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          disabled={!pdfSource.bytes}
          onClick={() => handleApplyBulkRotation(90)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Rotate 90° Clockwise
        </button>
        <button
          type="button"
          disabled={!pdfSource.bytes}
          onClick={() => handleApplyBulkRotation(180)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Rotate 180°
        </button>
        <button
          type="button"
          disabled={!pdfSource.bytes}
          onClick={() => handleApplyBulkRotation(270)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Rotate 270° (90° CCW)
        </button>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Undo
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" /> Redo
          </button>
        </div>
      </div>

      <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Pages queued for rotation</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">{modifiedPageCount}</dd>
        </div>
        {selectedPages.length > 0 && (
          <div className="flex justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Selected pages</dt>
            <dd>
              <button
                type="button"
                onClick={() => setSelectedPages([])}
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                Clear ({selectedPages.length})
              </button>
            </dd>
          </div>
        )}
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
      primaryActionLabel="Export Rotated PDF"
      primaryActionDisabled={!pdfSource.bytes || modifiedPageCount === 0}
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
