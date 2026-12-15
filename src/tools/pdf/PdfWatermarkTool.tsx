import { ChevronLeft, ChevronRight, Image as ImageIcon, Type } from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import {
  createBlobOutput,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import {
  addImageWatermark,
  addTextWatermark,
  type PdfFontFamilyOption,
  type WatermarkPosition,
} from '../../services/pdf/pdfManipulationService';
import { parsePageSelection } from '../../services/pdf/pdfPageRange';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type WatermarkKind = 'text' | 'image';
type PageScope = 'all' | 'odd' | 'even' | 'custom';

interface LogoAsset {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  previewDataUrl: string;
  fileName: string;
}

export default function PdfWatermarkTool({ tool }: { tool: ToolDefinition }) {
  const [kind, setKind] = useState<WatermarkKind>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [fontFamily, setFontFamily] = useState<PdfFontFamilyOption>('helvetica');
  const [fontSize, setFontSize] = useState(44);
  const [colorHex, setColorHex] = useState('#dc2626');
  const [opacity, setOpacity] = useState(0.25);
  const [rotation, setRotation] = useState(35);
  const [position, setPosition] = useState<WatermarkPosition>('center');
  const [logoAsset, setLogoAsset] = useState<LogoAsset | null>(null);
  const [logoWidthPercent, setLogoWidthPercent] = useState(36);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [pageScope, setPageScope] = useState<PageScope>('all');
  const [customRange, setCustomRange] = useState('');
  const [livePreviewPage, setLivePreviewPage] = useState(1);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const targetPagesState = useMemo(() => {
    if (!pdfSource.pageCount) return { valid: true, pages: undefined as number[] | undefined };
    if (pageScope === 'all') return { valid: true, pages: undefined as number[] | undefined };
    if (pageScope === 'odd') {
      return {
        valid: true,
        pages: Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter((p) => p % 2 === 1),
      };
    }
    if (pageScope === 'even') {
      const evens = Array.from({ length: pdfSource.pageCount }, (_, i) => i + 1).filter(
        (p) => p % 2 === 0,
      );
      return evens.length > 0
        ? { valid: true, pages: evens }
        : { valid: false, pages: [] as number[], error: 'This document has no even-numbered pages.' };
    }
    if (!customRange.trim()) return { valid: true, pages: undefined as number[] | undefined };
    return parsePageSelection(customRange, pdfSource.pageCount);
  }, [pageScope, customRange, pdfSource.pageCount]);

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    if (!file.type.startsWith('image/')) {
      setLogoError('Choose a PNG, JPEG, or WebP logo image.');
      return;
    }
    try {
      const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
      const isPng = file.type === 'image/png';
      let bytes: Uint8Array;
      let mimeType: 'image/png' | 'image/jpeg';

      if (isPng || isJpeg) {
        bytes = new Uint8Array(await readFileAsArrayBuffer(file));
        mimeType = isJpeg ? 'image/jpeg' : 'image/png';
      } else {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(bitmap, 0, 0);
        bitmap.close();
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to convert logo.'))), 'image/png'),
        );
        canvas.width = 0;
        canvas.height = 0;
        bytes = new Uint8Array(await blob.arrayBuffer());
        mimeType = 'image/png';
      }

      const reader = new FileReader();
      const previewDataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Unable to preview logo.'));
        reader.readAsDataURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));
      });

      setLogoAsset({ bytes, mimeType, previewDataUrl, fileName: file.name });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Unable to load logo image.');
    }
  };

  const handleApply = () => {
    if (!pdfSource.bytes || !activeFile || !targetPagesState.valid) return;
    if (kind === 'text' && !text.trim()) return;
    if (kind === 'image' && !logoAsset) return;

    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const res =
        kind === 'image' && logoAsset
          ? await addImageWatermark(
              sourceBytes,
              {
                imageBytes: logoAsset.bytes,
                imageMimeType: logoAsset.mimeType,
                widthRatio: logoWidthPercent / 100,
                opacity,
                rotation,
                position,
                targetPages: targetPagesState.pages,
              },
              reportProgress,
              signal,
            )
          : await addTextWatermark(
              sourceBytes,
              {
                text,
                fontFamily,
                fontSize,
                colorHex,
                opacity,
                rotation,
                position,
                targetPages: targetPagesState.pages,
              },
              reportProgress,
              signal,
            );

      setPreviewBytes(res.bytes);
      return [
        createBlobOutput(new Uint8Array(res.bytes), {
          label: 'Watermarked PDF',
          fileName: generateOutputFilename(baseName, 'watermarked', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: res.pageCount,
            Watermarked: res.watermarkedCount,
            Type: kind === 'image' ? 'Image / Logo' : 'Text',
            Layout: position,
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPreviewBytes(null);
    setLivePreviewPage(1);
    setCustomRange('');
    setPageScope('all');
  };

  const safeLivePage = Math.max(1, Math.min(Math.max(1, pdfSource.pageCount), livePreviewPage));
  const isLivePageTargeted =
    !targetPagesState.pages || targetPagesState.pages.includes(safeLivePage);

  const liveOverlayCssPosition = (): string => {
    if (position === 'top-left') return 'items-start justify-start p-6';
    if (position === 'top-right') return 'items-start justify-end p-6';
    if (position === 'bottom-left') return 'items-end justify-start p-6';
    if (position === 'bottom-right') return 'items-end justify-end p-6';
    return 'items-center justify-center p-4';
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
        title="Select a PDF file to watermark"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && !previewBytes && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Live Interactive Watermark Preview
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isLivePageTargeted
                  ? 'Updates in real time as you adjust opacity, angle, and layout.'
                  : `Page ${safeLivePage} is excluded by your current page filter.`}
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
              isLivePageTargeted ? (
                position === 'tiled' ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none grid h-full w-full grid-cols-2 grid-rows-3 place-items-center overflow-hidden p-4"
                  >
                    {Array.from({ length: 6 }, (_, i) => (
                      <div
                        key={i}
                        style={{
                          opacity,
                          transform: `rotate(${-rotation}deg)`,
                          color: colorHex,
                          fontFamily: fontCssFamily,
                        }}
                      >
                        {kind === 'image' && logoAsset ? (
                          <img
                            src={logoAsset.previewDataUrl}
                            alt=""
                            style={{ width: `${Math.max(40, logoWidthPercent * 2.2)}px` }}
                            className="max-h-24 object-contain"
                          />
                        ) : (
                          <span
                            className="font-bold whitespace-nowrap"
                            style={{ fontSize: `${Math.max(10, fontSize * 0.55)}px` }}
                          >
                            {text || 'WATERMARK'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none flex h-full w-full overflow-hidden ${liveOverlayCssPosition()}`}
                  >
                    <div
                      style={{
                        opacity,
                        transform: `rotate(${-rotation}deg)`,
                        color: colorHex,
                        fontFamily: fontCssFamily,
                      }}
                    >
                      {kind === 'image' && logoAsset ? (
                        <img
                          src={logoAsset.previewDataUrl}
                          alt=""
                          style={{ width: `${Math.max(48, logoWidthPercent * 3.8)}px` }}
                          className="max-h-60 object-contain"
                        />
                      ) : (
                        <span
                          className="font-bold whitespace-nowrap"
                          style={{ fontSize: `${Math.max(12, fontSize * 0.65)}px` }}
                        >
                          {text || 'WATERMARK'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              ) : null
            }
          />
        </section>
      )}

      {previewBytes && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={pdfSource.pageCount}
          title="Watermarked PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Watermark Settings
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Stamp Unicode text or a transparent PNG/JPG logo across all, odd, even, or specific pages.
        </p>
      </div>

      {/* Text vs Logo Mode Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950">
        <button
          type="button"
          onClick={() => {
            setKind('text');
            setPreviewBytes(null);
          }}
          className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
            kind === 'text'
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Type className="h-3.5 w-3.5" aria-hidden="true" />
          Text Watermark
        </button>
        <button
          type="button"
          onClick={() => {
            setKind('image');
            setPreviewBytes(null);
          }}
          className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
            kind === 'image'
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Image / Logo
        </button>
      </div>

      {kind === 'text' ? (
        <>
          <div>
            <label
              htmlFor="wm-text"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Watermark text (supports Unicode &amp; symbols)
            </label>
            <input
              id="wm-text"
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPreviewBytes(null);
              }}
              placeholder="CONFIDENTIAL, DRAFT, © 2026…"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wm-font"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Font style
              </label>
              <select
                id="wm-font"
                value={fontFamily}
                onChange={(e) => {
                  setFontFamily(e.target.value as PdfFontFamilyOption);
                  setPreviewBytes(null);
                }}
                className="mt-1 h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="helvetica">Sans-serif (Helvetica)</option>
                <option value="times">Serif (Times)</option>
                <option value="courier">Monospace (Courier)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="wm-color"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Color
              </label>
              <input
                id="wm-color"
                type="color"
                value={colorHex}
                onChange={(e) => {
                  setColorHex(e.target.value);
                  setPreviewBytes(null);
                }}
                className="mt-1 h-[38px] w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="wm-size" className="font-semibold text-slate-700 dark:text-slate-300">
                Font size
              </label>
              <span className="font-mono tabular-nums">{fontSize} pt</span>
            </div>
            <input
              id="wm-size"
              type="range"
              min={14}
              max={110}
              value={fontSize}
              onChange={(e) => {
                setFontSize(Number(e.target.value));
                setPreviewBytes(null);
              }}
              className="mt-1 w-full accent-indigo-600"
            />
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="wm-logo-upload"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Upload Logo (PNG, JPG, or WebP)
            </label>
            <input
              id="wm-logo-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleLogoUpload(e)}
              className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700 dark:text-slate-300"
            />
            {logoError && (
              <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {logoError}
              </p>
            )}
            {logoAsset && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                <img
                  src={logoAsset.previewDataUrl}
                  alt="Selected watermark logo"
                  className="h-9 w-9 rounded object-contain bg-white p-0.5"
                />
                <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                  {logoAsset.fileName}
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="wm-logo-width" className="font-semibold text-slate-700 dark:text-slate-300">
                Logo width
              </label>
              <span className="font-mono tabular-nums">{logoWidthPercent}% of page</span>
            </div>
            <input
              id="wm-logo-width"
              type="range"
              min={10}
              max={80}
              value={logoWidthPercent}
              onChange={(e) => {
                setLogoWidthPercent(Number(e.target.value));
                setPreviewBytes(null);
              }}
              className="mt-1 w-full accent-indigo-600"
            />
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor="wm-position"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Placement
        </label>
        <select
          id="wm-position"
          value={position}
          onChange={(e) => {
            setPosition(e.target.value as WatermarkPosition);
            setPreviewBytes(null);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="center">Center</option>
          <option value="tiled">Tiled Pattern Across Page</option>
          <option value="top-left">Top Left</option>
          <option value="top-right">Top Right</option>
          <option value="bottom-left">Bottom Left</option>
          <option value="bottom-right">Bottom Right</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex justify-between text-xs">
            <label htmlFor="wm-opacity" className="font-semibold text-slate-700 dark:text-slate-300">
              Opacity
            </label>
            <span className="font-mono tabular-nums">{Math.round(opacity * 100)}%</span>
          </div>
          <input
            id="wm-opacity"
            type="range"
            min={5}
            max={100}
            value={Math.round(opacity * 100)}
            onChange={(e) => {
              setOpacity(Number(e.target.value) / 100);
              setPreviewBytes(null);
            }}
            className="mt-1 w-full accent-indigo-600"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs">
            <label htmlFor="wm-rotation" className="font-semibold text-slate-700 dark:text-slate-300">
              Angle
            </label>
            <span className="font-mono tabular-nums">{rotation}°</span>
          </div>
          <input
            id="wm-rotation"
            type="range"
            min={-90}
            max={90}
            value={rotation}
            onChange={(e) => {
              setRotation(Number(e.target.value));
              setPreviewBytes(null);
            }}
            className="mt-1 w-full accent-indigo-600"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="wm-scope"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Apply to pages
        </label>
        <select
          id="wm-scope"
          value={pageScope}
          onChange={(e) => {
            setPageScope(e.target.value as PageScope);
            setPreviewBytes(null);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="all">All pages</option>
          <option value="odd">Odd pages only (1, 3, 5…)</option>
          <option value="even">Even pages only (2, 4, 6…)</option>
          <option value="custom">Custom page range</option>
        </select>

        {pageScope === 'custom' && (
          <input
            id="wm-pages"
            type="text"
            value={customRange}
            onChange={(e) => setCustomRange(e.target.value)}
            placeholder="e.g. 1-3, 5"
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        )}
        {'error' in targetPagesState && targetPagesState.error && (
          <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-400">
            {targetPagesState.error}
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
      primaryActionLabel="Apply Watermark"
      primaryActionDisabled={
        !pdfSource.bytes ||
        !targetPagesState.valid ||
        (kind === 'text' ? !text.trim() : !logoAsset)
      }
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
