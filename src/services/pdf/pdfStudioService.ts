import {
  degrees,
  PDFArray,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { inspectPdfSecurity } from './pdfCryptoService';
import { loadPdfJsDocument, destroyPdfJsDocument } from './pdfJsService';
import { compressPdf, type CompressionProfile } from './pdfManipulationService';
import {
  getPageVisualGeometry,
  isWinAnsiEncodable,
  mapVisualPointToPdfPage,
  mapVisualRectToPdfPage,
  renderUnicodeTextToPng,
  toWinAnsiFallback,
} from './pdfRenderHelpers';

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
    }
  | {
      id: string;
      kind: 'external';
      externalDocId: string;
      externalDocName: string;
      sourcePageNumber: number;
      rotationDelta?: number;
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

export type PdfStudioAnnotation =
  | {
      id: string;
      kind: 'highlight';
      /** 1-based page position in the exported page plan. */
      pageNumber: number;
      /** Normalized 0..1 coordinates from top-left of the page. */
      x: number;
      y: number;
      width: number;
      height: number;
      colorHex: string;
      opacity?: number;
    }
  | {
      id: string;
      kind: 'underline' | 'strike';
      pageNumber: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      colorHex: string;
      strokeWidth?: number;
    }
  | {
      id: string;
      kind: 'freehand';
      pageNumber: number;
      /** Normalized 0..1 polyline vertices from top-left of the page. */
      points: Array<{ x: number; y: number }>;
      colorHex: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      id: string;
      kind: 'text';
      pageNumber: number;
      x: number;
      y: number;
      text: string;
      colorHex: string;
      fontSize: number;
    }
  | {
      id: string;
      kind: 'image';
      pageNumber: number;
      x: number;
      y: number;
      width: number;
      height: number;
      imageBytes: Uint8Array;
      imageMimeType: 'image/png' | 'image/jpeg';
      /** Optional browser preview URL (never serialized into PDF). */
      previewDataUrl?: string;
    };

export type PdfStudioOptimizationPreset = CompressionProfile;

export interface PdfStudioExportOptions {
  metadata?: Partial<PdfStudioMetadata>;
  formValues?: Record<string, string>;
  flattenForm?: boolean;
  annotationLayers?: Array<{ pageNumber: number; png: Uint8Array }>;
  annotations?: PdfStudioAnnotation[];
  stickyNotes?: PdfStudioStickyNote[];
  pagePlan?: PdfStudioPagePlanItem[];
  externalDocuments?: Record<string, Uint8Array | ArrayBuffer>;
  headerFooter?: PdfStudioHeaderFooterOptions;
  watermark?: PdfStudioWatermarkOptions;
  optimization?: PdfStudioOptimizationPreset;
  targetSizeKb?: number;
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

function normalizeCommonSymbolsToWinAnsi(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u2022/g, '-')
    .replace(/\u2122/g, '(TM)');
}

function toAsciiWinAnsiSafe(input: string): string {
  return normalizeCommonSymbolsToWinAnsi(input)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function toAsciiWinAnsiMultiline(input: string): string {
  return input
    .split(/\r?\n/)
    .map((line) => toAsciiWinAnsiSafe(line))
    .join('\n')
    .trim();
}

export function analyzeOcrPdfUnicodeCompatibility(
  ocrPages: Array<{ pageNumber: number; text: string }>,
): { hasNonLatinText: boolean; nonLatinCharCount: number } {
  let nonLatinCharCount = 0;
  for (const entry of ocrPages) {
    const normalized = normalizeCommonSymbolsToWinAnsi(entry.text)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '');
    for (let i = 0; i < normalized.length; i += 1) {
      const code = normalized.charCodeAt(i);
      const isControlWhitespace = code === 0x09 || code === 0x0a || code === 0x0d;
      const isWinAnsiRange = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
      if (!isControlWhitespace && !isWinAnsiRange) {
        nonLatinCharCount += 1;
      }
    }
  }
  return {
    hasNonLatinText: nonLatinCharCount > 0,
    nonLatinCharCount,
  };
}

async function loadEditablePdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  const normalized = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (normalized.byteLength === 0) {
    throw new Error('This PDF file is empty (0 bytes). Choose a valid PDF document.');
  }

  try {
    const doc = await PDFDocument.load(normalized, { updateMetadata: false });
    if (doc.getPageCount() === 0) {
      throw new Error('This PDF contains 0 pages and cannot be edited.');
    }
    return doc;
  } catch (error) {
    if (error instanceof Error && /0 pages|empty \(0 bytes\)/i.test(error.message)) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt|password/i.test(message)) {
      const security = await inspectPdfSecurity(normalized);
      if (security.isEncrypted && !security.canUnlockLocally) {
        throw new Error(`This PDF is encrypted. ${security.guidance}`, { cause: error });
      }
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
  const isIdentityPlan =
    !hasCustomPagePlan ||
    !options.pagePlan ||
    (options.pagePlan.length === sourceDoc.getPageCount() &&
      options.pagePlan.every(
        (item, index) =>
          item.kind === 'source' &&
          item.sourcePageNumber === index + 1 &&
          ((item.rotationDelta ?? 0) % 360) === 0,
      ));

  // Apply form values on sourceDoc BEFORE any page rebuild so filled values survive
  // page reordering, rotation, duplication, deletion, or external page insertion.
  const hasFormValues = Boolean(options.formValues && Object.keys(options.formValues).length > 0);
  if (hasFormValues || options.flattenForm) {
    try {
      const form = sourceDoc.getForm();
      if (options.formValues) {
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
      }
      // When rebuilding pages into a new document, pdf-lib copyPages drops interactive
      // AcroForm widgets unless appearances are flattened onto the page streams first.
      if (options.flattenForm || (!isIdentityPlan && hasFormValues)) {
        form.flatten();
      }
    } catch {
      // Ignore documents without an AcroForm dictionary
    }
  }

  let document = sourceDoc;

  if (hasCustomPagePlan && options.pagePlan && !isIdentityPlan) {
    const rebuilt = await PDFDocument.create();
    const loadedExternals = new Map<string, PDFDocument>();

    for (const planItem of options.pagePlan) {
      throwIfAborted(signal);
      if (planItem.kind === 'blank') {
        rebuilt.addPage([
          Math.max(72, Math.min(4000, planItem.width || 595)),
          Math.max(72, Math.min(4000, planItem.height || 842)),
        ]);
      } else if (planItem.kind === 'external') {
        let extDoc = loadedExternals.get(planItem.externalDocId);
        if (!extDoc) {
          const rawExt = options.externalDocuments?.[planItem.externalDocId];
          if (!rawExt) {
            throw new Error(`Inserted PDF "${planItem.externalDocName}" is no longer available in memory.`);
          }
          extDoc = await loadEditablePdf(rawExt);
          loadedExternals.set(planItem.externalDocId, extDoc);
        }
        const extIndex = planItem.sourcePageNumber - 1;
        if (extIndex < 0 || extIndex >= extDoc.getPageCount()) {
          throw new Error(
            `Page ${planItem.sourcePageNumber} does not exist in "${planItem.externalDocName}".`,
          );
        }
        const [copied] = await rebuilt.copyPages(extDoc, [extIndex]);
        const delta = ((planItem.rotationDelta ?? 0) % 360 + 360) % 360;
        if (delta !== 0) {
          copied.setRotation(degrees((copied.getRotation().angle + delta) % 360));
        }
        rebuilt.addPage(copied);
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
    const geom = getPageVisualGeometry(page);
    const vx = (geom.visualWidth * left) / 100;
    const vyTop = (geom.visualHeight * top) / 100;
    const vw = (geom.visualWidth * widthRatio) / 100;
    const vh = (geom.visualHeight * heightRatio) / 100;
    const vyBottom = geom.visualHeight - vyTop - vh;

    if (geom.rotation === 90) {
      page.setCropBox(geom.cropX + vyTop, geom.cropY + vx, vh, vw);
    } else if (geom.rotation === 180) {
      page.setCropBox(geom.cropX + geom.cropWidth - (vx + vw), geom.cropY + vyTop, vw, vh);
    } else if (geom.rotation === 270) {
      page.setCropBox(
        geom.cropX + geom.cropWidth - (vyTop + vh),
        geom.cropY + geom.cropHeight - (vx + vw),
        vh,
        vw,
      );
    } else {
      page.setCropBox(geom.cropX + vx, geom.cropY + vyBottom, vw, vh);
    }
  }

  for (const layer of options.annotationLayers ?? []) {
    throwIfAborted(signal);
    if (!layer.png.length) continue;
    const page = pages[layer.pageNumber - 1];
    if (!page) continue;
    const image = await document.embedPng(layer.png);
    const geom = getPageVisualGeometry(page);
    const mapped = mapVisualRectToPdfPage(geom, 0, 0, geom.visualWidth, geom.visualHeight);
    page.drawImage(image, {
      x: mapped.x,
      y: mapped.y,
      width: mapped.width,
      height: mapped.height,
      rotate: mapped.rotate,
    });
  }

  const hasTextAnnotation = Boolean(options.annotations?.some((item) => item.kind === 'text'));
  const needsFont =
    hasTextAnnotation ||
    Boolean(options.headerFooter?.enabled) ||
    Boolean(options.watermark?.enabled && options.watermark.text.trim()) ||
    Boolean(options.stickyNotes && options.stickyNotes.length > 0);

  const font = needsFont ? await document.embedFont(StandardFonts.Helvetica) : null;
  const boldFont = needsFont ? await document.embedFont(StandardFonts.HelveticaBold) : null;

  // Structured editable vector & image annotations (normalized 0..1 top-left coordinates)
  for (const annotation of options.annotations ?? []) {
    throwIfAborted(signal);
    const page = pages[annotation.pageNumber - 1];
    if (!page) continue;
    const geom = getPageVisualGeometry(page);
    const width = geom.visualWidth;
    const height = geom.visualHeight;

    if (annotation.kind === 'highlight') {
      const rectX = Math.max(0, Math.min(width, annotation.x * width));
      const rectW = Math.max(2, Math.min(width - rectX, annotation.width * width));
      const rectH = Math.max(4, Math.min(height, annotation.height * height));
      const rectYTop = Math.max(0, Math.min(height - rectH, annotation.y * height));
      const mapped = mapVisualRectToPdfPage(geom, rectX, rectYTop, rectW, rectH);
      page.drawRectangle({
        x: mapped.x,
        y: mapped.y,
        width: mapped.width,
        height: mapped.height,
        rotate: mapped.rotate,
        color: hexToRgbColor(annotation.colorHex, rgb(0.98, 0.8, 0.08)),
        opacity: Math.max(0.1, Math.min(0.85, annotation.opacity ?? 0.35)),
      });
    } else if (annotation.kind === 'underline' || annotation.kind === 'strike') {
      const p1 = mapVisualPointToPdfPage(
        geom,
        Math.max(0, Math.min(width, annotation.x1 * width)),
        Math.max(0, Math.min(height, annotation.y1 * height)),
      );
      const p2 = mapVisualPointToPdfPage(
        geom,
        Math.max(0, Math.min(width, annotation.x2 * width)),
        Math.max(0, Math.min(height, annotation.y1 * height)),
      );
      page.drawLine({
        start: p1,
        end: p2,
        thickness: Math.max(1, Math.min(12, annotation.strokeWidth ?? 2.2)),
        color: hexToRgbColor(annotation.colorHex, rgb(0.85, 0.15, 0.2)),
      });
    } else if (annotation.kind === 'freehand') {
      if (annotation.points.length < 2) continue;
      const strokeColor = hexToRgbColor(annotation.colorHex, rgb(0.15, 0.25, 0.85));
      const thickness = Math.max(1, Math.min(16, annotation.strokeWidth ?? 2.5));
      const opacity = Math.max(0.1, Math.min(1, annotation.opacity ?? 1));
      for (let i = 1; i < annotation.points.length; i += 1) {
        const prev = annotation.points[i - 1];
        const curr = annotation.points[i];
        page.drawLine({
          start: mapVisualPointToPdfPage(
            geom,
            Math.max(0, Math.min(width, prev.x * width)),
            Math.max(0, Math.min(height, prev.y * height)),
          ),
          end: mapVisualPointToPdfPage(
            geom,
            Math.max(0, Math.min(width, curr.x * width)),
            Math.max(0, Math.min(height, curr.y * height)),
          ),
          thickness,
          color: strokeColor,
          opacity,
        });
      }
    } else if (annotation.kind === 'text' && font) {
      const rawText = annotation.text.trim();
      if (!rawText) continue;
      const size = Math.max(8, Math.min(72, annotation.fontSize || 16));
      const colorHex = annotation.colorHex || '#1a1f33';
      const vx = Math.max(4, Math.min(width - 20, annotation.x * width));
      const vyTop = Math.max(2, Math.min(height - size - 4, annotation.y * height));

      if (!isWinAnsiEncodable(rawText)) {
        const rendered = await renderUnicodeTextToPng(rawText, {
          fontSizePt: size,
          colorHex,
          fontWeight: 'normal',
          paddingPt: 2,
        });
        if (rendered) {
          const maxW = Math.max(24, width - vx - 4);
          const scale = rendered.widthPt > maxW ? maxW / rendered.widthPt : 1;
          const drawW = rendered.widthPt * scale;
          const drawH = rendered.heightPt * scale;
          const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, drawW, drawH);
          const pngImg = await document.embedPng(rendered.pngBytes);
          page.drawImage(pngImg, {
            x: mapped.x,
            y: mapped.y,
            width: mapped.width,
            height: mapped.height,
            rotate: mapped.rotate,
          });
          continue;
        }
      }

      const safeText = isWinAnsiEncodable(rawText)
        ? rawText
        : toAsciiWinAnsiSafe(rawText) || toWinAnsiFallback(rawText);
      if (!safeText) continue;
      const textW = Math.min(Math.max(60, width - vx - 8), font.widthOfTextAtSize(safeText, size));
      const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, textW, size);
      page.drawText(safeText, {
        x: mapped.x,
        y: mapped.y,
        size,
        font,
        color: hexToRgbColor(annotation.colorHex, rgb(0.1, 0.12, 0.2)),
        maxWidth: Math.max(60, width - vx - 8),
        rotate: mapped.rotate,
      });
    } else if (annotation.kind === 'image' && annotation.imageBytes.length > 0) {
      const embedded =
        annotation.imageMimeType === 'image/jpeg'
          ? await document.embedJpg(annotation.imageBytes)
          : await document.embedPng(annotation.imageBytes);
      const drawW = Math.max(12, Math.min(width, annotation.width * width));
      const drawH = Math.max(12, Math.min(height, annotation.height * height));
      const drawX = Math.max(0, Math.min(width - drawW, annotation.x * width));
      const drawYTop = Math.max(0, Math.min(height - drawH, annotation.y * height));
      const mapped = mapVisualRectToPdfPage(geom, drawX, drawYTop, drawW, drawH);
      page.drawImage(embedded, {
        x: mapped.x,
        y: mapped.y,
        width: mapped.width,
        height: mapped.height,
        rotate: mapped.rotate,
      });
    }
  }

  if (needsFont && font && boldFont) {
    // Header & Footer
    if (options.headerFooter?.enabled) {
      const hf = options.headerFooter;
      const fontSize = Math.max(7, Math.min(24, hf.fontSize ?? 10));
      const margin = Math.max(12, Math.min(96, hf.marginPt ?? 24));
      const colorHex = hf.colorHex || '#4d576b';
      const color = hexToRgbColor(hf.colorHex, rgb(0.3, 0.34, 0.42));
      const total = pages.length;

      for (let index = 0; index < pages.length; index += 1) {
        const page = pages[index];
        const geom = getPageVisualGeometry(page);
        const width = geom.visualWidth;
        const height = geom.visualHeight;
        const pageNum = index + 1;
        const expandTokens = (template: string) =>
          template.replace(/\{page\}/gi, String(pageNum)).replace(/\{total\}/gi, String(total));

        const drawHeaderFooterText = async (rawTemplate: string, isHeader: boolean) => {
          const expanded = expandTokens(rawTemplate).trim();
          if (!expanded) return;

          if (!isWinAnsiEncodable(expanded)) {
            const rendered = await renderUnicodeTextToPng(expanded, {
              fontSizePt: fontSize,
              colorHex,
              fontWeight: 'normal',
              paddingPt: 2,
            });
            if (rendered) {
              const vx = Math.max(margin, (width - rendered.widthPt) / 2);
              const vyTop = isHeader
                ? Math.max(4, margin - rendered.heightPt * 0.8)
                : Math.max(4, height - margin - rendered.heightPt * 0.5);
              const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, rendered.widthPt, rendered.heightPt);
              const pngImg = await document.embedPng(rendered.pngBytes);
              page.drawImage(pngImg, {
                x: mapped.x,
                y: mapped.y,
                width: mapped.width,
                height: mapped.height,
                rotate: mapped.rotate,
              });
              return;
            }
          }

          const text = isWinAnsiEncodable(expanded)
            ? expanded
            : toAsciiWinAnsiSafe(expanded) || toWinAnsiFallback(expanded);
          if (!text) return;
          const textWidth = font.widthOfTextAtSize(text, fontSize);
          const vx = Math.max(margin, (width - textWidth) / 2);
          const vyTop = isHeader
            ? Math.max(4, margin - fontSize)
            : Math.max(4, height - margin - fontSize * 0.7);
          const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, textWidth, fontSize);
          page.drawText(text, {
            x: mapped.x,
            y: mapped.y,
            size: fontSize,
            font,
            color,
            rotate: mapped.rotate,
          });
        };

        if (hf.headerText?.trim()) {
          await drawHeaderFooterText(hf.headerText, true);
        }
        if (hf.footerText?.trim()) {
          await drawHeaderFooterText(hf.footerText, false);
        }
      }
    }

    // Watermark
    if (options.watermark?.enabled && options.watermark.text.trim()) {
      const wm = options.watermark;
      const rawText = wm.text.trim();
      const fontSize = Math.max(12, Math.min(120, wm.fontSize ?? 42));
      const opacity = Math.max(0.05, Math.min(0.95, wm.opacity ?? 0.22));
      const angle = wm.rotationDeg ?? 35;
      const colorHex = wm.colorHex || '#596175';
      const color = hexToRgbColor(wm.colorHex, rgb(0.35, 0.38, 0.46));

      let unicodeWm: { image: Awaited<ReturnType<typeof document.embedPng>>; widthPt: number; heightPt: number } | null =
        null;
      if (!isWinAnsiEncodable(rawText)) {
        const rendered = await renderUnicodeTextToPng(rawText, {
          fontSizePt: fontSize,
          colorHex,
          fontWeight: 'bold',
          paddingPt: 4,
        });
        if (rendered) {
          unicodeWm = {
            image: await document.embedPng(rendered.pngBytes),
            widthPt: rendered.widthPt,
            heightPt: rendered.heightPt,
          };
        }
      }

      const text = isWinAnsiEncodable(rawText)
        ? rawText
        : toAsciiWinAnsiSafe(rawText) || toWinAnsiFallback(rawText);

      if (unicodeWm || text) {
        for (const page of pages) {
          const geom = getPageVisualGeometry(page);
          const width = geom.visualWidth;
          const height = geom.visualHeight;
          const itemW = unicodeWm ? unicodeWm.widthPt : boldFont.widthOfTextAtSize(text, fontSize);
          const itemH = unicodeWm ? unicodeWm.heightPt : fontSize;
          const vx = Math.max(24, (width - itemW * Math.cos((angle * Math.PI) / 180)) / 2);
          const vyTop =
            wm.position === 'top'
              ? height * 0.22 - itemH / 2
              : wm.position === 'bottom'
                ? height * 0.78 - itemH / 2
                : height * 0.52 - itemH / 2;
          const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, itemW, itemH, angle);
          if (unicodeWm) {
            page.drawImage(unicodeWm.image, {
              x: mapped.x,
              y: mapped.y,
              width: mapped.width,
              height: mapped.height,
              opacity,
              rotate: mapped.rotate,
            });
          } else {
            page.drawText(text, {
              x: mapped.x,
              y: mapped.y,
              size: fontSize,
              font: boldFont,
              color,
              opacity,
              rotate: mapped.rotate,
            });
          }
        }
      }
    }

    // Sticky notes
    for (const note of options.stickyNotes ?? []) {
      const page = pages[note.pageNumber - 1];
      if (!page) continue;
      const geom = getPageVisualGeometry(page);
      const width = geom.visualWidth;
      const height = geom.visualHeight;
      const boxWidth = Math.min(200, Math.max(120, width * 0.28));
      const rawComment = (note.comment || 'Note').trim();
      const rawAuthor = (note.author || 'Comment').trim();
      const hasUnicode = !isWinAnsiEncodable(rawComment) || !isWinAnsiEncodable(rawAuthor);

      const cleanComment = isWinAnsiEncodable(rawComment) ? rawComment : toAsciiWinAnsiSafe(rawComment) || toWinAnsiFallback(rawComment);
      const cleanAuthor = isWinAnsiEncodable(rawAuthor) ? rawAuthor : toAsciiWinAnsiSafe(rawAuthor) || toWinAnsiFallback(rawAuthor);
      const lines = cleanComment.match(/.{1,30}(\s|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [cleanComment];
      const unicodeLines = (rawComment.match(/.{1,26}(\s|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [rawComment]).slice(0, 5);
      const boxHeight = 24 + (hasUnicode ? unicodeLines.length : lines.slice(0, 5).length) * 11;
      const xPct = Number.isFinite(note.xPercent) ? note.xPercent : 10;
      const yPct = Number.isFinite(note.yPercent) ? note.yPercent : 10;
      const vx = Math.max(8, Math.min(width - boxWidth - 8, (width * xPct) / 100));
      const vyTop = Math.max(8, Math.min(height - boxHeight - 8, (height * yPct) / 100));
      const accent = hexToRgbColor(note.colorHex, rgb(0.95, 0.76, 0.14));

      const boxMapped = mapVisualRectToPdfPage(geom, vx, vyTop, boxWidth, boxHeight);
      page.drawRectangle({
        x: boxMapped.x,
        y: boxMapped.y,
        width: boxMapped.width,
        height: boxMapped.height,
        rotate: boxMapped.rotate,
        color: rgb(1, 0.99, 0.88),
        borderColor: accent,
        borderWidth: 1.5,
      });

      if (hasUnicode) {
        let renderedAnyUnicode = false;
        const authorPng = await renderUnicodeTextToPng(rawAuthor.slice(0, 28), {
          fontSizePt: 8.5,
          colorHex: '#262e3d',
          fontWeight: 'bold',
          paddingPt: 1,
        });
        if (authorPng) {
          renderedAnyUnicode = true;
          const maxW = boxWidth - 12;
          const s = authorPng.widthPt > maxW ? maxW / authorPng.widthPt : 1;
          const am = mapVisualRectToPdfPage(geom, vx + 6, vyTop + 5, authorPng.widthPt * s, authorPng.heightPt * s);
          page.drawImage(await document.embedPng(authorPng.pngBytes), {
            x: am.x,
            y: am.y,
            width: am.width,
            height: am.height,
            rotate: am.rotate,
          });
        }
        for (let idx = 0; idx < unicodeLines.length; idx += 1) {
          const linePng = await renderUnicodeTextToPng(unicodeLines[idx], {
            fontSizePt: 8,
            colorHex: '#384052',
            fontWeight: 'normal',
            paddingPt: 1,
          });
          if (!linePng) continue;
          renderedAnyUnicode = true;
          const maxW = boxWidth - 12;
          const s = linePng.widthPt > maxW ? maxW / linePng.widthPt : 1;
          const cm = mapVisualRectToPdfPage(geom, vx + 6, vyTop + 19 + idx * 11, linePng.widthPt * s, linePng.heightPt * s);
          page.drawImage(await document.embedPng(linePng.pngBytes), {
            x: cm.x,
            y: cm.y,
            width: cm.width,
            height: cm.height,
            rotate: cm.rotate,
          });
        }
        if (renderedAnyUnicode) continue;
      }

      const authorText = cleanAuthor.slice(0, 28);
      const authorMapped = mapVisualRectToPdfPage(
        geom,
        vx + 6,
        vyTop + 4,
        boldFont.widthOfTextAtSize(authorText, 8.5),
        8.5,
      );
      page.drawText(authorText, {
        x: authorMapped.x,
        y: authorMapped.y,
        size: 8.5,
        font: boldFont,
        color: rgb(0.15, 0.18, 0.24),
        rotate: authorMapped.rotate,
      });
      lines.slice(0, 5).forEach((line, idx) => {
        if (!line) return;
        const lineMapped = mapVisualRectToPdfPage(
          geom,
          vx + 6,
          vyTop + 16 + idx * 11,
          font.widthOfTextAtSize(line, 8),
          8,
        );
        page.drawText(line, {
          x: lineMapped.x,
          y: lineMapped.y,
          size: 8,
          font,
          color: rgb(0.22, 0.25, 0.32),
          rotate: lineMapped.rotate,
        });
      });
    }
  }

  throwIfAborted(signal);
  let output = await document.save({ useObjectStreams: true, objectsPerTick: 100 });
  throwIfAborted(signal);

  if (
    options.optimization === 'balanced-raster' ||
    options.optimization === 'extreme-raster' ||
    options.optimization === 'target-kb'
  ) {
    const compressed = await compressPdf(output, options.optimization, undefined, signal, {
      targetSizeKb: options.targetSizeKb,
    });
    output = compressed.bytes;
  }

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

export function createInitialPagePlan(pageCount: number): PdfStudioPagePlanItem[] {
  const safeCount = Math.max(0, Math.floor(pageCount));
  return Array.from({ length: safeCount }, (_, index) => ({
    id: `studio-page-${index + 1}`,
    kind: 'source' as const,
    sourcePageNumber: index + 1,
    rotationDelta: 0,
  }));
}

export function reorderPagePlan(
  plan: PdfStudioPagePlanItem[],
  fromIndex: number,
  toIndex: number,
): PdfStudioPagePlanItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= plan.length ||
    toIndex >= plan.length ||
    fromIndex === toIndex
  ) {
    return plan;
  }
  const next = [...plan];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Remaps 1-based visual page numbers on annotations and sticky notes so they stay
 * attached to their logical page whenever the page plan is reordered, deleted,
 * duplicated, or has blank/external pages inserted.
 */
export function remapPageNumbersForPlanChange<T extends { pageNumber: number }>(
  prevPlan: PdfStudioPagePlanItem[],
  nextPlan: PdfStudioPagePlanItem[],
  items: T[],
): T[] {
  if (items.length === 0) return items;
  const nextIndexById = new Map<string, number>();
  nextPlan.forEach((planItem, idx) => {
    nextIndexById.set(planItem.id, idx + 1);
  });

  const remapped: T[] = [];
  for (const item of items) {
    const prevPlanItem = prevPlan[item.pageNumber - 1];
    if (!prevPlanItem) continue;
    const newPageNumber = nextIndexById.get(prevPlanItem.id);
    if (newPageNumber === undefined) {
      // Page was deleted from the plan
      continue;
    }
    if (newPageNumber === item.pageNumber) {
      remapped.push(item);
    } else {
      remapped.push({ ...item, pageNumber: newPageNumber });
    }
  }
  return remapped;
}

export function rotatePagePlanItems(
  plan: PdfStudioPagePlanItem[],
  selectedIds: Iterable<string>,
  deltaDegrees: number,
): PdfStudioPagePlanItem[] {
  const targetSet = new Set(selectedIds);
  if (targetSet.size === 0) return plan;
  return plan.map((item) => {
    if (!targetSet.has(item.id) || item.kind === 'blank') return item;
    return {
      ...item,
      rotationDelta: (((item.rotationDelta ?? 0) + deltaDegrees) % 360 + 360) % 360,
    };
  });
}

export function deletePagePlanItems(
  plan: PdfStudioPagePlanItem[],
  selectedIds: Iterable<string>,
): PdfStudioPagePlanItem[] {
  const targetSet = new Set(selectedIds);
  if (targetSet.size === 0) return plan;
  const remaining = plan.filter((item) => !targetSet.has(item.id));
  if (remaining.length === 0) {
    throw new Error('A PDF must retain at least one page.');
  }
  return remaining;
}

export function duplicatePagePlanItems(
  plan: PdfStudioPagePlanItem[],
  selectedIds: Iterable<string>,
  createId: () => string,
): PdfStudioPagePlanItem[] {
  const targetSet = new Set(selectedIds);
  if (targetSet.size === 0) return plan;
  const next: PdfStudioPagePlanItem[] = [];
  for (const item of plan) {
    next.push(item);
    if (targetSet.has(item.id)) {
      next.push({ ...item, id: createId() });
    }
  }
  return next;
}

export function insertBlankPageInPlan(
  plan: PdfStudioPagePlanItem[],
  afterIndex: number,
  id: string,
  width = 595,
  height = 842,
): PdfStudioPagePlanItem[] {
  const clampedIndex = Math.max(-1, Math.min(plan.length - 1, afterIndex));
  const next = [...plan];
  next.splice(clampedIndex + 1, 0, { id, kind: 'blank', width, height });
  return next;
}

export function insertExternalPagesInPlan(
  plan: PdfStudioPagePlanItem[],
  afterIndex: number,
  externalDocId: string,
  externalDocName: string,
  pageCount: number,
  createId: () => string,
): PdfStudioPagePlanItem[] {
  const safeCount = Math.max(0, Math.floor(pageCount));
  if (safeCount === 0) return plan;
  const clampedIndex = Math.max(-1, Math.min(plan.length - 1, afterIndex));
  const inserted: PdfStudioPagePlanItem[] = Array.from({ length: safeCount }, (_, idx) => ({
    id: createId(),
    kind: 'external' as const,
    externalDocId,
    externalDocName,
    sourcePageNumber: idx + 1,
    rotationDelta: 0,
  }));
  const next = [...plan];
  next.splice(clampedIndex + 1, 0, ...inserted);
  return next;
}

export function selectPlanIdsByRange(plan: PdfStudioPagePlanItem[], rangeInput: string): string[] {
  const positions = parsePdfPageSelection(rangeInput, plan.length);
  return positions.map((pos) => plan[pos - 1].id);
}

export interface PagePlanChangeSummary {
  originalCount: number;
  outputCount: number;
  blankCount: number;
  externalCount: number;
  rotatedCount: number;
  reordered: boolean;
  hasChanges: boolean;
}

export function summarizePagePlanChanges(
  originalPageCount: number,
  plan: PdfStudioPagePlanItem[],
): PagePlanChangeSummary {
  let blankCount = 0;
  let externalCount = 0;
  let rotatedCount = 0;
  let reordered = false;

  plan.forEach((item, index) => {
    if (item.kind === 'blank') {
      blankCount += 1;
    } else if (item.kind === 'external') {
      externalCount += 1;
      if (((item.rotationDelta ?? 0) % 360) !== 0) rotatedCount += 1;
    } else {
      if (((item.rotationDelta ?? 0) % 360) !== 0) rotatedCount += 1;
      if (item.sourcePageNumber !== index + 1) reordered = true;
    }
  });

  const hasChanges =
    plan.length !== originalPageCount ||
    blankCount > 0 ||
    externalCount > 0 ||
    rotatedCount > 0 ||
    reordered;

  return {
    originalCount: originalPageCount,
    outputCount: plan.length,
    blankCount,
    externalCount,
    rotatedCount,
    reordered,
    hasChanges,
  };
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

export async function extractPdfStudioPagePlan(
  sourceBytes: Uint8Array | ArrayBuffer,
  selectedPlanItems: PdfStudioPagePlanItem[],
  externalDocuments?: Record<string, Uint8Array | ArrayBuffer>,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (selectedPlanItems.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  return exportPdfStudioDocument(
    sourceBytes,
    { pagePlan: selectedPlanItems, externalDocuments },
    signal,
  );
}

export async function optimizePdfStudioBytes(
  bytes: Uint8Array | ArrayBuffer,
  preset: PdfStudioOptimizationPreset,
  options?: { targetSizeKb?: number; signal?: AbortSignal },
): Promise<{
  bytes: Uint8Array;
  originalBytes: number;
  outputBytes: number;
  deltaPercent: number;
  reduced: boolean;
  rasterized: boolean;
  explanation: string;
  targetMet?: boolean;
}> {
  const normalized = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const result = await compressPdf(normalized, preset, undefined, options?.signal, {
    targetSizeKb: options?.targetSizeKb,
  });
  return {
    bytes: result.bytes,
    originalBytes: result.originalSize,
    outputBytes: result.outputSize,
    deltaPercent: result.percentReduction,
    reduced: result.reduced,
    rasterized: Boolean(result.rasterized),
    explanation: result.explanation,
    targetMet: result.targetMet,
  };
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
  const unicodeCheck = analyzeOcrPdfUnicodeCompatibility(ocrPages);

  for (const entry of ocrPages) {
    throwIfAborted(signal);
    const page = pages[entry.pageNumber - 1];
    if (!page) continue;

    // 1. Embed WinAnsi-compatible invisible selectable text layer preserving line breaks
    const clean = toAsciiWinAnsiMultiline(entry.text);
    if (clean) {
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

    // 2. For non-Latin scripts (e.g. Hindi, Japanese, Telugu, CJK, Arabic), preserve the full
    // unmodified UTF-16BE Unicode OCR text as a searchable PDF page Text annotation so viewers
    // can search and copy it without Type-1 WinAnsi character loss.
    if (unicodeCheck.hasNonLatinText && entry.text.trim()) {
      const annotDict = document.context.obj({
        Type: PDFName.of('Annot'),
        Subtype: PDFName.of('Text'),
        Rect: [0, 0, 1, 1],
        Contents: PDFHexString.fromText(entry.text.trim()),
        T: PDFHexString.fromText(`OCR Page ${entry.pageNumber}`),
        F: 2, // Hidden flag so it does not clutter visual layout while remaining searchable/accessible
      });
      const annotRef = document.context.register(annotDict);
      const existingAnnots = page.node.lookup(PDFName.of('Annots'));
      if (existingAnnots instanceof PDFArray) {
        existingAnnots.push(annotRef);
      } else {
        page.node.set(PDFName.of('Annots'), document.context.obj([annotRef]));
      }
    }
  }

  // 3. Also attach the full UTF-8 OCR transcript when non-Latin characters are present
  if (unicodeCheck.hasNonLatinText) {
    const fullUtf8Transcript = ocrPages
      .filter((entry) => entry.text.trim())
      .map((entry) => `--- Page ${entry.pageNumber} ---\n${entry.text.trim()}`)
      .join('\n\n');
    if (fullUtf8Transcript) {
      const encodedBytes = Uint8Array.from(new TextEncoder().encode(fullUtf8Transcript));
      await document.attach(encodedBytes, 'ocr-text-utf8.txt', {
        mimeType: 'text/plain; charset=utf-8',
        description: 'Full UTF-8 OCR recognized text (preserves non-Latin scripts)',
      });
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
