import {
  analyzeMediaUrl,
  getPlatformAdapterById,
  type MediaLinkAnalysis,
  type SocialPlatformId,
} from './platformAdapters';
import { SocialApiError, type SocialApiErrorCode } from './urlSecurityService';

export interface YouTubeThumbnailOption {
  id: 'maxresdefault' | 'sddefault' | 'hqdefault' | 'mqdefault';
  label: string;
  resolution: string;
  url: string;
}

export interface YouTubeOfficialPreview {
  videoId: string;
  embedUrl: string;
  embedHtmlSnippet: string;
  watchUrl: string;
  thumbnails: YouTubeThumbnailOption[];
}

export interface ResolvedSocialMetadata {
  platformId: SocialPlatformId;
  provider: 'youtube-data-v3' | 'meta-oembed' | 'x-api-v2';
  canonicalUrl: string;
  title?: string;
  authorName?: string;
  authorHandle?: string;
  publishedAt?: string;
  durationIso?: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  mediaKind?: string;
  disclaimer: string;
}

export interface SocialMetadataFetchOutcome {
  ok: boolean;
  metadata?: ResolvedSocialMetadata;
  errorCode?: SocialApiErrorCode;
  errorMessage?: string;
  retryAfterSeconds?: number;
}

/**
 * All external social API integrations are strictly optional and disabled by default
 * so TuttoTools remains 100% usable for free without API keys or paid subscriptions.
 */
export const OPTIONAL_SOCIAL_API_ENABLED = false;

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * Validates that a candidate YouTube video ID strictly matches YouTube's 11-character ID format
 * before constructing any official embed or thumbnail URL.
 */
export function isValidYouTubeVideoId(videoId?: string): videoId is string {
  return typeof videoId === 'string' && YOUTUBE_VIDEO_ID_PATTERN.test(videoId);
}

/**
 * Builds a plain-text privacy-enhanced YouTube embed iframe snippet for a validated 11-char ID.
 */
export function buildYouTubeEmbedSnippet(videoId: string): string {
  const encodedId = encodeURIComponent(videoId);
  return `<iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/${encodedId}?rel=0" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
}

/**
 * Builds verified official YouTube privacy-enhanced embed and public thumbnail options
 * from a validated 11-character video ID. Makes ZERO network requests until the user opts in
 * and requires ZERO API keys.
 */
export function buildYouTubeOfficialPreview(analysis: MediaLinkAnalysis): YouTubeOfficialPreview | null {
  if (!analysis.valid || analysis.platformId !== 'youtube') return null;
  if (analysis.capability === 'restricted-or-private') return null;
  if (!isValidYouTubeVideoId(analysis.contentId)) return null;

  const videoId = analysis.contentId;
  const encodedId = encodeURIComponent(videoId);

  return {
    videoId,
    embedUrl: `https://www.youtube-nocookie.com/embed/${encodedId}?rel=0`,
    embedHtmlSnippet: buildYouTubeEmbedSnippet(videoId),
    watchUrl: `https://www.youtube.com/watch?v=${encodedId}`,
    thumbnails: [
      {
        id: 'maxresdefault',
        label: 'HD Cover (Max Resolution)',
        resolution: '1280 × 720',
        url: `https://i.ytimg.com/vi/${encodedId}/maxresdefault.jpg`,
      },
      {
        id: 'sddefault',
        label: 'Standard Definition',
        resolution: '640 × 480',
        url: `https://i.ytimg.com/vi/${encodedId}/sddefault.jpg`,
      },
      {
        id: 'hqdefault',
        label: 'High Quality',
        resolution: '480 × 360',
        url: `https://i.ytimg.com/vi/${encodedId}/hqdefault.jpg`,
      },
      {
        id: 'mqdefault',
        label: 'Medium Quality',
        resolution: '320 × 180',
        url: `https://i.ytimg.com/vi/${encodedId}/mqdefault.jpg`,
      },
    ],
  };
}

export interface RequestSocialMetadataOptions {
  endpoint?: string;
  /** Must be explicitly enabled (true) when a deployment provides configured server API credentials. Defaults to false. */
  apiEnabled?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * Optional opt-in client call to a same-origin configured server endpoint (/api/social/resolve).
 * Disabled by default (OPTIONAL_SOCIAL_API_ENABLED = false) so zero network calls or API keys
 * are required. Never embeds API keys in frontend JS and never reads localStorage tokens.
 */
export async function requestConfiguredSocialMetadata(
  rawUrl: string,
  options?: RequestSocialMetadataOptions,
): Promise<SocialMetadataFetchOutcome> {
  const apiEnabled = options?.apiEnabled ?? OPTIONAL_SOCIAL_API_ENABLED;
  if (!apiEnabled) {
    return {
      ok: false,
      errorCode: 'BACKEND_NOT_CONFIGURED',
      errorMessage:
        'Optional external platform API lookups are disabled by default. All free local inspection, YouTube thumbnails, and embed previews work without API keys.',
    };
  }

  const analysis = analyzeMediaUrl(rawUrl);
  if (!analysis.valid || !analysis.cleanUrl) {
    return {
      ok: false,
      errorCode: 'INVALID_URL',
      errorMessage: analysis.validationError ?? 'Enter a valid public URL before requesting metadata.',
    };
  }

  if (analysis.capability === 'restricted-or-private') {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_CONTENT',
      errorMessage: analysis.guidance,
    };
  }

  const adapter = getPlatformAdapterById(analysis.platformId);
  if (!adapter || !adapter.enabled) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_CONTENT',
      errorMessage: adapter
        ? adapter.errorGuidance.authorizationRequired
        : 'Official API metadata lookup is not available for this domain.',
    };
  }

  const endpoint = options?.endpoint ?? '/api/social/resolve';
  // Enforce strictly same-origin relative API path so client code cannot be redirected to arbitrary hosts
  if (!endpoint.startsWith('/api/')) {
    throw new SocialApiError('DISALLOWED_DOMAIN', 'Metadata endpoint must be a same-origin /api/ path.', 400);
  }

  const timeoutMs = options?.timeoutMs ?? 8_000;
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      return { ok: false, errorCode: 'TIMEOUT', errorMessage: 'Metadata request was cancelled.' };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ url: analysis.cleanUrl }),
      signal: controller.signal,
    });

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();

    // On static Cloudflare Pages (where /* falls back to index.html 200), detect HTML cleanly
    if (response.status === 404 || (response.ok && !contentType.includes('application/json'))) {
      return {
        ok: false,
        errorCode: 'BACKEND_NOT_CONFIGURED',
        errorMessage:
          'No server-side social API function is deployed on this static hosting instance yet. Official metadata lookups require deploying the documented Cloudflare Pages Function with server-side credentials.',
      };
    }

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        errorCode: 'UPSTREAM_ERROR',
        errorMessage: 'Server returned an unreadable metadata response.',
      };
    }

    if (response.status === 429) {
      const retryAfter =
        typeof payload.retryAfterSeconds === 'number'
          ? payload.retryAfterSeconds
          : Number.parseInt(response.headers.get('retry-after') ?? '60', 10) || 60;
      return {
        ok: false,
        errorCode: 'RATE_LIMITED',
        errorMessage:
          typeof payload.error === 'string'
            ? payload.error
            : adapter.errorGuidance.rateLimited,
        retryAfterSeconds: retryAfter,
      };
    }

    if (response.status === 401 || response.status === 403 || response.status === 501) {
      const code =
        payload.code === 'BACKEND_NOT_CONFIGURED'
          ? 'BACKEND_NOT_CONFIGURED'
          : 'AUTH_REQUIRED';
      return {
        ok: false,
        errorCode: code,
        errorMessage:
          typeof payload.error === 'string'
            ? payload.error
            : adapter.errorGuidance.authorizationRequired,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        errorCode: (typeof payload.code === 'string' ? payload.code : 'UPSTREAM_ERROR') as SocialApiErrorCode,
        errorMessage:
          typeof payload.error === 'string'
            ? payload.error
            : `Platform metadata request failed (HTTP ${response.status}).`,
      };
    }

    if (payload.metadata && typeof payload.metadata === 'object') {
      return {
        ok: true,
        metadata: payload.metadata as ResolvedSocialMetadata,
      };
    }

    return {
      ok: false,
      errorCode: 'UPSTREAM_ERROR',
      errorMessage: 'Metadata response did not contain structured platform details.',
    };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        errorMessage: adapter.errorGuidance.timeout,
      };
    }
    if (options?.signal?.aborted) {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        errorMessage: 'Metadata request was cancelled.',
      };
    }
    return {
      ok: false,
      errorCode: 'UPSTREAM_ERROR',
      errorMessage:
        err instanceof Error
          ? `Could not reach the configured social metadata endpoint (${err.message}).`
          : 'Could not reach the configured social metadata endpoint.',
    };
  } finally {
    clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
