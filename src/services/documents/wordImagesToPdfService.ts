import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { readFileAsArrayBuffer, readFileAsText, sanitizeFilename } from '../fileService';
import { parseDocxBuffer, type ParsedDocxElement } from './docxService';

export type PdfPageSizeId = 'a4' | 'letter' | 'legal' | 'fit-image';
export type PdfMarginPreset = 'none' | 'small' | 'normal' | 'wide';
export type PdfImageFitMode = 'contain' | 'fill-width' | 'original';

export interface WordOrImageQueueItem {
  id: string;
  file: File;
  kind: 'docx' | 'image' | 'text';
  name: string;
  sizeBytes: number;
  rotation: 0 | 90 | 180 | 270;
  previewUrl?: string;
}

export interface WordImagesToPdfOptions {
  pageSize: PdfPageSizeId;
  orientation: 'portrait' | 'landscape';
  margin: PdfMarginPreset;
  imageFit: PdfImageFitMode;
  fontSize: number;
  includePageNumbers: boolean;
  documentTitle?: string;
  imageQuality?: number;
  imagesPerPage?: 1 | 2 | 4;
  onProgress?: (percent: number, message: string) => void;
}

export interface WordImagesToPdfResult {
  blob: Blob;
  bytes: Uint8Array;
  fileName: string;
  pageCount: number;
  sizeBytes: number;
}

const PAGE_DIMENSIONS: Record<Exclude<PdfPageSizeId, 'fit-image'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

const MARGIN_POINTS: Record<PdfMarginPreset, number> = {
  none: 0,
  small: 24,
  normal: 44,
  wide: 68,
};

function getPageDimensions(pageSize: PdfPageSizeId, orientation: 'portrait' | 'landscape'): [number, number] {
  const [w, h] = PAGE_DIMENSIONS[pageSize === 'fit-image' ? 'a4' : pageSize];
  return orientation === 'landscape' ? [h, w] : [w, h];
}

/**
 * pdf-lib StandardFonts use WinAnsi encoding (ISO-8859-1 + Windows-1252 subset).
 * Replace common typographic punctuation cleanly and fall back gracefully for unsupported glyphs.
 */
function sanitizeWinAnsiText(raw: string): { text: string; hasNonWinAnsi: boolean } {
  const normalized = raw
    .replace(/\u2022/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\t/g, '    ');

  let hasNonWinAnsi = false;
  let safe = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code === 10 || code === 13 || (code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      safe += normalized[i];
    } else {
      hasNonWinAnsi = true;
      safe += '?';
    }
  }
  return { text: safe, hasNonWinAnsi };
}

/**
 * Renders a Unicode text block (e.g. Telugu/Hindi/emoji) via HTML5 Canvas to PNG
 * so pdf-lib embeds crisp non-Latin text without dropping glyphs.
 */
async function renderUnicodeBlockToPngBytes(
  text: string,
  maxWidthPt: number,
  fontSizePt: number,
  bold: boolean,
  colorHex: string,
  backgroundHex: string | null = '#ffffff',
): Promise<{ pngBytes: Uint8Array; widthPt: number; heightPt: number } | null> {
  if (typeof document === 'undefined') return null;
  const scale = 2;
  const widthPx = Math.max(24, Math.round(maxWidthPt * scale));
  const fontPx = Math.round(fontSizePt * scale);
  const lineHeightPx = Math.round(fontPx * 1.45);

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;

  const fontSpec = `${bold ? '700' : '400'} ${fontPx}px system-ui, "Noto Sans Telugu", sans-serif`;
  mCtx.font = fontSpec;

  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (mCtx.measureText(candidate).width <= widthPx - 8) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current || para === '') lines.push(current);
  }

  const heightPx = Math.max(lineHeightPx + 8, lines.length * lineHeightPx + 8);
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (backgroundHex) {
    ctx.fillStyle = backgroundHex;
    ctx.fillRect(0, 0, widthPx, heightPx);
  }
  ctx.font = fontSpec;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    ctx.fillText(line, 2, 4 + i * lineHeightPx);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return null;

  const buf = await readFileAsArrayBuffer(blob);
  return {
    pngBytes: new Uint8Array(buf),
    widthPt: widthPx / scale,
    heightPt: heightPx / scale,
  };
}

function wrapWinAnsiLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const result: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      result.push('');
      continue;
    }
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              result.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) result.push(current);
  }
  return result;
}

async function convertAnyImageBytesToEmbeddable(
  pdfDoc: PDFDocument,
  bytes: Uint8Array,
  mimeType: string,
  imageQuality?: number,
): Promise<PDFImage> {
  const lower = mimeType.toLowerCase();
  const shouldCompress =
    typeof imageQuality === 'number' &&
    imageQuality > 0.1 &&
    imageQuality < 0.99 &&
    bytes.byteLength > 25_000 &&
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined';

  if (!shouldCompress) {
    if (lower === 'image/png') {
      return pdfDoc.embedPng(bytes);
    }
    if (lower === 'image/jpeg' || lower === 'image/jpg') {
      return pdfDoc.embedJpg(bytes);
    }
  }

  // Convert WebP / GIF / BMP (or recompress large images when quality < 1) via HTML5 Canvas
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    if (lower === 'image/png') return pdfDoc.embedPng(bytes);
    if (lower === 'image/jpeg' || lower === 'image/jpg') return pdfDoc.embedJpg(bytes);
    throw new Error(`Unsupported image format "${mimeType}" outside a browser environment.`);
  }

  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for PDF embedding.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1;
    canvas.height = img.naturalHeight || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context for image conversion.');
    if (shouldCompress) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const targetMime = shouldCompress ? 'image/jpeg' : 'image/png';
    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, shouldCompress ? imageQuality : undefined),
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!outBlob) throw new Error('Failed to convert image for PDF.');
    const outBuf = new Uint8Array(await readFileAsArrayBuffer(outBlob));
    return targetMime === 'image/jpeg' ? pdfDoc.embedJpg(outBuf) : pdfDoc.embedPng(outBuf);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function detectQueueItemKind(file: File): 'docx' | 'image' | 'text' | null {
  const lower = file.name.toLowerCase();
  if (
    lower.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)
  ) {
    return 'image';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || file.type.startsWith('text/')) {
    return 'text';
  }
  return null;
}

/**
 * Converts a mixed list of Word (.docx), Image (PNG/JPG/WebP/GIF/BMP), and Text/Markdown files
 * into a single multi-page PDF document locally using pdf-lib.
 */
export async function convertWordAndImagesToPdf(
  items: WordOrImageQueueItem[],
  options: WordImagesToPdfOptions,
): Promise<WordImagesToPdfResult> {
  if (items.length === 0) {
    throw new Error('Add at least one Word (.docx), Image, or Text file to create a PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('TuttoTools — Word & Images to PDF');
  pdfDoc.setProducer('TuttoTools Browser-Local PDF Engine');
  if (options.documentTitle?.trim()) {
    pdfDoc.setTitle(options.documentTitle.trim());
  }

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const [baseW, baseH] = getPageDimensions(options.pageSize, options.orientation);
  const margin = MARGIN_POINTS[options.margin];
  const baseFontSize = Math.max(9, Math.min(18, options.fontSize || 11));

  const renderElementsToPages = async (
    elements: ParsedDocxElement[],
    embeddedImages: Array<{ bytes: Uint8Array; mimeType: string }>,
  ) => {
    let page: PDFPage = pdfDoc.addPage([baseW, baseH]);
    const contentWidth = Math.max(120, baseW - margin * 2);
    const bottomLimit = Math.max(36, margin);
    let cursorY = baseH - margin;

    const ensureSpace = (neededHeight: number) => {
      if (cursorY - neededHeight < bottomLimit) {
        page = pdfDoc.addPage([baseW, baseH]);
        cursorY = baseH - margin;
      }
    };

    const drawRichText = async (
      rawText: string,
      size: number,
      bold: boolean,
      colorHex: string,
      indentLeft = 0,
      spaceAfter = 8,
    ) => {
      const availW = Math.max(80, contentWidth - indentLeft);
      const { text: safeText, hasNonWinAnsi } = sanitizeWinAnsiText(rawText);

      if (hasNonWinAnsi) {
        const rendered = await renderUnicodeBlockToPngBytes(rawText, availW, size, bold, colorHex);
        if (rendered) {
          ensureSpace(rendered.heightPt + spaceAfter);
          const png = await pdfDoc.embedPng(rendered.pngBytes);
          page.drawImage(png, {
            x: margin + indentLeft,
            y: cursorY - rendered.heightPt,
            width: rendered.widthPt,
            height: rendered.heightPt,
          });
          cursorY -= rendered.heightPt + spaceAfter;
          return;
        }
      }

      const font = bold ? boldFont : regularFont;
      const lineHeight = size * 1.42;
      const lines = wrapWinAnsiLines(safeText, font, size, availW);
      const color =
        colorHex === '#1d4ed8'
          ? rgb(0.11, 0.31, 0.85)
          : rgb(0.08, 0.11, 0.18);

      for (const line of lines) {
        ensureSpace(lineHeight);
        if (line.length > 0) {
          page.drawText(line, {
            x: margin + indentLeft,
            y: cursorY - size,
            size,
            font,
            color,
          });
        }
        cursorY -= lineHeight;
      }
      cursorY -= spaceAfter;
    };

    for (const el of elements) {
      if (el.type === 'heading') {
        const size = el.level === 1 ? baseFontSize + 7 : el.level === 2 ? baseFontSize + 4 : baseFontSize + 2;
        cursorY -= 4;
        await drawRichText(el.text, size, true, '#1d4ed8', 0, 8);
      } else if (el.type === 'bullet') {
        await drawRichText(`- ${el.text}`, baseFontSize, false, '#0f172a', 14, 5);
      } else if (el.type === 'paragraph') {
        await drawRichText(el.text, baseFontSize, Boolean(el.bold), '#0f172a', 0, 7);
      } else if (el.type === 'image') {
        const imgAsset = embeddedImages[el.imageIndex];
        if (!imgAsset) continue;
        try {
          const pdfImg = await convertAnyImageBytesToEmbeddable(pdfDoc, imgAsset.bytes, imgAsset.mimeType);
          const maxImgH = Math.max(160, baseH - margin * 2 - 20);
          const scale = Math.min(1, contentWidth / pdfImg.width, maxImgH / pdfImg.height);
          const drawW = pdfImg.width * scale;
          const drawH = pdfImg.height * scale;
          ensureSpace(drawH + 12);
          page.drawImage(pdfImg, {
            x: margin + (contentWidth - drawW) / 2,
            y: cursorY - drawH,
            width: drawW,
            height: drawH,
          });
          cursorY -= drawH + 12;
        } catch {
          // Skip unsupported embedded image format inside Word doc
        }
      } else if (el.type === 'table') {
        const rows = el.rows;
        if (rows.length === 0) continue;
        const colCount = Math.max(1, rows.reduce((m, r) => Math.max(m, r.length), 0));
        const colW = contentWidth / colCount;
        const tableFontSize = Math.max(8, Math.min(baseFontSize - 1, colCount > 5 ? 8.5 : 10));
        const cellPadX = 5;
        const cellPadY = 5;
        const lineH = tableFontSize * 1.32;

        for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
          const row = rows[rIdx];
          const isHeader = rIdx === 0;
          const font = isHeader ? boldFont : regularFont;
          const availCellW = Math.max(20, colW - cellPadX * 2);

          type RenderedTableCell =
            | { kind: 'text'; lines: string[]; heightPt: number }
            | { kind: 'png'; image: PDFImage; widthPt: number; heightPt: number };

          const renderedCells: RenderedTableCell[] = [];
          for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
            const rawCell = row[cIdx] ?? '';
            const { text: safe, hasNonWinAnsi } = sanitizeWinAnsiText(rawCell);
            if (hasNonWinAnsi && rawCell.trim()) {
              const pngRendered = await renderUnicodeBlockToPngBytes(
                rawCell,
                availCellW,
                tableFontSize,
                isHeader,
                isHeader ? '#ffffff' : '#192333',
                null,
              );
              if (pngRendered) {
                const pngImg = await pdfDoc.embedPng(pngRendered.pngBytes);
                const drawW = Math.min(availCellW, pngRendered.widthPt);
                const drawH =
                  pngRendered.widthPt > availCellW
                    ? pngRendered.heightPt * (availCellW / pngRendered.widthPt)
                    : pngRendered.heightPt;
                renderedCells.push({
                  kind: 'png',
                  image: pngImg,
                  widthPt: drawW,
                  heightPt: drawH,
                });
                continue;
              }
            }
            const lines = wrapWinAnsiLines(safe, font, tableFontSize, availCellW);
            renderedCells.push({
              kind: 'text',
              lines,
              heightPt: Math.max(1, lines.length) * lineH,
            });
          }

          const rowH =
            Math.max(lineH, ...renderedCells.map((c) => c.heightPt)) + cellPadY * 2;

          ensureSpace(rowH + 2);

          for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
            const cellX = margin + cIdx * colW;
            const cellY = cursorY - rowH;

            if (isHeader) {
              page.drawRectangle({
                x: cellX,
                y: cellY,
                width: colW,
                height: rowH,
                color: rgb(0.12, 0.25, 0.69),
                borderColor: rgb(0.75, 0.8, 0.88),
                borderWidth: 0.6,
              });
            } else {
              page.drawRectangle({
                x: cellX,
                y: cellY,
                width: colW,
                height: rowH,
                color: rIdx % 2 === 0 ? rgb(0.97, 0.98, 1) : rgb(1, 1, 1),
                borderColor: rgb(0.8, 0.84, 0.89),
                borderWidth: 0.5,
              });
            }

            const cell = renderedCells[cIdx];
            if (cell.kind === 'png') {
              page.drawImage(cell.image, {
                x: cellX + cellPadX,
                y: cursorY - cellPadY - cell.heightPt,
                width: cell.widthPt,
                height: cell.heightPt,
              });
            } else {
              cell.lines.forEach((line, lIdx) => {
                if (!line) return;
                page.drawText(line, {
                  x: cellX + cellPadX,
                  y: cursorY - cellPadY - tableFontSize - lIdx * lineH,
                  size: tableFontSize,
                  font,
                  color: isHeader ? rgb(1, 1, 1) : rgb(0.1, 0.14, 0.2),
                });
              });
            }
          }

          cursorY -= rowH;
        }
        cursorY -= 12;
      }
    }
  };

  const imagesPerPage = options.imagesPerPage ?? 1;

  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx];
    options.onProgress?.(
      Math.round(5 + (idx / items.length) * 85),
      `Processing ${item.name} (${idx + 1}/${items.length})…`,
    );

    if (item.kind === 'image' && imagesPerPage > 1 && options.pageSize !== 'fit-image') {
      // Group up to imagesPerPage consecutive image items onto one grid page
      const batch: WordOrImageQueueItem[] = [item];
      while (
        batch.length < imagesPerPage &&
        idx + 1 < items.length &&
        items[idx + 1].kind === 'image'
      ) {
        idx += 1;
        batch.push(items[idx]);
      }

      const page = pdfDoc.addPage([baseW, baseH]);
      const cols = imagesPerPage === 4 ? 2 : baseW > baseH ? 2 : 1;
      const rows = imagesPerPage === 4 ? 2 : baseW > baseH ? 1 : 2;
      const gap = 14;
      const availW = Math.max(20, baseW - margin * 2 - gap * (cols - 1));
      const availH = Math.max(20, baseH - margin * 2 - gap * (rows - 1));
      const cellW = availW / cols;
      const cellH = availH / rows;

      for (let bIdx = 0; bIdx < batch.length; bIdx += 1) {
        const imgItem = batch[bIdx];
        const buf = await readFileAsArrayBuffer(imgItem.file);
        const pdfImage = await convertAnyImageBytesToEmbeddable(
          pdfDoc,
          new Uint8Array(buf),
          imgItem.file.type || (imgItem.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'),
          options.imageQuality,
        );
        const col = bIdx % cols;
        const row = Math.floor(bIdx / cols);
        const cellX = margin + col * (cellW + gap);
        const cellTopY = baseH - margin - row * (cellH + gap);
        const cellBottomY = cellTopY - cellH;

        const isQuarterTurn = imgItem.rotation === 90 || imgItem.rotation === 270;
        const effectiveW = isQuarterTurn ? pdfImage.height : pdfImage.width;
        const effectiveH = isQuarterTurn ? pdfImage.width : pdfImage.height;
        const scale = Math.min(cellW / effectiveW, cellH / effectiveH);
        const drawW = pdfImage.width * scale;
        const drawH = pdfImage.height * scale;

        if (imgItem.rotation === 0) {
          page.drawImage(pdfImage, {
            x: cellX + (cellW - drawW) / 2,
            y: cellBottomY + (cellH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        } else {
          const cx = cellX + cellW / 2;
          const cy = cellBottomY + cellH / 2;
          const rad = (imgItem.rotation * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          page.drawImage(pdfImage, {
            x: cx - (drawW / 2) * cos + (drawH / 2) * sin,
            y: cy - (drawW / 2) * sin - (drawH / 2) * cos,
            width: drawW,
            height: drawH,
            rotate: degrees(imgItem.rotation),
          });
        }
      }
    } else if (item.kind === 'image') {
      const buf = await readFileAsArrayBuffer(item.file);
      const pdfImage = await convertAnyImageBytesToEmbeddable(
        pdfDoc,
        new Uint8Array(buf),
        item.file.type || (item.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'),
        options.imageQuality,
      );

      const isQuarterTurn = item.rotation === 90 || item.rotation === 270;
      const effectiveW = isQuarterTurn ? pdfImage.height : pdfImage.width;
      const effectiveH = isQuarterTurn ? pdfImage.width : pdfImage.height;

      const [pageW, pageH] =
        options.pageSize === 'fit-image'
          ? [effectiveW + margin * 2, effectiveH + margin * 2]
          : [baseW, baseH];

      const page = pdfDoc.addPage([pageW, pageH]);
      const availW = Math.max(10, pageW - margin * 2);
      const availH = Math.max(10, pageH - margin * 2);

      const scale =
        options.imageFit === 'contain'
          ? Math.min(availW / effectiveW, availH / effectiveH)
          : options.imageFit === 'fill-width'
            ? availW / effectiveW
            : Math.min(1, availW / effectiveW, availH / effectiveH);

      const drawW = pdfImage.width * scale;
      const drawH = pdfImage.height * scale;

      if (item.rotation === 0) {
        page.drawImage(pdfImage, {
          x: margin + (availW - drawW) / 2,
          y: margin + (availH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      } else {
        const cx = pageW / 2;
        const cy = pageH / 2;
        const rad = (item.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const x = cx - (drawW / 2) * cos + (drawH / 2) * sin;
        const y = cy - (drawW / 2) * sin - (drawH / 2) * cos;
        page.drawImage(pdfImage, {
          x,
          y,
          width: drawW,
          height: drawH,
          rotate: degrees(item.rotation),
        });
      }
    } else if (item.kind === 'docx') {
      const buf = await readFileAsArrayBuffer(item.file);
      const parsed = await parseDocxBuffer(buf, item.name);
      if (parsed.elements.length === 0) {
        await renderElementsToPages(
          [{ type: 'paragraph', text: `(No readable text found inside ${item.name})` }],
          [],
        );
      } else {
        await renderElementsToPages(parsed.elements, parsed.images);
      }
    } else {
      const text = await readFileAsText(item.file);
      const elements: ParsedDocxElement[] = text
        .split(/\r?\n\r?\n/)
        .map((para) => para.trim())
        .filter(Boolean)
        .map((para): ParsedDocxElement => {
          if (para.startsWith('# ')) return { type: 'heading', level: 1, text: para.slice(2).trim() };
          if (para.startsWith('## ')) return { type: 'heading', level: 2, text: para.slice(3).trim() };
          if (para.startsWith('### ')) return { type: 'heading', level: 3, text: para.slice(4).trim() };
          return { type: 'paragraph', text: para };
        });
      await renderElementsToPages(
        elements.length > 0 ? elements : [{ type: 'paragraph', text: '' }],
        [],
      );
    }
  }

  // Optional subtle page numbers footer
  const pages = pdfDoc.getPages();
  if (options.includePageNumbers && pages.length > 0) {
    pages.forEach((p, idx) => {
      const label = `${idx + 1} / ${pages.length}`;
      const textW = regularFont.widthOfTextAtSize(label, 9);
      p.drawText(label, {
        x: (p.getWidth() - textW) / 2,
        y: 16,
        size: 9,
        font: regularFont,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  }

  options.onProgress?.(95, 'Finalizing PDF document…');
  const pdfBytes = await pdfDoc.save();
  options.onProgress?.(100, 'PDF ready.');

  const firstStem = sanitizeFilename(
    items[0].name.replace(/\.(docx|png|jpe?g|webp|gif|bmp|txt|md)$/i, ''),
    'document',
  );
  const fileName =
    items.length === 1 ? `${firstStem}.pdf` : `${firstStem}-and-${items.length - 1}-more.pdf`;

  const bytesCopy = new Uint8Array(pdfBytes);
  const blob = new Blob([bytesCopy.buffer as ArrayBuffer], { type: 'application/pdf' });
  return {
    blob,
    bytes: bytesCopy,
    fileName,
    pageCount: pages.length,
    sizeBytes: blob.size,
  };
}
