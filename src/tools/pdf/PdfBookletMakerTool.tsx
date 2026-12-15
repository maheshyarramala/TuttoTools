import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, sanitizeFilename } from '../../services/fileService';
import {
  computeBookletImposition,
  createPdfBooklet,
  type PdfBookletBinding,
  type PdfBookletPaper,
} from '../../services/pdf/pdfBookletService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function PdfBookletMakerTool({ tool }: { tool: ToolDefinition }) {
  const [paper, setPaper] = useState<PdfBookletPaper>('A4');
  const [binding, setBinding] = useState<PdfBookletBinding>('ltr');
  const [marginPt, setMarginPt] = useState(18);
  const [gapPt, setGapPt] = useState(14);
  const [drawFoldLine, setDrawFoldLine] = useState(true);
  const [summary, setSummary] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const impositionMap = useMemo(
    () => computeBookletImposition(pdfSource.pageCount, binding),
    [pdfSource.pageCount, binding],
  );

  const handleCreate = () => {
    if (!pdfSource.bytes || !activeFile) return;
    const bytes = pdfSource.bytes;
    const baseName = sanitizeFilename(activeFile.name.replace(/\.pdf$/i, ''), 'document');

    void lifecycle.startProcessing(async ({ signal, reportProgress }) => {
      if (signal.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      reportProgress({ percent: 20, message: 'Imposing duplex booklet sheets…' });
      const result = await createPdfBooklet(bytes, {
        paper,
        binding,
        marginPt,
        gapPt,
        drawFoldLine,
        signal,
      });
      if (signal.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      reportProgress({ percent: 90, message: 'Preparing print-ready booklet PDF…' });
      setSummary(
        `${result.sourcePages} source pages arranged into ${result.outputSheets} duplex sheet(s) (${binding.toUpperCase()} binding). ${result.paddedPages - result.sourcePages} blank page(s) added to complete the final sheet.`,
      );
      setPreviewBytes(result.bytes);
      setPreviewPages(result.outputSheets * 2);

      return [
        createBlobOutput(new Uint8Array(result.bytes), {
          label: 'Print-ready booklet PDF',
          fileName: `${baseName}-booklet.pdf`,
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            'Source pages': result.sourcePages,
            'Duplex sheets': result.outputSheets,
            Binding: binding === 'ltr' ? 'Left (LTR)' : 'Right (RTL)',
            'Blank padding pages': result.paddedPages - result.sourcePages,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setSummary(null);
    setPreviewBytes(null);
    setPreviewPages(0);
    setPaper('A4');
    setBinding('ltr');
    setMarginPt(18);
    setGapPt(14);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setSummary(null);
          setPreviewBytes(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setSummary(null);
          setPreviewBytes(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Choose a PDF to arrange as a booklet"
        description="Pages are imposed locally into landscape sheets for duplex folding."
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        Print double-sided in landscape, select <strong>Flip on short edge</strong> (or test 1 sheet first depending on your printer driver), then fold along the center crease.
      </div>

      {/* Visual Sheet Imposition Map */}
      {impositionMap.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="font-display text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Sheet Imposition Map ({impositionMap.length} physical duplex sheet{impositionMap.length === 1 ? '' : 's'})
          </h3>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {impositionMap.slice(0, 8).map((sheet) => (
              <div
                key={sheet.sheetNumber}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs tabular-nums dark:border-slate-800 dark:bg-slate-950/60"
              >
                <p className="font-bold text-slate-800 dark:text-slate-200">Sheet {sheet.sheetNumber}</p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500">Front:</span>
                  <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-900">
                    {sheet.frontLeft ?? 'Blank'} | {sheet.frontRight ?? 'Blank'}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500">Back:</span>
                  <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-900">
                    {sheet.backLeft ?? 'Blank'} | {sheet.backRight ?? 'Blank'}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {impositionMap.length > 8 && (
            <p className="mt-2 text-[11px] text-slate-500">
              Showing first 8 sheets of {impositionMap.length}.
            </p>
          )}
        </section>
      )}

      {summary && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          {summary}
        </p>
      )}

      {previewBytes && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title="Imposed Booklet Sheet Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Booklet Layout</h2>
        <p className="mt-1 text-xs text-slate-500">Two source pages imposed per side on landscape paper.</p>
      </div>

      <div className="space-y-2">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs font-medium dark:border-slate-800">
          <input type="radio" name="booklet-paper" checked={paper === 'A4'} onChange={() => setPaper('A4')} />
          A4 landscape (297 × 210 mm)
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs font-medium dark:border-slate-800">
          <input type="radio" name="booklet-paper" checked={paper === 'Letter'} onChange={() => setPaper('Letter')} />
          US Letter landscape (11 × 8.5 in)
        </label>
      </div>

      <div>
        <label htmlFor="booklet-binding" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Binding direction
        </label>
        <select
          id="booklet-binding"
          value={binding}
          onChange={(e) => setBinding(e.target.value as PdfBookletBinding)}
          className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="ltr">Left binding (LTR · English/European)</option>
          <option value="rtl">Right binding (RTL · Arabic/Hebrew/Manga)</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex justify-between text-[11px]">
            <label htmlFor="booklet-margin" className="font-semibold">Outer margin</label>
            <span className="font-mono">{marginPt} pt</span>
          </div>
          <input
            id="booklet-margin"
            type="range"
            min={0}
            max={42}
            value={marginPt}
            onChange={(e) => setMarginPt(Number(e.target.value))}
            className="mt-1 w-full accent-indigo-600"
          />
        </div>
        <div>
          <div className="flex justify-between text-[11px]">
            <label htmlFor="booklet-gap" className="font-semibold">Center gutter</label>
            <span className="font-mono">{gapPt} pt</span>
          </div>
          <input
            id="booklet-gap"
            type="range"
            min={0}
            max={42}
            value={gapPt}
            onChange={(e) => setGapPt(Number(e.target.value))}
            className="mt-1 w-full accent-indigo-600"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={drawFoldLine}
          onChange={(e) => setDrawFoldLine(e.target.checked)}
          className="h-4 w-4 accent-indigo-600"
        />
        Add subtle center fold marks at top &amp; bottom
      </label>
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
      primaryActionLabel="Create booklet PDF"
      primaryActionDisabled={!pdfSource.bytes}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleCreate}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleCreate}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
