import JsBarcode from 'jsbarcode';
import { Barcode, Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  isWinAnsiEncodable,
  renderUnicodeTextToPng,
  toWinAnsiFallback,
} from '../../services/pdf/pdfRenderHelpers';
import type { ToolDefinition } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

interface LabelItem {
  id: string;
  name: string;
  sku: string;
  price: string;
}

const makeItem = (i: number): LabelItem => ({
  id: `label-${Date.now()}-${i}`,
  name: '',
  sku: `SKU-${String(i).padStart(3, '0')}`,
  price: '',
});

function barcodeData(value: string): string {
  if (!value.trim()) return '';
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, value.trim().slice(0, 80), {
      format: 'CODE128',
      displayValue: true,
      fontSize: 12,
      height: 42,
      margin: 4,
      lineColor: '#111827',
      background: '#ffffff',
    });
    return (
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(new XMLSerializer().serializeToString(svg))
    );
  } catch {
    return '';
  }
}

function renderBarcodePngBytes(value: string): Uint8Array | null {
  if (typeof document === 'undefined' || !value.trim()) return null;
  try {
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext !== 'function' || !canvas.getContext('2d')) return null;
    JsBarcode(canvas, value.trim().slice(0, 80), {
      format: 'CODE128',
      displayValue: true,
      fontSize: 18,
      height: 64,
      margin: 8,
      lineColor: '#111827',
      background: '#ffffff',
    });
    const dataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export default function InventoryLabelMakerTool({ tool }: { tool: ToolDefinition }) {
  const [items, setItems] = useState<LabelItem[]>([makeItem(1)]);
  const [currency, setCurrency] = useState('₹');
  const [busyPdf, setBusyPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const labels = useMemo(
    () => items.map((item) => ({ ...item, barcode: barcodeData(item.sku) })),
    [items],
  );

  const updateItem = (id: string, patch: Partial<LabelItem>) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addItem = () => {
    setItems((current) =>
      current.length >= 60 ? current : [...current, makeItem(current.length + 1)],
    );
  };

  const handleReset = () => {
    setItems([makeItem(1)]);
    setCurrency('₹');
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const handlePrint = () => {
    setErrorMessage(null);
    const res = triggerSafePrint('Download PDF');
    if (res.notice) {
      setStatusMessage(res.notice);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyPdf(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const pageW = 595.28;
      const pageH = 841.89;
      const margin = 32;
      const cols = 3;
      const rowsPerPage = 5;
      const gap = 10;
      const cardW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
      const cardH = (pageH - margin * 2 - gap * (rowsPerPage - 1)) / rowsPerPage;
      const perPage = cols * rowsPerPage;

      const drawSafeLabelText = async (
        page: ReturnType<typeof pdfDoc.addPage>,
        text: string,
        x: number,
        y: number,
        fontSizePt: number,
        bold: boolean,
      ) => {
        if (!text) return;
        const font = bold ? boldFont : regularFont;
        if (isWinAnsiEncodable(text)) {
          page.drawText(text, {
            x,
            y,
            size: fontSizePt,
            font,
            color: rgb(0.07, 0.09, 0.15),
          });
          return;
        }
        const png = await renderUnicodeTextToPng(text, {
          fontSizePt,
          colorHex: '#111827',
          fontWeight: bold ? 'bold' : 'normal',
          paddingPt: 1,
        });
        if (png) {
          const embedded = await pdfDoc.embedPng(png.pngBytes);
          const maxW = cardW - 16;
          const ratio = Math.min(1, maxW / png.widthPt);
          page.drawImage(embedded, {
            x,
            y: y - 2,
            width: png.widthPt * ratio,
            height: png.heightPt * ratio,
          });
          return;
        }
        page.drawText(toWinAnsiFallback(text), {
          x,
          y,
          size: fontSizePt,
          font,
          color: rgb(0.07, 0.09, 0.15),
        });
      };

      for (let i = 0; i < labels.length; i += 1) {
        const slot = i % perPage;
        if (slot === 0) {
          pdfDoc.addPage([pageW, pageH]);
        }
        const page = pdfDoc.getPage(pdfDoc.getPageCount() - 1);
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const x = margin + col * (cardW + gap);
        const y = pageH - margin - (row + 1) * cardH - row * gap;

        page.drawRectangle({
          x,
          y,
          width: cardW,
          height: cardH,
          borderColor: rgb(0.75, 0.78, 0.84),
          borderWidth: 0.75,
          color: rgb(1, 1, 1),
        });

        const item = labels[i];
        const title = (item.name.trim() || 'Product name').slice(0, 32);
        await drawSafeLabelText(page, title, x + 10, y + cardH - 22, 10, true);

        const pngBytes = renderBarcodePngBytes(item.sku);
        if (pngBytes) {
          const barcodeImg = await pdfDoc.embedPng(pngBytes);
          const maxImgW = cardW - 20;
          const maxImgH = cardH - 58;
          const scale = Math.min(maxImgW / barcodeImg.width, maxImgH / barcodeImg.height, 1);
          const drawW = barcodeImg.width * scale;
          const drawH = barcodeImg.height * scale;
          page.drawImage(barcodeImg, {
            x: x + (cardW - drawW) / 2,
            y: y + 26 + (maxImgH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        } else {
          await drawSafeLabelText(
            page,
            item.sku.trim() ? `SKU: ${item.sku.trim().slice(0, 24)}` : 'Invalid SKU',
            x + 10,
            y + cardH / 2,
            9,
            false,
          );
        }

        await drawSafeLabelText(
          page,
          (item.sku.trim() || 'SKU').slice(0, 20),
          x + 10,
          y + 10,
          8.5,
          false,
        );

        if (item.price.trim()) {
          const priceLabel = `${currency}${item.price.trim()}`.slice(0, 14);
          await drawSafeLabelText(page, priceLabel, x + cardW - 56, y + 10, 9, true);
        }
      }

      const bytes = await pdfDoc.save();
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
        'tuttotools-inventory-labels.pdf',
      );
      setStatusMessage(
        `Exported ${labels.length} label${labels.length === 1 ? '' : 's'} to tuttotools-inventory-labels.pdf.`,
      );
    } catch {
      setErrorMessage('Could not generate the label sheet PDF.');
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <style>{`@media print{body *{visibility:hidden!important}.inventory-print,.inventory-print *{visibility:visible!important}.inventory-print{position:absolute!important;left:0!important;top:0!important;width:100%!important}.inventory-label-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}.inventory-label{break-inside:avoid;border:1px dashed #888!important}}`}</style>
      <div className="space-y-5">
        <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Product label details</h2>
              <p className="mt-1 text-xs text-slate-500">
                Create up to 60 SKU labels with Code 128 barcodes.
              </p>
            </div>
            <button
              type="button"
              onClick={addItem}
              disabled={items.length >= 60}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add label
            </button>
          </div>

          <label className="mb-4 flex items-center gap-2 text-xs">
            Price currency
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-950"
            >
              <option>₹</option>
              <option>$</option>
              <option>€</option>
              <option>£</option>
            </select>
          </label>

          <div className="space-y-3">
            {items.map((item, i) => (
              <div
                key={item.id}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_120px_auto] dark:border-slate-700"
              >
                <label className="text-[11px] text-slate-500">
                  Product name
                  <input
                    value={item.name}
                    onChange={(e) => updateItem(item.id, { name: e.target.value })}
                    placeholder={`Product ${i + 1}`}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="text-[11px] text-slate-500">
                  SKU / Barcode value
                  <input
                    value={item.sku}
                    onChange={(e) => updateItem(item.id, { sku: e.target.value })}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="text-[11px] text-slate-500">
                  Price
                  <input
                    value={item.price}
                    onChange={(e) => updateItem(item.id, { price: e.target.value })}
                    placeholder="0.00"
                    inputMode="decimal"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Remove label ${i + 1}`}
                  disabled={items.length === 1}
                  onClick={() =>
                    setItems((current) => current.filter((x) => x.id !== item.id))
                  }
                  className="mt-4 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="no-print flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busyPdf}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {busyPdf ? 'Building PDF…' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print labels
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="no-print rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="no-print rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {statusMessage}
          </div>
        )}

        <section className="inventory-print space-y-3">
          <h2 className="no-print text-sm font-semibold text-slate-700 dark:text-slate-200">
            Print preview
          </h2>
          <div className="inventory-label-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {labels.map((item) => (
              <article
                key={item.id}
                className="inventory-label flex min-h-36 flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-center text-slate-900 dark:border-slate-700"
              >
                <strong className="w-full truncate text-sm">
                  {item.name || 'Product name'}
                </strong>
                {item.barcode ? (
                  <img
                    src={item.barcode}
                    alt={`Barcode ${item.sku}`}
                    className="h-16 max-w-full object-contain"
                  />
                ) : (
                  <div className="flex h-16 items-center text-xs text-rose-600">
                    <Barcode className="mr-1 h-4 w-4" aria-hidden="true" />
                    Enter a valid SKU
                  </div>
                )}
                <div className="flex w-full justify-between gap-2 text-xs">
                  <span className="font-mono">{item.sku || 'SKU'}</span>
                  {item.price.trim() && (
                    <strong>
                      {currency}
                      {item.price}
                    </strong>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        <p className="no-print text-xs text-slate-500">
          Code 128 is for internal SKU identification. These are not GS1-certified EAN/UPC retail barcodes.
        </p>
      </div>
    </ToolWorkspace>
  );
}
