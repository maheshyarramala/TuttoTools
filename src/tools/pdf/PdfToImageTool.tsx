import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, generateOutputFilename } from '../../services/fileService';
import {
  destroyPdfJsDocument,
  loadPdfJsDocument,
  renderPdfPageToBlob,
  yieldToMainThread,
} from '../../services/pdf/pdfJsService';
import { parsePageSelection } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolOutputItem } from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';

type ExportImageFormat = 'image/png' | 'image/jpeg' | 'image/webp';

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

export default function PdfToImageTool({ tool }: { tool: ToolDefinition }) {
  const [pageScope, setPageScope] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('1');
  const [format, setFormat] = useState<ExportImageFormat>('image/png');
  const [quality, setQuality] = useState(90);
  const [renderScale, setRenderScale] = useState(1.5);
  const [grayscale, setGrayscale] = useState(false);
  const [transparentBackground, setTransparentBackground] = useState(false);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const targetPagesInfo = useMemo(() => {
    if (!pdfSource.bytes || pdfSource.pageCount < 1) {
      return { valid: false, pages: [] as number[], error: null as string | null };
    }
    if (pageScope === 'all') {
      return {
        valid: true,
        pages: Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1),
        error: null,
      };
    }
    const parsed = parsePageSelection(rangeInput, pdfSource.pageCount);
    return { valid: parsed.valid, pages: parsed.pages, error: parsed.error ?? null };
  }, [pageScope, pdfSource.bytes, pdfSource.pageCount, rangeInput]);

  const thumbnailItems = useMemo<PdfThumbnailItem[]>(() => {
    const selectedSet = new Set(targetPagesInfo.pages);
    return Array.from({ length: pdfSource.pageCount }, (_, i) => ({
      id: `img-page-${i + 1}`,
      sourcePageNumber: i + 1,
      selected: selectedSet.has(i + 1),
    }));
  }, [pdfSource.pageCount, targetPagesInfo.pages]);

  const handleToggleThumbnail = (itemId: string) => {
    const pageNum = Number.parseInt(itemId.replace('img-page-', ''), 10);
    if (Number.isNaN(pageNum)) return;
    const base =
      pageScope === 'all'
        ? Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1)
        : targetPagesInfo.valid
          ? targetPagesInfo.pages
          : [];
    const next = base.includes(pageNum)
      ? base.filter((p) => p !== pageNum)
      : [...base, pageNum];
    setPageScope('custom');
    setRangeInput(formatPagesAsCompactRanges(next));
  };

  const handleConvert = () => {
    if (!pdfSource.bytes || !activeFile || !targetPagesInfo.valid) return;
    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;
    const pagesToRender = targetPagesInfo.pages;
    const ext = format === 'image/jpeg' ? '.jpg' : format === 'image/webp' ? '.webp' : '.png';

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const pdfDoc = await loadPdfJsDocument(sourceBytes);
      const outputs: ToolOutputItem[] = [];

      try {
        for (let i = 0; i < pagesToRender.length; i += 1) {
          if (signal.aborted) {
            throw new DOMException('Cancelled by user.', 'AbortError');
          }
          const pageNumber = pagesToRender[i];
          reportProgress({
            percent: Math.round((i / pagesToRender.length) * 95),
            message: `Rendering page ${pageNumber} (${i + 1} of ${pagesToRender.length})...`,
          });

          const { blob, width, height } = await renderPdfPageToBlob(pdfDoc, pageNumber, {
            scale: renderScale,
            format,
            quality: quality / 100,
            grayscale,
            transparentBackground: format !== 'image/jpeg' && transparentBackground,
            signal,
          });

          outputs.push(
            createBlobOutput(blob, {
              label: `Page ${pageNumber}`,
              fileName: generateOutputFilename(baseName, `page-${pageNumber}`, ext),
              mimeType: format,
              kind: 'image',
              metadata: {
                Page: pageNumber,
                Dimensions: `${width}×${height}px`,
                Format: format === 'image/jpeg' ? 'JPEG' : format === 'image/webp' ? 'WebP' : 'PNG',
              },
            }),
          );

          await yieldToMainThread();
        }
      } finally {
        await destroyPdfJsDocument(pdfDoc);
      }

      reportProgress({
        percent: 100,
        message: `Rendered ${outputs.length} page ${outputs.length === 1 ? 'image' : 'images'}.`,
      });
      return outputs;
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPageScope('all');
    setRangeInput('1');
    setFormat('image/png');
    setQuality(90);
    setRenderScale(1.5);
    setGrayscale(false);
    setTransparentBackground(false);
  };

  const formatShortLabel =
    format === 'image/png' ? 'PNG' : format === 'image/webp' ? 'WebP' : 'JPEG';

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => void lifecycle.addFiles(incoming)}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to convert to images"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Visual Page Picker ({pdfSource.pageCount} {pdfSource.pageCount === 1 ? 'page' : 'pages'})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any thumbnail to include or exclude pages from image export.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPageScope('all')}
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                All
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => {
                  setPageScope('custom');
                  setRangeInput('1');
                }}
                className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
              >
                First only
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => {
                  setPageScope('custom');
                  setRangeInput('');
                }}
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
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Image Export Settings
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Choose image format, DPI resolution up to 300 DPI, and page selection.
        </p>
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Output format
        </span>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {[
            { id: 'image/png' as const, label: 'PNG' },
            { id: 'image/jpeg' as const, label: 'JPEG' },
            { id: 'image/webp' as const, label: 'WebP' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormat(opt.id)}
              className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                format === opt.id
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {format !== 'image/png' && (
        <div>
          <label
            htmlFor="pdf-img-quality"
            className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300"
          >
            <span>{formatShortLabel} quality</span>
            <span>{quality}%</span>
          </label>
          <input
            id="pdf-img-quality"
            type="range"
            min={50}
            max={100}
            value={quality}
            onChange={(e) => setQuality(Number.parseInt(e.target.value, 10))}
            className="mt-2 w-full accent-indigo-600"
          />
        </div>
      )}

      <div>
        <label
          htmlFor="pdf-img-scale"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Render resolution
        </label>
        <select
          id="pdf-img-scale"
          value={renderScale}
          onChange={(e) => setRenderScale(Number.parseFloat(e.target.value))}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value={1}>Standard (1× · 72 DPI)</option>
          <option value={1.5}>Sharp (1.5× · 108 DPI)</option>
          <option value={2}>High Resolution (2× · 144 DPI)</option>
          <option value={3}>Ultra Crisp (3× · 216 DPI)</option>
          <option value={4.17}>Print Ready (4.17× · 300 DPI)</option>
        </select>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={grayscale}
            onChange={(e) => setGrayscale(e.target.checked)}
            className="h-4 w-4 rounded accent-indigo-600"
          />
          Convert output to Grayscale
        </label>
        {format !== 'image/jpeg' && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={transparentBackground}
              onChange={(e) => setTransparentBackground(e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
            Transparent background (no white fill)
          </label>
        )}
      </div>

      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Pages to convert
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setPageScope('all')}
            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
              pageScope === 'all'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            All pages
          </button>
          <button
            type="button"
            onClick={() => setPageScope('custom')}
            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
              pageScope === 'custom'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            Specific range
          </button>
        </div>

        {pageScope === 'custom' && (
          <div className="mt-2">
            <input
              type="text"
              aria-label="Pages to render as images"
              value={rangeInput}
              onChange={(e) => setRangeInput(e.target.value)}
              placeholder="e.g. 1, 3-5"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {targetPagesInfo.error && (
              <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-400">
                {targetPagesInfo.error}
              </p>
            )}
          </div>
        )}
      </div>

      {targetPagesInfo.valid && (
        <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
          Will generate{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            {targetPagesInfo.pages.length}
          </strong>{' '}
          {formatShortLabel} {targetPagesInfo.pages.length === 1 ? 'image' : 'images'}.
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
      primaryActionLabel="Convert to Images"
      primaryActionDisabled={!targetPagesInfo.valid}
      supportsCancel
      supportsZipDownload
      zipFileName={activeFile ? `${activeFile.name.replace(/\.pdf$/i, '')}-images.zip` : 'pdf-images.zip'}
      onPrimaryAction={handleConvert}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleConvert}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
