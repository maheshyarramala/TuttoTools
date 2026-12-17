import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface CalculatorPdfScheduleRow {
  month: number;
  emiMinor: number;
  principalMinor: number;
  interestMinor: number;
  closingBalanceMinor: number;
}
export interface CalculatorPdfTable {
  title?: string;
  headers: string[];
  rows: string[][];
}

interface CalculatorPdfOptions {
  monthlySchedule?: CalculatorPdfScheduleRow[];
  currency?: string;
  subtitle?: string;
  reportDate?: string;
  formula?: string;
  disclaimer?: string;
  tables?: CalculatorPdfTable[];
}

const navy = rgb(0.05, 0.12, 0.24);
const blue = rgb(0.16, 0.35, 0.72);
const muted = rgb(0.38, 0.43, 0.51);
const border = rgb(0.86, 0.89, 0.93);
const clean = (s: string) => String(s ?? '').replace(/[^\x20-\x7E]/g, ' ').trim();
const money = (minor: number, currency: string) =>
  `${currency} ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((minor || 0) / 100)}`;

function wrapTextLines(text: string, maxChars: number): string[] {
  const safe = clean(text);
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ` ${w}`;
    } else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out;
}

export async function createCalculatorPdf(title: string, reportLines: string[], options: CalculatorPdfOptions = {}): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor('TuttoTools');
  pdf.setSubject(options.subtitle || 'Calculator result report');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margin = 42;
  const page = pdf.addPage([595.28, 841.89]);
  const width = 595.28;
  const height = 841.89;
  const reportDateText = clean(options.reportDate || new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' }));
  page.drawRectangle({ x: 0, y: height - 112, width, height: 112, color: navy });
  page.drawText('TuttoTools', { x: margin, y: height - 34, size: 11, font: bold, color: rgb(1, 1, 1) });
  page.drawText(clean(options.subtitle || 'CALCULATION REPORT').toUpperCase(), { x: margin, y: height - 53, size: 7, font: bold, color: rgb(0.7, 0.79, 0.94) });
  page.drawText(clean(title).slice(0, 68), { x: margin, y: height - 83, size: 18, font: bold, color: rgb(1, 1, 1) });
  page.drawText(`Generated locally by TuttoTools  |  Date: ${reportDateText}`, { x: margin, y: height - 99, size: 7, font: regular, color: rgb(0.82, 0.87, 0.95) });

  let y = height - 145;
  page.drawText('RESULT SUMMARY', { x: margin, y, size: 8, font: bold, color: blue });
  y -= 18;
  const summary = reportLines.filter(line => !line.startsWith('## '));
  const cardW = (width - margin * 2 - 8) / 2;
  summary.slice(0, 14).forEach((line, i) => {
    const x = margin + (i % 2) * (cardW + 8);
    const cy = y - Math.floor(i / 2) * 43 - 31;
    const safe = clean(line);
    const split = safe.indexOf(':');
    const label = split >= 0 ? safe.slice(0, split) : safe;
    const value = split >= 0 ? safe.slice(split + 1).trim() : '';
    page.drawRectangle({ x, y: cy, width: cardW, height: 36, color: rgb(0.95, 0.96, 0.98), borderColor: border, borderWidth: 0.5 });
    page.drawText(label.slice(0, 45), { x: x + 8, y: cy + 22, size: 7, font: regular, color: muted, maxWidth: cardW - 16 });
    page.drawText(value.slice(0, 48), { x: x + 8, y: cy + 8, size: 9, font: bold, color: navy, maxWidth: cardW - 16 });
  });
  y -= Math.ceil(Math.min(summary.length, 14) / 2) * 43 + 18;

  if (options.formula && y > 130) {
    page.drawText('FORMULA & DERIVATION', { x: margin, y, size: 8, font: bold, color: blue });
    y -= 14;
    for (const fLine of wrapTextLines(options.formula, 92).slice(0, 5)) {
      if (y < 90) break;
      page.drawText(fLine, { x: margin, y, size: 8, font: regular, color: navy });
      y -= 12;
    }
    y -= 6;
  }

  for (const line of reportLines.filter(line => line.startsWith('## '))) {
    if (y < 90) break;
    page.drawText(clean(line.slice(3)).toUpperCase(), { x: margin, y, size: 8, font: bold, color: blue });
    y -= 14;
  }

  page.drawLine({ start: { x: margin, y: 62 }, end: { x: width - margin, y: 62 }, thickness: 0.6, color: border });
  page.drawText(
    clean(options.disclaimer || 'Planning estimate only. Confirm rates, rules, and institutional policies separately.').slice(0, 120),
    { x: margin, y: 46, size: 7, font: regular, color: muted },
  );
  page.drawText('All calculations are performed locally in your browser.', { x: margin, y: 34, size: 7, font: regular, color: muted });

  for (const table of options.tables ?? []) {
    if (table.headers.length === 0 || table.rows.length === 0) continue;
    const colCount = table.headers.length;
    const usableW = width - margin * 2;
    const colW = usableW / colCount;
    const rowsPerTablePage = 28;
    for (let offset = 0; offset < table.rows.length; offset += rowsPerTablePage) {
      const tp = pdf.addPage([width, height]);
      tp.drawRectangle({ x: 0, y: height - 76, width, height: 76, color: navy });
      tp.drawText(clean(`TuttoTools  |  ${table.title || title}`).slice(0, 72), { x: margin, y: height - 34, size: 11, font: bold, color: rgb(1, 1, 1) });
      tp.drawText(`Detailed breakdown  |  Rows ${offset + 1}-${Math.min(offset + rowsPerTablePage, table.rows.length)} of ${table.rows.length}`, { x: margin, y: height - 54, size: 8, font: regular, color: rgb(0.82, 0.87, 0.95) });

      let tx = margin;
      const topY = height - 104;
      table.headers.forEach((h) => {
        tp.drawRectangle({ x: tx, y: topY - 22, width: colW, height: 22, color: blue });
        tp.drawText(clean(h).slice(0, Math.max(8, Math.floor(colW / 5))), {
          x: tx + 5,
          y: topY - 14,
          size: 7.5,
          font: bold,
          color: rgb(1, 1, 1),
          maxWidth: colW - 10,
        });
        tx += colW;
      });

      let ry = topY - 22;
      table.rows.slice(offset, offset + rowsPerTablePage).forEach((row, rIdx) => {
        ry -= 20;
        tx = margin;
        table.headers.forEach((_, cIdx) => {
          const val = clean(row[cIdx] ?? '');
          tp.drawRectangle({
            x: tx,
            y: ry,
            width: colW,
            height: 20,
            color: rIdx % 2 === 0 ? rgb(0.97, 0.98, 0.99) : rgb(1, 1, 1),
            borderColor: border,
            borderWidth: 0.3,
          });
          tp.drawText(val.slice(0, Math.max(8, Math.floor(colW / 4.4))), {
            x: tx + 5,
            y: ry + 6.5,
            size: 7.2,
            font: cIdx === 0 ? bold : regular,
            color: cIdx === 0 ? navy : muted,
            maxWidth: colW - 10,
          });
          tx += colW;
        });
      });
    }
  }

  const schedule = options.monthlySchedule ?? [];
  const currency = clean(options.currency || 'INR') || 'INR';
  const rowsPerPage = 22;
  let opening = schedule.reduce((sum, row) => sum + row.principalMinor, 0);
  for (let offset = 0; offset < schedule.length; offset += rowsPerPage) {
    const p = pdf.addPage([841.89, 595.28]);
    const pw = 841.89;
    const ph = 595.28;
    p.drawRectangle({ x: 0, y: ph - 76, width: pw, height: 76, color: navy });
    p.drawText('TuttoTools  |  LOAN AMORTIZATION SCHEDULE', { x: margin, y: ph - 30, size: 10, font: bold, color: rgb(1, 1, 1) });
    p.drawText(`Month-wise repayment detail  |  ${schedule.length} installments`, { x: margin, y: ph - 50, size: 8, font: regular, color: rgb(0.82, 0.87, 0.95) });
    const widths = [38, 143, 143, 143, 143, 145];
    const heads = ['Month', 'Opening Balance', 'Total Paid', 'Principal', 'Interest', 'Closing Balance'];
    let x = margin;
    const top = ph - 104;
    heads.forEach((h, i) => {
      p.drawRectangle({ x, y: top - 22, width: widths[i], height: 22, color: blue });
      p.drawText(h, { x: x + 5, y: top - 14, size: 7, font: bold, color: rgb(1, 1, 1) });
      x += widths[i];
    });
    let rowY = top - 22;
    for (const row of schedule.slice(offset, offset + rowsPerPage)) {
      const vals = [String(row.month), money(opening, currency), money(row.emiMinor, currency), money(row.principalMinor, currency), money(row.interestMinor, currency), money(row.closingBalanceMinor, currency)];
      x = margin;
      rowY -= 18;
      vals.forEach((v, i) => {
        p.drawRectangle({ x, y: rowY, width: widths[i], height: 18, color: row.month % 2 ? rgb(0.97, 0.98, 0.99) : rgb(1, 1, 1), borderColor: border, borderWidth: 0.25 });
        p.drawText(clean(v), { x: x + 5, y: rowY + 6, size: 6.5, font: i === 0 ? bold : regular, color: i === 5 ? navy : muted, maxWidth: widths[i] - 10 });
        x += widths[i];
      });
      opening = row.closingBalanceMinor;
    }
    p.drawText(`Months ${offset + 1}-${Math.min(offset + rowsPerPage, schedule.length)} of ${schedule.length}`, { x: margin, y: 30, size: 7, font: regular, color: muted });
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const size = p.getSize();
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: size.width - margin - 72, y: 22, size: 7, font: regular, color: muted });
  });
  const bytes = await pdf.save();
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: 'application/pdf' });
}
