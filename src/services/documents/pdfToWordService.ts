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
  /** PDF page dimensions at 72 DPI, in points. */
  widthPoints: number;
  heightPoints: number;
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
  viewport?: { transform: number[]; height: number; width?: number },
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
    runs: PositionedRun[];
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
      const previousRun = last.runs[last.runs.length - 1];
      const horizontalGap = run.x - (previousRun.x + previousRun.width);
      const columnGap = horizontalGap > Math.max(18, run.fontSize * 2.1);
      last.text += columnGap ? '\t' + run.str : (needsSpace ? ' ' : '') + run.str;
      last.runs.push(run);
      last.fontSize = Math.max(last.fontSize, run.fontSize);
    } else {
      lines.push({
        y: run.y,
        fontSize: run.fontSize,
        text: run.str,
        runs: [run],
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
    // Keep column separators intact: collapsing all whitespace here used to erase
    // the tab markers before the DOCX table builder could detect rows.
    const rawLine = line.text.trim();
    if (!rawLine) continue;
    const tableCells = rawLine.split('\t').map((cell) => cell.trim());
    const isTableRow = tableCells.filter(Boolean).length >= 2;
    const cleaned = rawLine.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
    const isLikelyHeading =
      !isTableRow && line.fontSize >= medianSize * 1.24 && cleaned.length <= 120;

    if (isLikelyHeading) {
      flushParagraph();
      paragraphs.push({ kind: 'heading', text: cleaned });
      prevLine = line;
      continue;
    }

    if (isTableRow) {
      flushParagraph();
      // Preserve tab-delimited cells so exportExtractedPdfToDocx can create
      // a genuine editable Word table rather than flattening the row to prose.
      paragraphs.push({ kind: 'paragraph', text: tableCells.join('\t') });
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
          widthPoints: viewport?.width ?? 595.28,
          heightPoints: viewport?.height ?? 841.89,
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
    let tableRows: string[][] = [];
    const flushTable = () => {
      if (tableRows.length > 0) {
        blocks.push({ type: 'table', rows: tableRows, striped: true, repeatHeader: false });
        tableRows = [];
      }
    };
    for (const p of page.paragraphs) {
      if (p.kind === 'paragraph' && p.text.includes('\t')) {
        const cells = p.text.split('\t').map((cell) => cell.trim());
        if (cells.length >= 2) {
          tableRows.push(cells);
          continue;
        }
      }
      flushTable();
      if (p.kind === 'heading') {
        blocks.push({ type: 'heading', level: 3, text: p.text });
      } else {
        blocks.push({ type: 'paragraph', text: p.text });
      }
    }
    flushTable();
  });

  const blob = await buildDocxBlob({
    title: options.documentTitle?.trim() || doc.fileName.replace(/\.pdf$/i, ''),
    theme: options.theme,
    orientation: (doc.pages[0]?.widthPoints ?? 595.28) > (doc.pages[0]?.heightPoints ?? 841.89) ? 'landscape' : 'portrait',
    pageWidthTwips: Math.round((doc.pages[0]?.widthPoints ?? 595.28) * 20),
    pageHeightTwips: Math.round((doc.pages[0]?.heightPoints ?? 841.89) * 20),
    blocks,
  });

  const stem = sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ''), 'converted-pdf');
  return { blob, fileName: `${stem}.docx` };
}


/**
 * Exports each PDF page as a high-resolution page image inside an editable DOCX
 * container. This is the fidelity-first mode: text is not individually editable,
 * but the original page appearance (tables, rules, QR codes, logos and placement)
 * is retained. All rendering happens locally in the browser.
 */
export async function exportPdfPagesAsVisualDocx(
  bytes: Uint8Array | ArrayBuffer,
  fileName: string,
  options: { password?: string; pageRange?: string; onProgress?: (percent: number, message: string) => void } = {},
): Promise<{ blob: Blob; fileName: string }> {
  const JSZip = (await import('jszip')).default;
  const pdfDoc = await loadPdfJsDocument(bytes, options.password);
  const zip = new JSZip();
  const relationshipParts: string[] = [];
  const contentTypeParts: string[] = [];
  const pageXml: string[] = [];
  const selection = options.pageRange?.trim()
    ? parsePageSelection(options.pageRange, pdfDoc.numPages)
    : { valid: true, pages: Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1) };
  if (!selection.valid || selection.pages.length === 0) {
    await destroyPdfJsDocument(pdfDoc);
    throw new Error('Enter a valid PDF page range before exporting.');
  }

  const maxWidthIn = 7.15;
  const maxHeightIn = 10.45;
  try {
    for (let index = 0; index < selection.pages.length; index += 1) {
      const pageNumber = selection.pages[index];
      options.onProgress?.(Math.round((index / selection.pages.length) * 95), `Rendering page ${pageNumber} of ${selection.pages.length}…`);
      const page = await pdfDoc.getPage(pageNumber);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2, Math.max(1.35, 1800 / Math.max(baseViewport.width, baseViewport.height)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Your browser could not create a canvas for PDF rendering.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Unable to encode a PDF page image.')), 'image/png');
        });
        const imageBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const imageName = `page-${index + 1}.png`;
        zip.file(`word/media/${imageName}`, imageBytes);
        const relId = `rIdImage${index + 1}`;
        relationshipParts.push(`<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imageName}"/>`);
        contentTypeParts.push(`<Default Extension="png" ContentType="image/png"/>`);
        const aspect = baseViewport.width / baseViewport.height;
        const widthIn = Math.min(maxWidthIn, maxHeightIn * aspect);
        const heightIn = widthIn / aspect;
        const cx = Math.round(widthIn * 914400);
        const cy = Math.round(heightIn * 914400);
        pageXml.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${index + 1}" name="PDF page ${pageNumber}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${index + 1}" name="${imageName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
        if (index < selection.pages.length - 1) pageXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
      if (index % 2 === 1) await yieldToMainThread();
    }
  } finally {
    await destroyPdfJsDocument(pdfDoc);
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${pageXml.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="360" w:right="360" w:bottom="360" w:left="360" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const typesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentTypeParts[0] ?? '<Default Extension="png" ContentType="image/png"/>'}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationshipParts.join('')}</Relationships>`;
  zip.file('[Content_Types].xml', typesXml);
  zip.file('_rels/.rels', relsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);
  options.onProgress?.(98, 'Packaging Word document…');
  const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 5 } });
  options.onProgress?.(100, 'Visual Word document ready.');
  const stem = sanitizeFilename(fileName.replace(/\.pdf$/i, ''), 'converted-pdf');
  return { blob: new Blob([out.buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), fileName: `${stem}.docx` };
}
