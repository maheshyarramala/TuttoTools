import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { calculateCommercialTotals } from '../services/business/businessDocTypes';
import { formatDisplayDate, formatIndianDate, formatMoney } from '../services/business/moneyMath';
import { computeTargetResizeDimensions } from '../services/image/imageTransforms';
import {
  computeSheetLayout,
  getPrintSheetSpec,
  mmToPxAt300Dpi,
  resolvePassportPreset,
} from '../services/image/passportPhotoService';
import {
  buildRenameScript,
  DEFAULT_RENAME_RULES,
  previewBatchRename,
  resolveFilenameConflicts,
} from '../services/productivity/fileRenamerService';
import {
  buildUpiQrPayload,
  parseBulkQrEntries,
  validateBarcodeInput,
} from '../services/qr/qrBarcodeService';
import ImageCompressorTool from '../tools/image/ImageCompressorTool';
import ImageResizerTool from '../tools/image/ImageResizerTool';
import PassportPhotoMakerTool from '../tools/image/PassportPhotoMakerTool';
import PdfCompressorTool from '../tools/pdf/PdfCompressorTool';
import BatchFileRenamerTool from '../tools/productivity/BatchFileRenamerTool';
import QrCodeGeneratorTool from '../tools/qr/QrCodeGeneratorTool';
import UpiQrGeneratorTool from '../tools/qr/UpiQrGeneratorTool';
import ReceiptGeneratorTool from '../tools/business/ReceiptGeneratorTool';

function renderTool(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

describe('Stage 25 — Core Everyday Tool Services', () => {
  it('computes custom passport photo dimensions at 300 DPI and print sheet layouts accurately', () => {
    expect(mmToPxAt300Dpi(35)).toBe(413);
    expect(mmToPxAt300Dpi(45)).toBe(531);

    const custom = resolvePassportPreset({
      presetId: 'custom',
      customWidthMm: 40,
      customHeightMm: 50,
    });
    expect(custom.id).toBe('custom');
    expect(custom.widthPx).toBe(mmToPxAt300Dpi(40));
    expect(custom.heightPx).toBe(mmToPxAt300Dpi(50));
    expect(custom.physicalLabel).toBe('40 × 50 mm');

    const sheet4x6 = getPrintSheetSpec('4x6');
    const layout4x6 = computeSheetLayout(sheet4x6, custom);
    expect(layout4x6.count).toBeGreaterThanOrEqual(2);

    const sheetA4 = getPrintSheetSpec('a4');
    const layoutA4 = computeSheetLayout(sheetA4, custom);
    expect(layoutA4.count).toBeGreaterThanOrEqual(12);
  });

  it('computes locked aspect-ratio and percentage image resize dimensions', () => {
    const locked = computeTargetResizeDimensions(2000, 1000, {
      mode: 'dimensions',
      width: 1080,
      height: 1080,
      maintainAspectRatio: true,
    });
    expect(locked).toEqual({ width: 1080, height: 540 });

    const pct = computeTargetResizeDimensions(1920, 1080, {
      mode: 'percentage',
      percentage: 50,
    });
    expect(pct).toEqual({ width: 960, height: 540 });
  });

  it('builds and validates standard NPCI UPI URIs with optional amount, ref, and MCC', () => {
    const valid = buildUpiQrPayload({
      upiId: 'shop@okaxis',
      payeeName: 'Ananya Foods',
      amount: '499.5',
      note: 'Order 42',
      transactionRef: 'ORD42',
      merchantCode: '5411',
    });
    expect(valid.valid).toBe(true);
    expect(valid.payload).toContain('upi://pay?');
    expect(valid.payload).toContain('pa=shop%40okaxis');
    expect(valid.payload).toContain('am=499.50');
    expect(valid.payload).toContain('cu=INR');
    expect(valid.payload).toContain('tr=ORD42');
    expect(valid.payload).toContain('mc=5411');

    const badVpa = buildUpiQrPayload({ upiId: 'not-a-vpa' });
    expect(badVpa.valid).toBe(false);

    const badMcc = buildUpiQrPayload({ upiId: 'shop@upi', merchantCode: '12' });
    expect(badMcc.valid).toBe(false);
  });

  it('parses bulk QR entries with labels and respects max item limits', () => {
    const parsed = parseBulkQrEntries(
      'Table 1, https://example.com/t1\nTable 2 | https://example.com/t2\nhttps://example.com/t3',
      2,
    );
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toMatchObject({ label: 'Table 1', payload: 'https://example.com/t1' });
    expect(parsed.entries[1]).toMatchObject({ label: 'Table 2', payload: 'https://example.com/t2' });
    expect(parsed.truncatedCount).toBe(1);
  });

  it('validates barcodes with automatic GS1 check digit completion', () => {
    const ean13 = validateBarcodeInput('EAN13', '400638133393');
    expect(ean13.valid).toBe(true);
    expect(ean13.normalizedValue).toBe('4006381333931');
    expect(ean13.autoCompletedCheckDigit).toBe(true);
  });

  it('calculates Indian GST intra-state CGST/SGST totals and formats INR and DD/MM/YYYY dates', () => {
    const totals = calculateCommercialTotals(
      [{ id: '1', description: 'Consulting', quantity: 2, unitPrice: 5000 }],
      { type: 'percent', value: 10 },
      { mode: 'gst-intra', label: 'GST', ratePercent: 18 },
      false,
    );
    // Subtotal 10,000 - 10% = 9,000 taxable; 18% GST = 1,620 (CGST 810 + SGST 810); grand total 10,620
    expect(totals.taxableMinor).toBe(900000);
    expect(totals.cgstMinor).toBe(81000);
    expect(totals.sgstMinor).toBe(81000);
    expect(totals.grandTotalMinor).toBe(1062000);

    expect(formatIndianDate('2026-08-15')).toBe('15/08/2026');
    expect(formatDisplayDate('2026-08-15', 'INR')).toBe('15/08/2026');
    expect(formatDisplayDate('2026-08-15', 'USD')).toBe('2026-08-15');
    expect(formatMoney(125000, 'INR')).toContain('1,25,000.00');
  });

  it('previews batch file renames, detects collisions, auto-resolves conflicts, and builds scripts', () => {
    const refDate = new Date(2026, 7, 15); // 15-08-2026
    const preview = previewBatchRename(
      ['Photo One.JPG', 'Photo Two.JPG'],
      {
        ...DEFAULT_RENAME_RULES,
        prefix: 'trip-',
        caseMode: 'kebab',
        numberingEnabled: true,
        numberStart: 1,
        numberPad: 2,
        numberPosition: 'suffix',
        dateStamp: 'dd-mm-yyyy',
        lowercaseExtension: true,
      },
      {},
      refDate,
    );
    expect(preview.conflictCount).toBe(0);
    expect(preview.items[0].proposedName).toBe('trip-photo-one-15-08-2026-01.jpg');
    expect(preview.items[1].proposedName).toBe('trip-photo-two-15-08-2026-02.jpg');

    // Force duplicate collision
    const collision = previewBatchRename(['a.txt', 'b.txt'], {
      ...DEFAULT_RENAME_RULES,
      find: '[ab]',
      replace: 'same',
      useRegex: true,
    });
    expect(collision.conflictCount).toBe(2);
    const resolved = resolveFilenameConflicts(collision.items);
    expect(resolved.map((i) => i.proposedName)).toEqual(['same.txt', 'same-1.txt']);

    const unixScript = buildRenameScript(resolved, 'unix');
    expect(unixScript).toContain("mv -n -- 'a.txt' 'same.txt'");
    const winScript = buildRenameScript(resolved, 'windows');
    expect(winScript).toContain('ren "b.txt" "same-1.txt"');
  });
});

describe('Stage 25 — New & Upgraded Tool UI Integration', () => {
  it('renders dedicated UPI QR Generator with VPA validation, INR presets, and non-payment disclaimer', () => {
    const tool = getToolBySlug('upi-qr-generator')!;
    expect(tool).toBeDefined();
    renderTool(<UpiQrGeneratorTool tool={tool} />);

    expect(screen.getByText(/Browser-local UPI QR only/i)).toBeInTheDocument();
    expect(screen.getByTestId('upi-uri-output').textContent).toContain('upi://pay?pa=merchant%40okaxis');

    fireEvent.click(screen.getByRole('button', { name: '₹500' }));
    expect(screen.getByTestId('upi-uri-output').textContent).toContain('am=500.00');

    fireEvent.change(screen.getByLabelText(/UPI ID \(VPA\)/i), { target: { value: 'invalid' } });
    expect(screen.getByTestId('upi-uri-output').textContent).toMatch(/Fix the UPI validation error/i);
  });

  it('renders Batch File Renamer with live preview, numbering, and conflict auto-resolution', () => {
    const tool = getToolBySlug('batch-file-renamer')!;
    expect(tool).toBeDefined();
    renderTool(<BatchFileRenamerTool tool={tool} />);

    const input = screen.getByLabelText(/Select files to batch rename/i) as HTMLInputElement;
    const f1 = new File(['hello'], 'Invoice A.PDF', { type: 'application/pdf' });
    const f2 = new File(['world'], 'Invoice B.PDF', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [f1, f2] } });

    expect(screen.getByText('Invoice A.PDF')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Add Prefix/i), { target: { value: '2026-' } });
    fireEvent.click(screen.getByLabelText(/Lowercase file extensions/i));
    expect(screen.getByDisplayValue('2026-Invoice A.pdf')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-Invoice B.pdf')).toBeInTheDocument();
  });

  it('exposes KB/MB target controls & dimension limits in Image Compressor and social presets in Image Resizer', () => {
    const compressorTool = getToolBySlug('image-compressor')!;
    renderTool(<ImageCompressorTool tool={compressorTool} />);
    fireEvent.click(screen.getByRole('tab', { name: /Target Size \(KB\)/i }));
    expect(screen.getByLabelText(/Target file size unit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Max Width/i)).toBeInTheDocument();

    const resizerTool = getToolBySlug('image-resizer')!;
    renderTool(<ImageResizerTool tool={resizerTool} />);
    fireEvent.click(screen.getByRole('button', { name: /Instagram Story \/ Reel/i }));
    expect((screen.getByLabelText(/Width \(px\)/i) as HTMLInputElement).value).toBe('1080');
    expect((screen.getByLabelText(/Height \(px\)/i) as HTMLInputElement).value).toBe('1920');
  });

  it('supports custom mm/inch dimensions in Passport Photo Maker, image quality in PDF Compressor, Bulk QR mode, and Indian receipt formatting', () => {
    const passportTool = getToolBySlug('passport-photo-maker')!;
    renderTool(<PassportPhotoMakerTool tool={passportTool} />);
    fireEvent.click(screen.getByRole('button', { name: /Custom Dimensions/i }));
    expect(screen.getByLabelText(/Width \(mm\)/i)).toBeInTheDocument();

    const pdfCompTool = getToolBySlug('pdf-compressor')!;
    renderTool(<PdfCompressorTool tool={pdfCompTool} />);
    fireEvent.click(screen.getByRole('radio', { name: /Balanced Image Compression/i }));
    expect(screen.getByLabelText(/Embedded Page Image Quality/i)).toBeInTheDocument();

    const qrTool = getToolBySlug('qr-code-generator')!;
    renderTool(<QrCodeGeneratorTool tool={qrTool} />);
    fireEvent.click(screen.getByRole('tab', { name: /Bulk QR/i }));
    expect(screen.getByLabelText(/Bulk Entries/i)).toBeInTheDocument();

    const receiptTool = getToolBySlug('receipt-generator')!;
    renderTool(<ReceiptGeneratorTool tool={receiptTool} />);
    expect(screen.getByText(/not government-certified or legally verified/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save Profile/i })).toBeInTheDocument();
  });
});
