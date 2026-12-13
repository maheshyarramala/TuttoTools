import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { ProcessingProgress } from '../../types/engine';
import { generateOutputFilename } from '../fileService';
import { inspectPdfSecurity } from './pdfCryptoService';
import { hexToRgbNormalized, type ParsedRangeGroup } from './pdfPageRange';

export interface PdfMetadataInfo {
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
  creator: string | null;
  producer: string | null;
  creationDate: string | null;
  modificationDate: string | null;
  pageCount: number;
  pages: Array<{
    pageNumber: number;
    widthPt: number;
    heightPt: number;
    rotation: number;
  }>;
  isEncrypted: boolean;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation was cancelled.', 'AbortError');
  }
}

async function loadEditablePdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  const normalized = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (normalized.byteLength === 0) {
    throw new Error('This PDF file is empty (0 bytes). Choose a valid PDF document.');
  }

  try {
    const doc = await PDFDocument.load(normalized, { updateMetadata: false });
    const hasRoot =
      Boolean(doc.context.trailerInfo.Root) &&
      doc.context.enumerateIndirectObjects().length > 0;
    if (!hasRoot) {
      throw new Error(
        'Unable to parse this PDF. The file may be corrupted or use an unsupported PDF structure.',
      );
    }
    if (doc.getPageCount() === 0) {
      throw new Error('This PDF contains 0 pages and cannot be processed.');
    }
    return doc;
  } catch (error) {
    if (error instanceof Error && /0 pages|empty \(0 bytes\)/i.test(error.message)) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypted/i.test(message)) {
      const security = await inspectPdfSecurity(normalized);
      if (security.isEncrypted && !security.canUnlockLocally) {
        throw new Error(security.guidance, { cause: error });
      }
      throw new Error(
        'This PDF is password-protected or encrypted. Unlock it first with the PDF Protection & Unlocking tool (or unlock inline in PDF Studio).',
        { cause: error },
      );
    }
    throw new Error(
      'Unable to parse this PDF. The file may be corrupted or use an unsupported PDF structure.',
      { cause: error },
    );
  }
}

export async function getPdfPageCount(bytes: Uint8Array | ArrayBuffer): Promise<number> {
  const doc = await loadEditablePdf(bytes);
  return doc.getPageCount();
}

export async function inspectPdfMetadata(
  bytes: Uint8Array | ArrayBuffer,
): Promise<PdfMetadataInfo> {
  let doc: PDFDocument;
  let isEncrypted = false;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypted/i.test(message)) {
      isEncrypted = true;
      doc = await PDFDocument.load(bytes, {
        ignoreEncryption: true,
        updateMetadata: false,
      });
    } else {
      throw new Error('Could not read PDF metadata. The file may be corrupted.', { cause: error });
    }
  }

  const rawPages = doc.getPages();
  const pages = rawPages.map((page, index) => {
    const { width, height } = page.getSize();
    return {
      pageNumber: index + 1,
      widthPt: Math.round(width * 10) / 10,
      heightPt: Math.round(height * 10) / 10,
      rotation: page.getRotation().angle,
    };
  });

  const safeDate = (fn: () => Date | undefined): string | null => {
    try {
      const value = fn();
      return value && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
    } catch {
      return null;
    }
  };

  return {
    title: doc.getTitle() ?? null,
    author: doc.getAuthor() ?? null,
    subject: doc.getSubject() ?? null,
    keywords: doc.getKeywords() ?? null,
    creator: doc.getCreator() ?? null,
    producer: doc.getProducer() ?? null,
    creationDate: safeDate(() => doc.getCreationDate()),
    modificationDate: safeDate(() => doc.getModificationDate()),
    pageCount: doc.getPageCount(),
    pages,
    isEncrypted,
  };
}

export interface MergePdfsOptions {
  /** Insert an A4 blank separator page between each merged source PDF. */
  insertBlankBetweenFiles?: boolean;
}

/**
 * Tool 1: Merge multiple PDFs in exact selected order.
 */
export async function mergePdfs(
  sources: Array<{ name: string; bytes: Uint8Array }>,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  options?: MergePdfsOptions,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (sources.length < 2) {
    throw new Error('Select at least two PDF files to merge.');
  }

  const merged = await PDFDocument.create();
  let totalPages = 0;

  for (let i = 0; i < sources.length; i += 1) {
    throwIfAborted(signal);
    const source = sources[i];
    onProgress?.({
      percent: Math.round((i / sources.length) * 85),
      message: `Reading "${source.name}" (${i + 1} of ${sources.length})...`,
    });

    const srcDoc = await loadEditablePdf(source.bytes);
    const copiedPages = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copiedPages) {
      merged.addPage(page);
      totalPages += 1;
    }

    if (options?.insertBlankBetweenFiles && i < sources.length - 1) {
      const lastPage = copiedPages[copiedPages.length - 1];
      const { width, height } = lastPage ? lastPage.getSize() : { width: 595, height: 842 };
      merged.addPage([width, height]);
      totalPages += 1;
    }
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 92, message: 'Writing merged PDF document...' });
  const bytes = await merged.save({ useObjectStreams: true, objectsPerTick: 100 });
  onProgress?.({ percent: 100, message: `Merged ${totalPages} pages successfully.` });
  return { bytes, pageCount: totalPages };
}

/**
 * Tool 2: Split a single PDF into one or more PDF files by page range groups.
 */
export async function splitPdf(
  sourceBytes: Uint8Array,
  groups: ParsedRangeGroup[],
  baseFileName: string,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<Array<{ fileName: string; label: string; bytes: Uint8Array; pageCount: number }>> {
  if (groups.length === 0) {
    throw new Error('Provide at least one valid page or range to split.');
  }

  const srcDoc = await loadEditablePdf(sourceBytes);
  const totalPages = srcDoc.getPageCount();
  const results: Array<{ fileName: string; label: string; bytes: Uint8Array; pageCount: number }> = [];

  for (let i = 0; i < groups.length; i += 1) {
    throwIfAborted(signal);
    const group = groups[i];
    onProgress?.({
      percent: Math.round((i / groups.length) * 90),
      message: `Exporting split part ${i + 1} of ${groups.length}...`,
    });

    const indices = group.pages.map((p) => {
      if (p < 1 || p > totalPages) {
        throw new Error(`Page ${p} is out of bounds for this ${totalPages}-page PDF.`);
      }
      return p - 1;
    });

    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(srcDoc, indices);
    for (const page of copied) {
      outDoc.addPage(page);
    }
    const bytes = await outDoc.save({ useObjectStreams: true });
    results.push({
      fileName: generateOutputFilename(baseFileName, group.label, '.pdf'),
      label: `Split (${group.label})`,
      bytes,
      pageCount: indices.length,
    });
  }

  onProgress?.({ percent: 100, message: `Created ${results.length} split PDF file(s).` });
  return results;
}

export type CompressionProfile =
  | 'standard'
  | 'strip-metadata'
  | 'balanced-raster'
  | 'extreme-raster'
  | 'target-kb';

export interface PdfCompressionOptions {
  /** Target output size in KB when profile === 'target-kb'. */
  targetSizeKb?: number;
  /** Optional JPEG quality (0.35 to 0.95) for balanced-raster / extreme-raster profiles. */
  imageQuality?: number;
}

export interface PdfCompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  outputSize: number;
  savedBytes: number;
  percentReduction: number;
  reduced: boolean;
  pageCount: number;
  explanation: string;
  rasterized?: boolean;
  targetSizeKb?: number;
  targetMet?: boolean;
}

async function rebuildLosslessPdf(
  sourceBytes: Uint8Array,
  stripMetadata: boolean,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  throwIfAborted(signal);
  onProgress?.({ percent: 20, message: 'Inspecting PDF structure...' });
  const srcDoc = await loadEditablePdf(sourceBytes);
  const pageCount = srcDoc.getPageCount();

  throwIfAborted(signal);
  onProgress?.({
    percent: 55,
    message: 'Rebuilding clean document structure and removing unreferenced objects...',
  });

  const rebuilt = await PDFDocument.create();
  const copiedPages = await rebuilt.copyPages(srcDoc, srcDoc.getPageIndices());
  for (const page of copiedPages) {
    rebuilt.addPage(page);
  }

  if (!stripMetadata) {
    const title = srcDoc.getTitle();
    const author = srcDoc.getAuthor();
    const subject = srcDoc.getSubject();
    if (title) rebuilt.setTitle(title);
    if (author) rebuilt.setAuthor(author);
    if (subject) rebuilt.setSubject(subject);
  } else {
    rebuilt.setTitle('');
    rebuilt.setAuthor('');
    rebuilt.setSubject('');
    rebuilt.setKeywords([]);
    rebuilt.setCreator('');
    rebuilt.setProducer('');
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Packing compressed PDF object streams...' });
  const outputBytes = await rebuilt.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 100,
  });

  return { bytes: outputBytes, pageCount };
}

async function rebuildRasterizedPdf(
  sourceBytes: Uint8Array,
  dpi: number,
  jpegQuality: number,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  progressRange: [number, number] = [10, 95],
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const {
    destroyPdfJsDocument,
    loadPdfJsDocument,
    renderPdfPageToBlob,
    getPdfPageSize,
    yieldToMainThread,
  } = await import('./pdfJsService');

  const pdfJsDoc = await loadPdfJsDocument(sourceBytes);
  try {
    const pageCount = pdfJsDoc.numPages;
    const outDoc = await PDFDocument.create();
    const scale = Math.max(0.75, Math.min(2.5, dpi / 72));
    const [pStart, pEnd] = progressRange;

    for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
      throwIfAborted(signal);
      const pct = Math.round(pStart + ((pageNum - 1) / Math.max(1, pageCount)) * (pEnd - pStart));
      onProgress?.({
        percent: pct,
        message: `Recompressing page ${pageNum} of ${pageCount} (${dpi} DPI, ${Math.round(jpegQuality * 100)}% JPEG)...`,
      });

      // Read dimensions through a helper that always cleans up its temporary page proxy.
      const basePageSize = await getPdfPageSize(pdfJsDoc, pageNum);
      const { blob } = await renderPdfPageToBlob(pdfJsDoc, pageNum, {
        scale,
        format: 'image/jpeg',
        quality: jpegQuality,
      });
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      const embeddedJpg = await outDoc.embedJpg(jpgBytes);
      const newPage = outDoc.addPage([basePageSize.width, basePageSize.height]);
      newPage.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: basePageSize.width,
        height: basePageSize.height,
      });
      await yieldToMainThread();
    }

    throwIfAborted(signal);
    const bytes = await outDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 100,
    });
    return { bytes, pageCount };
  } finally {
    await destroyPdfJsDocument(pdfJsDoc);
  }
}

export interface PdfCompressionEstimate {
  estimatedMinBytes: number;
  estimatedMaxBytes: number;
  isLossy: boolean;
  warning: string | null;
}

/**
 * Provides an honest, transparent pre-run size range and quality warning for a compression profile.
 */
export function estimatePdfCompression(
  originalBytes: number,
  pageCount: number,
  profile: CompressionProfile,
  targetSizeKb?: number,
): PdfCompressionEstimate {
  const safeBytes = Math.max(0, originalBytes);
  const safePages = Math.max(1, pageCount);

  if (profile === 'standard' || profile === 'strip-metadata') {
    return {
      estimatedMinBytes: Math.round(safeBytes * (profile === 'strip-metadata' ? 0.78 : 0.85)),
      estimatedMaxBytes: safeBytes,
      isLossy: false,
      warning: null,
    };
  }

  if (profile === 'balanced-raster') {
    const perPageLow = 35 * 1024;
    const perPageHigh = 140 * 1024;
    return {
      estimatedMinBytes: Math.min(safeBytes, safePages * perPageLow),
      estimatedMaxBytes: Math.min(Math.round(safeBytes * 0.95), safePages * perPageHigh),
      isLossy: true,
      warning:
        'Rasterizing at 125 DPI converts pages into JPEG images. Text will no longer be selectable and fine vector graphics may soften.',
    };
  }

  if (profile === 'extreme-raster') {
    const perPageLow = 18 * 1024;
    const perPageHigh = 75 * 1024;
    return {
      estimatedMinBytes: Math.min(safeBytes, safePages * perPageLow),
      estimatedMaxBytes: Math.min(Math.round(safeBytes * 0.85), safePages * perPageHigh),
      isLossy: true,
      warning:
        'Maximum compression (88 DPI) aggressively downsamples every page to JPEG. Selectable text is removed and small fonts may look soft.',
    };
  }

  const targetBytes = Math.max(50, Math.min(50000, Math.round(targetSizeKb ?? 500))) * 1024;
  return {
    estimatedMinBytes: Math.min(safeBytes, Math.round(targetBytes * 0.65)),
    estimatedMaxBytes: Math.min(safeBytes, targetBytes),
    isLossy: safeBytes > targetBytes,
    warning:
      safeBytes > targetBytes
        ? 'If lossless repacking cannot meet your KB target, TuttoTools will step down DPI and JPEG quality automatically (flattening selectable text).'
        : null,
  };
}

/**
 * Tool 3: Browser-local PDF optimization supporting lossless structural rebuilds,
 * opt-in DPI/JPEG image recompression for scanned PDFs, and Target-KB size budgets.
 */
export async function compressPdf(
  sourceBytes: Uint8Array,
  profile: CompressionProfile,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  options?: PdfCompressionOptions,
): Promise<PdfCompressionResult> {
  // Validate upfront so empty, 0-page, corrupted, or encrypted PDFs fail cleanly before any raster work
  await loadEditablePdf(sourceBytes);

  const originalSize = sourceBytes.byteLength;
  let outputBytes: Uint8Array;
  let pageCount: number;
  let rasterized = false;
  let targetSizeKb: number | undefined;
  let targetMet: boolean | undefined;
  let chosenDpi = 0;
  let chosenQuality = 0;

  if (profile === 'standard' || profile === 'strip-metadata') {
    const lossless = await rebuildLosslessPdf(
      sourceBytes,
      profile === 'strip-metadata',
      onProgress,
      signal,
    );
    outputBytes = lossless.bytes;
    pageCount = lossless.pageCount;
  } else if (profile === 'balanced-raster' || profile === 'extreme-raster') {
    chosenDpi = profile === 'balanced-raster' ? 125 : 88;
    const defaultQ = profile === 'balanced-raster' ? 0.72 : 0.48;
    chosenQuality =
      typeof options?.imageQuality === 'number' && Number.isFinite(options.imageQuality)
        ? Math.max(0.35, Math.min(0.95, options.imageQuality))
        : defaultQ;
    const raster = await rebuildRasterizedPdf(
      sourceBytes,
      chosenDpi,
      chosenQuality,
      onProgress,
      signal,
    );
    outputBytes = raster.bytes;
    pageCount = raster.pageCount;
    rasterized = true;
  } else {
    // target-kb mode: try lossless first so crisp vector PDFs stay vector if already under budget
    targetSizeKb = Math.max(50, Math.min(50000, Math.round(options?.targetSizeKb ?? 500)));
    const targetBytes = targetSizeKb * 1024;

    const lossless = await rebuildLosslessPdf(sourceBytes, true, onProgress, signal);
    outputBytes = lossless.bytes;
    pageCount = lossless.pageCount;

    if (lossless.bytes.byteLength <= targetBytes) {
      targetMet = true;
      rasterized = false;
    } else {
      const tiers = [
        { dpi: 130, quality: 0.72 },
        { dpi: 108, quality: 0.56 },
        { dpi: 88, quality: 0.44 },
        { dpi: 72, quality: 0.34 },
      ];
      let smallest = { bytes: lossless.bytes, dpi: 0, quality: 0, rasterized: false };

      for (let i = 0; i < tiers.length; i += 1) {
        throwIfAborted(signal);
        const tier = tiers[i];
        const pStart = 20 + Math.round((i / tiers.length) * 75);
        const pEnd = 20 + Math.round(((i + 1) / tiers.length) * 75);
        const attempt = await rebuildRasterizedPdf(
          sourceBytes,
          tier.dpi,
          tier.quality,
          onProgress,
          signal,
          [pStart, pEnd],
        );
        if (attempt.bytes.byteLength < smallest.bytes.byteLength) {
          smallest = {
            bytes: attempt.bytes,
            dpi: tier.dpi,
            quality: tier.quality,
            rasterized: true,
          };
        }
        if (attempt.bytes.byteLength <= targetBytes) {
          outputBytes = attempt.bytes;
          chosenDpi = tier.dpi;
          chosenQuality = tier.quality;
          rasterized = true;
          targetMet = true;
          break;
        }
      }

      if (!targetMet) {
        outputBytes = smallest.bytes;
        chosenDpi = smallest.dpi;
        chosenQuality = smallest.quality;
        rasterized = smallest.rasterized;
        targetMet = outputBytes.byteLength <= targetBytes;
      }
    }
  }

  const outputSize = outputBytes.byteLength;
  const savedBytes = originalSize - outputSize;
  const percentReduction =
    originalSize > 0 ? Math.round(((originalSize - outputSize) / originalSize) * 1000) / 10 : 0;
  const reduced = outputSize < originalSize;

  let explanation: string;
  if (profile === 'target-kb' && targetSizeKb) {
    if (targetMet && !rasterized) {
      explanation = `Met your ≤ ${targetSizeKb} KB target losslessly without rasterizing text or vector artwork.`;
    } else if (targetMet && rasterized) {
      explanation = `Met your ≤ ${targetSizeKb} KB target by recompressing pages at ${chosenDpi} DPI (${Math.round(chosenQuality * 100)}% JPEG), reducing size by ${Math.max(0, percentReduction)}%.`;
    } else {
      explanation = `Reached the smallest practical browser size (${Math.ceil(outputSize / 1024)} KB) at ${chosenDpi || 72} DPI. Multi-page PDFs may need a slightly higher target KB or splitting into smaller parts.`;
    }
  } else if (rasterized) {
    explanation = reduced
      ? `Recompressed ${pageCount} page${pageCount === 1 ? '' : 's'} at ${chosenDpi} DPI (${Math.round(chosenQuality * 100)}% JPEG), cutting file size by ${percentReduction}%. Note: pages are stored as compressed JPEG images.`
      : `Recompressed pages at ${chosenDpi} DPI, but the source PDF was already lighter as pure vector text. Try Standard Lossless mode instead.`;
  } else if (reduced && percentReduction >= 2) {
    explanation = `Reduced file size by ${percentReduction}% losslessly by removing unused PDF objects and repacking object streams without degrading text or image quality.`;
  } else if (reduced) {
    explanation = `Achieved a modest ${percentReduction}% lossless reduction. For image-heavy or scanned PDFs, try Balanced or Maximum Image Compression.`;
  } else {
    explanation =
      'This PDF is already tightly compressed losslessly. For scanned or photo-heavy PDFs, switch to Balanced Image Compression or Target Size (KB) mode.';
  }

  onProgress?.({ percent: 100, message: 'Optimization analysis complete.' });

  return {
    bytes: outputBytes,
    originalSize,
    outputSize,
    savedBytes,
    percentReduction,
    reduced,
    pageCount,
    explanation,
    rasterized,
    targetSizeKb,
    targetMet,
  };
}

/**
 * Tool 4: Rotate individual or all PDF pages while preserving content and dimensions.
 */
export async function rotatePdf(
  sourceBytes: Uint8Array,
  pageRotationDeltas: Record<number, number>, // 1-based pageNumber -> degrees (0, 90, 180, 270)
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; rotatedCount: number }> {
  throwIfAborted(signal);
  onProgress?.({ percent: 25, message: 'Loading PDF pages...' });
  const doc = await loadEditablePdf(sourceBytes);
  const pages = doc.getPages();
  let rotatedCount = 0;

  pages.forEach((page, index) => {
    const delta = pageRotationDeltas[index + 1] ?? 0;
    const normalizedDelta = ((delta % 360) + 360) % 360;
    if (normalizedDelta !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + normalizedDelta) % 360));
      rotatedCount += 1;
    }
  });

  throwIfAborted(signal);
  onProgress?.({ percent: 80, message: 'Saving rotated PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, message: `Updated rotation on ${rotatedCount} page(s).` });
  return { bytes, pageCount: pages.length, rotatedCount };
}

export interface ReorderPageSpec {
  kind?: 'source' | 'blank';
  sourcePageNumber: number; // 1-based (ignored when kind === 'blank')
  rotationDelta?: number; // 0, 90, 180, 270
  width?: number;
  height?: number;
}

/**
 * Tool 5: Reorder, rotate, duplicate, insert blank pages, and optionally delete PDF pages.
 */
export async function reorderPdf(
  sourceBytes: Uint8Array,
  specs: ReorderPageSpec[],
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (specs.length === 0) {
    throw new Error('Keep at least one page before exporting.');
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 25, message: 'Loading source document...' });
  const srcDoc = await loadEditablePdf(sourceBytes);
  const totalPages = srcDoc.getPageCount();

  for (const spec of specs) {
    if (spec.kind === 'blank') continue;
    if (spec.sourcePageNumber < 1 || spec.sourcePageNumber > totalPages) {
      throw new Error(`Page ${spec.sourcePageNumber} does not exist in source PDF.`);
    }
  }

  const outDoc = await PDFDocument.create();
  for (let i = 0; i < specs.length; i += 1) {
    throwIfAborted(signal);
    const spec = specs[i];
    if (spec.kind === 'blank') {
      outDoc.addPage([spec.width ?? 595, spec.height ?? 842]);
    } else {
      const [copied] = await outDoc.copyPages(srcDoc, [spec.sourcePageNumber - 1]);
      const delta = ((spec.rotationDelta ?? 0) % 360 + 360) % 360;
      if (delta !== 0) {
        copied.setRotation(degrees((copied.getRotation().angle + delta) % 360));
      }
      outDoc.addPage(copied);
    }
    if (i > 0 && i % 25 === 0) {
      onProgress?.({
        percent: 25 + Math.round((i / specs.length) * 55),
        message: `Assembling page ${i + 1} of ${specs.length}...`,
      });
    }
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Exporting reordered PDF...' });
  const bytes = await outDoc.save({ useObjectStreams: true, objectsPerTick: 100 });
  onProgress?.({ percent: 100, message: `Exported ${specs.length} page(s) in new order.` });
  return { bytes, pageCount: specs.length };
}

/**
 * Tool 6: Extract selected 1-based pages into a new PDF.
 */
export async function extractPdfPages(
  sourceBytes: Uint8Array,
  pageNumbers1Based: number[],
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  return reorderPdf(
    sourceBytes,
    pageNumbers1Based.map((pageNumber) => ({ sourcePageNumber: pageNumber })),
    onProgress,
    signal,
  );
}

export type PageNumberPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type PageNumberFormat = 'number' | 'page-number' | 'number-of-total' | 'page-number-of-total';

export interface AddPageNumbersOptions {
  position: PageNumberPosition;
  fontSize: number;
  colorHex: string;
  startNumber: number;
  format: PageNumberFormat;
  marginPt: number;
  skipPages?: number[]; // 1-based page numbers to skip
}

/**
 * Tool 7: Stamp customizable page numbers onto PDF pages.
 */
export async function addPageNumbers(
  sourceBytes: Uint8Array,
  options: AddPageNumbersOptions,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; numberedCount: number }> {
  throwIfAborted(signal);
  onProgress?.({ percent: 20, message: 'Loading PDF...' });
  const doc = await loadEditablePdf(sourceBytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const skipSet = new Set(options.skipPages ?? []);
  const colorParts = hexToRgbNormalized(options.colorHex);
  const textColor = rgb(colorParts.r, colorParts.g, colorParts.b);

  const numberedTotal = pages.filter((_, idx) => !skipSet.has(idx + 1)).length;
  let seq = options.startNumber;
  let numberedCount = 0;

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    if (skipSet.has(pageNum)) return;

    const totalDisplay = options.startNumber + numberedTotal - 1;
    let label: string;
    switch (options.format) {
      case 'page-number':
        label = `Page ${seq}`;
        break;
      case 'number-of-total':
        label = `${seq} / ${totalDisplay}`;
        break;
      case 'page-number-of-total':
        label = `Page ${seq} of ${totalDisplay}`;
        break;
      default:
        label = `${seq}`;
    }

    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(label, options.fontSize);
    const margin = Math.max(10, Math.min(120, options.marginPt));

    let x = margin;
    if (options.position.endsWith('center')) {
      x = (width - textWidth) / 2;
    } else if (options.position.endsWith('right')) {
      x = Math.max(margin, width - textWidth - margin);
    }

    const y = options.position.startsWith('top')
      ? Math.max(margin, height - margin - options.fontSize)
      : margin;

    page.drawText(label, {
      x,
      y,
      size: options.fontSize,
      font,
      color: textColor,
    });

    seq += 1;
    numberedCount += 1;
  });

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Saving numbered PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, message: `Added page numbers to ${numberedCount} page(s).` });
  return { bytes, pageCount: pages.length, numberedCount };
}

export type WatermarkPosition =
  | 'center'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'tiled';

export interface AddWatermarkOptions {
  text: string;
  fontSize: number;
  colorHex: string;
  opacity: number; // 0.05..1
  rotation: number; // degrees
  position: WatermarkPosition;
  targetPages?: number[]; // 1-based; omit or empty for all pages
}

/**
 * Tool 8: Apply text watermark across all or selected PDF pages.
 */
export async function addTextWatermark(
  sourceBytes: Uint8Array,
  options: AddWatermarkOptions,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; watermarkedCount: number }> {
  const cleanText = options.text.trim();
  if (!cleanText) {
    throw new Error('Enter watermark text before applying.');
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 20, message: 'Loading PDF...' });
  const doc = await loadEditablePdf(sourceBytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const targetSet =
    options.targetPages && options.targetPages.length > 0
      ? new Set(options.targetPages)
      : null;

  const { r, g, b } = hexToRgbNormalized(options.colorHex);
  const color = rgb(r, g, b);
  const opacity = Math.max(0.05, Math.min(1, options.opacity));
  let watermarkedCount = 0;

  pages.forEach((page, index) => {
    const pageNumber = index + 1;
    if (targetSet && !targetSet.has(pageNumber)) return;

    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(cleanText, options.fontSize);

    if (options.position === 'tiled') {
      const stepX = Math.max(160, textWidth + 90);
      const stepY = Math.max(120, options.fontSize * 3.5);
      for (let x = -40; x < width + 40; x += stepX) {
        for (let y = 20; y < height + 40; y += stepY) {
          page.drawText(cleanText, {
            x,
            y,
            size: options.fontSize,
            font,
            color,
            opacity,
            rotate: degrees(options.rotation),
          });
        }
      }
    } else {
      const margin = 40;
      let x = (width - textWidth) / 2;
      let y = height / 2;

      if (options.position === 'top-left') {
        x = margin;
        y = height - margin - options.fontSize;
      } else if (options.position === 'top-right') {
        x = Math.max(margin, width - textWidth - margin);
        y = height - margin - options.fontSize;
      } else if (options.position === 'bottom-left') {
        x = margin;
        y = margin;
      } else if (options.position === 'bottom-right') {
        x = Math.max(margin, width - textWidth - margin);
        y = margin;
      }

      page.drawText(cleanText, {
        x,
        y,
        size: options.fontSize,
        font,
        color,
        opacity,
        rotate: degrees(options.rotation),
      });
    }

    watermarkedCount += 1;
  });

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Saving watermarked PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({
    percent: 100,
    message: `Applied watermark to ${watermarkedCount} page(s).`,
  });
  return { bytes, pageCount: pages.length, watermarkedCount };
}

export interface SignPdfOptions {
  signatureImageBytes: Uint8Array;
  signatureMimeType: 'image/png' | 'image/jpeg';
  pageNumber: number; // 1-based
  /** Horizontal offset from left edge as ratio 0..1 of page width. */
  xRatio: number;
  /** Vertical offset from top edge as ratio 0..1 of page height. */
  yRatio: number;
  /** Signature width as ratio 0.05..0.8 of page width. */
  widthRatio: number;
}

/**
 * Tool 9: Embed a visual electronic signature image onto a chosen PDF page.
 */
export async function signPdfDocument(
  sourceBytes: Uint8Array,
  options: SignPdfOptions,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  throwIfAborted(signal);
  onProgress?.({ percent: 25, message: 'Loading PDF and embedding signature...' });
  const doc = await loadEditablePdf(sourceBytes);
  const pages = doc.getPages();

  if (options.pageNumber < 1 || options.pageNumber > pages.length) {
    throw new Error(`Target page ${options.pageNumber} is out of range (1–${pages.length}).`);
  }

  const embeddedImage =
    options.signatureMimeType === 'image/jpeg'
      ? await doc.embedJpg(options.signatureImageBytes)
      : await doc.embedPng(options.signatureImageBytes);

  const page = pages[options.pageNumber - 1];
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const drawWidth = Math.max(24, Math.min(pageWidth * 0.85, pageWidth * options.widthRatio));
  const aspectRatio = embeddedImage.height / Math.max(1, embeddedImage.width);
  const drawHeight = drawWidth * aspectRatio;

  const clampedX = Math.max(0, Math.min(pageWidth - drawWidth, pageWidth * options.xRatio));
  // Convert top-origin UI ratio into PDF bottom-origin coordinate space
  const topOffset = Math.max(0, Math.min(pageHeight - drawHeight, pageHeight * options.yRatio));
  const pdfY = Math.max(0, pageHeight - topOffset - drawHeight);

  page.drawImage(embeddedImage, {
    x: clampedX,
    y: pdfY,
    width: drawWidth,
    height: drawHeight,
  });

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Saving signed PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, message: 'Visual signature embedded successfully.' });
  return { bytes, pageCount: pages.length };
}
