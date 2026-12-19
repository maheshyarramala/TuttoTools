import {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import type { ProcessingProgress } from '../../types/engine';
import { generateOutputFilename } from '../fileService';
import { inspectPdfSecurity } from './pdfCryptoService';
import { hexToRgbNormalized, type ParsedRangeGroup } from './pdfPageRange';
import {
  formatBatesNumber,
  getPageVisualGeometry,
  isWinAnsiEncodable,
  mapVisualRectToPdfPage,
  renderUnicodeTextToPng,
  toRomanNumeral,
  toWinAnsiFallback,
} from './pdfRenderHelpers';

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

export interface PdfEditableMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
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
        'This PDF is password-protected or encrypted. Enter your password inline to unlock it locally, or use the PDF Protection & Unlocking tool.',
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

/**
 * Losslessly updates or clears standard PDF document metadata fields.
 */
export async function updatePdfMetadata(
  sourceBytes: Uint8Array,
  metadata: PdfEditableMetadata,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await loadEditablePdf(sourceBytes);
  doc.setTitle((metadata.title ?? '').trim());
  doc.setAuthor((metadata.author ?? '').trim());
  doc.setSubject((metadata.subject ?? '').trim());
  const keywordList = (metadata.keywords ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  doc.setKeywords(keywordList);
  doc.setCreator((metadata.creator ?? '').trim());
  doc.setProducer((metadata.producer ?? '').trim());
  doc.setModificationDate(new Date());

  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, pageCount: doc.getPageCount() };
}

export type MergePageSizeNormalization = 'none' | 'a4' | 'letter';

export interface MergePdfSource {
  name: string;
  bytes: Uint8Array;
  /** Optional 1-based page numbers to include from this source PDF. Defaults to all pages. */
  pageNumbers?: number[];
}

export interface MergePdfsOptions {
  /** Insert a blank separator page between each merged source PDF. */
  insertBlankBetweenFiles?: boolean;
  /** Insert a blank page after any file with an odd page count for duplex printing. */
  padOddFilesToEven?: boolean;
  /** Normalize all merged pages to uniform A4 or US Letter size (aspect-fit centered). */
  normalizePageSize?: MergePageSizeNormalization;
  /** Auto-generate top-level PDF bookmarks (Outlines) pointing to each merged file's first page. */
  addBookmarksFromFilenames?: boolean;
}

function attachBookmarksOutline(
  doc: PDFDocument,
  bookmarks: Array<{ title: string; pageIndex: number }>,
): void {
  if (bookmarks.length === 0) return;
  const pages = doc.getPages();
  const context = doc.context;

  const outlineRootDict = context.obj({
    Type: PDFName.of('Outlines'),
    Count: PDFNumber.of(bookmarks.length),
  });
  const outlineRootRef = context.register(outlineRootDict);

  const itemRefs: PDFRef[] = [];
  const itemDicts: PDFDict[] = [];

  for (const entry of bookmarks) {
    const targetPage = pages[Math.max(0, Math.min(pages.length - 1, entry.pageIndex))];
    if (!targetPage) continue;
    const dest = context.obj([targetPage.ref, PDFName.of('Fit')]);
    const safeTitle = isWinAnsiEncodable(entry.title)
      ? entry.title
      : toWinAnsiFallback(entry.title);
    const dict = context.obj({
      Title: PDFString.of(safeTitle),
      Parent: outlineRootRef,
      Dest: dest,
    });
    const ref = context.register(dict);
    itemRefs.push(ref);
    itemDicts.push(dict);
  }

  if (itemRefs.length === 0) return;

  for (let i = 0; i < itemDicts.length; i += 1) {
    if (i > 0) itemDicts[i].set(PDFName.of('Prev'), itemRefs[i - 1]);
    if (i < itemDicts.length - 1) itemDicts[i].set(PDFName.of('Next'), itemRefs[i + 1]);
  }

  outlineRootDict.set(PDFName.of('First'), itemRefs[0]);
  outlineRootDict.set(PDFName.of('Last'), itemRefs[itemRefs.length - 1]);
  outlineRootDict.set(PDFName.of('Count'), PDFNumber.of(itemRefs.length));
  doc.catalog.set(PDFName.of('Outlines'), outlineRootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

/**
 * Tool 1: Merge multiple PDFs in exact selected order with optional per-file page ranges,
 * page-size normalization, duplex even-page padding, and auto-generated PDF bookmarks.
 */
export async function mergePdfs(
  sources: MergePdfSource[],
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  options?: MergePdfsOptions,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (sources.length < 2) {
    throw new Error('Select at least two PDF files to merge.');
  }

  const merged = await PDFDocument.create();
  const normalizeMode = options?.normalizePageSize ?? 'none';
  const targetDims: [number, number] | null =
    normalizeMode === 'a4'
      ? [595.28, 841.89]
      : normalizeMode === 'letter'
        ? [612, 792]
        : null;

  let totalPages = 0;
  const bookmarks: Array<{ title: string; pageIndex: number }> = [];

  for (let i = 0; i < sources.length; i += 1) {
    throwIfAborted(signal);
    const source = sources[i];
    onProgress?.({
      percent: Math.round((i / sources.length) * 85),
      message: `Reading "${source.name}" (${i + 1} of ${sources.length})...`,
    });

    const srcDoc = await loadEditablePdf(source.bytes);
    const srcCount = srcDoc.getPageCount();
    const indices =
      source.pageNumbers && source.pageNumbers.length > 0
        ? source.pageNumbers
            .filter((p) => Number.isInteger(p) && p >= 1 && p <= srcCount)
            .map((p) => p - 1)
        : srcDoc.getPageIndices();

    if (indices.length === 0) continue;

    bookmarks.push({
      title: source.name.replace(/\.pdf$/i, '') || `Document ${i + 1}`,
      pageIndex: totalPages,
    });

    let addedFromFile = 0;

    if (targetDims) {
      // Ensure every copied page has a content stream before embedPdf
      const tempDoc = await PDFDocument.create();
      const copied = await tempDoc.copyPages(srcDoc, indices);
      for (const p of copied) {
        p.drawRectangle({ x: 0, y: 0, width: 0.1, height: 0.1, opacity: 0, borderOpacity: 0 });
        tempDoc.addPage(p);
      }
      const tempBytes = await tempDoc.save({ useObjectStreams: true });
      const embeddedPages = await merged.embedPdf(
        tempBytes,
        Array.from({ length: copied.length }, (_, idx) => idx),
      );
      for (const emb of embeddedPages) {
        const isLandscape = emb.width > emb.height;
        const [outW, outH] = isLandscape ? [targetDims[1], targetDims[0]] : targetDims;
        const outPage = merged.addPage([outW, outH]);
        const scale = Math.min(outW / Math.max(1, emb.width), outH / Math.max(1, emb.height));
        const drawW = emb.width * scale;
        const drawH = emb.height * scale;
        outPage.drawPage(emb, {
          x: (outW - drawW) / 2,
          y: (outH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
        totalPages += 1;
        addedFromFile += 1;
      }
    } else {
      const copiedPages = await merged.copyPages(srcDoc, indices);
      for (const page of copiedPages) {
        merged.addPage(page);
        totalPages += 1;
        addedFromFile += 1;
      }
    }

    const lastPage = merged.getPage(merged.getPageCount() - 1);
    const blankSize: [number, number] = targetDims
      ? targetDims
      : lastPage
        ? [lastPage.getSize().width, lastPage.getSize().height]
        : [595.28, 841.89];

    if (options?.padOddFilesToEven && addedFromFile % 2 === 1 && i < sources.length - 1) {
      merged.addPage(blankSize);
      totalPages += 1;
    } else if (options?.insertBlankBetweenFiles && i < sources.length - 1) {
      merged.addPage(blankSize);
      totalPages += 1;
    }
  }

  if (options?.addBookmarksFromFilenames) {
    attachBookmarksOutline(merged, bookmarks);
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

/**
 * Splits a PDF into multiple parts each kept under a maximum byte limit (e.g., 2 MB for portal uploads).
 */
export async function splitPdfByMaxSize(
  sourceBytes: Uint8Array,
  maxPartBytes: number,
  baseFileName: string,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<Array<{ fileName: string; label: string; bytes: Uint8Array; pageCount: number }>> {
  const safeLimit = Math.max(50 * 1024, maxPartBytes);
  const srcDoc = await loadEditablePdf(sourceBytes);
  const totalPages = srcDoc.getPageCount();
  const results: Array<{ fileName: string; label: string; bytes: Uint8Array; pageCount: number }> = [];

  let cursor = 0;
  let partNum = 1;

  while (cursor < totalPages) {
    throwIfAborted(signal);
    onProgress?.({
      percent: Math.round((cursor / totalPages) * 90),
      message: `Packing part ${partNum} (starting at page ${cursor + 1} of ${totalPages})...`,
    });

    let currentIndices: number[] = [cursor];
    const firstDoc = await PDFDocument.create();
    const [firstCopied] = await firstDoc.copyPages(srcDoc, [cursor]);
    firstDoc.addPage(firstCopied);
    let currentBytes = await firstDoc.save({ useObjectStreams: true });

    let nextCursor = cursor + 1;
    while (nextCursor < totalPages) {
      throwIfAborted(signal);
      const testIndices = [...currentIndices, nextCursor];
      const testDoc = await PDFDocument.create();
      const copied = await testDoc.copyPages(srcDoc, testIndices);
      for (const page of copied) testDoc.addPage(page);
      const testBytes = await testDoc.save({ useObjectStreams: true });

      if (testBytes.byteLength <= safeLimit) {
        currentIndices = testIndices;
        currentBytes = testBytes;
        nextCursor += 1;
      } else {
        break;
      }
    }

    const startPage = currentIndices[0] + 1;
    const endPage = currentIndices[currentIndices.length - 1] + 1;
    const rangeLabel = startPage === endPage ? `p${startPage}` : `p${startPage}-${endPage}`;

    results.push({
      fileName: generateOutputFilename(baseFileName, `part-${partNum}-${rangeLabel}`, '.pdf'),
      label: `Part ${partNum} (${rangeLabel})`,
      bytes: currentBytes,
      pageCount: currentIndices.length,
    });

    cursor = nextCursor;
    partNum += 1;
  }

  onProgress?.({ percent: 100, message: `Created ${results.length} size-capped PDF part(s).` });
  return results;
}

export type CompressionProfile =
  | 'standard'
  | 'strip-metadata'
  | 'smart-images'
  | 'balanced-raster'
  | 'extreme-raster'
  | 'target-kb';

export interface PdfCompressionOptions {
  /** Target output size in KB when profile === 'target-kb'. */
  targetSizeKb?: number;
  /** Optional JPEG quality (0.35 to 0.95) for smart-images / balanced-raster / extreme-raster profiles. */
  imageQuality?: number;
  /** Convert recompressed images / pages to grayscale for smaller scanned documents. */
  grayscale?: boolean;
  /** Optional max pixel dimension for embedded images in smart-images mode (default 1400). */
  maxImageDimension?: number;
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
  recompressedImagesCount?: number;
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

/**
 * Recompresses oversized embedded JPEG XObject images inside the PDF IN-PLACE
 * while preserving 100% selectable vector text, fonts, hyperlinks, forms, and bookmarks.
 */
async function recompressEmbeddedImagesInPlace(
  sourceBytes: Uint8Array,
  jpegQuality: number,
  maxDim: number,
  grayscale: boolean,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  progressRange: [number, number] = [10, 95],
): Promise<{ bytes: Uint8Array; pageCount: number; recompressedCount: number }> {
  throwIfAborted(signal);
  const [pStart, pEnd] = progressRange;
  onProgress?.({ percent: pStart, message: 'Inspecting embedded PDF image objects...' });

  const doc = await loadEditablePdf(sourceBytes);
  const pageCount = doc.getPageCount();

  // If Canvas / ImageBitmap isn't available (e.g., jsdom tests), fall back gracefully to lossless rebuild
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    const fallback = await rebuildLosslessPdf(sourceBytes, false, onProgress, signal);
    return { bytes: fallback.bytes, pageCount: fallback.pageCount, recompressedCount: 0 };
  }

  const context = doc.context;
  const imageCandidates: Array<{ ref: PDFRef; stream: PDFRawStream; width: number; height: number }> = [];

  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName) || subtype.decodeText() !== 'Image') continue;
    // Skip transparency masks and image masks so alpha overlays never break
    if (dict.get(PDFName.of('ImageMask')) || dict.get(PDFName.of('SMask')) || dict.get(PDFName.of('Mask'))) {
      continue;
    }

    const filterObj = context.lookup(dict.get(PDFName.of('Filter')));
    let isDct = false;
    if (filterObj instanceof PDFName && filterObj.decodeText() === 'DCTDecode') {
      isDct = true;
    } else if (
      filterObj instanceof PDFArray &&
      filterObj.size() === 1 &&
      filterObj.get(0) instanceof PDFName &&
      (filterObj.get(0) as PDFName).decodeText() === 'DCTDecode'
    ) {
      isDct = true;
    }
    if (!isDct) continue;

    // Skip custom Decode arrays and non-RGB/non-Gray color spaces (e.g. DeviceCMYK, 4-channel ICCBased CMYK, Indexed, Separation, DeviceN)
    if (dict.get(PDFName.of('Decode'))) continue;
    const csObj = context.lookup(dict.get(PDFName.of('ColorSpace')));
    let safeColorSpace = !csObj;
    if (csObj instanceof PDFName) {
      const csName = csObj.decodeText();
      safeColorSpace = csName === 'DeviceRGB' || csName === 'DeviceGray' || csName === 'CalRGB' || csName === 'CalGray';
    } else if (csObj instanceof PDFArray && csObj.size() > 0) {
      const csType = context.lookup(csObj.get(0));
      if (csType instanceof PDFName) {
        const typeName = csType.decodeText();
        if (typeName === 'CalRGB' || typeName === 'CalGray') {
          safeColorSpace = true;
        } else if (typeName === 'ICCBased' && csObj.size() > 1) {
          const iccStream = context.lookup(csObj.get(1));
          if (iccStream instanceof PDFRawStream) {
            const nObj = context.lookup(iccStream.dict.get(PDFName.of('N')));
            const n = nObj instanceof PDFNumber ? nObj.asNumber() : 0;
            safeColorSpace = n === 1 || n === 3;
          }
        }
      }
    }
    if (!safeColorSpace) continue;

    const wNum = context.lookup(dict.get(PDFName.of('Width')));
    const hNum = context.lookup(dict.get(PDFName.of('Height')));
    const width = wNum instanceof PDFNumber ? wNum.asNumber() : 0;
    const height = hNum instanceof PDFNumber ? hNum.asNumber() : 0;
    if (width < 32 || height < 32 || obj.contents.byteLength < 6 * 1024) continue;

    imageCandidates.push({ ref, stream: obj, width, height });
  }

  let recompressedCount = 0;

  for (let i = 0; i < imageCandidates.length; i += 1) {
    throwIfAborted(signal);
    const pct = Math.round(pStart + ((i + 1) / Math.max(1, imageCandidates.length)) * (pEnd - pStart - 8));
    onProgress?.({
      percent: pct,
      message: `Optimizing embedded image ${i + 1} of ${imageCandidates.length} (preserving vector text)...`,
    });

    const { ref, stream, width, height } = imageCandidates[i];
    try {
      const srcBlob = new Blob([new Uint8Array(stream.contents)], { type: 'image/jpeg' });
      const bitmap = await createImageBitmap(srcBlob);
      const canvas = document.createElement('canvas');
      try {
        const scale = Math.min(1, maxDim / Math.max(1, Math.max(width, height)));
        const outW = Math.max(16, Math.round(width * scale));
        const outH = Math.max(16, Math.round(height * scale));
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, outW, outH);

        if (grayscale) {
          const imgData = ctx.getImageData(0, 0, outW, outH);
          const d = imgData.data;
          for (let p = 0; p < d.length; p += 4) {
            const lum = Math.round(d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114);
            d[p] = lum;
            d[p + 1] = lum;
            d[p + 2] = lum;
          }
          ctx.putImageData(imgData, 0, 0);
        }

        const outBlob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/jpeg', jpegQuality);
        });
        if (!outBlob) continue;
        const newBytes = new Uint8Array(await outBlob.arrayBuffer());

        // Only replace if genuinely smaller (or grayscale was explicitly requested)
        if (newBytes.byteLength < stream.contents.byteLength * 0.96 || grayscale) {
          stream.dict.set(PDFName.of('Width'), PDFNumber.of(outW));
          stream.dict.set(PDFName.of('Height'), PDFNumber.of(outH));
          stream.dict.set(PDFName.of('Length'), PDFNumber.of(newBytes.byteLength));
          stream.dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
          stream.dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
          stream.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
          context.assign(ref, PDFRawStream.of(stream.dict, newBytes));
          recompressedCount += 1;
        }
      } finally {
        bitmap.close();
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch {
      // Skip any image stream the browser cannot decode safely
    }
  }

  throwIfAborted(signal);
  onProgress?.({ percent: Math.min(96, pEnd), message: 'Repacking optimized PDF streams...' });
  const outputBytes = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 100,
  });

  return { bytes: outputBytes, pageCount, recompressedCount };
}

async function rebuildRasterizedPdf(
  sourceBytes: Uint8Array,
  dpi: number,
  jpegQuality: number,
  grayscale: boolean,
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
        message: `Recompressing page ${pageNum} of ${pageCount} (${dpi} DPI, ${Math.round(jpegQuality * 100)}% JPEG${grayscale ? ', Grayscale' : ''})...`,
      });

      const basePageSize = await getPdfPageSize(pdfJsDoc, pageNum);
      const { blob } = await renderPdfPageToBlob(pdfJsDoc, pageNum, {
        scale,
        format: 'image/jpeg',
        quality: jpegQuality,
        grayscale,
        signal,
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

  if (profile === 'smart-images') {
    return {
      estimatedMinBytes: Math.round(safeBytes * 0.25),
      estimatedMaxBytes: Math.round(safeBytes * 0.95),
      isLossy: true,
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
        ? 'TuttoTools tries lossless + Smart Image Compression first (keeping text selectable), and only rasterizes pages if needed to hit your KB target.'
        : null,
  };
}

/**
 * Tool 3: Browser-local PDF optimization supporting lossless structural rebuilds,
 * Smart Hybrid in-place image recompression (preserves selectable vector text),
 * opt-in DPI/JPEG image recompression for scanned PDFs, Grayscale mode, and Target-KB budgets.
 */
export async function compressPdf(
  sourceBytes: Uint8Array,
  profile: CompressionProfile,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  options?: PdfCompressionOptions,
): Promise<PdfCompressionResult> {
  await loadEditablePdf(sourceBytes);

  const originalSize = sourceBytes.byteLength;
  const grayscale = Boolean(options?.grayscale);
  let outputBytes: Uint8Array;
  let pageCount: number;
  let rasterized = false;
  let recompressedImagesCount = 0;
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
  } else if (profile === 'smart-images') {
    chosenQuality =
      typeof options?.imageQuality === 'number' && Number.isFinite(options.imageQuality)
        ? Math.max(0.35, Math.min(0.95, options.imageQuality))
        : 0.72;
    const maxDim = Math.max(600, Math.min(3000, options?.maxImageDimension ?? 1400));
    const smart = await recompressEmbeddedImagesInPlace(
      sourceBytes,
      chosenQuality,
      maxDim,
      grayscale,
      onProgress,
      signal,
    );
    outputBytes = smart.bytes;
    pageCount = smart.pageCount;
    recompressedImagesCount = smart.recompressedCount;
    rasterized = false;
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
      grayscale,
      onProgress,
      signal,
    );
    outputBytes = raster.bytes;
    pageCount = raster.pageCount;
    rasterized = true;
  } else {
    targetSizeKb = Math.max(50, Math.min(50000, Math.round(options?.targetSizeKb ?? 500)));
    const targetBytes = targetSizeKb * 1024;

    // Step 1: Lossless structural rebuild
    const lossless = await rebuildLosslessPdf(sourceBytes, true, onProgress, signal);
    outputBytes = lossless.bytes;
    pageCount = lossless.pageCount;

    if (lossless.bytes.byteLength <= targetBytes) {
      targetMet = true;
      rasterized = false;
    } else {
      // Step 2: Smart in-place image recompression (keeps text selectable!)
      const smart = await recompressEmbeddedImagesInPlace(
        lossless.bytes,
        0.65,
        1280,
        grayscale,
        onProgress,
        signal,
        [15, 35],
      );
      recompressedImagesCount = smart.recompressedCount;
      let smallest = {
        bytes: smart.bytes.byteLength < lossless.bytes.byteLength ? smart.bytes : lossless.bytes,
        dpi: 0,
        quality: 0.65,
        rasterized: false,
      };

      if (smart.bytes.byteLength <= targetBytes) {
        outputBytes = smart.bytes;
        targetMet = true;
        rasterized = false;
      } else {
        // Step 3: Progressive raster fallback tiers
        const tiers = [
          { dpi: 130, quality: 0.72 },
          { dpi: 108, quality: 0.56 },
          { dpi: 88, quality: 0.44 },
          { dpi: 72, quality: 0.34 },
        ];

        for (let i = 0; i < tiers.length; i += 1) {
          throwIfAborted(signal);
          const tier = tiers[i];
          const pStart = 35 + Math.round((i / tiers.length) * 60);
          const pEnd = 35 + Math.round(((i + 1) / tiers.length) * 60);
          const attempt = await rebuildRasterizedPdf(
            sourceBytes,
            tier.dpi,
            tier.quality,
            grayscale,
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
  }

  const outputSize = outputBytes.byteLength;
  const savedBytes = originalSize - outputSize;
  const percentReduction =
    originalSize > 0 ? Math.round(((originalSize - outputSize) / originalSize) * 1000) / 10 : 0;
  const reduced = outputSize < originalSize;

  let explanation: string;
  if (profile === 'target-kb' && targetSizeKb) {
    if (targetMet && !rasterized && recompressedImagesCount > 0) {
      explanation = `Met your ≤ ${targetSizeKb} KB target by optimizing ${recompressedImagesCount} embedded image(s) in place while keeping all text selectable.`;
    } else if (targetMet && !rasterized) {
      explanation = `Met your ≤ ${targetSizeKb} KB target losslessly without rasterizing text or vector artwork.`;
    } else if (targetMet && rasterized) {
      explanation = `Met your ≤ ${targetSizeKb} KB target by recompressing pages at ${chosenDpi} DPI (${Math.round(chosenQuality * 100)}% JPEG${grayscale ? ', Grayscale' : ''}), reducing size by ${Math.max(0, percentReduction)}%.`;
    } else {
      explanation = `Reached the smallest practical browser size (${Math.ceil(outputSize / 1024)} KB) at ${chosenDpi || 72} DPI. Multi-page PDFs may need a slightly higher target KB or splitting into smaller parts.`;
    }
  } else if (profile === 'smart-images') {
    explanation =
      recompressedImagesCount > 0
        ? `Optimized ${recompressedImagesCount} embedded image${recompressedImagesCount === 1 ? '' : 's'} in place (${Math.round(chosenQuality * 100)}% JPEG${grayscale ? ', Grayscale' : ''}), cutting size by ${Math.max(0, percentReduction)}% while preserving 100% selectable vector text and links.`
        : 'No oversized JPEG image streams were found to recompress in place (vector text and structure were repacked losslessly). For scanned PDFs with non-JPEG images, try Balanced Image Compression.';
  } else if (rasterized) {
    explanation = reduced
      ? `Recompressed ${pageCount} page${pageCount === 1 ? '' : 's'} at ${chosenDpi} DPI (${Math.round(chosenQuality * 100)}% JPEG${grayscale ? ', Grayscale' : ''}), cutting file size by ${percentReduction}%. Note: pages are stored as compressed JPEG images.`
      : `Recompressed pages at ${chosenDpi} DPI, but the source PDF was already lighter as pure vector text. Try Smart Hybrid or Standard Lossless mode instead.`;
  } else if (reduced && percentReduction >= 2) {
    explanation = `Reduced file size by ${percentReduction}% losslessly by removing unused PDF objects and repacking object streams without degrading text or image quality.`;
  } else if (reduced) {
    explanation = `Achieved a modest ${percentReduction}% lossless reduction. For image-heavy or scanned PDFs, try Smart Hybrid or Balanced Image Compression.`;
  } else {
    explanation =
      'This PDF is already tightly compressed losslessly. For scanned or photo-heavy PDFs, switch to Smart Hybrid, Balanced Image Compression, or Target Size (KB) mode.';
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
    recompressedImagesCount,
    targetSizeKb,
    targetMet,
  };
}

/**
 * Tool 4: Rotate individual or all PDF pages while preserving content and dimensions.
 */
export async function rotatePdf(
  sourceBytes: Uint8Array,
  pageRotationDeltas: Record<number, number>,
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
  sourcePageNumber: number;
  rotationDelta?: number;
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

export type PageNumberFormat =
  | 'number'
  | 'page-number'
  | 'number-of-total'
  | 'page-number-of-total'
  | 'roman-lower'
  | 'roman-upper'
  | 'bates'
  | 'custom';

export type PdfFontFamilyOption = 'helvetica' | 'times' | 'courier';

export interface AddPageNumbersOptions {
  position: PageNumberPosition;
  fontSize: number;
  colorHex: string;
  startNumber: number;
  format: PageNumberFormat;
  marginPt: number;
  skipPages?: number[];
  /** Optional font family (defaults to Helvetica). */
  fontFamily?: PdfFontFamilyOption;
  bold?: boolean;
  /** Mirror left/right alignment on even pages for facing-page book layouts. */
  mirrorEvenPages?: boolean;
  /** Render a subtle light pill behind page numbers for readability over dark footers. */
  backgroundPill?: boolean;
  /** Bates prefix, e.g. "EXH-" */
  batesPrefix?: string;
  /** Bates suffix, e.g. "" */
  batesSuffix?: string;
  /** Bates zero-pad digits (default 4). */
  batesDigits?: number;
  /** Custom template supporting {page} and {total}. */
  customTemplate?: string;
}

async function embedStandardFontChoice(
  doc: PDFDocument,
  family: PdfFontFamilyOption = 'helvetica',
  bold = false,
): Promise<PDFFont> {
  if (family === 'times') {
    return doc.embedFont(bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman);
  }
  if (family === 'courier') {
    return doc.embedFont(bold ? StandardFonts.CourierBold : StandardFonts.Courier);
  }
  return doc.embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
}

export function formatPageNumberLabel(
  seq: number,
  totalDisplay: number,
  options: Pick<
    AddPageNumbersOptions,
    'format' | 'batesPrefix' | 'batesSuffix' | 'batesDigits' | 'customTemplate'
  >,
): string {
  switch (options.format) {
    case 'page-number':
      return `Page ${seq}`;
    case 'number-of-total':
      return `${seq} / ${totalDisplay}`;
    case 'page-number-of-total':
      return `Page ${seq} of ${totalDisplay}`;
    case 'roman-lower':
      return toRomanNumeral(seq, true);
    case 'roman-upper':
      return toRomanNumeral(seq, false);
    case 'bates':
      return formatBatesNumber(
        seq,
        options.batesPrefix ?? 'DOC-',
        options.batesSuffix ?? '',
        options.batesDigits ?? 4,
      );
    case 'custom':
      return (options.customTemplate || 'Page {page} of {total}')
        .replace(/\{page\}/gi, String(seq))
        .replace(/\{total\}/gi, String(totalDisplay));
    default:
      return `${seq}`;
  }
}

function resolveMirroredPosition(
  pos: PageNumberPosition,
  pageNum: number,
  mirrorEvenPages?: boolean,
): PageNumberPosition {
  if (!mirrorEvenPages || pageNum % 2 === 1) return pos;
  if (pos === 'top-left') return 'top-right';
  if (pos === 'top-right') return 'top-left';
  if (pos === 'bottom-left') return 'bottom-right';
  if (pos === 'bottom-right') return 'bottom-left';
  return pos;
}

/**
 * Tool 7: Stamp customizable page numbers (numeric, Roman, Bates, custom template) onto PDF pages
 * with Unicode safety and rotated/cropped page coordinate awareness.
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
  const font = await embedStandardFontChoice(doc, options.fontFamily ?? 'helvetica', Boolean(options.bold));
  const pages = doc.getPages();
  const skipSet = new Set(options.skipPages ?? []);
  const colorParts = hexToRgbNormalized(options.colorHex);
  const textColor = rgb(colorParts.r, colorParts.g, colorParts.b);

  const numberedTotal = pages.filter((_, idx) => !skipSet.has(idx + 1)).length;
  let seq = options.startNumber;
  let numberedCount = 0;

  for (let idx = 0; idx < pages.length; idx += 1) {
    throwIfAborted(signal);
    const page = pages[idx];
    const pageNum = idx + 1;
    if (skipSet.has(pageNum)) continue;

    const totalDisplay = options.startNumber + numberedTotal - 1;
    const label = formatPageNumberLabel(seq, totalDisplay, options);
    const geom = getPageVisualGeometry(page);
    const margin = Math.max(10, Math.min(120, options.marginPt));
    const effectivePos = resolveMirroredPosition(options.position, pageNum, options.mirrorEvenPages);

    const needsUnicodeStamp = !isWinAnsiEncodable(label);

    if (needsUnicodeStamp) {
      const rendered = await renderUnicodeTextToPng(label, {
        fontSizePt: options.fontSize,
        colorHex: options.colorHex,
        fontWeight: options.bold ? 'bold' : 'normal',
        backgroundHex: options.backgroundPill ? 'rgba(255,255,255,0.88)' : null,
        paddingPt: options.backgroundPill ? 5 : 2,
      });

      if (rendered) {
        const embedded = await doc.embedPng(rendered.pngBytes);
        let vx = margin;
        if (effectivePos.endsWith('center')) {
          vx = (geom.visualWidth - rendered.widthPt) / 2;
        } else if (effectivePos.endsWith('right')) {
          vx = Math.max(margin, geom.visualWidth - rendered.widthPt - margin);
        }
        const vyTop = effectivePos.startsWith('top')
          ? margin
          : Math.max(margin, geom.visualHeight - margin - rendered.heightPt);

        const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, rendered.widthPt, rendered.heightPt);
        page.drawImage(embedded, {
          x: mapped.x,
          y: mapped.y,
          width: mapped.width,
          height: mapped.height,
          rotate: mapped.rotate,
        });
        seq += 1;
        numberedCount += 1;
        continue;
      }
    }

    const safeLabel = needsUnicodeStamp ? toWinAnsiFallback(label) : label;
    const textWidth = font.widthOfTextAtSize(safeLabel, options.fontSize);
    const textHeight = options.fontSize * 1.15;

    let vx = margin;
    if (effectivePos.endsWith('center')) {
      vx = (geom.visualWidth - textWidth) / 2;
    } else if (effectivePos.endsWith('right')) {
      vx = Math.max(margin, geom.visualWidth - textWidth - margin);
    }
    const vyTop = effectivePos.startsWith('top')
      ? margin
      : Math.max(margin, geom.visualHeight - margin - textHeight);

    if (options.backgroundPill) {
      const padX = 6;
      const padY = 3;
      const pillMapped = mapVisualRectToPdfPage(
        geom,
        Math.max(0, vx - padX),
        Math.max(0, vyTop - padY),
        textWidth + padX * 2,
        textHeight + padY * 2,
      );
      page.drawRectangle({
        x: pillMapped.x,
        y: pillMapped.y,
        width: pillMapped.width,
        height: pillMapped.height,
        rotate: pillMapped.rotate,
        color: rgb(1, 1, 1),
        opacity: 0.88,
      });
    }

    const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, textWidth, options.fontSize);
    page.drawText(safeLabel, {
      x: mapped.x,
      y: mapped.y,
      size: options.fontSize,
      font,
      color: textColor,
      rotate: mapped.rotate,
    });

    seq += 1;
    numberedCount += 1;
  }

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
  opacity: number;
  rotation: number;
  position: WatermarkPosition;
  targetPages?: number[];
  fontFamily?: PdfFontFamilyOption;
}

export interface AddImageWatermarkOptions {
  imageBytes: Uint8Array;
  imageMimeType: 'image/png' | 'image/jpeg';
  /** Logo width as ratio 0.08..0.85 of visual page width. */
  widthRatio: number;
  opacity: number;
  rotation: number;
  position: WatermarkPosition;
  targetPages?: number[];
}

/**
 * Tool 8A: Apply Unicode-safe & rotation-aware text watermark across all or selected PDF pages.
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
  const font = await embedStandardFontChoice(doc, options.fontFamily ?? 'helvetica', true);
  const pages = doc.getPages();
  const targetSet =
    options.targetPages && options.targetPages.length > 0
      ? new Set(options.targetPages)
      : null;

  const { r, g, b } = hexToRgbNormalized(options.colorHex);
  const color = rgb(r, g, b);
  const opacity = Math.max(0.05, Math.min(1, options.opacity));
  const needsUnicodeStamp = !isWinAnsiEncodable(cleanText);

  let unicodeStamp: { image: PDFImage; widthPt: number; heightPt: number } | null = null;
  if (needsUnicodeStamp) {
    const rendered = await renderUnicodeTextToPng(cleanText, {
      fontSizePt: options.fontSize,
      colorHex: options.colorHex,
      fontWeight: 'bold',
      paddingPt: 4,
    });
    if (rendered) {
      unicodeStamp = {
        image: await doc.embedPng(rendered.pngBytes),
        widthPt: rendered.widthPt,
        heightPt: rendered.heightPt,
      };
    }
  }

  const safeText = needsUnicodeStamp ? toWinAnsiFallback(cleanText) : cleanText;
  let watermarkedCount = 0;

  pages.forEach((page, index) => {
    const pageNumber = index + 1;
    if (targetSet && !targetSet.has(pageNumber)) return;

    const geom = getPageVisualGeometry(page);
    const width = geom.visualWidth;
    const height = geom.visualHeight;
    const itemW = unicodeStamp ? unicodeStamp.widthPt : font.widthOfTextAtSize(safeText, options.fontSize);
    const itemH = unicodeStamp ? unicodeStamp.heightPt : options.fontSize;

    const drawOne = (vx: number, vyTop: number) => {
      const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, itemW, itemH, options.rotation);
      if (unicodeStamp) {
        page.drawImage(unicodeStamp.image, {
          x: mapped.x,
          y: mapped.y,
          width: mapped.width,
          height: mapped.height,
          opacity,
          rotate: mapped.rotate,
        });
      } else {
        page.drawText(safeText, {
          x: mapped.x,
          y: mapped.y,
          size: options.fontSize,
          font,
          color,
          opacity,
          rotate: mapped.rotate,
        });
      }
    };

    if (options.position === 'tiled') {
      const stepX = Math.max(160, itemW + 90);
      const stepY = Math.max(120, itemH * 3.2);
      for (let vx = 20; vx < width; vx += stepX) {
        for (let vyTop = 30; vyTop < height; vyTop += stepY) {
          drawOne(vx, vyTop);
        }
      }
    } else {
      const margin = 40;
      let vx = (width - itemW) / 2;
      let vyTop = (height - itemH) / 2;

      if (options.position === 'top-left') {
        vx = margin;
        vyTop = margin;
      } else if (options.position === 'top-right') {
        vx = Math.max(margin, width - itemW - margin);
        vyTop = margin;
      } else if (options.position === 'bottom-left') {
        vx = margin;
        vyTop = Math.max(margin, height - itemH - margin);
      } else if (options.position === 'bottom-right') {
        vx = Math.max(margin, width - itemW - margin);
        vyTop = Math.max(margin, height - itemH - margin);
      }

      drawOne(vx, vyTop);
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

/**
 * Tool 8B: Apply a PNG or JPEG logo/image watermark across all or selected PDF pages.
 */
export async function addImageWatermark(
  sourceBytes: Uint8Array,
  options: AddImageWatermarkOptions,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; watermarkedCount: number }> {
  if (!options.imageBytes || options.imageBytes.byteLength === 0) {
    throw new Error('Choose a PNG or JPEG logo image before applying.');
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 20, message: 'Loading PDF and embedding logo...' });
  const doc = await loadEditablePdf(sourceBytes);
  const embedded =
    options.imageMimeType === 'image/jpeg'
      ? await doc.embedJpg(options.imageBytes)
      : await doc.embedPng(options.imageBytes);

  const pages = doc.getPages();
  const targetSet =
    options.targetPages && options.targetPages.length > 0
      ? new Set(options.targetPages)
      : null;

  const opacity = Math.max(0.05, Math.min(1, options.opacity));
  const widthRatio = Math.max(0.06, Math.min(0.85, options.widthRatio));
  const aspect = embedded.height / Math.max(1, embedded.width);
  let watermarkedCount = 0;

  pages.forEach((page, index) => {
    const pageNumber = index + 1;
    if (targetSet && !targetSet.has(pageNumber)) return;

    const geom = getPageVisualGeometry(page);
    const drawW = geom.visualWidth * widthRatio;
    const drawH = drawW * aspect;

    const drawOne = (vx: number, vyTop: number) => {
      const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, drawW, drawH, options.rotation);
      page.drawImage(embedded, {
        x: mapped.x,
        y: mapped.y,
        width: mapped.width,
        height: mapped.height,
        opacity,
        rotate: mapped.rotate,
      });
    };

    if (options.position === 'tiled') {
      const stepX = Math.max(120, drawW + 70);
      const stepY = Math.max(120, drawH + 70);
      for (let vx = 24; vx < geom.visualWidth; vx += stepX) {
        for (let vyTop = 24; vyTop < geom.visualHeight; vyTop += stepY) {
          drawOne(vx, vyTop);
        }
      }
    } else {
      const margin = 36;
      let vx = (geom.visualWidth - drawW) / 2;
      let vyTop = (geom.visualHeight - drawH) / 2;

      if (options.position === 'top-left') {
        vx = margin;
        vyTop = margin;
      } else if (options.position === 'top-right') {
        vx = Math.max(margin, geom.visualWidth - drawW - margin);
        vyTop = margin;
      } else if (options.position === 'bottom-left') {
        vx = margin;
        vyTop = Math.max(margin, geom.visualHeight - drawH - margin);
      } else if (options.position === 'bottom-right') {
        vx = Math.max(margin, geom.visualWidth - drawW - margin);
        vyTop = Math.max(margin, geom.visualHeight - drawH - margin);
      }
      drawOne(vx, vyTop);
    }

    watermarkedCount += 1;
  });

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Saving watermarked PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({
    percent: 100,
    message: `Applied logo watermark to ${watermarkedCount} page(s).`,
  });
  return { bytes, pageCount: pages.length, watermarkedCount };
}

export interface SignPdfOptions {
  signatureImageBytes: Uint8Array;
  signatureMimeType: 'image/png' | 'image/jpeg';
  pageNumber: number;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
}

export interface SignPdfPlacementItem {
  kind: 'image' | 'text';
  /** Target 1-based page number, or 'all' to stamp on every page. */
  pageNumber: number | 'all';
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  imageBytes?: Uint8Array;
  imageMimeType?: 'image/png' | 'image/jpeg';
  text?: string;
  fontSizePt?: number;
  colorHex?: string;
}

function drawImagePlacementOnPage(
  page: PDFPage,
  embeddedImage: PDFImage,
  xRatio: number,
  yRatio: number,
  widthRatio: number,
): void {
  const geom = getPageVisualGeometry(page);
  const drawW = Math.max(20, Math.min(geom.visualWidth * 0.9, geom.visualWidth * widthRatio));
  const aspect = embeddedImage.height / Math.max(1, embeddedImage.width);
  const drawH = drawW * aspect;

  const vx = Math.max(0, Math.min(geom.visualWidth - drawW, geom.visualWidth * xRatio));
  const vyTop = Math.max(0, Math.min(geom.visualHeight - drawH, geom.visualHeight * yRatio));

  const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, drawW, drawH);
  page.drawImage(embeddedImage, {
    x: mapped.x,
    y: mapped.y,
    width: mapped.width,
    height: mapped.height,
    rotate: mapped.rotate,
  });
}

/**
 * Tool 9: Embed a visual electronic signature image onto a chosen PDF page (rotation & CropBox aware).
 */
export async function signPdfDocument(
  sourceBytes: Uint8Array,
  options: SignPdfOptions,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  return signPdfDocumentMulti(
    sourceBytes,
    [
      {
        kind: 'image',
        pageNumber: options.pageNumber,
        xRatio: options.xRatio,
        yRatio: options.yRatio,
        widthRatio: options.widthRatio,
        imageBytes: options.signatureImageBytes,
        imageMimeType: options.signatureMimeType,
      },
    ],
    onProgress,
    signal,
  );
}

/**
 * Tool 9 Pro: Embed multiple visual signatures, initials, date stamps, text labels, and checkmarks
 * across one or multiple pages (rotation & CropBox aware, Unicode-safe).
 */
export async function signPdfDocumentMulti(
  sourceBytes: Uint8Array,
  placements: SignPdfPlacementItem[],
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; placedCount: number }> {
  if (placements.length === 0) {
    throw new Error('Add at least one signature or field to place on the PDF.');
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 25, message: 'Loading PDF and preparing signature elements...' });
  const doc = await loadEditablePdf(sourceBytes);
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);

  // Cache embedded images by byte reference
  const imageCache = new Map<Uint8Array, PDFImage>();
  let placedCount = 0;

  for (let i = 0; i < placements.length; i += 1) {
    throwIfAborted(signal);
    const item = placements[i];
    const targetPages: PDFPage[] =
      item.pageNumber === 'all'
        ? pages
        : (() => {
            if (item.pageNumber < 1 || item.pageNumber > pages.length) {
              throw new Error(`Target page ${item.pageNumber} is out of range (1–${pages.length}).`);
            }
            return [pages[item.pageNumber - 1]];
          })();

    if (item.kind === 'image' && item.imageBytes) {
      let embedded = imageCache.get(item.imageBytes);
      if (!embedded) {
        embedded =
          item.imageMimeType === 'image/jpeg'
            ? await doc.embedJpg(item.imageBytes)
            : await doc.embedPng(item.imageBytes);
        imageCache.set(item.imageBytes, embedded);
      }
      for (const page of targetPages) {
        drawImagePlacementOnPage(page, embedded, item.xRatio, item.yRatio, item.widthRatio);
        placedCount += 1;
      }
    } else if (item.kind === 'text' && item.text?.trim()) {
      const label = item.text.trim();
      const fontSize = Math.max(8, Math.min(48, item.fontSizePt ?? 13));
      const colorHex = item.colorHex ?? '#0f172a';
      const { r, g, b } = hexToRgbNormalized(colorHex);
      const color = rgb(r, g, b);
      const needsUnicode = !isWinAnsiEncodable(label);
      let unicodeImg: { image: PDFImage; widthPt: number; heightPt: number } | null = null;
      if (needsUnicode) {
        const rendered = await renderUnicodeTextToPng(label, {
          fontSizePt: fontSize,
          colorHex,
          fontWeight: 'bold',
          paddingPt: 2,
        });
        if (rendered) {
          unicodeImg = {
            image: await doc.embedPng(rendered.pngBytes),
            widthPt: rendered.widthPt,
            heightPt: rendered.heightPt,
          };
        }
      }

      for (const page of targetPages) {
        const geom = getPageVisualGeometry(page);
        if (unicodeImg) {
          const vx = Math.max(
            0,
            Math.min(geom.visualWidth - unicodeImg.widthPt, geom.visualWidth * item.xRatio),
          );
          const vyTop = Math.max(
            0,
            Math.min(geom.visualHeight - unicodeImg.heightPt, geom.visualHeight * item.yRatio),
          );
          const mapped = mapVisualRectToPdfPage(
            geom,
            vx,
            vyTop,
            unicodeImg.widthPt,
            unicodeImg.heightPt,
          );
          page.drawImage(unicodeImg.image, {
            x: mapped.x,
            y: mapped.y,
            width: mapped.width,
            height: mapped.height,
            rotate: mapped.rotate,
          });
        } else {
          const safe = needsUnicode ? toWinAnsiFallback(label) : label;
          const textW = font.widthOfTextAtSize(safe, fontSize);
          const vx = Math.max(0, Math.min(geom.visualWidth - textW, geom.visualWidth * item.xRatio));
          const vyTop = Math.max(
            0,
            Math.min(geom.visualHeight - fontSize * 1.2, geom.visualHeight * item.yRatio),
          );
          const mapped = mapVisualRectToPdfPage(geom, vx, vyTop, textW, fontSize);
          page.drawText(safe, {
            x: mapped.x,
            y: mapped.y,
            size: fontSize,
            font,
            color,
            rotate: mapped.rotate,
          });
        }
        placedCount += 1;
      }
    }
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 85, message: 'Saving signed PDF...' });
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.({
    percent: 100,
    message: `Embedded ${placedCount} signature element${placedCount === 1 ? '' : 's'} successfully.`,
  });
  return { bytes, pageCount: pages.length, placedCount };
}
