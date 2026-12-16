import JSZip from 'jszip';
import type { DetectedFileSignature, ToolOutputItem, ToolOutputKind } from '../types/engine';
import { detectInAppBrowser } from './inAppBrowserService';

export const INAPP_DOWNLOAD_EVENT = 'tuttotools:inapp-download';

export interface InAppDownloadEventDetail {
  blob: Blob;
  fileName: string;
  appName: string;
  platform: 'android' | 'ios' | 'other';
}

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), SIZE_UNITS.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  const formatted = exponent === 0 ? Math.round(value).toString() : value.toFixed(value >= 100 ? 0 : 1);
  return `${formatted} ${SIZE_UNITS[exponent]}`;
}

export function getFileExtension(fileName: string): string {
  const cleaned = fileName.trim();
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === cleaned.length - 1) {
    return '';
  }
  return cleaned.slice(lastDot).toLowerCase();
}

export function sanitizeFilename(rawName: string, fallback = 'tuttotools-output'): string {
  const normalized = rawName
    .normalize('NFKC')
    // Strip path separators and path traversal fragments
    .replace(/[/\\]+/g, '-')
    .replace(/\.\.+/g, '.');

  // Remove ASCII control characters (0x00–0x1F, 0x7F) and Windows/POSIX unsafe chars
  let cleaned = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    const ch = normalized[i];
    if (code < 32 || code === 127) continue;
    if ('<>:"|?*'.includes(ch)) {
      cleaned += '-';
    } else {
      cleaned += ch;
    }
  }

  cleaned = cleaned
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/[-_]+\./g, '.')
    .replace(/^[-.\s]+|[-.\s]+$/g, '');

  if (!cleaned) {
    return fallback;
  }

  // Reserve space for extension when truncating long filenames
  const maxLength = 120;
  if (cleaned.length > maxLength) {
    const ext = getFileExtension(cleaned);
    if (ext && ext.length <= 16) {
      const stem = cleaned.slice(0, maxLength - ext.length).replace(/[-.\s]+$/g, '');
      return `${stem || fallback}${ext}`;
    }
    return cleaned.slice(0, maxLength);
  }

  return cleaned;
}

export function generateOutputFilename(
  baseName: string,
  suffix: string,
  newExtension?: string,
): string {
  const safeBase = sanitizeFilename(baseName, 'document');
  const existingExt = getFileExtension(safeBase);
  const stem = existingExt ? safeBase.slice(0, -existingExt.length) : safeBase;
  const normalizedExt = newExtension
    ? newExtension.startsWith('.')
      ? newExtension.toLowerCase()
      : `.${newExtension.toLowerCase()}`
    : existingExt;
  const cleanSuffix = suffix ? `-${sanitizeFilename(suffix, '')}` : '';
  return sanitizeFilename(`${stem}${cleanSuffix}${normalizedExt}`, `tuttotools-output${normalizedExt}`);
}

export async function readFileAsArrayBuffer(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as ArrayBuffer.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file bytes.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function readFileAsText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as text.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file text.'));
    reader.readAsText(file);
  });
}

export async function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as Data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file as Data URL.'));
    reader.readAsDataURL(file);
  });
}

export async function readFileHeaderBytes(file: Blob, byteLength = 32): Promise<Uint8Array> {
  const slice = file.slice(0, Math.min(byteLength, file.size));
  const buffer = await readFileAsArrayBuffer(slice);
  return new Uint8Array(buffer);
}

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += String.fromCharCode(bytes[offset + i]);
  }
  return result;
}

function findPdfHeaderOffset(bytes: Uint8Array, maxScan = 1024): number {
  const limit = Math.min(bytes.length, maxScan) - 5;
  for (let i = 0; i <= limit; i += 1) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      // Offset 0 matches any "%PDF-"; non-zero offsets require a PDF version digit (e.g. %PDF-1.7)
      if (i === 0) return 0;
      const next = bytes[i + 5];
      if (next !== undefined && next >= 0x30 && next <= 0x39) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Detects file format from binary magic-byte signatures so validation never relies
 * exclusively on browser MIME strings or user-editable filename extensions.
 */
export function detectMimeFromSignature(bytes: Uint8Array): DetectedFileSignature | null {
  if (bytes.length === 0) return null;

  // PDF: "%PDF-" anywhere within the first 1,024 bytes per ISO 32000-1
  if (findPdfHeaderOffset(bytes, 1024) !== -1) {
    return { format: 'PDF', mimeTypes: ['application/pdf'], extensions: ['.pdf'] };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { format: 'PNG', mimeTypes: ['image/png'], extensions: ['.png'] };
  }

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return {
      format: 'JPEG',
      mimeTypes: ['image/jpeg', 'image/jpg'],
      extensions: ['.jpg', '.jpeg'],
    };
  }

  // GIF: GIF87a / GIF89a
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return { format: 'GIF', mimeTypes: ['image/gif'], extensions: ['.gif'] };
  }

  // RIFF container: WEBP or WAVE
  if (asciiAt(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const subType = asciiAt(bytes, 8, 4);
    if (subType === 'WEBP') {
      return { format: 'WebP', mimeTypes: ['image/webp'], extensions: ['.webp'] };
    }
    if (subType === 'WAVE') {
      return {
        format: 'WAV',
        mimeTypes: ['audio/wav', 'audio/x-wav', 'audio/wave'],
        extensions: ['.wav'],
      };
    }
  }

  // BMP: "BM"
  if (startsWithBytes(bytes, [0x42, 0x4d])) {
    return { format: 'BMP', mimeTypes: ['image/bmp'], extensions: ['.bmp'] };
  }

  // ZIP / Office Open XML (XLSX, DOCX)
  if (
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return {
      format: 'ZIP/Office',
      mimeTypes: [
        'application/zip',
        'application/x-zip-compressed',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      extensions: ['.zip', '.xlsx', '.docx'],
    };
  }

  // Legacy Microsoft Compound Binary (XLS)
  if (startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return {
      format: 'XLS',
      mimeTypes: ['application/vnd.ms-excel'],
      extensions: ['.xls'],
    };
  }

  // FLAC: "fLaC"
  if (asciiAt(bytes, 0, 4) === 'fLaC') {
    return {
      format: 'FLAC',
      mimeTypes: ['audio/flac', 'audio/x-flac'],
      extensions: ['.flac'],
    };
  }

  // AAC (ADTS header: FF F1 or FF F9)
  if (startsWithBytes(bytes, [0xff, 0xf1]) || startsWithBytes(bytes, [0xff, 0xf9])) {
    return {
      format: 'AAC',
      mimeTypes: ['audio/aac', 'audio/x-aac'],
      extensions: ['.aac'],
    };
  }

  // MP3 (ID3 tag or MPEG1/2/2.5 Layer III audio frame sync)
  if (
    asciiAt(bytes, 0, 3) === 'ID3' ||
    startsWithBytes(bytes, [0xff, 0xfb]) ||
    startsWithBytes(bytes, [0xff, 0xfa]) ||
    startsWithBytes(bytes, [0xff, 0xf3]) ||
    startsWithBytes(bytes, [0xff, 0xf2]) ||
    startsWithBytes(bytes, [0xff, 0xe3]) ||
    startsWithBytes(bytes, [0xff, 0xe2])
  ) {
    return {
      format: 'MP3',
      mimeTypes: ['audio/mpeg', 'audio/mp3'],
      extensions: ['.mp3'],
    };
  }

  // OGG / OGV: "OggS"
  if (asciiAt(bytes, 0, 4) === 'OggS') {
    return {
      format: 'OGG',
      mimeTypes: ['audio/ogg', 'video/ogg'],
      extensions: ['.ogg', '.ogv'],
    };
  }

  // ISO Base Media (AVIF vs MP4 / M4A / MOV): "ftyp" at byte offset 4
  if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const majorBrand = asciiAt(bytes, 8, 4);
    const compatWindow = asciiAt(bytes, 16, Math.min(16, Math.max(0, bytes.length - 16)));
    if (
      majorBrand === 'avif' ||
      majorBrand === 'avis' ||
      (majorBrand === 'mif1' && (compatWindow.includes('avif') || compatWindow.includes('avis')))
    ) {
      return {
        format: 'AVIF',
        mimeTypes: ['image/avif'],
        extensions: ['.avif'],
      };
    }
    return {
      format: 'MP4/Media',
      mimeTypes: ['video/mp4', 'audio/mp4', 'audio/x-m4a', 'video/quicktime'],
      extensions: ['.mp4', '.m4a', '.mov', '.m4v'],
    };
  }

  // EBML (WebM / Matroska MKV): 1A 45 DF A3
  if (startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return {
      format: 'WebM/MKV',
      mimeTypes: ['video/webm', 'audio/webm', 'video/x-matroska', 'audio/x-matroska'],
      extensions: ['.webm', '.mkv'],
    };
  }

  // SVG XML text header detection (inspected strictly; sanitized before any rendering)
  const textHeader = asciiAt(bytes, 0, Math.min(bytes.length, 32)).trimStart().toLowerCase();
  if (textHeader.startsWith('<svg') || textHeader.startsWith('<?xml')) {
    return {
      format: 'SVG',
      mimeTypes: ['image/svg+xml'],
      extensions: ['.svg'],
    };
  }

  return null;
}

export function inferFriendlyFileType(file: File, detectedFormat: string | null): string {
  if (detectedFormat) return detectedFormat;
  const ext = getFileExtension(file.name);
  if (ext) return ext.slice(1).toUpperCase();
  if (file.type) {
    const parts = file.type.split('/');
    return (parts[1] ?? file.type).toUpperCase();
  }
  return 'FILE';
}

export class ObjectUrlManager {
  private readonly activeUrls = new Set<string>();

  create(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.activeUrls.add(url);
    return url;
  }

  revoke(url?: string | null): void {
    if (!url) return;
    if (this.activeUrls.has(url)) {
      URL.revokeObjectURL(url);
      this.activeUrls.delete(url);
    }
  }

  revokeAll(): void {
    for (const url of this.activeUrls) {
      URL.revokeObjectURL(url);
    }
    this.activeUrls.clear();
  }

  get count(): number {
    return this.activeUrls.size;
  }
}

export interface CreateBlobOutputOptions {
  id?: string;
  label: string;
  fileName: string;
  mimeType: string;
  kind?: ToolOutputKind;
  metadata?: Record<string, string | number>;
  urlManager?: ObjectUrlManager;
}

export function createBlobOutput(
  data: BlobPart | BlobPart[],
  options: CreateBlobOutputOptions,
): ToolOutputItem {
  const parts = Array.isArray(data) ? data : [data];
  const blob = new Blob(parts, { type: options.mimeType });
  const safeName = sanitizeFilename(options.fileName, 'tuttotools-output');
  const kind: ToolOutputKind =
    options.kind ?? (options.mimeType.startsWith('image/') ? 'image' : 'file');

  const objectUrl = options.urlManager ? options.urlManager.create(blob) : undefined;

  return {
    id: options.id ?? `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: options.label,
    fileName: safeName,
    mimeType: options.mimeType,
    kind,
    blob,
    sizeBytes: blob.size,
    objectUrl,
    metadata: options.metadata,
  };
}

export function createTextOutput(
  textContent: string,
  options: {
    id?: string;
    label: string;
    fileName?: string;
    mimeType?: string;
    kind?: 'text' | 'json';
    metadata?: Record<string, string | number>;
  },
): ToolOutputItem {
  const mimeType = options.mimeType ?? 'text/plain;charset=utf-8';
  const blob = new Blob([textContent], { type: mimeType });
  return {
    id: options.id ?? `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: options.label,
    fileName: options.fileName ? sanitizeFilename(options.fileName) : undefined,
    mimeType,
    kind: options.kind ?? 'text',
    blob,
    textContent,
    sizeBytes: blob.size,
    metadata: options.metadata,
  };
}

export function downloadBlob(blob: Blob, fileName: string): string {
  const safeName = sanitizeFilename(fileName, 'tuttotools-download');
  const inApp = detectInAppBrowser();

  if (inApp.isInApp && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<InAppDownloadEventDetail>(INAPP_DOWNLOAD_EVENT, {
        detail: {
          blob,
          fileName: safeName,
          appName: inApp.appName ?? 'In-App Browser',
          platform: inApp.platform,
        },
      }),
    );
    return safeName;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // Schedule cleanup after browser initiates download
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  return safeName;
}

export async function createZipFromOutputs(
  outputs: ToolOutputItem[],
  zipFileName = 'tuttotools-files.zip',
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of outputs) {
    let content: ArrayBuffer | string | undefined;
    if (item.blob) {
      content = await readFileAsArrayBuffer(item.blob);
    } else if (typeof item.textContent === 'string') {
      content = item.textContent;
    }
    if (content === undefined) continue;

    const baseName = sanitizeFilename(item.fileName ?? item.label, 'file');
    const seenCount = usedNames.get(baseName) ?? 0;
    usedNames.set(baseName, seenCount + 1);

    let uniqueName = baseName;
    if (seenCount > 0) {
      const ext = getFileExtension(baseName);
      const stem = ext ? baseName.slice(0, -ext.length) : baseName;
      uniqueName = `${stem}-${seenCount + 1}${ext}`;
    }

    zip.file(uniqueName, content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeZipName = sanitizeFilename(
    zipFileName.toLowerCase().endsWith('.zip') ? zipFileName : `${zipFileName}.zip`,
    'tuttotools-files.zip',
  );

  return { blob, fileName: safeZipName };
}
