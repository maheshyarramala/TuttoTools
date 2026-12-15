import type { ReactNode } from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { ToastProvider } from '../hooks/useToast';
import {
  PASSPORT_PRESETS,
  PRINT_SHEETS,
  computeSheetLayout,
} from '../services/image/passportPhotoService';
import {
  buildUpiQrPayload,
  buildWhatsAppQrPayload,
  generateQrSvgString,
  DEFAULT_QR_OPTIONS,
} from '../services/qr/qrBarcodeService';
import {
  clearSavedCompanyProfile,
  createSampleInvoice,
  loadSavedCompanyProfile,
  saveCompanyProfileLocally,
} from '../services/business/businessDocTypes';
import { generateCommercialDocPdf } from '../services/business/businessPdfService';
import { compressPdf } from '../services/pdf/pdfManipulationService';
import { getToolBySlug } from '../registry/toolRegistry';
import PassportPhotoMakerTool from '../tools/image/PassportPhotoMakerTool';
import QrCodeGeneratorTool from '../tools/qr/QrCodeGeneratorTool';
import InvoiceGeneratorTool from '../tools/business/InvoiceGeneratorTool';
import ImageCompressorTool from '../tools/image/ImageCompressorTool';
import PdfCompressorTool from '../tools/pdf/PdfCompressorTool';

function renderWithProviders(ui: ReactNode) {
  return render(
    <ToastProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </ToastProvider>,
  );
}

describe('Batch 2 — High-Demand Everyday Upgrades', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe('1. Target-KB Image Compression UI', () => {
    it('renders Target Size (KB) mode with quick KB presets and smart downscale option', () => {
      const tool = getToolBySlug('image-compressor')!;
      renderWithProviders(<ImageCompressorTool tool={tool} />);

      const targetBtn = screen.getByRole('tab', { name: /target size \(kb\)/i });
      fireEvent.click(targetBtn);

      expect(screen.getByRole('button', { name: /≤ 20 KB/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /≤ 50 KB/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /≤ 100 KB/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /≤ 200 KB/i })).toBeTruthy();
    });
  });

  describe('2. Raster & Target-KB PDF Compression', () => {
    it('returns lossless immediately in target-kb mode when PDF already meets the target size', async () => {
      const pdf = await PDFDocument.create();
      pdf.addPage([300, 400]);
      const bytes = await pdf.save();

      const result = await compressPdf(bytes, 'target-kb', undefined, undefined, {
        targetSizeKb: 500,
      });
      expect(result.bytes.length).toBeGreaterThan(0);
      expect(result.outputSize).toBeLessThanOrEqual(500 * 1024);
      expect(result.explanation.toLowerCase()).toContain('target losslessly');
    });

    it('renders balanced raster, maximum raster, and target-KB options in PdfCompressorTool', () => {
      const tool = getToolBySlug('pdf-compressor')!;
      renderWithProviders(<PdfCompressorTool tool={tool} />);

      expect(screen.getByText(/Balanced Scan Compression \(125 DPI\)/i)).toBeTruthy();
      expect(screen.getByText(/Maximum Compression \(88 DPI\)/i)).toBeTruthy();
      expect(screen.getByText(/Target File Size \(KB\)/i)).toBeTruthy();
    });
  });

  describe('3. Passport & ID Photo Maker (#119)', () => {
    it('computes accurate 300 DPI printable sheet copy counts for India & US presets', () => {
      const india = PASSPORT_PRESETS.find((p) => p.id === 'india-passport')!;
      const us = PASSPORT_PRESETS.find((p) => p.id === 'us-passport')!;
      const sheet4x6 = PRINT_SHEETS.find((s) => s.id === '4x6')!;
      const sheetA4 = PRINT_SHEETS.find((s) => s.id === 'a4')!;

      const india4x6 = computeSheetLayout(sheet4x6, india);
      expect(india4x6.count).toBeGreaterThanOrEqual(8);

      const us4x6 = computeSheetLayout(sheet4x6, us);
      expect(us4x6.count).toBeGreaterThanOrEqual(2);

      const indiaA4 = computeSheetLayout(sheetA4, india);
      expect(indiaA4.count).toBeGreaterThanOrEqual(24);
    });

    it('renders PassportPhotoMakerTool with official country presets and sheet picker', () => {
      const tool = getToolBySlug('passport-photo-maker')!;
      expect(tool).toBeDefined();

      renderWithProviders(<PassportPhotoMakerTool tool={tool} />);

      expect(screen.getAllByText(/India Passport \/ Visa/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/US Passport \/ Visa/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/4 × 6 in Photo Card/i).length).toBeGreaterThan(0);
    });
  });

  describe('4. Styled Custom Logo QR Studio + UPI & WhatsApp Modes', () => {
    it('builds valid UPI and WhatsApp QR payloads and rejects malformed input', () => {
      const upi = buildUpiQrPayload({
        upiId: 'shop@okaxis',
        payeeName: 'Toolora Cafe',
        amount: 249.5,
        note: 'Order 42',
      });
      expect(upi.valid).toBe(true);
      expect(upi.payload).toContain('upi://pay?');
      expect(upi.payload).toContain('pa=shop%40okaxis');
      expect(upi.payload).toContain('am=249.50');
      expect(upi.payload).toContain('cu=INR');

      const badUpi = buildUpiQrPayload({ upiId: 'not-a-vpa' });
      expect(badUpi.valid).toBe(false);

      const wa = buildWhatsAppQrPayload({ phone: '+91 98765 43210', message: 'Hello!' });
      expect(wa.valid).toBe(true);
      expect(wa.payload).toBe('https://wa.me/919876543210?text=Hello!');
    });

    it('generates styled SVG QR with dots, gradient, center logo, and Scan Me frame', async () => {
      const tinyLogo =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const svg = await generateQrSvgString('https://toolora.app', {
        ...DEFAULT_QR_OPTIONS,
        dotStyle: 'dots',
        useGradient: true,
        gradientColor: '#4F46E5',
        logoDataUrl: tinyLogo,
        frameStyle: 'bottom-banner',
        frameText: 'SCAN TO PAY',
      });

      expect(svg).toContain('<svg');
      expect(svg).toContain('<linearGradient');
      expect(svg).toContain('<circle');
      expect(svg).toContain('<image');
      expect(svg).toContain('SCAN TO PAY');
    });

    it('renders UPI Pay and WhatsApp tabs plus styling studio controls in QrCodeGeneratorTool', () => {
      const tool = getToolBySlug('qr-code-generator')!;
      renderWithProviders(<QrCodeGeneratorTool tool={tool} />);

      const upiTab = screen.getByRole('tab', { name: /upi pay/i });
      fireEvent.click(upiTab);
      expect(screen.getByLabelText(/UPI ID \(VPA\)/i)).toBeTruthy();

      const waTab = screen.getByRole('tab', { name: /whatsapp/i });
      fireEvent.click(waTab);
      expect(screen.getByLabelText(/WhatsApp Number/i)).toBeTruthy();

      expect(screen.getByText(/QR Design Studio/i)).toBeTruthy();
      expect(screen.getByText(/Add Bottom/i)).toBeTruthy();
    });
  });

  describe('5. Invoice UPI Payment QR & Shared Company Profile', () => {
    it('saves, loads, and clears Company Profile locally', () => {
      const sample = createSampleInvoice();
      expect(loadSavedCompanyProfile()).toBeNull();

      const ok = saveCompanyProfileLocally(sample);
      expect(ok).toBe(true);

      const loaded = loadSavedCompanyProfile();
      expect(loaded).not.toBeNull();
      expect(loaded?.sender.name).toBe('Northstar Web Studio');
      expect(loaded?.upiId).toBe('northstar@okaxis');

      clearSavedCompanyProfile();
      expect(loadSavedCompanyProfile()).toBeNull();
    });

    it('generates a valid PDF with embedded UPI Payment QR when enabled', async () => {
      const sample = createSampleInvoice();
      const bytes = await generateCommercialDocPdf(sample);
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(bytes.length).toBeGreaterThan(1500);

      const parsed = await PDFDocument.load(bytes);
      expect(parsed.getPageCount()).toBeGreaterThanOrEqual(1);
    });

    it('renders Company Profile bar and UPI Payment QR toggle in InvoiceGeneratorTool', () => {
      const tool = getToolBySlug('invoice-generator')!;
      renderWithProviders(<InvoiceGeneratorTool tool={tool} />);

      expect(screen.getByText(/Company Profile:/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Save Profile/i })).toBeTruthy();
      expect(screen.getByText(/Embed Scannable UPI Payment QR/i)).toBeTruthy();
    });
  });
});
