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
  options: { signal?: AbortSignal; onProgress?: (percent: number, message: string) => void } = {},
): Promise<PdfTableRow[]> {
  const doc = await loadPdfJsDocument(bytes);
  const rows: PdfTableRow[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      options.onProgress?.(Math.round(((pageNumber - 1) / doc.numPages) * 90), 'Reading page ' + pageNumber + ' of ' + doc.numPages + '…');
      const page = await doc.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const tokens: PdfTableTextToken[] = content.items.flatMap((item) => {
          if (!('str' in item) || !item.str.trim() || !('transform' in item)) return [];
          return [{
            x: item.transform[4],
            y: item.transform[5],
            width: item.width,
            text: item.str,
          }];
        });
        rows.push(...groupPdfTableTokens(pageNumber, tokens));
      } finally {
        page.cleanup();
      }
    }
    options.onProgress?.(100, 'Found ' + rows.length + ' candidate table rows.');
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
