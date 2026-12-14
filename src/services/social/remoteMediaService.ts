import {
  detectMimeFromSignature,
  formatFileSize,
  sanitizeFilename,
} from '../fileService';
import {
  PLATFORM_ADAPTERS,
  type PlatformSupportStatus,
  type SocialPlatformId,
} from './platformAdapters';
import { validateSafePublicHttpUrl } from './urlSecurityService';

export type RemoteMediaKind = 'video' | 'image';

export type RemoteMediaErrorCode =
  | 'INVALID_URL'
  | 'UNSAFE_REDIRECT'
  | 'HTTP_ERROR'
  | 'CORS_OR_NETWORK_BLOCKED'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'TOO_LARGE'
  | 'DISGUISED_HTML'
  | 'UNSAFE_SVG'
  | 'UNSUPPORTED_FORMAT'
  | 'EMPTY_RESPONSE';

export interface RemoteMediaProgress {
  loadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

export interface VerifiedRemoteMedia {
  blob: Blob;
  url: string;
  finalUrl: string;
  format: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  fileName: string;
  contentTypeHeader: string;
}

export type RemoteMediaFetchResult =
  | { ok: true; media: VerifiedRemoteMedia }
  | {
      ok: false;
      errorCode: RemoteMediaErrorCode;
      errorMessage: string;
      httpStatus?: number;
      corsLikely?: boolean;
    };

export interface FetchVerifiedRemoteMediaOptions {
  expectedKind: RemoteMediaKind;
  maxBytes?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (progress: RemoteMediaProgress) => void;
  fetchImpl?: typeof fetch;
  fallbackStem?: string;
}

export interface InspectedRemotePayload {
  ok: true;
  format: string;
  mimeType: string;
  extension: string;
}

export interface RejectedRemotePayload {
  ok: false;
  errorCode: 'EMPTY_RESPONSE' | 'DISGUISED_HTML' | 'UNSAFE_SVG' | 'UNSUPPORTED_FORMAT';
  errorMessage: string;
}

export const MAX_REMOTE_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MiB safe browser memory cap
export const MAX_REMOTE_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MiB safe browser memory cap
export const DEFAULT_REMOTE_MEDIA_TIMEOUT_MS = 30_000;

function readAsciiSnippet(bytes: Uint8Array, maxBytes = 512): string {
  const len = Math.min(bytes.length, maxBytes);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

/**
 * Detects HTML pages disguised with media URL extensions (e.g. a login wall or 200 HTML page served at .mp4/.jpg).
 */
export function isDisguisedHtmlPayload(bytes: Uint8Array, contentTypeHeader = ''): boolean {
  const normalizedType = contentTypeHeader.toLowerCase();
  if (
    normalizedType.includes('text/html') ||
    normalizedType.includes('application/xhtml+xml')
  ) {
    return true;
  }

  const snippet = readAsciiSnippet(bytes, 512).trimStart().toLowerCase();
  return (
    snippet.startsWith('<!doctype html') ||
    snippet.startsWith('<html') ||
    snippet.startsWith('<head') ||
    snippet.startsWith('<body') ||
    snippet.startsWith('<script') ||
    snippet.startsWith('<title') ||
    snippet.includes('<!doctype html>') ||
    snippet.includes('<html ')
  );
}

/**
 * Detects remote SVG markup, which is blocked from unverified remote downloads because
 * untrusted SVG files can contain embedded scripts, event handlers, or foreignObject payloads.
 */
export function isRemoteSvgPayload(
  bytes: Uint8Array,
  contentTypeHeader = '',
  detectedFormat: string | null = null,
): boolean {
  if (contentTypeHeader.toLowerCase().includes('image/svg')) {
    return true;
  }
  if (detectedFormat === 'SVG') {
    return true;
  }
  const snippet = readAsciiSnippet(bytes, 512).trimStart().toLowerCase();
  return snippet.startsWith('<svg') || (snippet.startsWith('<?xml') && snippet.includes('<svg'));
}

/**
 * Verifies raw downloaded bytes against binary magic-byte signatures so TuttoTools never
 * trusts a URL file extension or spoofed Content-Type header alone.
 */
export function inspectRemoteMediaBytes(
  bytes: Uint8Array,
  contentTypeHeader: string,
  expectedKind: RemoteMediaKind,
  sourcePathname = '',
): InspectedRemotePayload | RejectedRemotePayload {
  if (bytes.length === 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_RESPONSE',
      errorMessage: 'The remote server returned an empty file (0 bytes).',
    };
  }

  if (isDisguisedHtmlPayload(bytes, contentTypeHeader)) {
    return {
      ok: false,
      errorCode: 'DISGUISED_HTML',
      errorMessage:
        expectedKind === 'video'
          ? 'This URL returned an HTML webpage instead of a direct video file. Only genuine direct video files (.mp4, .webm, .mov, .ogv) can be downloaded.'
          : 'This URL returned an HTML webpage instead of a direct image file. Paste a direct public image URL or upload an image from your device.',
    };
  }

  const signature = detectMimeFromSignature(bytes);

  if (isRemoteSvgPayload(bytes, contentTypeHeader, signature?.format ?? null)) {
    return {
      ok: false,
      errorCode: 'UNSAFE_SVG',
      errorMessage:
        'Remote SVG downloads are blocked for security because untrusted SVG files can embed executable scripts. Use a public raster image URL (PNG, JPEG, WebP, GIF, AVIF, BMP) or upload a local file to sanitize and convert.',
    };
  }

  if (!signature) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage:
        expectedKind === 'video'
          ? 'The downloaded bytes did not match a recognized video file signature (MP4, WebM, MOV, or OGV).'
          : 'The downloaded bytes did not match a recognized raster image signature (PNG, JPEG, WebP, GIF, AVIF, or BMP).',
    };
  }

  const lowerPath = sourcePathname.toLowerCase();
  const lowerType = contentTypeHeader.toLowerCase();

  if (expectedKind === 'video') {
    if (signature.format === 'MP4/Media') {
      if (lowerType.startsWith('audio/') || lowerPath.endsWith('.m4a')) {
        return {
          ok: false,
          errorCode: 'UNSUPPORTED_FORMAT',
          errorMessage:
            'This URL points to an audio-only container rather than a supported video file.',
        };
      }
      if (lowerPath.endsWith('.mov') || lowerType.includes('video/quicktime')) {
        return { ok: true, format: 'MOV', mimeType: 'video/quicktime', extension: '.mov' };
      }
      return { ok: true, format: 'MP4', mimeType: 'video/mp4', extension: '.mp4' };
    }

    if (signature.format === 'WebM/MKV') {
      if (lowerType.startsWith('audio/')) {
        return {
          ok: false,
          errorCode: 'UNSUPPORTED_FORMAT',
          errorMessage: 'This WebM stream reports an audio-only MIME type rather than a video file.',
        };
      }
      return { ok: true, format: 'WebM', mimeType: 'video/webm', extension: '.webm' };
    }

    if (signature.format === 'OGG') {
      if (lowerType.startsWith('audio/') && !lowerPath.endsWith('.ogv')) {
        return {
          ok: false,
          errorCode: 'UNSUPPORTED_FORMAT',
          errorMessage: 'This OGG stream appears to be audio-only rather than an OGV video file.',
        };
      }
      return { ok: true, format: 'OGV', mimeType: 'video/ogg', extension: '.ogv' };
    }

    return {
      ok: false,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: `Expected a supported video file, but detected ${signature.format}.`,
    };
  }

  // expectedKind === 'image'
  switch (signature.format) {
    case 'PNG':
      return { ok: true, format: 'PNG', mimeType: 'image/png', extension: '.png' };
    case 'JPEG':
      return { ok: true, format: 'JPEG', mimeType: 'image/jpeg', extension: '.jpg' };
    case 'WebP':
      return { ok: true, format: 'WebP', mimeType: 'image/webp', extension: '.webp' };
    case 'GIF':
      return { ok: true, format: 'GIF', mimeType: 'image/gif', extension: '.gif' };
    case 'AVIF':
      return { ok: true, format: 'AVIF', mimeType: 'image/avif', extension: '.avif' };
    case 'BMP':
      return { ok: true, format: 'BMP', mimeType: 'image/bmp', extension: '.bmp' };
    default:
      return {
        ok: false,
        errorCode: 'UNSUPPORTED_FORMAT',
        errorMessage: `Expected a supported raster image (PNG, JPEG, WebP, GIF, AVIF, BMP), but detected ${signature.format}.`,
      };
  }
}

/**
 * Generates a strictly sanitized download filename using the verified binary extension
 * (never trusting attacker-controlled extensions, traversal sequences, or query strings).
 */
export function deriveSafeRemoteFilename(
  rawUrl: string,
  verifiedExtension: string,
  fallbackStem = 'tuttotools-media',
): string {
  const normalizedExt = verifiedExtension.startsWith('.')
    ? verifiedExtension.toLowerCase()
    : `.${verifiedExtension.toLowerCase()}`;

  let rawSegment: string;
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] ?? '';
    try {
      rawSegment = decodeURIComponent(last);
    } catch {
      rawSegment = last;
    }
  } catch {
    rawSegment = '';
  }

  // Strip any untrusted extension so the verified magic-byte extension always wins
  const dotIdx = rawSegment.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? rawSegment.slice(0, dotIdx) : rawSegment;
  const safeStem = sanitizeFilename(rawStem, fallbackStem)
    .replace(/\.+/g, '-')
    .replace(/^-+|-+$/g, '');

  const finalStem = safeStem || fallbackStem;
  return sanitizeFilename(`${finalStem}${normalizedExt}`, `${fallbackStem}${normalizedExt}`);
}

function concatChunks(chunks: Uint8Array[], totalLength: number): Uint8Array {
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Fetches a public direct media URL directly from the user's browser (no proxy, no credentials,
 * no cookies), validates redirects against SSRF rules, enforces streaming size limits, verifies
 * binary magic bytes, and returns a usable Blob with a safe filename.
 */
export async function fetchVerifiedRemoteMedia(
  rawUrl: string,
  options: FetchVerifiedRemoteMediaOptions,
): Promise<RemoteMediaFetchResult> {
  const validation = validateSafePublicHttpUrl(rawUrl);
  if (!validation.valid || !validation.normalizedUrl || !validation.parsedUrl) {
    return {
      ok: false,
      errorCode: 'INVALID_URL',
      errorMessage: validation.errorMessage ?? 'Enter a valid public http:// or https:// media URL.',
    };
  }

  const maxBytes =
    options.maxBytes ??
    (options.expectedKind === 'video' ? MAX_REMOTE_VIDEO_BYTES : MAX_REMOTE_IMAGE_BYTES);
  const timeoutMs = options.timeoutMs ?? DEFAULT_REMOTE_MEDIA_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  if (typeof fetchFn !== 'function') {
    return {
      ok: false,
      errorCode: 'CORS_OR_NETWORK_BLOCKED',
      errorMessage: 'Browser fetch API is unavailable in this environment.',
    };
  }

  const controller = new AbortController();
  let timedOut = false;
  let externallyCancelled = false;

  const onExternalAbort = () => {
    externallyCancelled = true;
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      return {
        ok: false,
        errorCode: 'CANCELLED',
        errorMessage: 'Download was cancelled.',
      };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchFn(validation.normalizedUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'follow',
      signal: controller.signal,
    });

    // Re-validate final URL after any redirects to prevent redirect-based SSRF or protocol downgrade
    const finalUrl = response.url || validation.normalizedUrl;
    const redirectCheck = validateSafePublicHttpUrl(finalUrl);
    if (!redirectCheck.valid || !redirectCheck.parsedUrl) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancellation error
      }
      return {
        ok: false,
        errorCode: 'UNSAFE_REDIRECT',
        errorMessage:
          'Download blocked because the URL redirected to an unsafe, private, or disallowed destination.',
      };
    }

    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancellation error
      }
      const statusMsg =
        response.status === 401 || response.status === 403
          ? `The remote host denied access (HTTP ${response.status}). Private, signed, or hotlink-protected media cannot be downloaded without authorization.`
          : response.status === 404
            ? 'The remote media file was not found (HTTP 404). Check that the URL is public and still active.'
            : `The remote host returned HTTP ${response.status} while fetching this media file.`;
      return {
        ok: false,
        errorCode: 'HTTP_ERROR',
        errorMessage: statusMsg,
        httpStatus: response.status,
      };
    }

    const contentTypeHeader = response.headers.get('content-type') ?? '';
    const lowerContentType = contentTypeHeader.toLowerCase();

    if (lowerContentType.includes('text/html') || lowerContentType.includes('application/xhtml+xml')) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore
      }
      return {
        ok: false,
        errorCode: 'DISGUISED_HTML',
        errorMessage:
          options.expectedKind === 'video'
            ? 'This URL returned an HTML webpage instead of a direct video file. Paste a direct public .mp4, .webm, .mov, or .ogv file URL.'
            : 'This URL returned an HTML webpage instead of a direct image file. Paste a direct public image URL or upload an image from your device.',
      };
    }

    if (lowerContentType.includes('image/svg')) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore
      }
      return {
        ok: false,
        errorCode: 'UNSAFE_SVG',
        errorMessage:
          'Remote SVG downloads are blocked for security because untrusted SVG files can contain executable scripts.',
      };
    }

    const contentLengthRaw = response.headers.get('content-length');
    const declaredLength = contentLengthRaw ? Number.parseInt(contentLengthRaw, 10) : NaN;
    const totalBytes = Number.isFinite(declaredLength) && declaredLength > 0 ? declaredLength : null;

    if (totalBytes !== null && totalBytes > maxBytes) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore
      }
      return {
        ok: false,
        errorCode: 'TOO_LARGE',
        errorMessage: `This file is ${formatFileSize(totalBytes)}, which exceeds the browser-safe limit of ${formatFileSize(maxBytes)}.`,
      };
    }

    let bytes: Uint8Array;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;

          loadedBytes += value.byteLength;
          if (loadedBytes > maxBytes) {
            try {
              await reader.cancel();
            } catch {
              // Ignore
            }
            return {
              ok: false,
              errorCode: 'TOO_LARGE',
              errorMessage: `Download stopped because the file exceeded the browser-safe limit of ${formatFileSize(maxBytes)}.`,
            };
          }

          chunks.push(value);
          options.onProgress?.({
            loadedBytes,
            totalBytes,
            percent: totalBytes ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : null,
          });
        }
      } finally {
        reader.releaseLock();
      }

      bytes = concatChunks(chunks, loadedBytes);
    } else {
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > maxBytes) {
        return {
          ok: false,
          errorCode: 'TOO_LARGE',
          errorMessage: `This file is ${formatFileSize(buffer.byteLength)}, which exceeds the browser-safe limit of ${formatFileSize(maxBytes)}.`,
        };
      }
      bytes = new Uint8Array(buffer);
      options.onProgress?.({
        loadedBytes: bytes.byteLength,
        totalBytes: bytes.byteLength,
        percent: 100,
      });
    }

    const inspection = inspectRemoteMediaBytes(
      bytes,
      contentTypeHeader,
      options.expectedKind,
      redirectCheck.parsedUrl.pathname,
    );

    if (!inspection.ok) {
      return {
        ok: false,
        errorCode: inspection.errorCode,
        errorMessage: inspection.errorMessage,
      };
    }

    const verifiedBlob = new Blob([bytes.buffer as ArrayBuffer], { type: inspection.mimeType });
    const fileName = deriveSafeRemoteFilename(
      finalUrl,
      inspection.extension,
      options.fallbackStem ?? (options.expectedKind === 'video' ? 'tuttotools-video' : 'tuttotools-image'),
    );

    return {
      ok: true,
      media: {
        blob: verifiedBlob,
        url: validation.normalizedUrl,
        finalUrl,
        format: inspection.format,
        mimeType: inspection.mimeType,
        extension: inspection.extension,
        sizeBytes: verifiedBlob.size,
        fileName,
        contentTypeHeader,
      },
    };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        errorMessage: `The download timed out after ${Math.round(timeoutMs / 1000)} seconds. Check your connection and retry.`,
      };
    }
    if (externallyCancelled || options.signal?.aborted) {
      return {
        ok: false,
        errorCode: 'CANCELLED',
        errorMessage: 'Download was cancelled.',
      };
    }

    const detail = err instanceof Error ? err.message : '';
    const isNetworkOrCors =
      err instanceof TypeError || /failed to fetch|networkerror|load failed|cors/i.test(detail);

    return {
      ok: false,
      errorCode: 'CORS_OR_NETWORK_BLOCKED',
      corsLikely: isNetworkOrCors,
      errorMessage:
        'Your browser was blocked from downloading this URL directly (the remote server likely restricts cross-origin CORS requests or is unreachable). TuttoTools does not proxy third-party URLs through a server.',
    };
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export interface ProbedVideoMetadata {
  width?: number;
  height?: number;
  durationSeconds?: number;
}

/**
 * Safely reads native dimensions and duration from an already-downloaded local video Blob.
 * Always revokes its temporary ObjectURL and degrades gracefully in headless/non-media environments.
 */
export async function probeVideoBlobMetadata(
  blob: Blob,
  timeoutMs = 2_500,
): Promise<ProbedVideoMetadata> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return {};
  }

  return new Promise<ProbedVideoMetadata>((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    let settled = false;
    const finish = (meta: ProbedVideoMetadata) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore in jsdom
      }
      URL.revokeObjectURL(objectUrl);
      resolve(meta);
    };

    const timer = setTimeout(() => finish({}), timeoutMs);

    video.onloadedmetadata = () => {
      finish({
        width: video.videoWidth > 0 ? video.videoWidth : undefined,
        height: video.videoHeight > 0 ? video.videoHeight : undefined,
        durationSeconds:
          Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined,
      });
    };

    video.onerror = () => finish({});
    video.src = objectUrl;
  });
}

export interface PlatformCapabilityMatrixRow {
  id: SocialPlatformId | 'direct-video' | 'direct-image';
  name: string;
  urlRecognition: boolean;
  supportedMediaTypes: string;
  previewCapability: string;
  downloadCapability: string;
  supportStatus: PlatformSupportStatus;
  authorizationRequired: boolean;
  unsupportedOperations: string;
  explanation: string;
}

/**
 * Unified, honest platform capability matrix displayed in Video Link Downloader
 * and Social Media Image Saver.
 */
export const PLATFORM_CAPABILITY_MATRIX: PlatformCapabilityMatrixRow[] = [
  {
    id: 'direct-video',
    name: 'Direct Public Video URLs',
    urlRecognition: true,
    supportedMediaTypes: 'MP4, WebM, MOV, OGV (verified by magic bytes)',
    previewCapability: 'Supported (opt-in browser <video> preview)',
    downloadCapability: 'Supported when host permits CORS',
    supportStatus: 'supported',
    authorizationRequired: false,
    unsupportedOperations: 'CORS-blocked, login-gated, HTML-disguised, or >100 MB streams',
    explanation:
      'Public direct video file links are fetched directly in your browser with streaming progress and binary signature checks.',
  },
  {
    id: 'direct-image',
    name: 'Direct Public Image URLs',
    urlRecognition: true,
    supportedMediaTypes: 'PNG, JPEG, WebP, GIF, AVIF, BMP (plus local uploads)',
    previewCapability: 'Supported (browser preview + actual dimensions)',
    downloadCapability: 'Supported + local PNG/JPEG/WebP conversion when CORS permits',
    supportStatus: 'supported',
    authorizationRequired: false,
    unsupportedOperations: 'Untrusted remote SVG downloads, HTML pages, private/CORS-blocked hosts',
    explanation:
      'Public direct image URLs (including i.ytimg.com and i.redd.it) are verified by magic bytes and can be converted locally to PNG, JPEG, or WebP.',
  },
  ...PLATFORM_ADAPTERS.map<PlatformCapabilityMatrixRow>((adapter) => ({
    id: adapter.id,
    name: adapter.name,
    urlRecognition: adapter.urlDetectionSupported,
    supportedMediaTypes:
      adapter.id === 'youtube'
        ? 'Public thumbnails (4 sizes) & privacy-enhanced video embed'
        : adapter.id === 'reddit'
          ? 'Public post URLs + direct i.redd.it image files'
          : 'Public post/reel URL validation & tracking cleanup',
    previewCapability:
      adapter.id === 'youtube'
        ? 'Opt-in thumbnails (i.ytimg.com) & youtube-nocookie.com embed'
        : adapter.id === 'reddit'
          ? 'Direct i.redd.it public images only'
          : 'URL validation & clean link only',
    downloadCapability:
      adapter.id === 'youtube'
        ? 'Public thumbnails only (NO video download)'
        : adapter.id === 'reddit'
          ? 'Direct i.redd.it images only (NO v.redd.it video download)'
          : 'Unsupported (no scraping or bypass)',
    supportStatus: adapter.supportStatus,
    authorizationRequired: adapter.authorization.required,
    unsupportedOperations: adapter.unsupportedConditions.join(' '),
    explanation: adapter.complianceNote,
  })),
];
