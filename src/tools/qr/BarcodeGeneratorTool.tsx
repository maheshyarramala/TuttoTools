import React, { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { AlertTriangle, Barcode, CheckCircle2, Download } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  BARCODE_FORMATS,
  validateBarcodeInput,
  type BarcodeFormat,
} from '../../services/qr/qrBarcodeService';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

export const BarcodeGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [format, setFormat] = useState<BarcodeFormat>('CODE128');
  const [value, setValue] = useState('TUTTOTOOLS-2026');
  const [barWidth, setBarWidth] = useState(2);
  const [barHeight, setBarHeight] = useState(90);
  const [fontSize, setFontSize] = useState(16);
  const [displayValue, setDisplayValue] = useState(true);
  const [lineColor, setLineColor] = useState('#0F172A');
  const [background, setBackground] = useState('#FFFFFF');
  const [renderError, setRenderError] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const formatMeta = useMemo(
    () => BARCODE_FORMATS.find((item) => item.format === format) ?? BARCODE_FORMATS[0],
    [format],
  );

  const validation = useMemo(() => validateBarcodeInput(format, value), [format, value]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    if (!validation.valid) {
      while (svgEl.firstChild) {
        svgEl.removeChild(svgEl.firstChild);
      }
      return;
    }

    try {
      JsBarcode(svgEl, validation.normalizedValue, {
        format,
        width: barWidth,
        height: barHeight,
        displayValue,
        fontSize,
        lineColor,
        background,
        margin: 12,
      });
    } catch {
      // Invalid inputs are already surfaced via validation.error
    }
  }, [
    validation,
    format,
    barWidth,
    barHeight,
    displayValue,
    fontSize,
    lineColor,
    background,
  ]);

  const handleFormatChange = (nextFormat: BarcodeFormat) => {
    setFormat(nextFormat);
    const meta = BARCODE_FORMATS.find((item) => item.format === nextFormat);
    if (meta) {
      setValue(meta.example);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current || !validation.valid) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(
      blob,
      `${sanitizeFilename(`barcode-${format.toLowerCase()}-${validation.normalizedValue}`)}.svg`,
    );
  };

  const handleDownloadPng = () => {
    if (!validation.valid) return;
    const canvas = document.createElement('canvas');
    try {
      JsBarcode(canvas, validation.normalizedValue, {
        format,
        width: barWidth * 2,
        height: barHeight * 2,
        displayValue,
        fontSize: fontSize * 2,
        lineColor,
        background,
        margin: 24,
      });
      canvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(
            blob,
            `${sanitizeFilename(`barcode-${format.toLowerCase()}-${validation.normalizedValue}`)}.png`,
          );
        }
        canvas.width = 0;
        canvas.height = 0;
      }, 'image/png');
    } catch {
      setRenderError('Could not export PNG barcode.');
    }
  };

  const handleReset = () => {
    setFormat('CODE128');
    setValue('TUTTOTOOLS-2026');
    setBarWidth(2);
    setBarHeight(90);
    setFontSize(16);
    setDisplayValue(true);
    setLineColor('#0F172A');
    setBackground('#FFFFFF');
    setRenderError(null);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Barcode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Symbology & Value
            </div>

            <div>
              <label
                htmlFor="barcode-format"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Barcode Format
              </label>
              <select
                id="barcode-format"
                value={format}
                onChange={(e) => handleFormatChange(e.target.value as BarcodeFormat)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {BARCODE_FORMATS.map((item) => (
                  <option key={item.format} value={item.format}>
                    {item.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {formatMeta.ruleSummary}
              </p>
            </div>

            <div>
              <label
                htmlFor="barcode-value"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Barcode Data
              </label>
              <input
                id="barcode-value"
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={formatMeta.example}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {validation.valid ? (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/20 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Valid {formatMeta.label}:{' '}
                  <strong className="font-mono">{validation.normalizedValue}</strong>
                  {validation.autoCompletedCheckDigit &&
                    typeof validation.checkDigit === 'number' &&
                    ` (check digit ${validation.checkDigit} automatically appended)`}
                </span>
              </div>
            ) : (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{validation.error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="block space-y-1">
                <span className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Bar Width</span>
                  <span className="font-mono">{barWidth}px</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.5}
                  value={barWidth}
                  onChange={(e) => setBarWidth(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Height</span>
                  <span className="font-mono">{barHeight}px</span>
                </span>
                <input
                  type="range"
                  min={40}
                  max={180}
                  step={5}
                  value={barHeight}
                  onChange={(e) => setBarHeight(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Label Size</span>
                  <span className="font-mono">{fontSize}px</span>
                </span>
                <input
                  type="range"
                  min={10}
                  max={28}
                  step={1}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Bar Color
                </span>
                <input
                  type="color"
                  aria-label="Barcode bar color"
                  value={lineColor}
                  onChange={(e) => setLineColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Background
                </span>
                <input
                  type="color"
                  aria-label="Barcode background color"
                  value={background}
                  onChange={(e) => setBackground(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={displayValue}
                onChange={(e) => setDisplayValue(e.target.checked)}
                className="rounded border-slate-300 accent-blue-600"
              />
              Show human-readable text below bars
            </label>
          </div>
        </div>

        {/* Live Barcode Preview */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center">
            <div className="w-full overflow-x-auto flex justify-center py-4">
              <svg
                ref={svgRef}
                role="img"
                aria-label={
                  validation.valid
                    ? `${formatMeta.label} barcode for ${validation.normalizedValue}`
                    : 'Barcode preview unavailable'
                }
                className={`max-w-full h-auto ${validation.valid ? 'block' : 'hidden'}`}
              />
              {!validation.valid && (
                <div className="py-10 text-center space-y-2">
                  <Barcode className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Fix the validation message to preview and export your barcode.
                  </p>
                </div>
              )}
            </div>

            {renderError && (
              <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{renderError}</p>
            )}

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={!validation.valid}
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold px-4 py-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                disabled={!validation.valid}
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download SVG
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Supported Symbologies
            </p>
            <p>
              This browser-local generator supports <strong>Code 128</strong>,{' '}
              <strong>EAN-13</strong>, <strong>EAN-8</strong>, <strong>UPC-A</strong>,{' '}
              <strong>Code 39</strong>, and <strong>ITF-14</strong> with automatic GS1 Mod-10 check
              digit validation and vector SVG / 2× PNG output.
            </p>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default BarcodeGeneratorTool;
