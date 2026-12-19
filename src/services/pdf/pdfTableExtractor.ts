import { destroyPdfJsDocument, loadPdfJsDocument } from './pdfJsService';

export interface PdfTableTextToken {
  x: number;
  y: number;
  width: number;
  text: string;
}

export interface PdfTableRow {
  pageNumber: number;
  cells: string[];
}

export interface PdfTableExtractOptions {
  signal?: AbortSignal;
  onProgress?: (percent: number, message: string) => void;
  /** Optional 1-based page numbers to extract from (defaults to all pages). */
  pageNumbers?: number[];
  /** Horizontal pixel gap threshold to split columns (default 18). */
  columnGap?: number;
  /** Vertical tolerance in points to merge text on the same row (default 3.5). */
  rowTolerance?: number;
}

/**
 * Heuristically groups positioned PDF text into rows and columns.
 * PDF files rarely expose semantic table structure, so users should review the result.
 */
export function groupPdfTableTokens(
  pageNumber: number,
  tokens: PdfTableTextToken[],
  rowTolerance = 3.5,
  columnGap = 18,
): PdfTableRow[] {
  const lines: Array<{ y: number; tokens: PdfTableTextToken[] }> = [];
  const ordered = tokens
    .filter((token) => token.text.trim() && Number.isFinite(token.x) && Number.isFinite(token.y))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  for (const token of ordered) {
    const line = lines.find((candidate) => Math.abs(candidate.y - token.y) <= rowTolerance);
    if (line) line.tokens.push(token);
    else lines.push({ y: token.y, tokens: [token] });
  }

  const result: PdfTableRow[] = [];
  for (const line of lines) {
    const cells: string[] = [];
    let current = '';
    let previousRight: number | null = null;
    for (const token of line.tokens.sort((a, b) => a.x - b.x)) {
      const value = token.text.replace(/\s+/g, ' ').trim();
      if (!value) continue;
      const gap = previousRight === null ? 0 : token.x - previousRight;
      if (current && gap > columnGap) {
        cells.push(current.trim());
        current = value;
      } else {
        current = current ? current + ' ' + value : value;
      }
      previousRight = token.x + Math.max(0, token.width);
    }
    if (current) cells.push(current.trim());
    if (cells.length >= 2) result.push({ pageNumber, cells });
  }
  return result;
}

export async function extractPdfTableRows(
  bytes: Uint8Array,
  options: PdfTableExtractOptions = {},
): Promise<PdfTableRow[]> {
  const doc = await loadPdfJsDocument(bytes);
  const rows: PdfTableRow[] = [];
  const rowTolerance = options.rowTolerance ?? 3.5;
  const columnGap = options.columnGap ?? 18;
  const targetPages =
    options.pageNumbers && options.pageNumbers.length > 0
      ? options.pageNumbers.filter((p) => p >= 1 && p <= doc.numPages)
      : Array.from({ length: doc.numPages }, (_, i) => i + 1);

  try {
    for (let idx = 0; idx < targetPages.length; idx += 1) {
      const pageNumber = targetPages[idx];
      if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      options.onProgress?.(
        Math.round((idx / Math.max(1, targetPages.length)) * 90),
        `Reading page ${pageNumber} of ${doc.numPages}…`,
      );
      const page = await doc.getPage(pageNumber);
      try {
        const viewport = typeof page.getViewport === 'function' ? page.getViewport({ scale: 1 }) : null;
        const m = viewport?.transform;
        const vpHeight = viewport?.height ?? 0;
        const content = await page.getTextContent();
        const tokens: PdfTableTextToken[] = content.items.flatMap((item) => {
          if (!('str' in item) || !item.str.trim() || !('transform' in item)) return [];
          const tx = item.transform;
          const x = m ? m[0] * tx[4] + m[2] * tx[5] + m[4] : tx[4];
          const y = m ? vpHeight - (m[1] * tx[4] + m[3] * tx[5] + m[5]) : tx[5];
          return [
            {
              x,
              y,
              width: item.width,
              text: item.str,
            },
          ];
        });
        rows.push(...groupPdfTableTokens(pageNumber, tokens, rowTolerance, columnGap));
      } finally {
        page.cleanup();
      }
    }
    options.onProgress?.(100, `Found ${rows.length} candidate table rows.`);
    return rows;
  } finally {
    await destroyPdfJsDocument(doc);
  }
}

export function pdfTableRowsToCsv(rows: PdfTableRow[]): string {
  const width = Math.max(0, ...rows.map((row) => row.cells.length));
  const quote = (value: string): string => {
    const safe = value.replace(/\r?\n/g, ' ').replace(/"/g, '""');
    const protectedValue = /^[\s]*[=+@-]/.test(safe) ? "'" + safe : safe;
    return '"' + protectedValue + '"';
  };
  const header = ['Page', ...Array.from({ length: width }, (_, index) => 'Column ' + (index + 1))];
  const data = rows.map((row) => [
    String(row.pageNumber),
    ...Array.from({ length: width }, (_, index) => row.cells[index] ?? ''),
  ]);
  return [header, ...data].map((line) => line.map(quote).join(',')).join('\r\n');
}

export function pdfTableRowsToTsv(rows: PdfTableRow[]): string {
  const width = Math.max(0, ...rows.map((row) => row.cells.length));
  const header = ['Page', ...Array.from({ length: width }, (_, i) => `Column ${i + 1}`)];
  const sanitize = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim();
  const data = rows.map((row) => [
    String(row.pageNumber),
    ...Array.from({ length: width }, (_, i) => sanitize(row.cells[i] ?? '')),
  ]);
  return [header, ...data].map((line) => line.join('\t')).join('\n');
}

export function pdfTableRowsToMarkdown(rows: PdfTableRow[]): string {
  const width = Math.max(0, ...rows.map((row) => row.cells.length));
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
  const header = ['Page', ...Array.from({ length: width }, (_, i) => `Column ${i + 1}`)];
  const sep = header.map(() => '---');
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map((row) => {
      const cells = [
        String(row.pageNumber),
        ...Array.from({ length: width }, (_, i) => esc(row.cells[i] ?? '')),
      ];
      return `| ${cells.join(' | ')} |`;
    }),
  ];
  return lines.join('\n');
}

export function pdfTableRowsToJson(rows: PdfTableRow[]): string {
  const width = Math.max(0, ...rows.map((row) => row.cells.length));
  const records = rows.map((row) => {
    const obj: Record<string, string | number> = { page: row.pageNumber };
    for (let i = 0; i < width; i += 1) {
      obj[`column_${i + 1}`] = row.cells[i] ?? '';
    }
    return obj;
  });
  return JSON.stringify(records, null, 2);
}

export async function pdfTableRowsToXlsxBytes(rows: PdfTableRow[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const width = Math.max(0, ...rows.map((row) => row.cells.length));
  const header = ['Page', ...Array.from({ length: width }, (_, i) => `Column ${i + 1}`)];
  const sheetData = [
    header,
    ...rows.map((row) => [
      row.pageNumber,
      ...Array.from({ length: width }, (_, i) => row.cells[i] ?? ''),
    ]),
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  XLSX.utils.book_append_sheet(wb, ws, 'Extracted Tables');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(out);
}
