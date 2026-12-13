import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  Link2,
  Link2Off,
  X,
} from 'lucide-react';
import { formatFileSize } from '../../../services/fileService';
import {
  formatSupportsTransparency,
  getSupportedExportFormats,
  type SupportedExportMime,
} from '../../../services/image/imageValidation';
import {
  PHOTO_EXPORT_PRESETS,
  type PhotoEditorSvgEligibility,
  type PhotoExportOptions,
} from '../../../services/image/photoEditorService';
import { estimateCanvasMemoryMb } from '../../../services/image/photoEditorProUtils';

export type ExportChoiceFormat = SupportedExportMime | 'image/svg+xml' | 'application/json';

interface PhotoEditorExportPanelProps {
  open: boolean;
  onClose: () => void;
  canvasWidth: number;
  canvasHeight: number;
  canvasBackgroundColor: string;
  svgEligibility: PhotoEditorSvgEligibility;
  isExporting: boolean;
  lastExportSummary: { fileName: string; sizeBytes: number; width: number; height: number; mimeType: string } | null;
  onEstimateSize: (mime: SupportedExportMime, quality: number, options: PhotoExportOptions) => Promise<number | null>;
  onExportRaster: (
    fileName: string,
    mime: SupportedExportMime,
    quality: number,
    options: PhotoExportOptions,
  ) => Promise<void>;
  onExportSvg: (fileName: string) => void;
  onExportProjectJson: (fileName: string) => void;
  onCancelExport?: () => void;
}

export const PhotoEditorExportPanel: React.FC<PhotoEditorExportPanelProps> = ({
  open,
  onClose,
  canvasWidth,
  canvasHeight,
  canvasBackgroundColor,
  svgEligibility,
  isExporting,
  lastExportSummary,
  onEstimateSize,
  onExportRaster,
  onExportSvg,
  onExportProjectJson,
  onCancelExport,
}) => {
  const supportedRasterFormats = getSupportedExportFormats();
  const [presetId, setPresetId] = useState('custom');
  const [format, setFormat] = useState<ExportChoiceFormat>('image/png');
  const [quality, setQuality] = useState(92);
  const [targetWidth, setTargetWidth] = useState(canvasWidth);
  const [targetHeight, setTargetHeight] = useState(canvasHeight);
  const [scalePercent, setScalePercent] = useState(100);
  const [lockAspect, setLockAspect] = useState(true);
  const [transparentBg, setTransparentBg] = useState(canvasBackgroundColor === 'transparent');
  const [bgColor, setBgColor] = useState(canvasBackgroundColor === 'transparent' ? '#ffffff' : canvasBackgroundColor);
  const [fileName, setFileName] = useState('tuttotools-photo-studio');
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [estimating, setEstimating] = useState(false);

  const isRasterFormat = format !== 'image/svg+xml' && format !== 'application/json';
  const supportsAlpha = isRasterFormat && formatSupportsTransparency(format);
  const supportsQuality = format === 'image/jpeg' || format === 'image/webp' || format === 'image/avif';

  useEffect(() => {
    if (!open || !isRasterFormat) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setEstimating(true);
      onEstimateSize(format as SupportedExportMime, quality / 100, {
        targetWidth,
        targetHeight,
        transparentBackground: supportsAlpha ? transparentBg : false,
        backgroundColor: bgColor,
      })
        .then((bytes) => {
          if (!cancelled) setEstimatedBytes(bytes);
        })
        .catch(() => {
          if (!cancelled) setEstimatedBytes(null);
        })
        .finally(() => {
          if (!cancelled) setEstimating(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, isRasterFormat, format, quality, targetWidth, targetHeight, supportsAlpha, transparentBg, bgColor, onEstimateSize]);

  if (!open) return null;

  const applyPreset = (id: string) => {
    setPresetId(id);
    const found = PHOTO_EXPORT_PRESETS.find((p) => p.id === id);
    if (!found) return;
    if (found.id === 'custom') {
      setTargetWidth(canvasWidth);
      setTargetHeight(canvasHeight);
      setScalePercent(100);
      return;
    }
    setTargetWidth(found.width);
    setTargetHeight(found.height);
    setScalePercent(Math.round((found.width / Math.max(1, canvasWidth)) * 100));
    const fmtInfo = supportedRasterFormats.find((f) => f.mime === found.mimeType);
    if (fmtInfo?.supportedByBrowser) {
      setFormat(found.mimeType);
    }
    setQuality(Math.round(found.quality * 100));
    setTransparentBg(found.mimeType === 'image/png' && canvasBackgroundColor === 'transparent');
  };

  const handleScaleChange = (pct: number) => {
    const safePct = Math.max(10, Math.min(400, pct));
    setScalePercent(safePct);
    setTargetWidth(Math.max(1, Math.round((canvasWidth * safePct) / 100)));
    setTargetHeight(Math.max(1, Math.round((canvasHeight * safePct) / 100)));
    setPresetId('custom');
  };

  const handleWidthChange = (val: number) => {
    const w = Math.max(1, Math.min(8192, Math.round(val)));
    setTargetWidth(w);
    if (lockAspect && canvasWidth > 0) {
      setTargetHeight(Math.max(1, Math.round((w / canvasWidth) * canvasHeight)));
    }
    setScalePercent(Math.round((w / Math.max(1, canvasWidth)) * 100));
    setPresetId('custom');
  };

  const handleHeightChange = (val: number) => {
    const h = Math.max(1, Math.min(8192, Math.round(val)));
    setTargetHeight(h);
    if (lockAspect && canvasHeight > 0) {
      setTargetWidth(Math.max(1, Math.round((h / canvasHeight) * canvasWidth)));
    }
    setPresetId('custom');
  };

  const handlePrimaryExport = async () => {
    const cleanName = fileName.trim() || 'tuttotools-photo-studio';
    if (format === 'application/json') {
      onExportProjectJson(cleanName);
      return;
    }
    if (format === 'image/svg+xml') {
      onExportSvg(cleanName);
      return;
    }
    await onExportRaster(cleanName, format, quality / 100, {
      targetWidth,
      targetHeight,
      transparentBackground: supportsAlpha ? transparentBg : false,
      backgroundColor: bgColor,
    });
  };

  const exportDisabled = isExporting || (format === 'image/svg+xml' && !svgEligibility.eligible);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export image panel"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Export Image &amp; Project
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100% browser-local rendering · sRGB color space · camera metadata stripped
            </p>
          </div>
          <button
            type="button"
            aria-label="Close export panel"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          {/* Export Presets */}
          <div>
            <label htmlFor="export-preset-select" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Export Preset
            </label>
            <select
              id="export-preset-select"
              aria-label="Export preset"
              value={presetId}
              onChange={(event) => applyPreset(event.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {PHOTO_EXPORT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}{preset.width > 0 ? ` (${preset.width}×${preset.height})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Format Selection */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Output Format
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {supportedRasterFormats.map((fmt) => (
                <button
                  key={fmt.mime}
                  type="button"
                  disabled={!fmt.supportedByBrowser}
                  onClick={() => setFormat(fmt.mime)}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    format === fmt.mime
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <div>{fmt.label}</div>
                  <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    {!fmt.supportedByBrowser
                      ? 'Unsupported in browser'
                      : fmt.supportsTransparency
                        ? 'Alpha supported'
                        : 'Opaque background'}
                  </div>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setFormat('image/svg+xml')}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  format === 'image/svg+xml'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1">
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  SVG (Vector)
                </div>
                <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  {svgEligibility.eligible ? 'Vector-only ready' : 'Vector layers only'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFormat('application/json')}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  format === 'application/json'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1">
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  Project (.json)
                </div>
                <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  Full editable layers
                </div>
              </button>
            </div>

            {format === 'image/svg+xml' && !svgEligibility.eligible && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{svgEligibility.reason}</span>
              </div>
            )}
          </div>

          {/* Raster dimensions, scale, quality, background */}
          {isRasterFormat && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-end gap-2">
                <label className="flex flex-1 flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                  Width (px)
                  <input
                    type="number"
                    aria-label="Export width"
                    min={1}
                    max={8192}
                    value={targetWidth}
                    onChange={(event) => handleWidthChange(Number(event.target.value) || 1)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <button
                  type="button"
                  aria-label={lockAspect ? 'Unlock export aspect ratio' : 'Lock export aspect ratio'}
                  onClick={() => setLockAspect((prev) => !prev)}
                  className="mb-0.5 rounded-md border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                >
                  {lockAspect ? <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>

                <label className="flex flex-1 flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                  Height (px)
                  <input
                    type="number"
                    aria-label="Export height"
                    min={1}
                    max={8192}
                    value={targetHeight}
                    onChange={(event) => handleHeightChange(Number(event.target.value) || 1)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Scale:</span>
                {[50, 100, 150, 200].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleScaleChange(pct)}
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                      scalePercent === pct
                        ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>

              {supportsQuality && (
                <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex justify-between">
                    <span>Compression Quality</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Export quality"
                    min={10}
                    max={100}
                    value={quality}
                    onChange={(event) => setQuality(Number(event.target.value))}
                    className="accent-blue-600"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    disabled={!supportsAlpha}
                    checked={supportsAlpha && transparentBg}
                    onChange={(event) => setTransparentBg(event.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  Transparent background
                </label>
                {(!supportsAlpha || !transparentBg) && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    Matte fill
                    <input
                      type="color"
                      aria-label="Export background matte color"
                      value={bgColor}
                      onChange={(event) => setBgColor(event.target.value)}
                      className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Filename & Size Estimate */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
              Filename
              <input
                type="text"
                aria-label="Export filename"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="flex flex-col justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRasterFormat
                  ? `Final ${targetWidth} × ${targetHeight} px · ${format.replace('image/', '').toUpperCase()}`
                  : 'Output dimensions'}
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {isRasterFormat
                  ? estimating
                    ? 'Calculating...'
                    : estimatedBytes !== null
                      ? formatFileSize(estimatedBytes)
                      : 'Ready'
                  : `${canvasWidth} × ${canvasHeight} px`}
              </span>
            </div>
          </div>

          {isRasterFormat && targetWidth * targetHeight > 16_000_000 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                High-resolution export ({targetWidth}×{targetHeight}, ~{estimateCanvasMemoryMb(targetWidth, targetHeight)} MB uncompressed buffer).
                Outputs are capped at 8192px / 40 MP to protect browser memory.
              </span>
            </div>
          )}

          {lastExportSummary && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Exported <strong>{lastExportSummary.fileName}</strong> ({lastExportSummary.width}×{lastExportSummary.height} ·{' '}
                {lastExportSummary.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                <span className="font-mono tabular-nums">{formatFileSize(lastExportSummary.sizeBytes)}</span>)
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
          {isExporting && onCancelExport && (
            <button
              type="button"
              onClick={onCancelExport}
              className="mr-auto rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Cancel export
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Close
          </button>
          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => void handlePrimaryExport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {isExporting ? 'Exporting...' : 'Download Export'}
          </button>
        </div>
      </div>
    </div>
  );
};
