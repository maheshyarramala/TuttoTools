import { sanitizeFilename } from '../fileService';
import { destroyPdfJsDocument, loadPdfJsDocument, yieldToMainThread } from '../pdf/pdfJsService';
import { parsePageSelection } from '../pdf/pdfPageRange';
import { buildDocxBlob, type DocxBlock, type DocxThemeId } from './docxService';

export interface ExtractedPdfParagraph {
  kind: 'heading' | 'paragraph';
  text: string;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  paragraphs: ExtractedPdfParagraph[];
  plainText: string;
  wordCount: number;
  likelyScanned: boolean;
}

export interface ExtractedPdfDocument {
  fileName: string;
  totalPages: number;
  extractedPageCount: number;
  pages: ExtractedPdfPage[];
  totalWords: number;
  scannedPages: number[];
}

export interface ExtractPdfOptions {
  password?: string;
  pageRange?: string;
  onProgress?: (percent: number, message: string) => void;
}

export interface PdfToDocxExportOptions {
  includePageHeaders: boolean;
  pageBreakBetweenPages: boolean;
  theme: DocxThemeId;
  documentTitle?: string;
}

interface PositionedRun {
  str: string;
  x: number;
  y: number;
  fontSize: number;
  width: number;
}

function reconstructPageParagraphs(
  items: unknown[],
  viewport?: { transform: number[]; height: number },
): ExtractedPdfParagraph[] {
  const runs: PositionedRun[] = [];
  const m = viewport?.transform;
  const vpHeight = viewport?.height ?? 0;

  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || !('str' in raw)) continue;
    const item = raw as {
      str?: string;
      transform?: number[];
      width?: number;
      height?: number;
    };
    const str = item.str ?? '';
    if (!str.trim()) continue;
    const tx = Array.isArray(item.transform) ? item.transform : [12, 0, 0, 12, 0, 0];
    const fontSize = Math.max(6, Math.hypot(tx[0] ?? 12, tx[1] ?? 0) || Math.abs(tx[3] ?? 12));
    const rawX = tx[4] ?? 0;
    const rawY = tx[5] ?? 0;
    const x = m ? m[0] * rawX + m[2] * rawY + m[4] : rawX;
    const y = m ? vpHeight - (m[1] * rawX + m[3] * rawY + m[5]) : rawY;
    runs.push({
      str,
      x,
      y,
      fontSize,
      width: typeof item.width === 'number' ? item.width : str.length * fontSize * 0.5,
    });
  }

  if (runs.length === 0) return [];

  // Group into horizontal lines by Y coordinate (PDF Y increases upward)
  runs.sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > Math.max(a.fontSize, b.fontSize) * 0.45) {
      return dy;
    }
    return a.x - b.x;
  });

  interface TextLine {
    y: number;
    fontSize: number;
    text: string;
  }

  const lines: TextLine[] = [];
  for (const run of runs) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - run.y) <= Math.max(last.fontSize, run.fontSize) * 0.5) {
      const needsSpace =
        last.text.length > 0 &&
        !last.text.endsWith(' ') &&
        !run.str.startsWith(' ') &&
        !/^[,.;:!?)]/.test(run.str);
      last.text += (needsSpace ? ' ' : '') + run.str;
      last.fontSize = Math.max(last.fontSize, run.fontSize);
    } else {
      lines.push({
        y: run.y,
        fontSize: run.fontSize,
        text: run.str,
      });
    }
  }

  // Estimate body font size via median line font size
  const sortedSizes = lines.map((l) => l.fontSize).sort((a, b) => a - b);
  const medianSize = sortedSizes[Math.floor(sortedSizes.length / 2)] || 12;

  const paragraphs: ExtractedPdfParagraph[] = [];
  let currentParaLines: string[] = [];
  let prevLine: TextLine | null = null;

  const flushParagraph = () => {
    if (currentParaLines.length === 0) return;
    const joined = currentParaLines
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (joined) {
      paragraphs.push({ kind: 'paragraph', text: joined });
    }
    currentParaLines = [];
  };

  for (const line of lines) {
    const cleaned = line.text.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;

    const isLikelyHeading =
      line.fontSize >= medianSize * 1.24 && cleaned.length <= 120;

    if (isLikelyHeading) {
      flushParagraph();
      paragraphs.push({ kind: 'heading', text: cleaned });
      prevLine = line;
      continue;
    }

    if (prevLine) {
      const verticalGap = prevLine.y - line.y;
      const paragraphBreakThreshold = Math.max(prevLine.fontSize, line.fontSize) * 1.65;
      const startsBullet = /^([•\-–—*]|\d+[.)])\s+/.test(cleaned);
      if (verticalGap > paragraphBreakThreshold || startsBullet) {
        flushParagraph();
      }
    }

    currentParaLines.push(cleaned);
    prevLine = line;
  }

  flushParagraph();
  return paragraphs;
}

/**
 * Extracts structured headings, paragraphs, and plain text from a local PDF file using PDF.js.
 */
export async function extractPdfToStructuredText(
  bytes: Uint8Array | ArrayBuffer,
  fileName: string,
  options: ExtractPdfOptions = {},
): Promise<ExtractedPdfDocument> {
  options.onProgress?.(5, 'Opening PDF locally…');
  const pdfDoc = await loadPdfJsDocument(bytes, options.password);

  try {
    const totalPages = pdfDoc.numPages;
    let targetPages: number[];

    if (options.pageRange?.trim()) {
      const parsedRange = parsePageSelection(options.pageRange, totalPages);
      if (!parsedRange.valid || parsedRange.pages.length === 0) {
        throw new Error(parsedRange.error ?? `Enter a valid page range between 1 and ${totalPages}.`);
      }
      targetPages = parsedRange.pages;
    } else {
      targetPages = Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: ExtractedPdfPage[] = [];
    const scannedPages: number[] = [];
    let totalWords = 0;

    for (let idx = 0; idx < targetPages.length; idx += 1) {
      const pageNum = targetPages[idx];
      options.onProgress?.(
        Math.round(10 + ((idx + 1) / targetPages.length) * 85),
        `Extracting text from page ${pageNum} of ${totalPages}…`,
      );

      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = typeof page.getViewport === 'function' ? page.getViewport({ scale: 1 }) : undefined;
        const textContent = await page.getTextContent();
        const paragraphs = reconstructPageParagraphs(textContent.items, viewport);
        const plainText = paragraphs.map((p) => p.text).join('\n\n');
        const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
        const likelyScanned = wordCount === 0;
        if (likelyScanned) {
          scannedPages.push(pageNum);
        }
        totalWords += wordCount;

        pages.push({
          pageNumber: pageNum,
          paragraphs,
          plainText,
          wordCount,
          likelyScanned,
        });
      } finally {
        page.cleanup();
      }

      if (idx % 5 === 4) {
        await yieldToMainThread();
      }
    }

    options.onProgress?.(100, 'Extraction complete.');
    return {
      fileName,
      totalPages,
      extractedPageCount: pages.length,
      pages,
      totalWords,
      scannedPages,
    };
  } finally {
    await destroyPdfJsDocument(pdfDoc);
  }
}

export function formatExtractedPdfAsText(
  doc: ExtractedPdfDocument,
  includePageHeaders = true,
): string {
  return doc.pages
    .map((page) => {
      const header = includePageHeaders ? `--- Page ${page.pageNumber} ---\n` : '';
      const body = page.plainText || '[No selectable text detected on this page — may be scanned]';
      return `${header}${body}`;
    })
    .join('\n\n');
}

export function formatExtractedPdfAsMarkdown(
  doc: ExtractedPdfDocument,
  includePageHeaders = true,
): string {
  return doc.pages
    .map((page) => {
      const parts: string[] = [];
      if (includePageHeaders) {
        parts.push(`## Page ${page.pageNumber}`);
      }
      if (page.paragraphs.length === 0) {
        parts.push('*No selectable text detected on this page (likely a scanned image).*');
      } else {
        for (const p of page.paragraphs) {
          parts.push(p.kind === 'heading' ? `### ${p.text}` : p.text);
        }
      }
      return parts.join('\n\n');
    })
    .join('\n\n---\n\n');
}

/**
 * Exports extracted PDF content to an editable Microsoft Word (.docx) file.
 */
export async function exportExtractedPdfToDocx(
  doc: ExtractedPdfDocument,
  options: PdfToDocxExportOptions,
): Promise<{ blob: Blob; fileName: string }> {
  const blocks: DocxBlock[] = [];

  if (options.documentTitle?.trim()) {
    blocks.push({ type: 'heading', level: 1, text: options.documentTitle.trim() });
  }

  doc.pages.forEach((page, idx) => {
    if (idx > 0 && options.pageBreakBetweenPages) {
      blocks.push({ type: 'pageBreak' });
    }
    if (options.includePageHeaders) {
      blocks.push({ type: 'heading', level: 2, text: `Page ${page.pageNumber}` });
    }
    if (page.paragraphs.length === 0) {
      blocks.push({
        type: 'paragraph',
        text: '[No selectable text detected on this page — it may be a scanned image.]',
        italic: true,
        muted: true,
      });
      return;
    }
    for (const p of page.paragraphs) {
      if (p.kind === 'heading') {
        blocks.push({ type: 'heading', level: 3, text: p.text });
      } else {
        blocks.push({ type: 'paragraph', text: p.text });
      }
    }
  });

  const blob = await buildDocxBlob({
    title: options.documentTitle?.trim() || doc.fileName.replace(/\.pdf$/i, ''),
    theme: options.theme,
    orientation: 'portrait',
    blocks,
  });

  const stem = sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ''), 'converted-pdf');
  return { blob, fileName: `${stem}.docx` };
}
