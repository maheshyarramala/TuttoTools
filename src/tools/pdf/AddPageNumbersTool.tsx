import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, generateOutputFilename } from '../../services/fileService';
import {
  addPageNumbers,
  formatPageNumberLabel,
  type PageNumberFormat,
  type PageNumberPosition,
  type PdfFontFamilyOption,
} from '../../services/pdf/pdfManipulationService';
import { parsePageSelection } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function AddPageNumbersTool({ tool }: { tool: ToolDefinition }) {
  const [position, setPosition] = useState<PageNumberPosition>('bottom-center');
  const [format, setFormat] = useState<PageNumberFormat>('page-number-of-total');
  const [fontFamily, setFontFamily] = useState<PdfFontFamilyOption>('helvetica');
  const [bold, setBold] = useState(false);
  const [fontSize, setFontSize] = useState(11);
  const [colorHex, setColorHex] = useState('#1e293b');
  const [startNumber, setStartNumber] = useState(1);
  const [marginPt, setMarginPt] = useState(24);
  const [skipText, setSkipText] = useState('');
  const [mirrorEvenPages, setMirrorEvenPages] = useState(false);
  const [backgroundPill, setBackgroundPill] = useState(false);
  const [batesPrefix, setBatesPrefix] = useState('EXH-');
  const [batesSuffix, setBatesSuffix] = useState('');
  const [batesDigits, setBatesDigits] = useState(4);
  const [customTemplate, setCustomTemplate] = useState('Confidential — Page {page} of {total}');
  const [livePreviewPage, setLivePreviewPage] = useState(1);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const skipSelection = useMemo(() => {
    if (!skipText.trim() || !pdfSource.pageCount) {
      return { valid: true, pages: [] as number[], error: undefined as string | undefined };
    }
    return parsePageSelection(skipText, pdfSource.pageCount);
  }, [skipText, pdfSource.pageCount]);

  const handleApply = () => {
    if (!pdfSource.bytes || !activeFile || !skipSelection.valid) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const res = await addPageNumbers(
        sourceBytes,
        {
          position,
          format,
          fontFamily,
          bold,
          fontSize,
          colorHex,
          startNumber,
          marginPt,
          skipPages: skipSelection.pages,
          mirrorEvenPages,
          backgroundPill,
          batesPrefix,
          batesSuffix,
          batesDigits,
          customTemplate,
        },
        reportProgress,
        signal,
      );
      setPreviewBytes(res.bytes);

      return [
        createBlobOutput(new Uint8Array(res.bytes), {
          label: 'Numbered PDF',
          fileName: generateOutputFilename(baseName, 'numbered', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: res.pageCount,
            'Numbered pages': res.numberedCount,
            Format: format,
            Position: position,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPreviewBytes(null);
    setSkipText('');
    setLivePreviewPage(1);
  };

  const safeLivePage = Math.max(1, Math.min(Math.max(1, pdfSource.pageCount), livePreviewPage));
  const skipSet = new Set(skipSelection.pages);
  const isSkippedOnLive = skipSet.has(safeLivePage);
  const numberedBeforeLive = Array.from({ length: safeLivePage - 1 }, (_, i) => i + 1).filter(
    (p) => !skipSet.has(p),
  ).length;
  const numberedTotal = Math.max(1, pdfSource.pageCount - skipSet.size);
  const liveLabel = formatPageNumberLabel(
    startNumber + numberedBeforeLive,
    startNumber + numberedTotal - 1,
    { format, batesPrefix, batesSuffix, batesDigits, customTemplate },
  );

  const effectiveLivePos = (() => {
    if (!mirrorEvenPages || safeLivePage % 2 === 1) return position;
    if (position === 'top-left') return 'top-right';
    if (position === 'top-right') return 'top-left';
    if (position === 'bottom-left') return 'bottom-right';
    if (position === 'bottom-right') return 'bottom-left';
    return position;
  })();

  const liveOverlayAlign = () => {
    const vert = effectiveLivePos.startsWith('top') ? 'items-start' : 'items-end';
    const horiz = effectiveLivePos.endsWith('left')
      ? 'justify-start'
      : effectiveLivePos.endsWith('right')
        ? 'justify-end'
        : 'justify-center';
    return `${vert} ${horiz}`;
  };

  const fontCssFamily =
    fontFamily === 'times'
      ? 'Georgia, "Times New Roman", serif'
      : fontFamily === 'courier'
        ? '"Courier New", Courier, monospace'
        : 'system-ui, -apple-system, sans-serif';

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewBytes(null);
          setLivePreviewPage(1);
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
        title="Select a PDF file to add page numbers"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && !previewBytes && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Live Page Number Preview
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isSkippedOnLive
                  ? `Page ${safeLivePage} is skipped (no number stamped).`
                  : `Showing "${liveLabel}" at ${effectiveLivePos}.`}
              </p>
            </div>
            {pdfSource.pageCount > 1 && (
              <div className="flex items-center gap-1.5 text-xs tabular-nums">
                <button
                  type="button"
                  disabled={safeLivePage <= 1}
                  onClick={() => setLivePreviewPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous preview page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span>
                  {safeLivePage} / {pdfSource.pageCount}
                </span>
                <button
                  type="button"
                  disabled={safeLivePage >= pdfSource.pageCount}
                  onClick={() => setLivePreviewPage((p) => Math.min(pdfSource.pageCount, p + 1))}
                  aria-label="Next preview page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <PdfPageCanvas
            pdfBytes={pdfSource.bytes}
            pageNumber={safeLivePage}
            fitMode="page"
            maxWidthPx={620}
            maxHeightPx={460}
            overlay={
              !isSkippedOnLive ? (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none flex h-full w-full ${liveOverlayAlign()}`}
                  style={{ padding: `${Math.max(8, Math.round(marginPt * 0.55))}px` }}
                >
                  <span
                    className={backgroundPill ? 'rounded bg-white/90 px-2 py-0.5 shadow-xs' : ''}
                    style={{
                      color: colorHex,
                      fontFamily: fontCssFamily,
                      fontWeight: bold ? 700 : 500,
                      fontSize: `${Math.max(9, Math.round(fontSize * 0.85))}px`,
                    }}
                  >
                    {liveLabel}
                  </span>
                </div>
              ) : null
            }
          />
        </section>
      )}

      {previewBytes && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={pdfSource.pageCount}
          title="Numbered PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Page Number Style
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Numeric, Roman numerals, legal Bates numbering, or custom headers/footers.
        </p>
      </div>

      <div>
        <label
          htmlFor="pn-position"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Position
        </label>
        <select
          id="pn-position"
          value={position}
          onChange={(e) => {
            setPosition(e.target.value as PageNumberPosition);
            setPreviewBytes(null);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="bottom-center">Bottom Center</option>
          <option value="bottom-right">Bottom Right</option>
          <option value="bottom-left">Bottom Left</option>
          <option value="top-center">Top Center</option>
          <option value="top-right">Top Right</option>
          <option value="top-left">Top Left</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="pn-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Number format
        </label>
        <select
          id="pn-format"
          value={format}
          onChange={(e) => {
            setFormat(e.target.value as PageNumberFormat);
            setPreviewBytes(null);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="page-number-of-total">Page 1 of 10</option>
          <option value="number-of-total">1 / 10</option>
          <option value="page-number">Page 1</option>
          <option value="number">1</option>
          <option value="roman-lower">Roman lowercase (i, ii, iii)</option>
          <option value="roman-upper">Roman uppercase (I, II, III)</option>
          <option value="bates">Bates Numbering (EXH-0001)</option>
          <option value="custom">Custom Template ({'{page}'}, {'{total}'})</option>
        </select>
      </div>

      {format === 'bates' && (
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <label htmlFor="pn-bates-prefix" className="block text-[11px] font-semibold">
              Prefix
            </label>
            <input
              id="pn-bates-prefix"
              type="text"
              value={batesPrefix}
              onChange={(e) => setBatesPrefix(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pn-bates-digits" className="block text-[11px] font-semibold">
              Digits
            </label>
            <input
              id="pn-bates-digits"
              type="number"
              min={2}
              max={8}
              value={batesDigits}
              onChange={(e) => setBatesDigits(Math.max(2, Math.min(8, Number(e.target.value) || 4)))}
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pn-bates-suffix" className="block text-[11px] font-semibold">
              Suffix
            </label>
            <input
              id="pn-bates-suffix"
              type="text"
              value={batesSuffix}
              onChange={(e) => setBatesSuffix(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </div>
      )}

      {format === 'custom' && (
        <div>
          <label htmlFor="pn-custom-template" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Template text (supports Unicode &amp; {'{page}'}, {'{total}'})
          </label>
          <input
            id="pn-custom-template"
            type="text"
            value={customTemplate}
            onChange={(e) => setCustomTemplate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="pn-font"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Font family
          </label>
          <select
            id="pn-font"
            value={fontFamily}
            onChange={(e) => setFontFamily(e.target.value as PdfFontFamilyOption)}
            className="mt-1 h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="helvetica">Helvetica</option>
            <option value="times">Times Roman</option>
            <option value="courier">Courier</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="pn-color"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Text color
          </label>
          <input
            id="pn-color"
            type="color"
            value={colorHex}
            onChange={(e) => setColorHex(e.target.value)}
            className="mt-1 h-[38px] w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <label
            htmlFor="pn-start"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Start at
          </label>
          <input
            id="pn-start"
            type="number"
            min={1}
            max={99999}
            value={startNumber}
            onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div>
          <label
            htmlFor="pn-size"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Size (pt)
          </label>
          <input
            id="pn-size"
            type="number"
            min={7}
            max={42}
            value={fontSize}
            onChange={(e) => setFontSize(Math.max(7, Math.min(42, Number(e.target.value) || 11)))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div>
          <label
            htmlFor="pn-margin"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Margin (pt)
          </label>
          <input
            id="pn-margin"
            type="number"
            min={10}
            max={120}
            value={marginPt}
            onChange={(e) => setMarginPt(Math.max(10, Math.min(120, Number(e.target.value) || 24)))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={bold}
            onChange={(e) => setBold(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Bold typeface
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={mirrorEvenPages}
            onChange={(e) => setMirrorEvenPages(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Mirror left/right on even pages (facing-page books)
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={backgroundPill}
            onChange={(e) => setBackgroundPill(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Add subtle light backdrop behind numbers (high legibility)
        </label>
      </div>

      <div>
        <label
          htmlFor="pn-skip"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Skip pages (optional)
        </label>
        <input
          id="pn-skip"
          type="text"
          value={skipText}
          onChange={(e) => setSkipText(e.target.value)}
          placeholder="e.g. 1 (skip cover page)"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        {skipSelection.error && (
          <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-400">
            {skipSelection.error}
          </p>
        )}
      </div>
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
      primaryActionLabel="Add Page Numbers"
      primaryActionDisabled={!pdfSource.bytes || !skipSelection.valid}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleApply}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleApply}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
