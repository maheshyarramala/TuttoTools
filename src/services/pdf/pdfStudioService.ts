import {
  degrees,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { loadPdfJsDocument, destroyPdfJsDocument } from './pdfJsService';

export interface PdfStudioMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export interface PdfStudioFormField {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'option-list' | 'unsupported';
  options: string[];
  value: string;
  required?: boolean;
}

export interface PdfStudioCrop {
  pageNumber: number;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

export type PdfStudioPagePlanItem =
  | {
      id: string;
      kind: 'source';
      sourcePageNumber: number;
      rotationDelta?: number;
    }
  | {
      id: string;
      kind: 'blank';
      width: number;
      height: number;
    };

export interface PdfStudioHeaderFooterOptions {
  enabled: boolean;
  headerText?: string;
  footerText?: string;
  fontSize?: number;
  marginPt?: number;
  colorHex?: string;
}

export interface PdfStudioWatermarkOptions {
  enabled: boolean;
  text: string;
  fontSize?: number;
  opacity?: number;
  rotationDeg?: number;
  colorHex?: string;
  position?: 'center' | 'top' | 'bottom';
}

export interface PdfStudioStickyNote {
  id: string;
  pageNumber: number;
  xPercent: number;
  yPercent: number;
  author: string;
  comment: string;
  colorHex: string;
}

export type PdfStudioOptimizationPreset = 'standard' | 'strip-metadata';

export interface PdfStudioExportOptions {
  metadata?: Partial<PdfStudioMetadata>;
  formValues?: Record<string, string>;
  flattenForm?: boolean;
  annotationLayers?: Array<{ pageNumber: number; png: Uint8Array }>;
  stickyNotes?: PdfStudioStickyNote[];
  pagePlan?: PdfStudioPagePlanItem[];
  headerFooter?: PdfStudioHeaderFooterOptions;
  watermark?: PdfStudioWatermarkOptions;
  optimization?: PdfStudioOptimizationPreset;
  crop?: PdfStudioCrop;
}

export interface PdfOcrPageResult {
  pageNumber: number;
  text: string;
  confidence: number;
}

export interface PdfOcrDetailedResult {
  pages: PdfOcrPageResult[];
  combinedText: string;
  averageConfidence: number;
}

export const PDF_VISUAL_DIFF_MAX_PIXELS = 4_000_000;

/**
 * Keeps visual comparison canvases and pixel buffers within a predictable memory budget.
 */
export function getPdfVisualDiffScale(
  width: number,
  height: number,
  maxPixels = PDF_VISUAL_DIFF_MAX_PIXELS,
  maxWidth = 640,
  maxScale = 1.2,
): number {
  if (
    !Number.isFinite(width) || !Number.isFinite(height) ||
    width <= 0 || height <= 0 ||
    !Number.isFinite(maxPixels) || maxPixels <= 0 ||
    !Number.isFinite(maxWidth) || maxWidth <= 0 ||
    !Number.isFinite(maxScale) || maxScale <= 0
  ) {
    throw new Error('PDF comparison page dimensions must be positive finite numbers.');
  }
  const widthScale = maxWidth / width;
  const pixelScale = Math.sqrt(maxPixels / (width * height));
  const requestedScale = Math.min(maxScale, widthScale, pixelScale);

  // Keep a tiny safety margin so floating-point rounding and integer canvas
  // dimensions cannot push the raster above the configured pixel budget.
  return pixelScale <= requestedScale
    ? pixelScale * (1 - 1e-10)
    : requestedScale;
}

export interface PdfVisualDiffResult {
  changedPixels: number;
  totalPixels: number;
  diffPercent: number;
  width: number;
  height: number;
  diffImageData: Uint8ClampedArray;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation was cancelled.', 'AbortError');
  }
}

function hexToRgbColor(hex: string | undefined, fallback = rgb(0.25, 0.28, 0.35)) {
  if (!hex || !/^#[\da-f]{6}$/i.test(hex.trim())) return fallback;
  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function toAsciiWinAnsiSafe(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

async function loadEditablePdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt|password/i.test(message)) {
      throw new Error('This PDF is encrypted. Unlock it first with the PDF Protection & Unlocking tool.', {
        cause: error,
      });
    }
    throw new Error('Unable to parse this PDF. The file may be corrupted or unsupported.', {
      cause: error,
    });
  }
}

export async function inspectPdfStudioFormFields(
  bytes: Uint8Array | ArrayBuffer,
): Promise<PdfStudioFormField[]> {
  const document = await loadEditablePdf(bytes);
  try {
    return document.getForm().getFields().map((field) => {
      const required = typeof field.isRequired === 'function' ? field.isRequired() : false;
      if (field instanceof PDFTextField) {
        return {
          name: field.getName(),
          type: 'text',
          options: [],
          value: field.getText() ?? '',
          required,
        };
      }
      if (field instanceof PDFCheckBox) {
        return {
          name: field.getName(),
          type: 'checkbox',
          options: [],
          value: field.isChecked() ? 'true' : 'false',
          required,
        };
      }
      if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        const selected = field.getSelected();
        return {
          name: field.getName(),
          type: field instanceof PDFDropdown ? 'dropdown' : 'option-list',
          options: field.getOptions(),
          value: selected.join(', '),
          required,
        };
      }
      if (field instanceof PDFRadioGroup) {
        return {
          name: field.getName(),
          type: 'radio',
          options: field.getOptions(),
          value: field.getSelected() ?? '',
          required,
        };
      }
      return {
        name: field.getName(),
        type: 'unsupported',
        options: [],
        value: '',
        required,
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not inspect AcroForm fields: ${message}`, { cause: error });
  }
}

export function validatePdfStudioFormValues(
  fields: PdfStudioFormField[],
  values: Record<string, string>,
): { valid: boolean; issues: Array<{ fieldName: string; message: string }> } {
  const issues: Array<{ fieldName: string; message: string }> = [];
  for (const field of fields) {
    if (field.type === 'unsupported') continue;
    const current = (values[field.name] ?? '').trim();
    if (field.required && (!current || (field.type === 'checkbox' && current !== 'true'))) {
      issues.push({ fieldName: field.name, message: `"${field.name}" is required.` });
    }
    if (
      (field.type === 'dropdown' || field.type === 'radio') &&
      current &&
      field.options.length > 0 &&
      !field.options.includes(current)
    ) {
      issues.push({
        fieldName: field.name,
        message: `"${field.name}" must be one of the allowed options.`,
      });
    }
  }
  return { valid: issues.length === 0, issues };
}

export async function exportPdfStudioDocument(
  bytes: Uint8Array | ArrayBuffer,
  options: PdfStudioExportOptions,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal);
  const sourceDoc = await loadEditablePdf(bytes);

  const hasCustomPagePlan = Array.isArray(options.pagePlan) && options.pagePlan.length > 0;
  let document = sourceDoc;

  if (hasCustomPagePlan && options.pagePlan) {
    // Preserve AcroForms when page order is unmodified and no blank/duplicate pages exist
    const isIdentityPlan =
      options.pagePlan.length === sourceDoc.getPageCount() &&
      options.pagePlan.every(
        (item, index) =>
          item.kind === 'source' &&
          item.sourcePageNumber === index + 1 &&
          ((item.rotationDelta ?? 0) % 360) === 0,
      );

    if (!isIdentityPlan) {
      const rebuilt = await PDFDocument.create();
      for (const planItem of options.pagePlan) {
        throwIfAborted(signal);
        if (planItem.kind === 'blank') {
          rebuilt.addPage([
            Math.max(72, Math.min(4000, planItem.width || 595)),
            Math.max(72, Math.min(4000, planItem.height || 842)),
          ]);
        } else {
          const sourceIndex = planItem.sourcePageNumber - 1;
          if (sourceIndex < 0 || sourceIndex >= sourceDoc.getPageCount()) {
            throw new Error(`Source page ${planItem.sourcePageNumber} does not exist.`);
          }
          const [copied] = await rebuilt.copyPages(sourceDoc, [sourceIndex]);
          const delta = ((planItem.rotationDelta ?? 0) % 360 + 360) % 360;
          if (delta !== 0) {
            const currentAngle = copied.getRotation().angle;
            copied.setRotation(degrees((currentAngle + delta) % 360));
          }
          rebuilt.addPage(copied);
        }
      }
      document = rebuilt;
    }
  }

  const pages = document.getPages();

  if (options.optimization === 'strip-metadata') {
    document.setTitle('');
    document.setAuthor('');
    document.setSubject('');
    document.setKeywords([]);
    document.setCreator('');
    document.setProducer('');
  } else if (options.metadata) {
    const metadata = options.metadata;
    if (metadata.title !== undefined) document.setTitle(metadata.title);
    if (metadata.author !== undefined) document.setAuthor(metadata.author);
    if (metadata.subject !== undefined) document.setSubject(metadata.subject);
    if (metadata.keywords !== undefined) {
      document.setKeywords(
        metadata.keywords.split(',').map((keyword) => keyword.trim()).filter(Boolean),
      );
    }
    if (metadata.creator !== undefined) document.setCreator(metadata.creator);
    if (metadata.producer !== undefined) document.setProducer(metadata.producer);
  }

  if (options.formValues && Object.keys(options.formValues).length > 0 && document === sourceDoc) {
    const form = document.getForm();
    for (const [name, value] of Object.entries(options.formValues)) {
      throwIfAborted(signal);
      try {
        const field = form.getField(name);
        if (field instanceof PDFTextField) {
          field.setText(value);
        } else if (field instanceof PDFCheckBox) {
          if (value === 'true') field.check();
          else field.uncheck();
        } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
          if (value) field.select(value);
          else field.clear();
        } else if (field instanceof PDFRadioGroup) {
          if (value) field.select(value);
        }
      } catch {
        // Ignore fields removed or absent in modified documents
      }
    }
    if (options.flattenForm) {
      form.flatten();
    }
  }

  if (options.crop) {
    const { pageNumber, leftPercent, topPercent, widthPercent, heightPercent } = options.crop;
    const page = pages[pageNumber - 1];
    if (!page) throw new Error(`Page ${pageNumber} does not exist.`);
    if (![leftPercent, topPercent, widthPercent, heightPercent].every(Number.isFinite)) {
      throw new Error('Crop values must be finite percentages.');
    }
    const left = Math.max(0, Math.min(99, leftPercent));
    const top = Math.max(0, Math.min(99, topPercent));
    const widthRatio = Math.max(1, Math.min(100 - left, widthPercent));
    const heightRatio = Math.max(1, Math.min(100 - top, heightPercent));
    const { width, height } = page.getSize();
    const cropWidth = (width * widthRatio) / 100;
    const cropHeight = (height * heightRatio) / 100;
    page.setCropBox(
      (width * left) / 100,
      height - (height * top) / 100 - cropHeight,
      cropWidth,
      cropHeight,
    );
  }

  for (const layer of options.annotationLayers ?? []) {
    throwIfAborted(signal);
    if (!layer.png.length) continue;
    const page = pages[layer.pageNumber - 1];
    if (!page) continue;
    const image = await document.embedPng(layer.png);
    const { width, height } = page.getSize();
    page.drawImage(image, { x: 0, y: 0, width, height });
  }

  const needsFont =
    Boolean(options.headerFooter?.enabled) ||
    Boolean(options.watermark?.enabled && options.watermark.text.trim()) ||
    Boolean(options.stickyNotes && options.stickyNotes.length > 0);

  if (needsFont) {
    const font = await document.embedFont(StandardFonts.Helvetica);
    const boldFont = await document.embedFont(StandardFonts.HelveticaBold);

    // Header & Footer
    if (options.headerFooter?.enabled) {
      const hf = options.headerFooter;
      const fontSize = Math.max(7, Math.min(24, hf.fontSize ?? 10));
      const margin = Math.max(12, Math.min(96, hf.marginPt ?? 24));
      const color = hexToRgbColor(hf.colorHex, rgb(0.3, 0.34, 0.42));
      const total = pages.length;

      pages.forEach((page, index) => {
        const { width, height } = page.getSize();
        const pageNum = index + 1;
        const replaceTokens = (template: string) =>
          toAsciiWinAnsiSafe(
            template
              .replace(/\{page\}/gi, String(pageNum))
              .replace(/\{total\}/gi, String(total)),
          );

        if (hf.headerText?.trim()) {
          const text = replaceTokens(hf.headerText);
          const textWidth = font.widthOfTextAtSize(text, fontSize);
          page.drawText(text, {
            x: Math.max(margin, (width - textWidth) / 2),
            y: height - margin,
            size: fontSize,
            font,
            color,
          });
        }

        if (hf.footerText?.trim()) {
          const text = replaceTokens(hf.footerText);
          const textWidth = font.widthOfTextAtSize(text, fontSize);
          page.drawText(text, {
            x: Math.max(margin, (width - textWidth) / 2),
            y: margin - fontSize * 0.3,
            size: fontSize,
            font,
            color,
          });
        }
      });
    }

    // Watermark
    if (options.watermark?.enabled && options.watermark.text.trim()) {
      const wm = options.watermark;
      const text = toAsciiWinAnsiSafe(wm.text);
      if (text) {
        const fontSize = Math.max(12, Math.min(120, wm.fontSize ?? 42));
        const opacity = Math.max(0.05, Math.min(0.95, wm.opacity ?? 0.22));
        const angle = wm.rotationDeg ?? 35;
        const color = hexToRgbColor(wm.colorHex, rgb(0.35, 0.38, 0.46));

        for (const page of pages) {
          const { width, height } = page.getSize();
          const textWidth = boldFont.widthOfTextAtSize(text, fontSize);
          const x = Math.max(24, (width - textWidth * Math.cos((angle * Math.PI) / 180)) / 2);
          const y =
            wm.position === 'top'
              ? height * 0.78
              : wm.position === 'bottom'
                ? height * 0.22
                : height * 0.48;
          page.drawText(text, {
            x,
            y,
            size: fontSize,
            font: boldFont,
            color,
            opacity,
            rotate: degrees(angle),
          });
        }
      }
    }

    // Sticky notes
    for (const note of options.stickyNotes ?? []) {
      const page = pages[note.pageNumber - 1];
      if (!page) continue;
      const { width, height } = page.getSize();
      const boxWidth = Math.min(200, Math.max(120, width * 0.28));
      const cleanComment = toAsciiWinAnsiSafe(note.comment || 'Note');
      const cleanAuthor = toAsciiWinAnsiSafe(note.author || 'Comment');
      const lines = cleanComment.match(/.{1,30}(\s|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [cleanComment];
      const boxHeight = 24 + lines.slice(0, 5).length * 11;
      const x = Math.max(8, Math.min(width - boxWidth - 8, (width * note.xPercent) / 100));
      const y = Math.max(8, Math.min(height - boxHeight - 8, height - (height * note.yPercent) / 100 - boxHeight));
      const accent = hexToRgbColor(note.colorHex, rgb(0.95, 0.76, 0.14));

      page.drawRectangle({
        x,
        y,
        width: boxWidth,
        height: boxHeight,
        color: rgb(1, 0.99, 0.88),
        borderColor: accent,
        borderWidth: 1.5,
      });
      page.drawText(cleanAuthor.slice(0, 28), {
        x: x + 6,
        y: y + boxHeight - 13,
        size: 8.5,
        font: boldFont,
        color: rgb(0.15, 0.18, 0.24),
      });
      lines.slice(0, 5).forEach((line, idx) => {
        page.drawText(line, {
          x: x + 6,
          y: y + boxHeight - 25 - idx * 11,
          size: 8,
          font,
          color: rgb(0.22, 0.25, 0.32),
        });
      });
    }
  }

  throwIfAborted(signal);
  const output = await document.save({ useObjectStreams: true });
  throwIfAborted(signal);
  return output;
}

export function parsePdfPageSelection(input: string, totalPages: number): number[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) throw new Error('This PDF does not contain any pages.');
  if (!input.trim()) throw new Error('Enter at least one page number or range.');
  const selected: number[] = [];
  const seen = new Set<number>();
  for (const raw of input.split(',')) {
    const part = raw.trim();
    const pieces = part.split('-').map((value) => value.trim());
    if (pieces.length > 2 || pieces.some((value) => !/^[0-9]+$/.test(value))) throw new Error('Use page numbers and ranges such as 1-3, 5, 8-9.');
    const start = Number(pieces[0]);
    const end = Number(pieces[1] ?? pieces[0]);
    if (start < 1 || end < start || end > totalPages) throw new Error('Page range "' + part + '" is invalid. Choose pages from 1 to ' + totalPages + '.');
    for (let page = start; page <= end; page += 1) {
      if (!seen.has(page)) { seen.add(page); selected.push(page); if (selected.length > 500) throw new Error('You can extract up to 500 pages at a time.'); }
    }
  }
  return selected;
}

export async function extractPdfStudioPageRange(
  bytes: Uint8Array | ArrayBuffer,
  pageNumbers: number[],
): Promise<Uint8Array> {
  if (pageNumbers.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  const source = await loadEditablePdf(bytes);
  const total = source.getPageCount();
  const zeroBased = pageNumbers.map((num) => {
    if (!Number.isInteger(num) || num < 1 || num > total) {
      throw new Error(`Page ${num} is out of bounds (1–${total}).`);
    }
    return num - 1;
  });
  const target = await PDFDocument.create();
  const copied = await target.copyPages(source, zeroBased);
  copied.forEach((page) => target.addPage(page));
  return target.save({ useObjectStreams: true });
}

export async function optimizePdfStudioBytes(
  bytes: Uint8Array | ArrayBuffer,
  preset: PdfStudioOptimizationPreset,
): Promise<{ bytes: Uint8Array; originalBytes: number; outputBytes: number; deltaPercent: number }> {
  const originalBytes = bytes instanceof Uint8Array ? bytes.byteLength : bytes.byteLength;
  const output = await exportPdfStudioDocument(bytes, { optimization: preset });
  const outputBytes = output.byteLength;
  const deltaPercent =
    originalBytes > 0 ? Math.round(((originalBytes - outputBytes) / originalBytes) * 1000) / 10 : 0;
  return { bytes: output, originalBytes, outputBytes, deltaPercent };
}

export async function extractPdfText(
  bytes: Uint8Array | ArrayBuffer,
  signal?: AbortSignal,
  onProgress?: (page: number, total: number) => void,
): Promise<string> {
  const document = await loadPdfJsDocument(bytes);
  const extracted: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      throwIfAborted(signal);
      const page = await document.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        extracted.push(
          content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
        );
      } finally {
        page.cleanup();
      }
      onProgress?.(pageNumber, document.numPages);
    }
    return extracted.join('\n\n');
  } finally {
    await destroyPdfJsDocument(document);
  }
}

export async function recognizePdfTextDetailed(
  bytes: Uint8Array | ArrayBuffer,
  language: string,
  options: {
    pageNumbers?: number[];
    signal?: AbortSignal;
    onProgress?: (page: number, total: number, message: string) => void;
  } = {},
): Promise<PdfOcrDetailedResult> {
  const { pageNumbers, signal, onProgress } = options;
  throwIfAborted(signal);
  const [{ createWorker }, pdfDocument] = await Promise.all([
    import('tesseract.js'),
    loadPdfJsDocument(bytes),
  ]);
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  let terminated = false;
  const terminateWorker = async () => {
    if (worker && !terminated) {
      terminated = true;
      await worker.terminate();
    }
  };
  const abortHandler = () => {
    void terminateWorker();
  };
  signal?.addEventListener('abort', abortHandler, { once: true });

  try {
    const targetPages =
      pageNumbers && pageNumbers.length > 0
        ? [...new Set(pageNumbers)]
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= pdfDocument.numPages)
            .sort((a, b) => a - b)
        : Array.from({ length: pdfDocument.numPages }, (_, idx) => idx + 1);

    if (targetPages.length === 0) {
      throw new Error('No valid pages selected for OCR.');
    }

    worker = await createWorker(language, undefined, {
      logger: (message) => {
        if (message.status === 'recognizing text') {
          onProgress?.(0, targetPages.length, `Preparing OCR: ${Math.round(message.progress * 100)}%`);
        }
      },
    });
    throwIfAborted(signal);

    const pages: PdfOcrPageResult[] = [];
    for (let idx = 0; idx < targetPages.length; idx += 1) {
      const pageNumber = targetPages[idx];
      throwIfAborted(signal);
      const page = await pdfDocument.getPage(pageNumber);
      const canvas = document.createElement('canvas');
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2, 2200 / Math.max(baseViewport.width, baseViewport.height));
        const viewport = page.getViewport({ scale: Math.max(1, scale) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not create a canvas for OCR.');
        await page.render({ canvasContext: context, viewport, canvas }).promise;
        throwIfAborted(signal);
        const result = await worker.recognize(canvas);
        const confidence =
          typeof result.data.confidence === 'number' && Number.isFinite(result.data.confidence)
            ? Math.round(result.data.confidence * 10) / 10
            : 0;
        pages.push({
          pageNumber,
          text: result.data.text.trim(),
          confidence,
        });
        onProgress?.(
          idx + 1,
          targetPages.length,
          `Recognized page ${pageNumber} (${idx + 1} of ${targetPages.length}).`,
        );
      } finally {
        page.cleanup();
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    const combinedText = pages.map((entry) => entry.text).join('\n\n');
    const averageConfidence =
      pages.length > 0
        ? Math.round((pages.reduce((sum, entry) => sum + entry.confidence, 0) / pages.length) * 10) / 10
        : 0;

    return { pages, combinedText, averageConfidence };
  } finally {
    signal?.removeEventListener('abort', abortHandler);
    await terminateWorker();
    await destroyPdfJsDocument(pdfDocument);
  }
}

export async function recognizePdfText(
  bytes: Uint8Array | ArrayBuffer,
  language: string,
  signal?: AbortSignal,
  onProgress?: (page: number, total: number, message: string) => void,
): Promise<string> {
  const result = await recognizePdfTextDetailed(bytes, language, { signal, onProgress });
  return result.combinedText;
}

/**
 * Embeds edited OCR text as an invisible selectable text layer (opacity 0) on top of
 * the corresponding PDF pages so users can search/copy text in standard PDF viewers.
 */
export async function createSearchablePdfFromOcr(
  bytes: Uint8Array | ArrayBuffer,
  ocrPages: Array<{ pageNumber: number; text: string }>,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal);
  const document = await loadEditablePdf(bytes);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();

  for (const entry of ocrPages) {
    throwIfAborted(signal);
    const page = pages[entry.pageNumber - 1];
    if (!page) continue;
    const clean = toAsciiWinAnsiSafe(entry.text);
    if (!clean) continue;

    const { width, height } = page.getSize();
    const lines = clean.split(/\r?\n/).flatMap((line) => {
      const trimmed = line.trim();
      if (!trimmed) return [];
      return trimmed.match(/.{1,95}(\s|$)/g)?.map((chunk) => chunk.trim()).filter(Boolean) ?? [trimmed];
    });

    const fontSize = 9;
    const step = Math.max(9, Math.min(13, (height - 40) / Math.max(1, lines.length)));
    let y = height - 28;
    for (const line of lines) {
      if (y < 16) break;
      page.drawText(line, {
        x: 20,
        y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: 0.001,
        maxWidth: Math.max(100, width - 40),
      });
      y -= step;
    }
  }

  throwIfAborted(signal);
  return document.save({ useObjectStreams: true });
}

/**
 * Pure pixel-level visual difference engine for comparing two rendered PDF page buffers.
 */
export function computeVisualPixelDiff(
  left: Uint8ClampedArray,
  right: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 28,
): PdfVisualDiffResult {
  const totalPixels = Math.max(0, width * height);
  const diffImageData = new Uint8ClampedArray(totalPixels * 4);
  let changedPixels = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    const idx = i * 4;
    const dr = Math.abs((left[idx] ?? 255) - (right[idx] ?? 255));
    const dg = Math.abs((left[idx + 1] ?? 255) - (right[idx + 1] ?? 255));
    const db = Math.abs((left[idx + 2] ?? 255) - (right[idx + 2] ?? 255));
    if (dr + dg + db > threshold) {
      changedPixels += 1;
      diffImageData[idx] = 225;
      diffImageData[idx + 1] = 29;
      diffImageData[idx + 2] = 72;
      diffImageData[idx + 3] = 215;
    } else {
      const gray = Math.round(((left[idx] ?? 255) + (left[idx + 1] ?? 255) + (left[idx + 2] ?? 255)) / 3);
      const dimmed = Math.min(255, Math.round(gray * 0.45 + 140));
      diffImageData[idx] = dimmed;
      diffImageData[idx + 1] = dimmed;
      diffImageData[idx + 2] = dimmed;
      diffImageData[idx + 3] = 255;
    }
  }

  const diffPercent =
    totalPixels > 0 ? Math.round((changedPixels / totalPixels) * 10_000) / 100 : 0;

  return {
    changedPixels,
    totalPixels,
    diffPercent,
    width,
    height,
    diffImageData,
  };
}
