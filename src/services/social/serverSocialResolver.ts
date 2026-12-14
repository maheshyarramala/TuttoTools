/**
 * Server-side / Cloudflare Pages Function reference implementation for official
 * Social Media Platform API metadata lookups.
 *
 * Security boundaries enforced:
 * - Secrets are accepted ONLY via server-side environment bindings (never Vite client vars).
 * - Strict URL validation, SSRF host blocking, and domain allowlists prevent open-proxy abuse.
 * - Redirect hops are manually validated against HTTPS, SSRF rules, and API host allowlists.
 * - Per-client rate limiting, response-size caps, and hard timeouts protect the server runtime.
 * - Never scrapes third-party pages, never bypasses logins/DRM, and never fabricates downloads.
 */

import { analyzeMediaUrl, getPlatformAdapterById } from './platformAdapters';
import { isValidYouTubeVideoId, type ResolvedSocialMetadata } from './socialResolverService';
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  DEFAULT_MAX_RESPONSE_BYTES,
  InMemoryRateLimiter,
  safeRestrictedFetch,
  SocialApiError,
  type SocialApiErrorCode,
} from './urlSecurityService';

export interface ServerSocialEnv {
  YOUTUBE_API_KEY?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  X_API_BEARER_TOKEN?: string;
}

export interface ServerResolveInput {
  url: string;
  clientKey?: string;
}

export interface ServerResolveResult {
  status: number;
  headers: Record<string, string>;
  body: {
    ok: boolean;
    metadata?: ResolvedSocialMetadata;
    code?: SocialApiErrorCode;
    error?: string;
    retryAfterSeconds?: number;
  };
}

export interface ServerResolveOptions {
  env: ServerSocialEnv;
  rateLimiter?: InMemoryRateLimiter;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxResponseBytes?: number;
  nowMs?: number;
}

const YOUTUBE_API_HOSTS = ['www.googleapis.com'] as const;
const META_API_HOSTS = ['graph.facebook.com'] as const;
const X_API_HOSTS = ['api.x.com'] as const;

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function errorResult(
  status: number,
  code: SocialApiErrorCode,
  error: string,
  retryAfterSeconds?: number,
): ServerResolveResult {
  const headers: Record<string, string> = { ...JSON_HEADERS };
  if (retryAfterSeconds !== undefined) {
    headers['Retry-After'] = String(retryAfterSeconds);
  }
  return {
    status,
    headers,
    body: {
      ok: false,
      code,
      error,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    },
  };
}

/**
 * Pure server-side handler for official platform metadata retrieval.
 * Can be invoked directly inside a Cloudflare Pages Function (`functions/api/social/resolve.ts`)
 * or an Express POST `/api/social/resolve` route.
 */
export async function handleServerSocialResolve(
  input: ServerResolveInput,
  options: ServerResolveOptions,
): Promise<ServerResolveResult> {
  if (options.rateLimiter) {
    const decision = options.rateLimiter.check(input.clientKey ?? 'anonymous', options.nowMs);
    if (!decision.allowed) {
      return errorResult(
        429,
        'RATE_LIMITED',
        `Rate limit exceeded. Wait ${decision.retryAfterSeconds}s before retrying.`,
        decision.retryAfterSeconds,
      );
    }
  }

  if (typeof input.url !== 'string' || !input.url.trim()) {
    return errorResult(400, 'INVALID_URL', 'Request body must include a non-empty public URL.');
  }

  const analysis = analyzeMediaUrl(input.url);
  if (!analysis.valid || !analysis.cleanUrl) {
    const isUnsafe =
      analysis.errorCode === 'unsafe-protocol' ||
      analysis.errorCode === 'private-or-local-host' ||
      analysis.errorCode === 'embedded-credentials';
    return errorResult(
      400,
      isUnsafe ? 'UNSAFE_URL' : 'INVALID_URL',
      analysis.validationError ?? 'Invalid URL.',
    );
  }

  if (analysis.capability === 'restricted-or-private') {
    return errorResult(403, 'UNSUPPORTED_CONTENT', analysis.guidance);
  }

  const adapter = getPlatformAdapterById(analysis.platformId);
  if (!adapter || !adapter.enabled) {
    return errorResult(
      400,
      'UNSUPPORTED_CONTENT',
      adapter
        ? adapter.errorGuidance.authorizationRequired
        : 'This domain is not supported by TuttoTools official platform integrations.',
    );
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;

  try {
    // 1. YouTube Data API v3 (Official Google API)
    if (adapter.id === 'youtube') {
      if (!isValidYouTubeVideoId(analysis.contentId)) {
        return errorResult(
          400,
          'UNSUPPORTED_CONTENT',
          'YouTube Data API metadata lookup requires a direct video, Short, or Live URL with a valid 11-character video ID.',
        );
      }

      const apiKey = options.env.YOUTUBE_API_KEY?.trim();
      if (!apiKey) {
        return errorResult(
          501,
          'BACKEND_NOT_CONFIGURED',
          'YouTube Data API v3 is not configured on this server (YOUTUBE_API_KEY is unset). Official client embed and thumbnail previews remain available without an API key.',
        );
      }

      const apiUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      apiUrl.searchParams.set('part', 'snippet,contentDetails');
      apiUrl.searchParams.set('id', analysis.contentId);
      apiUrl.searchParams.set('key', apiKey);

      const res = await safeRestrictedFetch(apiUrl.toString(), {
        allowedDomains: YOUTUBE_API_HOSTS,
        headers: { Accept: 'application/json' },
        timeoutMs,
        maxResponseBytes,
        fetchImpl: options.fetchImpl,
      });

      const data = JSON.parse(res.bodyText) as {
        items?: Array<{
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: {
              high?: { url?: string; width?: number; height?: number };
              medium?: { url?: string; width?: number; height?: number };
            };
          };
          contentDetails?: { duration?: string };
        }>;
      };

      const item = data.items?.[0];
      if (!item?.snippet) {
        return errorResult(
          404,
          'UNSUPPORTED_CONTENT',
          'YouTube returned no public metadata for this video ID (it may be private, removed, or unavailable).',
        );
      }

      const thumb = item.snippet.thumbnails?.high ?? item.snippet.thumbnails?.medium;

      return {
        status: 200,
        headers: JSON_HEADERS,
        body: {
          ok: true,
          metadata: {
            platformId: 'youtube',
            provider: 'youtube-data-v3',
            canonicalUrl: analysis.cleanUrl,
            title: item.snippet.title,
            authorName: item.snippet.channelTitle,
            publishedAt: item.snippet.publishedAt,
            durationIso: item.contentDetails?.duration,
            thumbnailUrl: thumb?.url,
            width: thumb?.width,
            height: thumb?.height,
            mediaKind: analysis.contentType,
            disclaimer:
              'Metadata retrieved via official YouTube Data API v3. Direct video downloading is not provided in compliance with YouTube Terms of Service.',
          },
        },
      };
    }

    // 2. Meta oEmbed Read API (Instagram & Facebook — requires approved Meta App)
    if (adapter.id === 'instagram' || adapter.id === 'facebook') {
      const appId = options.env.META_APP_ID?.trim();
      const appSecret = options.env.META_APP_SECRET?.trim();
      if (!appId || !appSecret) {
        return errorResult(
          401,
          'AUTH_REQUIRED',
          `${adapter.name} official metadata requires an approved Meta Developer App (oEmbed Read) configured via server-side META_APP_ID and META_APP_SECRET.`,
        );
      }

      const endpointPath =
        adapter.id === 'instagram'
          ? 'https://graph.facebook.com/v21.0/instagram_oembed'
          : analysis.contentType.toLowerCase().includes('video') ||
              analysis.contentType.toLowerCase().includes('reel')
            ? 'https://graph.facebook.com/v21.0/oembed_video'
            : 'https://graph.facebook.com/v21.0/oembed_post';

      const apiUrl = new URL(endpointPath);
      apiUrl.searchParams.set('url', analysis.cleanUrl);
      apiUrl.searchParams.set('omitscript', 'true');
      // Pass App Access Token in Authorization header rather than query string to keep URLs/logs clean
      const res = await safeRestrictedFetch(apiUrl.toString(), {
        allowedDomains: META_API_HOSTS,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${appId}|${appSecret}`,
        },
        timeoutMs,
        maxResponseBytes,
        fetchImpl: options.fetchImpl,
      });

      const data = JSON.parse(res.bodyText) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
        thumbnail_width?: number;
        thumbnail_height?: number;
      };

      return {
        status: 200,
        headers: JSON_HEADERS,
        body: {
          ok: true,
          metadata: {
            platformId: adapter.id,
            provider: 'meta-oembed',
            canonicalUrl: analysis.cleanUrl,
            title: data.title,
            authorName: data.author_name,
            thumbnailUrl: data.thumbnail_url,
            width: data.thumbnail_width,
            height: data.thumbnail_height,
            mediaKind: analysis.contentType,
            disclaimer: `Metadata retrieved via official Meta oEmbed Read API. Direct media downloading is not provided for ${adapter.name}.`,
          },
        },
      };
    }

    // 3. X (Twitter) API v2 (Official Bearer Token)
    if (adapter.id === 'x') {
      if (!analysis.contentId || !/^\d+$/.test(analysis.contentId)) {
        return errorResult(
          400,
          'UNSUPPORTED_CONTENT',
          'X API v2 lookup requires a direct public post URL containing a numeric status ID.',
        );
      }

      const bearer = options.env.X_API_BEARER_TOKEN?.trim();
      if (!bearer) {
        return errorResult(
          401,
          'AUTH_REQUIRED',
          'X API v2 metadata lookup requires a configured server-side X_API_BEARER_TOKEN (paid X API read tier required for reliable volume).',
        );
      }

      const apiUrl = new URL(`https://api.x.com/2/tweets/${encodeURIComponent(analysis.contentId)}`);
      apiUrl.searchParams.set('expansions', 'author_id,attachments.media_keys');
      apiUrl.searchParams.set('tweet.fields', 'created_at,text');
      apiUrl.searchParams.set('user.fields', 'name,username');
      apiUrl.searchParams.set('media.fields', 'type,preview_image_url,width,height,duration_ms');

      const res = await safeRestrictedFetch(apiUrl.toString(), {
        allowedDomains: X_API_HOSTS,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        timeoutMs,
        maxResponseBytes,
        fetchImpl: options.fetchImpl,
      });

      const data = JSON.parse(res.bodyText) as {
        data?: { text?: string; created_at?: string };
        includes?: {
          users?: Array<{ name?: string; username?: string }>;
          media?: Array<{
            type?: string;
            preview_image_url?: string;
            width?: number;
            height?: number;
          }>;
        };
      };

      if (!data.data) {
        return errorResult(
          404,
          'UNSUPPORTED_CONTENT',
          'X API v2 returned no public post for this status ID (it may be protected or deleted).',
        );
      }

      const author = data.includes?.users?.[0];
      const media = data.includes?.media?.[0];

      return {
        status: 200,
        headers: JSON_HEADERS,
        body: {
          ok: true,
          metadata: {
            platformId: 'x',
            provider: 'x-api-v2',
            canonicalUrl: analysis.cleanUrl,
            title: data.data.text?.slice(0, 200),
            authorName: author?.name,
            authorHandle: author?.username ? `@${author.username}` : undefined,
            publishedAt: data.data.created_at,
            thumbnailUrl: media?.preview_image_url,
            width: media?.width,
            height: media?.height,
            mediaKind: media?.type ?? analysis.contentType,
            disclaimer:
              'Metadata retrieved via official X API v2. Unofficial scraping and arbitrary video downloading are not performed.',
          },
        },
      };
    }

    return errorResult(400, 'UNSUPPORTED_CONTENT', 'Platform integration is not enabled.');
  } catch (err) {
    if (err instanceof SocialApiError) {
      return errorResult(err.httpStatus, err.code, err.message, err.retryAfterSeconds);
    }
    return errorResult(
      502,
      'UPSTREAM_ERROR',
      'Upstream platform API returned an unexpected error.',
    );
  }
}
