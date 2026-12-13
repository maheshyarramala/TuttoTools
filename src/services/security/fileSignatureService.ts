import { getFileExtension, readFileHeaderBytes } from '../fileService';

export interface SignatureMatch {
  format: string;
  category:
    | 'Document'
    | 'Image'
    | 'Archive'
    | 'Audio'
    | 'Video'
    | 'Executable / Binary'
    | 'Database'
    | 'Text / Markup';
  mimeTypes: string[];
  extensions: string[];
  magicSummary: string;
  isExecutable?: boolean;
}

export interface HexDumpRow {
  offset: string;
  hex: string;
  ascii: string;
}

export interface FileSignatureInspection {
  fileName: string;
  fileSizeBytes: number;
  declaredExtension: string;
  browserMimeType: string;
  detected: SignatureMatch | null;
  status: 'match' | 'mismatch' | 'unknown' | 'empty';
  statusSummary: string;
  securityFlags: string[];
  inspectedByteCount: number;
  hexDump: HexDumpRow[];
}

function startsWith(bytes: Uint8Array, pattern: number[], offset = 0): boolean {
  if (bytes.length < offset + pattern.length) return false;
  for (let i = 0; i < pattern.length; i += 1) {
    if (bytes[offset + i] !== pattern[i]) return false;
  }
  return true;
}

function asciiSlice(bytes: Uint8Array, offset: number, len: number): string {
  if (bytes.length < offset + len) return '';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function isLikelyUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let controlCount = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b === 0x00) return false; // Null byte strongly indicates binary
    if (b < 0x09 || (b > 0x0d && b < 0x20)) {
      controlCount += 1;
    }
  }
  return controlCount / bytes.length < 0.05;
}

export function detectExtendedSignature(bytes: Uint8Array): SignatureMatch | null {
  if (bytes.length === 0) return null;

  // Executables & Binaries (check first for high-priority security warnings)
  if (startsWith(bytes, [0x4d, 0x5a])) {
    return {
      format: 'Windows PE / DOS Executable (MZ)',
      category: 'Executable / Binary',
      mimeTypes: ['application/vnd.microsoft.portable-executable', 'application/x-msdownload'],
      extensions: ['.exe', '.dll', '.sys', '.scr', '.com'],
      magicSummary: '4D 5A ("MZ")',
      isExecutable: true,
    };
  }
  if (startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return {
      format: 'Linux / Unix ELF Binary',
      category: 'Executable / Binary',
      mimeTypes: ['application/x-executable', 'application/x-elf'],
      extensions: ['.elf', '.so', '.bin', '.out'],
      magicSummary: '7F 45 4C 46 ("\\x7FELF")',
      isExecutable: true,
    };
  }
  if (
    startsWith(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWith(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWith(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return {
      format: 'macOS Mach-O / Universal Binary',
      category: 'Executable / Binary',
      mimeTypes: ['application/x-mach-binary'],
      extensions: ['.dylib', '.macho', '.bin'],
      magicSummary: 'CF FA ED FE / CA FE BA BE',
      isExecutable: true,
    };
  }
  if (startsWith(bytes, [0x00, 0x61, 0x73, 0x6d])) {
    return {
      format: 'WebAssembly Binary (WASM)',
      category: 'Executable / Binary',
      mimeTypes: ['application/wasm'],
      extensions: ['.wasm'],
      magicSummary: '00 61 73 6D ("\\0asm")',
      isExecutable: true,
    };
  }

  // Documents & Databases
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return {
      format: 'PDF Document',
      category: 'Document',
      mimeTypes: ['application/pdf'],
      extensions: ['.pdf'],
      magicSummary: '25 50 44 46 2D ("%PDF-")',
    };
  }
  if (asciiSlice(bytes, 0, 16) === 'SQLite format 3\0') {
    return {
      format: 'SQLite 3 Database',
      category: 'Database',
      mimeTypes: ['application/vnd.sqlite3', 'application/x-sqlite3'],
      extensions: ['.sqlite', '.sqlite3', '.db'],
      magicSummary: '53 51 4C 69 74 65 ... ("SQLite format 3\\0")',
    };
  }

  // Images
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return {
      format: 'PNG Image',
      category: 'Image',
      mimeTypes: ['image/png'],
      extensions: ['.png'],
      magicSummary: '89 50 4E 47 0D 0A 1A 0A',
    };
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return {
      format: 'JPEG Image',
      category: 'Image',
      mimeTypes: ['image/jpeg'],
      extensions: ['.jpg', '.jpeg', '.jfif'],
      magicSummary: 'FF D8 FF',
    };
  }
  if (asciiSlice(bytes, 0, 6) === 'GIF87a' || asciiSlice(bytes, 0, 6) === 'GIF89a') {
    return {
      format: 'GIF Image',
      category: 'Image',
      mimeTypes: ['image/gif'],
      extensions: ['.gif'],
      magicSummary: asciiSlice(bytes, 0, 6),
    };
  }
  if (startsWith(bytes, [0x42, 0x4d])) {
    return {
      format: 'BMP Image',
      category: 'Image',
      mimeTypes: ['image/bmp'],
      extensions: ['.bmp'],
      magicSummary: '42 4D ("BM")',
    };
  }
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return {
      format: 'Windows Icon (ICO)',
      category: 'Image',
      mimeTypes: ['image/x-icon', 'image/vnd.microsoft.icon'],
      extensions: ['.ico'],
      magicSummary: '00 00 01 00',
    };
  }
  if (
    startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return {
      format: 'TIFF Image',
      category: 'Image',
      mimeTypes: ['image/tiff'],
      extensions: ['.tif', '.tiff'],
      magicSummary: '49 49 2A 00 / 4D 4D 00 2A',
    };
  }

  // RIFF containers (WebP, WAV, AVI)
  if (asciiSlice(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const sub = asciiSlice(bytes, 8, 4);
    if (sub === 'WEBP') {
      return {
        format: 'WebP Image',
        category: 'Image',
        mimeTypes: ['image/webp'],
        extensions: ['.webp'],
        magicSummary: 'RIFF .... WEBP',
      };
    }
    if (sub === 'WAVE') {
      return {
        format: 'WAV Audio (RIFF WAVE)',
        category: 'Audio',
        mimeTypes: ['audio/wav', 'audio/x-wav'],
        extensions: ['.wav'],
        magicSummary: 'RIFF .... WAVE',
      };
    }
    if (sub === 'AVI ') {
      return {
        format: 'AVI Video (RIFF AVI)',
        category: 'Video',
        mimeTypes: ['video/x-msvideo'],
        extensions: ['.avi'],
        magicSummary: 'RIFF .... AVI ',
      };
    }
  }

  // Archives & Office containers
  if (
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWith(bytes, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return {
      format: 'ZIP Archive / Office Open XML',
      category: 'Archive',
      mimeTypes: [
        'application/zip',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ],
      extensions: ['.zip', '.xlsx', '.docx', '.pptx', '.jar', '.apk', '.epub', '.odt'],
      magicSummary: '50 4B 03 04 ("PK\\x03\\x04")',
    };
  }
  if (startsWith(bytes, [0x1f, 0x8b])) {
    return {
      format: 'GZIP Compressed Archive',
      category: 'Archive',
      mimeTypes: ['application/gzip'],
      extensions: ['.gz', '.tgz'],
      magicSummary: '1F 8B',
    };
  }
  if (startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return {
      format: '7-Zip Archive',
      category: 'Archive',
      mimeTypes: ['application/x-7z-compressed'],
      extensions: ['.7z'],
      magicSummary: '37 7A BC AF 27 1C',
    };
  }
  if (startsWith(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) {
    return {
      format: 'RAR Archive',
      category: 'Archive',
      mimeTypes: ['application/vnd.rar'],
      extensions: ['.rar'],
      magicSummary: '52 61 72 21 1A 07 ("Rar!")',
    };
  }
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return {
      format: 'Microsoft OLE2 Compound Binary (Legacy Office)',
      category: 'Document',
      mimeTypes: ['application/vnd.ms-excel', 'application/msword', 'application/vnd.ms-powerpoint'],
      extensions: ['.xls', '.doc', '.ppt', '.msi'],
      magicSummary: 'D0 CF 11 E0 A1 B1 1A E1',
    };
  }

  // Audio & Video
  if (asciiSlice(bytes, 0, 4) === 'fLaC') {
    return {
      format: 'FLAC Lossless Audio',
      category: 'Audio',
      mimeTypes: ['audio/flac'],
      extensions: ['.flac'],
      magicSummary: '66 4C 61 43 ("fLaC")',
    };
  }
  if (
    asciiSlice(bytes, 0, 3) === 'ID3' ||
    startsWith(bytes, [0xff, 0xfb]) ||
    startsWith(bytes, [0xff, 0xf3]) ||
    startsWith(bytes, [0xff, 0xf2])
  ) {
    return {
      format: 'MP3 Audio',
      category: 'Audio',
      mimeTypes: ['audio/mpeg'],
      extensions: ['.mp3'],
      magicSummary: asciiSlice(bytes, 0, 3) === 'ID3' ? '49 44 33 ("ID3")' : 'FF FB / FF F3',
    };
  }
  if (asciiSlice(bytes, 0, 4) === 'OggS') {
    return {
      format: 'OGG Container (Vorbis / Opus)',
      category: 'Audio',
      mimeTypes: ['audio/ogg', 'video/ogg'],
      extensions: ['.ogg', '.oga', '.ogv', '.opus'],
      magicSummary: '4F 67 67 53 ("OggS")',
    };
  }
  if (asciiSlice(bytes, 4, 4) === 'ftyp') {
    const brand = asciiSlice(bytes, 8, 4);
    const compat = asciiSlice(bytes, 16, Math.min(16, Math.max(0, bytes.length - 16)));
    if (brand === 'avif' || brand === 'avis' || (brand === 'mif1' && compat.includes('avif'))) {
      return {
        format: 'AVIF Image (ISO BMFF)',
        category: 'Image',
        mimeTypes: ['image/avif'],
        extensions: ['.avif'],
        magicSummary: `.... ftyp ${brand}`,
      };
    }
    if (brand === 'M4A ' || brand === 'M4B ') {
      return {
        format: 'M4A Audio (ISO Base Media)',
        category: 'Audio',
        mimeTypes: ['audio/mp4', 'audio/x-m4a'],
        extensions: ['.m4a', '.mp4'],
        magicSummary: `.... ftyp ${brand.trim()}`,
      };
    }
    return {
      format: 'MP4 / QuickTime ISO Base Media',
      category: 'Video',
      mimeTypes: ['video/mp4', 'video/quicktime', 'audio/mp4'],
      extensions: ['.mp4', '.m4v', '.mov', '.m4a', '.3gp'],
      magicSummary: `.... ftyp ${brand.trim() || 'isom'}`,
    };
  }
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return {
      format: 'EBML Container (WebM / Matroska MKV)',
      category: 'Video',
      mimeTypes: ['video/webm', 'audio/webm', 'video/x-matroska'],
      extensions: ['.webm', '.mkv', '.mka'],
      magicSummary: '1A 45 DF A3',
    };
  }

  // Text & Markup
  const trimmedAscii = asciiSlice(bytes, 0, Math.min(bytes.length, 64)).trimStart().toLowerCase();
  if (trimmedAscii.startsWith('<svg') || (trimmedAscii.startsWith('<?xml') && trimmedAscii.includes('<svg'))) {
    return {
      format: 'SVG Vector Image (XML)',
      category: 'Image',
      mimeTypes: ['image/svg+xml'],
      extensions: ['.svg'],
      magicSummary: 'Text header "<svg"',
    };
  }
  if (trimmedAscii.startsWith('<!doctype html') || trimmedAscii.startsWith('<html')) {
    return {
      format: 'HTML Document',
      category: 'Text / Markup',
      mimeTypes: ['text/html'],
      extensions: ['.html', '.htm'],
      magicSummary: 'Text header "<!DOCTYPE html>" / "<html>"',
    };
  }
  if (trimmedAscii.startsWith('<?xml')) {
    return {
      format: 'XML Document',
      category: 'Text / Markup',
      mimeTypes: ['application/xml', 'text/xml'],
      extensions: ['.xml', '.svg', '.xhtml', '.rss'],
      magicSummary: 'Text header "<?xml"',
    };
  }
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) {
    return {
      format: 'UTF-8 Text (with BOM)',
      category: 'Text / Markup',
      mimeTypes: ['text/plain', 'text/csv', 'application/json'],
      extensions: ['.txt', '.csv', '.json', '.md', '.log', '.js', '.ts', '.css', '.yaml', '.yml'],
      magicSummary: 'EF BB BF (UTF-8 BOM)',
    };
  }
  if (isLikelyUtf8Text(bytes)) {
    return {
      format: 'Plain Text / UTF-8 Source File',
      category: 'Text / Markup',
      mimeTypes: ['text/plain', 'text/csv', 'application/json', 'text/markdown'],
      extensions: [
        '.txt',
        '.csv',
        '.tsv',
        '.json',
        '.md',
        '.log',
        '.js',
        '.ts',
        '.tsx',
        '.jsx',
        '.css',
        '.html',
        '.xml',
        '.yaml',
        '.yml',
        '.sql',
        '.sh',
        '.env',
        '.ini',
        '.svg',
      ],
      magicSummary: 'Printable ASCII/UTF-8 bytes (no binary header)',
    };
  }

  return null;
}

export function buildHexDump(bytes: Uint8Array, maxBytes = 128): HexDumpRow[] {
  const limit = Math.min(bytes.length, maxBytes);
  const rows: HexDumpRow[] = [];

  for (let offset = 0; offset < limit; offset += 16) {
    const slice = bytes.slice(offset, Math.min(limit, offset + 16));
    const hexParts: string[] = [];
    let ascii = '';
    for (let i = 0; i < 16; i += 1) {
      if (i < slice.length) {
        const b = slice[i];
        hexParts.push(b.toString(16).padStart(2, '0').toUpperCase());
        ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
        ascii += ' ';
      }
    }
    rows.push({
      offset: offset.toString(16).padStart(4, '0').toUpperCase(),
      hex: hexParts.join(' '),
      ascii,
    });
  }
  return rows;
}

export async function inspectFileSignature(file: File): Promise<FileSignatureInspection> {
  const declaredExtension = getFileExtension(file.name);
  const browserMimeType = file.type || '(none reported by browser)';

  if (file.size === 0) {
    return {
      fileName: file.name,
      fileSizeBytes: 0,
      declaredExtension,
      browserMimeType,
      detected: null,
      status: 'empty',
      statusSummary: 'File is 0 bytes (empty). No magic-byte header exists to inspect.',
      securityFlags: [],
      inspectedByteCount: 0,
      hexDump: [],
    };
  }

  // Strictly read only the first 256 bytes locally—never executes or loads whole large files
  const headerBytes = await readFileHeaderBytes(file, 256);
  const detected = detectExtendedSignature(headerBytes);
  const hexDump = buildHexDump(headerBytes, 128);
  const securityFlags: string[] = [];

  // Check for double extensions (e.g., invoice.pdf.exe)
  const dotParts = file.name.split('.');
  if (dotParts.length >= 3) {
    const lastExt = `.${dotParts[dotParts.length - 1].toLowerCase()}`;
    if (['.exe', '.scr', '.bat', '.cmd', '.js', '.vbs', '.ps1', '.sh', '.msi'].includes(lastExt)) {
      securityFlags.push(
        `Double extension detected ending in "${lastExt}". Verify file origin carefully before opening.`,
      );
    }
  }

  if (!detected) {
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      declaredExtension,
      browserMimeType,
      detected: null,
      status: 'unknown',
      statusSummary:
        'Unrecognized binary header. This file does not match any common signature in TuttoTools’s local header table.',
      securityFlags,
      inspectedByteCount: headerBytes.length,
      hexDump,
    };
  }

  if (detected.isExecutable) {
    securityFlags.push(
      `Binary executable signature detected (${detected.format}). Do not run untrusted executables.`,
    );
  }

  const extMatches =
    !declaredExtension || detected.extensions.includes(declaredExtension.toLowerCase());

  if (!extMatches) {
    securityFlags.push(
      `Extension mismatch: filename ends with "${declaredExtension}" but header bytes match ${detected.format} (${detected.extensions.join(', ')}).`,
    );
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      declaredExtension,
      browserMimeType,
      detected,
      status: 'mismatch',
      statusSummary: `Mismatch detected! Extension "${declaredExtension}" does not match the detected ${detected.format} header.`,
      securityFlags,
      inspectedByteCount: headerBytes.length,
      hexDump,
    };
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    declaredExtension,
    browserMimeType,
    detected,
    status: 'match',
    statusSummary: declaredExtension
      ? `Extension "${declaredExtension}" is consistent with detected ${detected.format} magic bytes.`
      : `Detected ${detected.format} magic bytes (file has no filename extension).`,
    securityFlags,
    inspectedByteCount: headerBytes.length,
    hexDump,
  };
}
