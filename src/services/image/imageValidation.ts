import type { FileValidationRule } from '../../types/engine';

const MB = 1024 * 1024;

export const MAX_SAFE_IMAGE_DIMENSION = 8192;
export const MAX_SAFE_IMAGE_PIXELS = 40_000_000; // ~160 MB RGBA canvas safety cap

export type SupportedExportMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';

export interface ExportFormatInfo {
  mime: SupportedExportMime;
  label: string;
  extension: string;
  supportsTransparency: boolean;
  supportsQuality: boolean;
  supportedByBrowser: boolean;
}

export const RASTER_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp'];
export const RASTER_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
];

export const SINGLE_IMAGE_VALIDATION: FileValidationRule = {
  allowedExtensions: [...RASTER_IMAGE_EXTENSIONS, '.svg'],
  allowedMimeTypes: [...RASTER_IMAGE_MIMES, 'image/svg+xml'],
  minFiles: 1,
  maxFiles: 1,
  maxFileSizeBytes: 25 * MB,
  verifySignature: true,
};

export const MULTI_IMAGE_VALIDATION: FileValidationRule = {
  allowedExtensions: [...RASTER_IMAGE_EXTENSIONS, '.svg'],
  allowedMimeTypes: [...RASTER_IMAGE_MIMES, 'image/svg+xml'],
  minFiles: 1,
  maxFiles: 25,
  maxFileSizeBytes: 25 * MB,
  maxTotalSizeBytes: 120 * MB,
  verifySignature: true,
};

export const RASTER_ONLY_SINGLE_VALIDATION: FileValidationRule = {
  allowedExtensions: RASTER_IMAGE_EXTENSIONS,
  allowedMimeTypes: RASTER_IMAGE_MIMES,
  minFiles: 1,
  maxFiles: 1,
  maxFileSizeBytes: 25 * MB,
  verifySignature: true,
};

export const WATERMARK_LOGO_VALIDATION: FileValidationRule = {
  allowedExtensions: ['.png', '.webp', '.jpg', '.jpeg', '.svg'],
  allowedMimeTypes: ['image/png', 'image/webp', 'image/jpeg', 'image/svg+xml'],
  minFiles: 1,
  maxFiles: 1,
  maxFileSizeBytes: 10 * MB,
  verifySignature: true,
};

export function validateOutputDimensions(
  width: number,
  height: number,
): { valid: boolean; error?: string } {
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return { valid: false, error: 'Width and height must be valid numbers.' };
  }
  const w = Math.round(width);
  const h = Math.round(height);
  if (w < 1 || h < 1) {
    return { valid: false, error: 'Width and height must each be at least 1 pixel.' };
  }
  if (w > MAX_SAFE_IMAGE_DIMENSION || h > MAX_SAFE_IMAGE_DIMENSION) {
    return {
      valid: false,
      error: `Dimensions cannot exceed ${MAX_SAFE_IMAGE_DIMENSION}px on either side to prevent browser memory crashes.`,
    };
  }
  if (w * h > MAX_SAFE_IMAGE_PIXELS) {
    return {
      valid: false,
      error: `Total pixel count (${(w * h).toLocaleString()} px) exceeds the safe browser limit of ${(MAX_SAFE_IMAGE_PIXELS / 1_000_000).toFixed(0)} megapixels.`,
    };
  }
  return { valid: true };
}

/**
 * Strictly sanitizes uploaded SVG markup so scripts, event handlers, foreignObject,
 * and dangerous URI schemes are stripped before any browser rendering or encoding.
 */
export function sanitizeSvgText(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed)) {
    throw new Error('The file does not contain a valid <svg> root element.');
  }

  if (typeof DOMParser === 'undefined') {
    // Conservative fallback: remove executable markup, CSS and non-local references.
    return trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s(?:href|xlink:href|src)\s*=\s*["'](?!\s*#)[^"']*["']/gi, '')
      .replace(/\s[\w:-]+\s*=\s*["'][^"']*url\(\s*["']?(?!#)[^)]*\)[^"']*["']/gi, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Invalid or malformed SVG XML markup.');
  }

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') {
    throw new Error('SVG root element is missing.');
  }

  const blockedTags = new Set([
    'script',
    'iframe',
    'object',
    'embed',
    'foreignobject',
    'audio',
    'video',
    'style',
  ]);
  for (const node of Array.from(root.querySelectorAll('*'))) {
    const local = (node.localName || node.tagName).toLowerCase();
    if (blockedTags.has(local)) {
      node.remove();
    }
  }

  const allElements = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const el of allElements) {
    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'style') {
        // Inline CSS can load remote resources through url() and @import.
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'href' || name === 'xlink:href' || name === 'src') {
        // Only same-document fragment references are needed for SVG gradients/masks.
        if (!val.startsWith('#')) el.removeAttribute(attr.name);
        continue;
      }
      if (/url\s*\(/i.test(attr.value) && !/url\(\s*['"]?#[-\w:.]+['"]?\s*\)/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }
  }

  const serializer = new XMLSerializer();
  return serializer.serializeToString(root);
}

let cachedFormats: ExportFormatInfo[] | null = null;

function canBrowserEncodeMime(mime: SupportedExportMime): boolean {
  if (mime === 'image/png' || mime === 'image/jpeg') return true;
  if (typeof document === 'undefined') {
    return mime === 'image/webp';
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    const dataUrl = testCanvas.toDataURL(mime);
    testCanvas.width = 0;
    testCanvas.height = 0;
    return dataUrl.startsWith(`data:${mime}`);
  } catch {
    return false;
  }
}

export function getSupportedExportFormats(): ExportFormatInfo[] {
  if (cachedFormats) return cachedFormats;
  cachedFormats = [
    {
      mime: 'image/jpeg',
      label: 'JPEG (.jpg)',
      extension: '.jpg',
      supportsTransparency: false,
      supportsQuality: true,
      supportedByBrowser: true,
    },
    {
      mime: 'image/png',
      label: 'PNG (.png)',
      extension: '.png',
      supportsTransparency: true,
      supportsQuality: false,
      supportedByBrowser: true,
    },
    {
      mime: 'image/webp',
      label: 'WebP (.webp)',
      extension: '.webp',
      supportsTransparency: true,
      supportsQuality: true,
      supportedByBrowser: canBrowserEncodeMime('image/webp'),
    },
    {
      mime: 'image/avif',
      label: 'AVIF (.avif)',
      extension: '.avif',
      supportsTransparency: true,
      supportsQuality: true,
      supportedByBrowser: canBrowserEncodeMime('image/avif'),
    },
  ];
  return cachedFormats;
}

export function getExtensionForMime(mime: string): string {
  switch (mime.toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/avif':
      return '.avif';
    case 'image/gif':
      return '.gif';
    case 'image/bmp':
      return '.bmp';
    case 'image/svg+xml':
      return '.svg';
    default:
      return '.png';
  }
}

export function formatSupportsTransparency(mime: string): boolean {
  const lower = mime.toLowerCase();
  return (
    lower === 'image/png' ||
    lower === 'image/webp' ||
    lower === 'image/avif' ||
    lower === 'image/gif' ||
    lower === 'image/svg+xml'
  );
}
