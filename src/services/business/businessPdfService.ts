import {
  calculateCashFlowSummary,
  calculateCommercialTotals,
  calculateExpenseReportSummary,
  calculatePayslipTotals,
  calculateProfitLossSummary,
  type CashFlowStatementData,
  type CommercialDocumentData,
  type ExpenseReportData,
  type PayslipDocumentData,
  type ProfitLossStatementData,
  type ReceiptDocumentData,
} from './businessDocTypes';
import { formatPdfMoneyFromMinor, toMinorUnits } from './moneyMath';
import { buildUpiQrPayload, generateQrDataUrl } from '../qr/qrBarcodeService';

const PAGE_W = 595.28; // A4 width in pt
const PAGE_H = 841.89; // A4 height in pt
const MARGIN = 44;
const CONTENT_W = PAGE_W - MARGIN * 2;

/**
 * Normalizes text to WinAnsi-safe ASCII/Latin-1 characters so pdf-lib's
 * built-in Helvetica fonts never fail on unsupported Unicode glyphs.
 */
function safePdfText(raw: string): string {
  return (raw ?? '')
    .replace(/\u20B9/g, 'INR ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\r\n/g, '\n')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

function wrapText(
  text: string,
  maxWidth: number,
  font: import('pdf-lib').PDFFont,
  fontSize: number,
): string[] {
  const cleaned = safePdfText(text);
  const paragraphs = cleaned.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

async function embedDataUrlImage(
  pdfDoc: import('pdf-lib').PDFDocument,
  dataUrl?: string,
): Promise<import('pdf-lib').PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const [header, b64] = dataUrl.split(',');
    if (!b64) return null;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (header.includes('image/png')) {
      return await pdfDoc.embedPng(bytes);
    }
    if (header.includes('image/jpeg') || header.includes('image/jpg')) {
      return await pdfDoc.embedJpg(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

async function createPdfContext() {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN + 24) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN;
    }
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      alignRight?: boolean;
      maxWidth?: number;
    },
  ) => {
    const size = opts?.size ?? 10;
    const font = opts?.bold ? fontBold : fontRegular;
    const [r, g, b] = opts?.color ?? [0.1, 0.13, 0.18];
    const safe = safePdfText(text).replace(/\n/g, ' ');
    let drawX = x;
    if (opts?.alignRight) {
      drawX = x - font.widthOfTextAtSize(safe, size);
    }
    page.drawText(safe, { x: drawX, y, size, font, color: rgb(r, g, b) });
  };

  const drawWrapped = (
    text: string,
    x: number,
    maxWidth: number,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; lineHeight?: number },
  ) => {
    const size = opts?.size ?? 9.5;
    const lineHeight = opts?.lineHeight ?? size + 4;
    const font = opts?.bold ? fontBold : fontRegular;
    const lines = wrapText(text, maxWidth, font, size);
    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line) {
        drawText(line, x, cursorY, { size, bold: opts?.bold, color: opts?.color });
      }
      cursorY -= lineHeight;
    }
  };

  const drawRule = (color: [number, number, number] = [0.85, 0.88, 0.92]) => {
    ensureSpace(12);
    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_W - MARGIN, y: cursorY },
      thickness: 0.75,
      color: rgb(color[0], color[1], color[2]),
    });
    cursorY -= 12;
  };

  const drawFooterNote = (note: string) => {
    const pages = pdfDoc.getPages();
    const total = pages.length;
    pages.forEach((p, idx) => {
      const footer = safePdfText(`${note}  |  Page ${idx + 1} of ${total}`);
      p.drawText(footer, {
        x: MARGIN,
        y: 22,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  };

  return {
    pdfDoc,
    rgb,
    fontRegular,
    fontBold,
    getPage: () => page,
    getY: () => cursorY,
    setY: (y: number) => {
      cursorY = y;
    },
    ensureSpace,
    drawText,
    drawWrapped,
    drawRule,
    drawFooterNote,
  };
}

/**
 * Generates multi-page vector PDF for Invoice (#48), Quotation (#49), or Purchase Order (#51).
 */
export async function generateCommercialDocPdf(doc: CommercialDocumentData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const totals = calculateCommercialTotals(doc.items, doc.discount, doc.tax, Boolean(doc.roundOff));

  const docTitle =
    doc.kind === 'invoice'
      ? 'INVOICE'
      : doc.kind === 'quotation'
        ? 'QUOTATION'
        : doc.kind === 'delivery-challan'
          ? 'DELIVERY CHALLAN'
          : 'PURCHASE ORDER';

  const logoImg = await embedDataUrlImage(ctx.pdfDoc, doc.logoDataUrl);
  const topY = ctx.getY();

  // Left: logo + sender
  let leftY = topY;
  if (logoImg) {
    const scale = Math.min(110 / logoImg.width, 44 / logoImg.height, 1);
    const w = logoImg.width * scale;
    const h = logoImg.height * scale;
    ctx.getPage().drawImage(logoImg, { x: MARGIN, y: leftY - h + 10, width: w, height: h });
    leftY -= h + 10;
  }

  ctx.drawText(doc.sender.name || 'Your Business Name', MARGIN, leftY, {
    size: 15,
    bold: true,
    color: [0.07, 0.1, 0.17],
  });
  leftY -= 15;
  for (const line of [
    doc.sender.address,
    [doc.sender.email, doc.sender.phone].filter(Boolean).join(' · '),
    doc.sender.taxId ?? '',
  ].filter(Boolean)) {
    for (const wrapped of wrapText(line, 260, ctx.fontRegular, 9)) {
      ctx.drawText(wrapped, MARGIN, leftY, { size: 9, color: [0.35, 0.4, 0.48] });
      leftY -= 12;
    }
  }

  // Right: title & metadata
  let rightY = topY;
  ctx.drawText(docTitle, PAGE_W - MARGIN, rightY, {
    size: 20,
    bold: true,
    color: [0.24, 0.28, 0.72],
    alignRight: true,
  });
  rightY -= 20;
  ctx.drawText(`# ${doc.documentNumber || 'DRAFT'}`, PAGE_W - MARGIN, rightY, {
    size: 10.5,
    bold: true,
    alignRight: true,
  });
  rightY -= 15;
  ctx.drawText(`Issue Date: ${doc.issueDate || '-'}`, PAGE_W - MARGIN, rightY, {
    size: 9,
    color: [0.35, 0.4, 0.48],
    alignRight: true,
  });
  rightY -= 13;
  ctx.drawText(
    `${doc.secondaryDateLabel}: ${doc.secondaryDate || '-'}`,
    PAGE_W - MARGIN,
    rightY,
    { size: 9, color: [0.35, 0.4, 0.48], alignRight: true },
  );

  ctx.setY(Math.min(leftY, rightY) - 14);
  ctx.drawRule();

  // Recipient & optional delivery address
  const recipientLabel =
    doc.kind === 'purchase-order' ? 'SUPPLIER / VENDOR' : 'BILL TO / CLIENT';
  const partyStartY = ctx.getY();
  ctx.drawText(recipientLabel, MARGIN, partyStartY, {
    size: 8.5,
    bold: true,
    color: [0.24, 0.28, 0.72],
  });
  ctx.setY(partyStartY - 14);
  ctx.drawWrapped(doc.recipient.name || 'Recipient Name', MARGIN, 250, {
    size: 11,
    bold: true,
  });
  if (doc.recipient.address) {
    ctx.drawWrapped(doc.recipient.address, MARGIN, 250, { size: 9, color: [0.35, 0.4, 0.48] });
  }
  const recipientContact = [doc.recipient.email, doc.recipient.phone, doc.recipient.taxId]
    .filter(Boolean)
    .join(' · ');
  if (recipientContact) {
    ctx.drawWrapped(recipientContact, MARGIN, 250, { size: 9, color: [0.35, 0.4, 0.48] });
  }
  const afterRecipientY = ctx.getY();

  if (doc.deliveryAddress?.trim()) {
    const col2X = MARGIN + 275;
    ctx.drawText('DELIVER TO', col2X, partyStartY, {
      size: 8.5,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(partyStartY - 14);
    ctx.drawWrapped(doc.deliveryAddress, col2X, 230, { size: 9, color: [0.3, 0.35, 0.42] });
  }

  ctx.setY(Math.min(afterRecipientY, ctx.getY()) - 14);

  // Table header
  const colDescX = MARGIN + 8;
  const colQtyX = MARGIN + 305;
  const colPriceX = MARGIN + 398;
  const colTotalX = PAGE_W - MARGIN - 8;

  const drawTableHeader = () => {
    ctx.ensureSpace(26);
    const y = ctx.getY();
    ctx.getPage().drawRectangle({
      x: MARGIN,
      y: y - 16,
      width: CONTENT_W,
      height: 22,
      color: ctx.rgb(0.94, 0.96, 0.99),
    });
    ctx.drawText('DESCRIPTION', colDescX, y - 9, { size: 8.5, bold: true, color: [0.2, 0.25, 0.35] });
    ctx.drawText('QTY', colQtyX, y - 9, { size: 8.5, bold: true, alignRight: true, color: [0.2, 0.25, 0.35] });
    ctx.drawText('UNIT PRICE', colPriceX, y - 9, { size: 8.5, bold: true, alignRight: true, color: [0.2, 0.25, 0.35] });
    ctx.drawText('TOTAL', colTotalX, y - 9, { size: 8.5, bold: true, alignRight: true, color: [0.2, 0.25, 0.35] });
    ctx.setY(y - 26);
  };

  drawTableHeader();

  doc.items.forEach((item, idx) => {
    const itemDescription = item.hsnSacCode?.trim() ? `${item.description || `Item ${idx + 1}`} (HSN/SAC: ${item.hsnSacCode.trim()})` : item.description || `Item ${idx + 1}`;
    const descLines = wrapText(itemDescription, 255, ctx.fontRegular, 9.5);
    const rowHeight = Math.max(20, descLines.length * 13 + 8);
    if (ctx.getY() - rowHeight < MARGIN + 26) {
      ctx.ensureSpace(rowHeight + 30);
      drawTableHeader();
    }
    const rowTop = ctx.getY();
    descLines.forEach((line, lIdx) => {
      ctx.drawText(line, colDescX, rowTop - lIdx * 13, { size: 9.5 });
    });
    ctx.drawText(String(item.quantity), colQtyX, rowTop, { size: 9.5, alignRight: true });
    ctx.drawText(
      formatPdfMoneyFromMinor(toMinorUnits(item.unitPrice), doc.currency),
      colPriceX,
      rowTop,
      { size: 9.5, alignRight: true },
    );
    ctx.drawText(
      formatPdfMoneyFromMinor(totals.lineTotalsMinor[idx] ?? 0, doc.currency),
      colTotalX,
      rowTop,
      { size: 9.5, bold: true, alignRight: true },
    );

    const nextY = rowTop - rowHeight;
    ctx.getPage().drawLine({
      start: { x: MARGIN, y: nextY + 6 },
      end: { x: PAGE_W - MARGIN, y: nextY + 6 },
      thickness: 0.4,
      color: ctx.rgb(0.9, 0.92, 0.95),
    });
    ctx.setY(nextY);
  });

  ctx.setY(ctx.getY() - 8);

  // Totals block (right-aligned)
  ctx.ensureSpace(120);
  const labelX = MARGIN + 310;
  const valX = PAGE_W - MARGIN - 8;
  const drawSummaryRow = (label: string, value: string, bold = false, highlight = false) => {
    const y = ctx.getY();
    if (highlight) {
      ctx.getPage().drawRectangle({
        x: labelX - 10,
        y: y - 7,
        width: PAGE_W - MARGIN - (labelX - 10),
        height: 22,
        color: ctx.rgb(0.94, 0.96, 1),
      });
    }
    ctx.drawText(label, labelX, y, {
      size: bold ? 10.5 : 9.5,
      bold,
      color: highlight ? [0.16, 0.2, 0.56] : [0.3, 0.35, 0.42],
    });
    ctx.drawText(value, valX, y, {
      size: bold ? 11 : 9.5,
      bold,
      alignRight: true,
      color: highlight ? [0.16, 0.2, 0.56] : [0.1, 0.13, 0.18],
    });
    ctx.setY(y - (highlight ? 26 : 17));
  };

  drawSummaryRow('Subtotal', formatPdfMoneyFromMinor(totals.subtotalMinor, doc.currency));
  if (totals.discountMinor > 0) {
    const discLabel =
      doc.discount.type === 'percent' ? `Discount (${doc.discount.value}%)` : 'Discount';
    drawSummaryRow(discLabel, `-${formatPdfMoneyFromMinor(totals.discountMinor, doc.currency)}`);
  }
  if (doc.tax.mode === 'flat' && totals.taxMinor > 0) {
    drawSummaryRow(
      `${doc.tax.label || 'Tax'} (${doc.tax.ratePercent}%)`,
      formatPdfMoneyFromMinor(totals.taxMinor, doc.currency),
    );
  } else if (doc.tax.mode === 'gst-intra' && totals.taxMinor > 0) {
    drawSummaryRow(
      `CGST (${doc.tax.ratePercent / 2}%)`,
      formatPdfMoneyFromMinor(totals.cgstMinor, doc.currency),
    );
    drawSummaryRow(
      `SGST (${doc.tax.ratePercent / 2}%)`,
      formatPdfMoneyFromMinor(totals.sgstMinor, doc.currency),
    );
  } else if (doc.tax.mode === 'gst-inter' && totals.taxMinor > 0) {
    drawSummaryRow(
      `IGST (${doc.tax.ratePercent}%)`,
      formatPdfMoneyFromMinor(totals.igstMinor, doc.currency),
    );
  }
  if (totals.roundOffMinor !== 0) {
    const sign = totals.roundOffMinor > 0 ? '+' : '-';
    drawSummaryRow(
      'Round Off',
      `${sign}${formatPdfMoneyFromMinor(Math.abs(totals.roundOffMinor), doc.currency)}`,
    );
  }
  drawSummaryRow(
    'Grand Total',
    formatPdfMoneyFromMinor(totals.grandTotalMinor, doc.currency),
    true,
    true,
  );

  // Payment details, notes & terms
  const sections: [string, string][] = [
    ['Payment Details', doc.paymentDetails],
    ['Notes', doc.notes],
    ['Terms & Conditions', doc.terms],
  ];
  for (const [heading, body] of sections) {
    if (!body?.trim()) continue;
    ctx.ensureSpace(40);
    ctx.drawText(heading.toUpperCase(), MARGIN, ctx.getY(), {
      size: 8.5,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(ctx.getY() - 13);
    ctx.drawWrapped(body, MARGIN, CONTENT_W, { size: 9, color: [0.3, 0.35, 0.42] });
    ctx.setY(ctx.getY() - 8);
  }

  const sigImg = await embedDataUrlImage(ctx.pdfDoc, doc.signatureDataUrl);

  // Optional scannable UPI Payment QR block
  let upiQrImg: import('pdf-lib').PDFImage | null = null;
  let upiIdLabel = '';
  let upiPayeeLabel = '';
  let upiAmountLabel = '';
  if (doc.upiPayment?.enabled && doc.upiPayment.upiId.trim()) {
    const built = buildUpiQrPayload({
      upiId: doc.upiPayment.upiId,
      payeeName: doc.upiPayment.payeeName || doc.sender.name || 'Merchant',
      amount: doc.upiPayment.includeAmount ? totals.grandTotalMinor / 100 : undefined,
      note: doc.upiPayment.note || doc.documentNumber,
      currency: 'INR',
    });
    if (built.valid) {
      try {
        const qrDataUrl = await generateQrDataUrl(built.payload, {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          darkColor: '#0F172A',
          lightColor: '#FFFFFF',
        });
        upiQrImg = await embedDataUrlImage(ctx.pdfDoc, qrDataUrl);
        upiIdLabel = doc.upiPayment.upiId.trim();
        upiPayeeLabel = (doc.upiPayment.payeeName || doc.sender.name || '').trim();
        if (doc.upiPayment.includeAmount) {
          upiAmountLabel = formatPdfMoneyFromMinor(totals.grandTotalMinor, doc.currency);
        }
      } catch {
        upiQrImg = null;
      }
    }
  }

  if (upiQrImg || sigImg) {
    const blockHeight = upiQrImg ? 98 : 72;
    ctx.ensureSpace(blockHeight + 12);
    const blockTopY = ctx.getY();
    let lowestY = blockTopY;

    if (upiQrImg) {
      const boxW = 248;
      const boxH = 88;
      const boxY = blockTopY - boxH;
      ctx.getPage().drawRectangle({
        x: MARGIN,
        y: boxY,
        width: boxW,
        height: boxH,
        color: ctx.rgb(0.97, 0.98, 1),
        borderColor: ctx.rgb(0.84, 0.88, 0.96),
        borderWidth: 0.75,
      });
      const qrSize = 72;
      ctx.getPage().drawImage(upiQrImg, {
        x: MARGIN + 8,
        y: boxY + 8,
        width: qrSize,
        height: qrSize,
      });
      const textX = MARGIN + qrSize + 18;
      ctx.drawText('SCAN TO PAY VIA UPI', textX, blockTopY - 20, {
        size: 8.5,
        bold: true,
        color: [0.2, 0.25, 0.68],
      });
      ctx.drawText(upiIdLabel, textX, blockTopY - 35, {
        size: 9,
        bold: true,
        color: [0.08, 0.12, 0.18],
      });
      if (upiPayeeLabel) {
        ctx.drawText(upiPayeeLabel.slice(0, 28), textX, blockTopY - 49, {
          size: 8.5,
          color: [0.35, 0.4, 0.48],
        });
      }
      if (upiAmountLabel) {
        ctx.drawText(`Amount: ${upiAmountLabel}`, textX, blockTopY - 63, {
          size: 8.5,
          bold: true,
          color: [0.05, 0.45, 0.3],
        });
      }
      ctx.drawText('GPay / PhonePe / Paytm / BHIM', textX, blockTopY - 77, {
        size: 7.5,
        color: [0.45, 0.5, 0.58],
      });
      lowestY = Math.min(lowestY, boxY - 8);
    }

    if (sigImg) {
      const scale = Math.min(120 / sigImg.width, 40 / sigImg.height, 1);
      const w = sigImg.width * scale;
      const h = sigImg.height * scale;
      const sigY = blockTopY - h - (upiQrImg ? 22 : 0);
      ctx.getPage().drawImage(sigImg, { x: PAGE_W - MARGIN - w, y: sigY, width: w, height: h });
      ctx.drawText('Authorized Signatory', PAGE_W - MARGIN, sigY - 12, {
        size: 8.5,
        bold: true,
        color: [0.35, 0.4, 0.48],
        alignRight: true,
      });
      lowestY = Math.min(lowestY, sigY - 22);
    }

    ctx.setY(lowestY);
  }

  ctx.drawFooterNote('User-generated document created locally with TuttoTools (not a certified tax/legal filing).');
  return ctx.pdfDoc.save();
}

/**
 * Generates clean payment Receipt PDF (#50).
 */
export async function generateReceiptPdf(doc: ReceiptDocumentData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const logoImg = await embedDataUrlImage(ctx.pdfDoc, doc.logoDataUrl);
  const topY = ctx.getY();

  let leftY = topY;
  if (logoImg) {
    const scale = Math.min(100 / logoImg.width, 40 / logoImg.height, 1);
    const w = logoImg.width * scale;
    const h = logoImg.height * scale;
    ctx.getPage().drawImage(logoImg, { x: MARGIN, y: leftY - h + 10, width: w, height: h });
    leftY -= h + 10;
  }
  ctx.drawText(doc.business.name || 'Business Name', MARGIN, leftY, { size: 15, bold: true });
  leftY -= 15;
  for (const line of [doc.business.address, [doc.business.email, doc.business.phone].filter(Boolean).join(' · ')].filter(Boolean)) {
    ctx.drawText(line, MARGIN, leftY, { size: 9, color: [0.35, 0.4, 0.48] });
    leftY -= 12;
  }

  ctx.drawText('PAYMENT RECEIPT', PAGE_W - MARGIN, topY, {
    size: 18,
    bold: true,
    color: [0.05, 0.48, 0.34],
    alignRight: true,
  });
  ctx.drawText(`# ${doc.receiptNumber || 'RCP-001'}`, PAGE_W - MARGIN, topY - 19, {
    size: 10.5,
    bold: true,
    alignRight: true,
  });
  ctx.drawText(`Payment Date: ${doc.paymentDate || '-'}`, PAGE_W - MARGIN, topY - 34, {
    size: 9,
    color: [0.35, 0.4, 0.48],
    alignRight: true,
  });

  ctx.setY(Math.min(leftY, topY - 46) - 12);
  ctx.drawRule();

  const receivedMinor = Math.max(0, toMinorUnits(doc.amountReceived));
  const balanceMinor = Math.max(0, toMinorUnits(doc.outstandingBalance));

  // Highlighted amount received banner
  const bannerY = ctx.getY();
  ctx.getPage().drawRectangle({
    x: MARGIN,
    y: bannerY - 46,
    width: CONTENT_W,
    height: 52,
    color: ctx.rgb(0.92, 0.99, 0.96),
  });
  ctx.drawText('AMOUNT RECEIVED', MARGIN + 14, bannerY - 14, {
    size: 8.5,
    bold: true,
    color: [0.05, 0.48, 0.34],
  });
  ctx.drawText(formatPdfMoneyFromMinor(receivedMinor, doc.currency), MARGIN + 14, bannerY - 34, {
    size: 18,
    bold: true,
    color: [0.04, 0.36, 0.25],
  });
  ctx.drawText(`Method: ${doc.paymentMethod || 'Unspecified'}`, PAGE_W - MARGIN - 14, bannerY - 16, {
    size: 9.5,
    bold: true,
    alignRight: true,
  });
  if (doc.referenceNumber.trim()) {
    ctx.drawText(`Ref: ${doc.referenceNumber}`, PAGE_W - MARGIN - 14, bannerY - 32, {
      size: 9,
      color: [0.35, 0.4, 0.48],
      alignRight: true,
    });
  }
  ctx.setY(bannerY - 64);

  if (doc.customer.name.trim()) {
    ctx.drawText('RECEIVED FROM', MARGIN, ctx.getY(), {
      size: 8.5,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(ctx.getY() - 14);
    ctx.drawWrapped(doc.customer.name, MARGIN, CONTENT_W, { size: 11, bold: true });
    if (doc.customer.address) {
      ctx.drawWrapped(doc.customer.address, MARGIN, CONTENT_W, { size: 9, color: [0.35, 0.4, 0.48] });
    }
    const custContact = [doc.customer.email, doc.customer.phone].filter(Boolean).join(' · ');
    if (custContact) {
      ctx.drawWrapped(custContact, MARGIN, CONTENT_W, { size: 9, color: [0.35, 0.4, 0.48] });
    }
    ctx.setY(ctx.getY() - 8);
  }

  if (doc.description.trim()) {
    ctx.drawText('PAYMENT FOR / DESCRIPTION', MARGIN, ctx.getY(), {
      size: 8.5,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(ctx.getY() - 14);
    ctx.drawWrapped(doc.description, MARGIN, CONTENT_W, { size: 10 });
    ctx.setY(ctx.getY() - 8);
  }

  if (balanceMinor > 0) {
    ctx.drawRule();
    ctx.drawText('Remaining Outstanding Balance:', MARGIN, ctx.getY(), {
      size: 10,
      bold: true,
      color: [0.65, 0.22, 0.15],
    });
    ctx.drawText(formatPdfMoneyFromMinor(balanceMinor, doc.currency), PAGE_W - MARGIN, ctx.getY(), {
      size: 11,
      bold: true,
      color: [0.65, 0.22, 0.15],
      alignRight: true,
    });
    ctx.setY(ctx.getY() - 20);
  }

  if (doc.notes.trim()) {
    ctx.drawText('NOTES', MARGIN, ctx.getY(), { size: 8.5, bold: true, color: [0.35, 0.4, 0.48] });
    ctx.setY(ctx.getY() - 13);
    ctx.drawWrapped(doc.notes, MARGIN, CONTENT_W, { size: 9, color: [0.35, 0.4, 0.48] });
  }

  ctx.drawFooterNote('User-generated payment receipt created locally with TuttoTools.');
  return ctx.pdfDoc.save();
}

/**
 * Generates Payslip PDF (#53) with prominent user-generated non-statutory label.
 */
export async function generatePayslipPdf(doc: PayslipDocumentData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const totals = calculatePayslipTotals(doc.earnings, doc.deductions);

  ctx.drawText(doc.employerName || 'Employer Name', MARGIN, ctx.getY(), { size: 16, bold: true });
  ctx.drawText('PAYSLIP', PAGE_W - MARGIN, ctx.getY(), {
    size: 18,
    bold: true,
    color: [0.24, 0.28, 0.72],
    alignRight: true,
  });
  ctx.setY(ctx.getY() - 16);
  if (doc.employerAddress.trim()) {
    ctx.drawWrapped(doc.employerAddress, MARGIN, 320, { size: 9, color: [0.35, 0.4, 0.48] });
  }
  ctx.drawText(`Salary Month: ${doc.salaryMonth || '-'}  |  Pay Date: ${doc.paymentDate || '-'}`, MARGIN, ctx.getY(), {
    size: 9.5,
    bold: true,
    color: [0.25, 0.3, 0.4],
  });
  ctx.setY(ctx.getY() - 16);
  ctx.drawRule();

  // Employee details
  const yEmp = ctx.getY();
  ctx.drawText(`Employee: ${doc.employeeName || '-'}`, MARGIN, yEmp, { size: 10, bold: true });
  ctx.drawText(`Employee ID: ${doc.employeeId || '-'}`, MARGIN + 270, yEmp, { size: 9.5 });
  ctx.drawText(`Department: ${doc.department || '-'}`, MARGIN, yEmp - 15, { size: 9.5, color: [0.3, 0.35, 0.42] });
  ctx.drawText(`Designation: ${doc.designation || '-'}`, MARGIN + 270, yEmp - 15, { size: 9.5, color: [0.3, 0.35, 0.42] });
  ctx.setY(yEmp - 36);

  // Two-column Earnings vs Deductions table
  const halfW = (CONTENT_W - 18) / 2;
  const colRightX = MARGIN + halfW + 18;
  const tblTop = ctx.getY();

  ctx.getPage().drawRectangle({
    x: MARGIN,
    y: tblTop - 16,
    width: halfW,
    height: 22,
    color: ctx.rgb(0.93, 0.97, 0.95),
  });
  ctx.getPage().drawRectangle({
    x: colRightX,
    y: tblTop - 16,
    width: halfW,
    height: 22,
    color: ctx.rgb(0.99, 0.94, 0.94),
  });

  ctx.drawText('EARNINGS', MARGIN + 8, tblTop - 9, { size: 8.5, bold: true, color: [0.05, 0.45, 0.3] });
  ctx.drawText('AMOUNT', MARGIN + halfW - 8, tblTop - 9, { size: 8.5, bold: true, alignRight: true, color: [0.05, 0.45, 0.3] });
  ctx.drawText('DEDUCTIONS', colRightX + 8, tblTop - 9, { size: 8.5, bold: true, color: [0.65, 0.15, 0.2] });
  ctx.drawText('AMOUNT', colRightX + halfW - 8, tblTop - 9, { size: 8.5, bold: true, alignRight: true, color: [0.65, 0.15, 0.2] });

  const rowCount = Math.max(doc.earnings.length, doc.deductions.length, 1);
  let rowY = tblTop - 30;
  for (let i = 0; i < rowCount; i += 1) {
    const e = doc.earnings[i];
    const d = doc.deductions[i];
    if (e) {
      ctx.drawText(e.label || 'Earning', MARGIN + 8, rowY, { size: 9.5 });
      ctx.drawText(
        formatPdfMoneyFromMinor(toMinorUnits(e.amount), doc.currency),
        MARGIN + halfW - 8,
        rowY,
        { size: 9.5, alignRight: true },
      );
    }
    if (d) {
      ctx.drawText(d.label || 'Deduction', colRightX + 8, rowY, { size: 9.5 });
      ctx.drawText(
        formatPdfMoneyFromMinor(toMinorUnits(d.amount), doc.currency),
        colRightX + halfW - 8,
        rowY,
        { size: 9.5, alignRight: true },
      );
    }
    rowY -= 17;
  }

  ctx.setY(rowY - 6);
  ctx.drawRule();

  const sumY = ctx.getY();
  ctx.drawText('Gross Earnings', MARGIN + 8, sumY, { size: 10, bold: true });
  ctx.drawText(
    formatPdfMoneyFromMinor(totals.grossEarningsMinor, doc.currency),
    MARGIN + halfW - 8,
    sumY,
    { size: 10, bold: true, alignRight: true },
  );
  ctx.drawText('Total Deductions', colRightX + 8, sumY, { size: 10, bold: true });
  ctx.drawText(
    formatPdfMoneyFromMinor(totals.totalDeductionsMinor, doc.currency),
    colRightX + halfW - 8,
    sumY,
    { size: 10, bold: true, alignRight: true },
  );

  ctx.setY(sumY - 36);
  const netY = ctx.getY();
  ctx.getPage().drawRectangle({
    x: MARGIN,
    y: netY - 12,
    width: CONTENT_W,
    height: 34,
    color: ctx.rgb(0.94, 0.96, 1),
  });
  ctx.drawText('NET PAYABLE SALARY', MARGIN + 12, netY + 1, {
    size: 10.5,
    bold: true,
    color: [0.16, 0.2, 0.56],
  });
  ctx.drawText(
    formatPdfMoneyFromMinor(totals.netSalaryMinor, doc.currency),
    PAGE_W - MARGIN - 12,
    netY,
    { size: 14, bold: true, alignRight: true, color: [0.16, 0.2, 0.56] },
  );

  ctx.setY(netY - 28);
  if (doc.notes.trim()) {
    ctx.drawWrapped(`Notes: ${doc.notes}`, MARGIN, CONTENT_W, { size: 9, color: [0.35, 0.4, 0.48] });
    ctx.setY(ctx.getY() - 8);
  }

  ctx.drawWrapped(
    'NOTICE: User-generated payslip document created in the browser. Not a verified statutory payroll record or official tax filing.',
    MARGIN,
    CONTENT_W,
    { size: 8.5, bold: true, color: [0.6, 0.35, 0.05] },
  );

  ctx.drawFooterNote('User-generated document — not a verified statutory payroll record.');
  return ctx.pdfDoc.save();
}

/**
 * Generates Expense Report PDF (#54) with category subtotals and locally attached receipt images.
 */
export async function generateExpenseReportPdf(doc: ExpenseReportData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const summary = calculateExpenseReportSummary(doc.entries);

  ctx.drawText(doc.reportTitle || 'Expense Report', MARGIN, ctx.getY(), { size: 17, bold: true });
  ctx.setY(ctx.getY() - 18);
  ctx.drawText(
    `Employee: ${doc.employeeName || '-'}  |  Department: ${doc.department || '-'}  |  Period: ${doc.periodStart || '-'} to ${doc.periodEnd || '-'}`,
    MARGIN,
    ctx.getY(),
    { size: 9, color: [0.35, 0.4, 0.48] },
  );
  ctx.setY(ctx.getY() - 14);
  ctx.drawRule();

  // Expense table
  const drawHeader = () => {
    ctx.ensureSpace(24);
    const y = ctx.getY();
    ctx.getPage().drawRectangle({
      x: MARGIN,
      y: y - 15,
      width: CONTENT_W,
      height: 20,
      color: ctx.rgb(0.94, 0.96, 0.99),
    });
    ctx.drawText('DATE', MARGIN + 6, y - 9, { size: 8, bold: true });
    ctx.drawText('CATEGORY', MARGIN + 78, y - 9, { size: 8, bold: true });
    ctx.drawText('DESCRIPTION', MARGIN + 168, y - 9, { size: 8, bold: true });
    ctx.drawText('METHOD / REF', MARGIN + 350, y - 9, { size: 8, bold: true });
    ctx.drawText('AMOUNT', PAGE_W - MARGIN - 6, y - 9, { size: 8, bold: true, alignRight: true });
    ctx.setY(y - 24);
  };

  drawHeader();

  for (const entry of doc.entries) {
    const descLines = wrapText(entry.description || '-', 170, ctx.fontRegular, 8.8);
    const rowH = Math.max(18, descLines.length * 12 + 6);
    if (ctx.getY() - rowH < MARGIN + 26) {
      ctx.ensureSpace(rowH + 30);
      drawHeader();
    }
    const y = ctx.getY();
    ctx.drawText(entry.date || '-', MARGIN + 6, y, { size: 8.8 });
    ctx.drawText((entry.category || '-').slice(0, 16), MARGIN + 78, y, { size: 8.8 });
    descLines.forEach((line, idx) => {
      ctx.drawText(line, MARGIN + 168, y - idx * 12, { size: 8.8 });
    });
    const methodRef = [entry.paymentMethod, entry.reference].filter(Boolean).join(' / ').slice(0, 20);
    ctx.drawText(methodRef || '-', MARGIN + 350, y, { size: 8.5, color: [0.35, 0.4, 0.48] });
    ctx.drawText(
      formatPdfMoneyFromMinor(toMinorUnits(entry.amount), doc.currency),
      PAGE_W - MARGIN - 6,
      y,
      { size: 9, bold: true, alignRight: true },
    );
    ctx.setY(y - rowH);
  }

  ctx.setY(ctx.getY() - 8);
  ctx.drawRule();

  // Category breakdown
  ctx.ensureSpace(80);
  ctx.drawText('CATEGORY BREAKDOWN', MARGIN, ctx.getY(), {
    size: 9,
    bold: true,
    color: [0.24, 0.28, 0.72],
  });
  ctx.setY(ctx.getY() - 15);
  for (const cat of summary.categoryTotals) {
    ctx.ensureSpace(16);
    ctx.drawText(`${cat.category} (${cat.count})`, MARGIN + 8, ctx.getY(), { size: 9.5 });
    ctx.drawText(
      formatPdfMoneyFromMinor(cat.totalMinor, doc.currency),
      PAGE_W - MARGIN - 6,
      ctx.getY(),
      { size: 9.5, alignRight: true },
    );
    ctx.setY(ctx.getY() - 15);
  }

  ctx.setY(ctx.getY() - 6);
  ctx.drawText('GRAND TOTAL', MARGIN + 8, ctx.getY(), {
    size: 11,
    bold: true,
    color: [0.16, 0.2, 0.56],
  });
  ctx.drawText(
    formatPdfMoneyFromMinor(summary.grandTotalMinor, doc.currency),
    PAGE_W - MARGIN - 6,
    ctx.getY(),
    { size: 12, bold: true, alignRight: true, color: [0.16, 0.2, 0.56] },
  );

  // Append locally attached receipt images (PNG/JPEG) on appendix pages
  const withReceipts = doc.entries.filter((e) => Boolean(e.receiptImageDataUrl));
  for (const entry of withReceipts) {
    const img = await embedDataUrlImage(ctx.pdfDoc, entry.receiptImageDataUrl);
    if (!img) continue;
    const p = ctx.pdfDoc.addPage([PAGE_W, PAGE_H]);
    p.drawText(
      safePdfText(`Receipt Attachment — ${entry.date} | ${entry.category} | ${entry.description}`),
      { x: MARGIN, y: PAGE_H - MARGIN, size: 10, font: ctx.fontBold, color: ctx.rgb(0.1, 0.13, 0.18) },
    );
    const maxW = CONTENT_W;
    const maxH = PAGE_H - MARGIN * 2 - 40;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = img.width * scale;
    const h = img.height * scale;
    p.drawImage(img, {
      x: MARGIN + (maxW - w) / 2,
      y: PAGE_H - MARGIN - 24 - h,
      width: w,
      height: h,
    });
  }

  ctx.drawFooterNote('User-generated expense report created locally with TuttoTools.');
  return ctx.pdfDoc.save();
}

/**
 * Generates Business Profit & Loss Statement PDF (#55) with non-audited disclosure.
 */
export async function generateProfitLossPdf(doc: ProfitLossStatementData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const s = calculateProfitLossSummary(doc);

  ctx.drawText(doc.businessName || 'Business Name', MARGIN, ctx.getY(), { size: 16, bold: true });
  ctx.drawText('PROFIT & LOSS STATEMENT', PAGE_W - MARGIN, ctx.getY(), {
    size: 14,
    bold: true,
    color: [0.24, 0.28, 0.72],
    alignRight: true,
  });
  ctx.setY(ctx.getY() - 16);
  ctx.drawText(`Reporting Period: ${doc.reportingPeriod || '-'}`, MARGIN, ctx.getY(), {
    size: 9.5,
    color: [0.35, 0.4, 0.48],
  });
  ctx.setY(ctx.getY() - 14);
  ctx.drawRule();

  const drawSection = (
    title: string,
    items: { label: string; amount: number }[],
    subtotalLabel: string,
    subtotalMinor: number,
  ) => {
    ctx.ensureSpace(40);
    ctx.drawText(title.toUpperCase(), MARGIN, ctx.getY(), {
      size: 9,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(ctx.getY() - 15);
    for (const item of items) {
      ctx.ensureSpace(16);
      ctx.drawText(item.label || 'Line item', MARGIN + 10, ctx.getY(), { size: 9.5 });
      ctx.drawText(
        formatPdfMoneyFromMinor(toMinorUnits(item.amount), doc.currency),
        PAGE_W - MARGIN - 6,
        ctx.getY(),
        { size: 9.5, alignRight: true },
      );
      ctx.setY(ctx.getY() - 15);
    }
    ctx.drawText(subtotalLabel, MARGIN + 10, ctx.getY(), { size: 9.5, bold: true });
    ctx.drawText(
      formatPdfMoneyFromMinor(subtotalMinor, doc.currency),
      PAGE_W - MARGIN - 6,
      ctx.getY(),
      { size: 9.5, bold: true, alignRight: true },
    );
    ctx.setY(ctx.getY() - 20);
  };

  drawSection('Revenue', doc.revenueItems, 'Total Revenue', s.totalRevenueMinor);
  drawSection('Cost of Goods Sold (COGS)', doc.cogsItems, 'Total COGS', s.totalCogsMinor);

  ctx.drawRule();
  ctx.drawText(`GROSS PROFIT (Gross Margin: ${s.grossMarginPercent.toFixed(2)}%)`, MARGIN, ctx.getY(), {
    size: 10.5,
    bold: true,
  });
  ctx.drawText(formatPdfMoneyFromMinor(s.grossProfitMinor, doc.currency), PAGE_W - MARGIN - 6, ctx.getY(), {
    size: 11,
    bold: true,
    alignRight: true,
  });
  ctx.setY(ctx.getY() - 22);

  drawSection(
    'Operating Expenses',
    doc.operatingExpenseItems,
    'Total Operating Expenses',
    s.totalOperatingExpensesMinor,
  );
  drawSection('Other Income', doc.otherIncomeItems, 'Total Other Income', s.totalOtherIncomeMinor);
  drawSection('Other Expenses', doc.otherExpenseItems, 'Total Other Expenses', s.totalOtherExpensesMinor);

  ctx.ensureSpace(50);
  const netY = ctx.getY();
  ctx.getPage().drawRectangle({
    x: MARGIN,
    y: netY - 12,
    width: CONTENT_W,
    height: 32,
    color: s.netProfitMinor >= 0 ? ctx.rgb(0.92, 0.98, 0.95) : ctx.rgb(0.99, 0.93, 0.93),
  });
  ctx.drawText(
    `${s.netProfitMinor >= 0 ? 'NET PROFIT' : 'NET LOSS'} (Net Margin: ${s.netMarginPercent.toFixed(2)}%)`,
    MARGIN + 10,
    netY,
    {
      size: 11,
      bold: true,
      color: s.netProfitMinor >= 0 ? [0.05, 0.42, 0.28] : [0.65, 0.14, 0.18],
    },
  );
  ctx.drawText(
    formatPdfMoneyFromMinor(s.netProfitMinor, doc.currency),
    PAGE_W - MARGIN - 10,
    netY,
    {
      size: 13,
      bold: true,
      alignRight: true,
      color: s.netProfitMinor >= 0 ? [0.05, 0.42, 0.28] : [0.65, 0.14, 0.18],
    },
  );

  ctx.setY(netY - 28);
  ctx.drawWrapped(
    'DISCLAIMER: User-generated management summary created locally in the browser. This document is NOT an audited financial statement or statutory accounting filing.',
    MARGIN,
    CONTENT_W,
    { size: 8.5, bold: true, color: [0.55, 0.35, 0.08] },
  );

  ctx.drawFooterNote('User-generated P&L summary — not an audited financial statement.');
  return ctx.pdfDoc.save();
}

/**
 * Generates standard 3.5" x 2" (252pt x 144pt) 2-page print-ready PDF for Business Card Maker (#52).
 */
export async function generateBusinessCardPdf(
  frontPngBytes: Uint8Array,
  backPngBytes: Uint8Array,
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const cardW = 252; // 3.5 inches at 72 pt/in
  const cardH = 144; // 2.0 inches at 72 pt/in

  const frontImg = await pdfDoc.embedPng(frontPngBytes);
  const p1 = pdfDoc.addPage([cardW, cardH]);
  p1.drawImage(frontImg, { x: 0, y: 0, width: cardW, height: cardH });

  const backImg = await pdfDoc.embedPng(backPngBytes);
  const p2 = pdfDoc.addPage([cardW, cardH]);
  p2.drawImage(backImg, { x: 0, y: 0, width: cardW, height: cardH });

  return pdfDoc.save();
}

/**
 * Generates Cash Flow Statement PDF (#55 extension).
 */
export async function generateCashFlowPdf(doc: CashFlowStatementData): Promise<Uint8Array> {
  const ctx = await createPdfContext();
  const s = calculateCashFlowSummary(doc);

  ctx.drawText(doc.businessName || 'Business Name', MARGIN, ctx.getY(), { size: 16, bold: true });
  ctx.drawText('CASH FLOW STATEMENT', PAGE_W - MARGIN, ctx.getY(), {
    size: 14,
    bold: true,
    color: [0.24, 0.28, 0.72],
    alignRight: true,
  });
  ctx.setY(ctx.getY() - 16);
  ctx.drawText(`Reporting Period: ${doc.reportingPeriod || '-'}`, MARGIN, ctx.getY(), {
    size: 9.5,
    color: [0.35, 0.4, 0.48],
  });
  ctx.setY(ctx.getY() - 14);
  ctx.drawRule();

  const drawCashSection = (
    title: string,
    items: { label: string; amount: number; direction: 'inflow' | 'outflow' }[],
    netMinor: number,
  ) => {
    ctx.ensureSpace(40);
    ctx.drawText(title.toUpperCase(), MARGIN, ctx.getY(), {
      size: 9,
      bold: true,
      color: [0.24, 0.28, 0.72],
    });
    ctx.setY(ctx.getY() - 15);
    for (const item of items) {
      ctx.ensureSpace(16);
      const signedMinor = item.direction === 'inflow' ? toMinorUnits(item.amount) : -toMinorUnits(item.amount);
      ctx.drawText(item.label || 'Cash item', MARGIN + 10, ctx.getY(), { size: 9.5 });
      ctx.drawText(
        `${signedMinor < 0 ? '-' : '+'}${formatPdfMoneyFromMinor(Math.abs(signedMinor), doc.currency)}`,
        PAGE_W - MARGIN - 6,
        ctx.getY(),
        { size: 9.5, alignRight: true },
      );
      ctx.setY(ctx.getY() - 15);
    }
    ctx.drawText(`Net ${title}`, MARGIN + 10, ctx.getY(), { size: 9.5, bold: true });
    ctx.drawText(
      `${netMinor < 0 ? '-' : ''}${formatPdfMoneyFromMinor(Math.abs(netMinor), doc.currency)}`,
      PAGE_W - MARGIN - 6,
      ctx.getY(),
      { size: 9.5, bold: true, alignRight: true },
    );
    ctx.setY(ctx.getY() - 20);
  };

  drawCashSection('Operating Activities', doc.operatingItems, s.operatingNetMinor);
  drawCashSection('Investing Activities', doc.investingItems, s.investingNetMinor);
  drawCashSection('Financing Activities', doc.financingItems, s.financingNetMinor);

  ctx.drawRule();
  ctx.drawText('Opening Cash Balance', MARGIN, ctx.getY(), { size: 10 });
  ctx.drawText(formatPdfMoneyFromMinor(s.openingCashMinor, doc.currency), PAGE_W - MARGIN - 6, ctx.getY(), {
    size: 10,
    alignRight: true,
  });
  ctx.setY(ctx.getY() - 16);
  ctx.drawText('Net Cash Movement', MARGIN, ctx.getY(), { size: 10, bold: true });
  ctx.drawText(
    `${s.netCashChangeMinor < 0 ? '-' : '+'}${formatPdfMoneyFromMinor(Math.abs(s.netCashChangeMinor), doc.currency)}`,
    PAGE_W - MARGIN - 6,
    ctx.getY(),
    { size: 10, bold: true, alignRight: true },
  );
  ctx.setY(ctx.getY() - 22);

  ctx.drawText('CLOSING CASH BALANCE', MARGIN, ctx.getY(), {
    size: 12,
    bold: true,
    color: [0.16, 0.2, 0.56],
  });
  ctx.drawText(formatPdfMoneyFromMinor(s.closingCashMinor, doc.currency), PAGE_W - MARGIN - 6, ctx.getY(), {
    size: 12,
    bold: true,
    alignRight: true,
    color: [0.16, 0.2, 0.56],
  });

  ctx.drawFooterNote('User-generated cash flow summary — not an audited financial statement.');
  return ctx.pdfDoc.save();
}
