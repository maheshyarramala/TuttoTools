import JSZip from 'jszip';
import {
  detectMimeFromSignature,
  getFileExtension,
  readFileAsArrayBuffer,
  readFileHeaderBytes,
  sanitizeFilename,
} from '../fileService';

export const ZIP_LIMITS = {
  MAX_CREATE_FILES: 250,
  MAX_CREATE_BYTES: 200 * 1024 * 1024,
  MAX_ZIP_FILE_BYTES: 150 * 1024 * 1024,
  MAX_UNZIP_ENTRIES: 500,
  MAX_UNZIP_TOTAL_BYTES: 250 * 1024 * 1024,
} as const;

export type ZipCompressionLevel = 'store' | 'balanced' | 'maximum';

export interface ZipEntryInfo {
  path: string;
  name: string;
  isDirectory: boolean;
  uncompressedBytes: number;
  compressedBytes: number;
  modifiedAt: Date | null;
}

export interface InspectedZipArchive {
  fileName: string;
  archiveBytes: number;
  totalUncompressedBytes: number;
  fileCount: number;
  folderCount: number;
  entries: ZipEntryInfo[];
  extractFileBlob: (entryPath: string) => Promise<Blob>;
}

/**
 * Prevents Zip Slip / path traversal when reading or creating archive entry names.
 */
export function sanitizeZipEntryPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const safeSegments = normalized
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) => sanitizeFilename(seg, 'item'));
  return safeSegments.join('/') || 'file';
}

export async function createZipArchive(
  files: Array<{ file: File; archivePath?: string }>,
  options: {
    zipFileName?: string;
    compression?: ZipCompressionLevel;
  } = {},
): Promise<{
  blob: Blob;
  fileName: string;
  inputBytes: number;
  outputBytes: number;
  entryCount: number;
}> {
  if (files.length === 0) {
    throw new Error('Add at least one file to build a ZIP archive.');
  }
  if (files.length > ZIP_LIMITS.MAX_CREATE_FILES) {
    throw new Error(`Exceeded the ${ZIP_LIMITS.MAX_CREATE_FILES}-file browser limit for ZIP creation.`);
  }

  let inputBytes = 0;
  for (const item of files) {
    inputBytes += item.file.size;
  }
  if (inputBytes > ZIP_LIMITS.MAX_CREATE_BYTES) {
    throw new Error('Combined input files exceed the 200 MB browser memory safeguard.');
  }

  const zip = new JSZip();
  const usedPaths = new Map<string, number>();

  for (const item of files) {
    const rawPath = item.archivePath || item.file.name;
    const basePath = sanitizeZipEntryPath(rawPath);
    const seen = usedPaths.get(basePath) ?? 0;
    usedPaths.set(basePath, seen + 1);

    let finalPath = basePath;
    if (seen > 0) {
      const ext = getFileExtension(basePath);
      const stem = ext ? basePath.slice(0, -ext.length) : basePath;
      finalPath = `${stem}-${seen + 1}${ext}`;
    }

    const bytes = await readFileAsArrayBuffer(item.file);
    zip.file(finalPath, bytes);
  }

  const level = options.compression ?? 'balanced';
  const compressionOptions =
    level === 'store'
      ? ({ compression: 'STORE' } as const)
      : ({
          compression: 'DEFLATE',
          compressionOptions: { level: level === 'maximum' ? 9 : 5 },
        } as const);

  const blob = await zip.generateAsync({
    type: 'blob',
    ...compressionOptions,
  });

  const requested = (options.zipFileName || 'tuttotools-archive').trim();
  const cleanName = sanitizeFilename(
    requested.toLowerCase().endsWith('.zip') ? requested : `${requested}.zip`,
    'tuttotools-archive.zip',
  );

  return {
    blob,
    fileName: cleanName,
    inputBytes,
    outputBytes: blob.size,
    entryCount: files.length,
  };
}

export async function inspectZipArchive(file: File): Promise<InspectedZipArchive> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  if (file.size > ZIP_LIMITS.MAX_ZIP_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 150 MB ZIP inspection limit.`);
  }

  const header = await readFileHeaderBytes(file, 16);
  const sig = detectMimeFromSignature(header);
  if (sig && sig.format !== 'ZIP/Office') {
    throw new Error(`"${file.name}" appears to be ${sig.format} rather than a valid ZIP archive.`);
  }

  const buffer = await readFileAsArrayBuffer(file);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error(`Could not open "${file.name}" as a valid ZIP archive (file may be corrupted or encrypted).`);
  }

  const entries: ZipEntryInfo[] = [];
  let fileCount = 0;
  let folderCount = 0;
  let totalUncompressedBytes = 0;

  const rawEntries = Object.entries(zip.files);
  if (rawEntries.length > ZIP_LIMITS.MAX_UNZIP_ENTRIES) {
    throw new Error(
      `Archive contains ${rawEntries.length} entries, exceeding the ${ZIP_LIMITS.MAX_UNZIP_ENTRIES}-entry safety cap.`,
    );
  }

  for (const [entryPath, zipObj] of rawEntries) {
    const internalData = (zipObj as unknown as {
      _data?: { uncompressedSize?: number; compressedSize?: number };
    })._data;
    const uncompressedBytes = Math.max(0, Number(internalData?.uncompressedSize ?? 0));
    const compressedBytes = Math.max(0, Number(internalData?.compressedSize ?? 0));

    totalUncompressedBytes += uncompressedBytes;
    if (totalUncompressedBytes > ZIP_LIMITS.MAX_UNZIP_TOTAL_BYTES) {
      throw new Error(
        'Archive uncompressed size exceeds the 250 MB browser zip-bomb protection safeguard.',
      );
    }

    if (zipObj.dir) {
      folderCount += 1;
    } else {
      fileCount += 1;
    }

    const parts = entryPath.replace(/\/+$/, '').split('/');
    entries.push({
      path: entryPath,
      name: parts[parts.length - 1] || entryPath,
      isDirectory: zipObj.dir,
      uncompressedBytes,
      compressedBytes,
      modifiedAt: zipObj.date ?? null,
    });
  }

  return {
    fileName: file.name,
    archiveBytes: file.size,
    totalUncompressedBytes,
    fileCount,
    folderCount,
    entries,
    extractFileBlob: async (entryPath: string) => {
      const target = zip.file(entryPath);
      if (!target) {
        throw new Error(`Entry "${entryPath}" was not found inside "${file.name}".`);
      }
      const data = await target.async('uint8array');
      if (data.byteLength > ZIP_LIMITS.MAX_UNZIP_TOTAL_BYTES) {
        throw new Error('Extracted entry exceeds safe browser memory cap.');
      }
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      return new Blob([copy.buffer], { type: 'application/octet-stream' });
    },
  };
}
