/**
 * Shared URL validation, SSRF prevention, redirect verification, response-size capping,
 * timeout enforcement, and rate-limiting helpers for TuttoTools Social Media Integrations.
 *
 * Uses only standard Web APIs (URL, fetch, AbortController, ReadableStream) so the exact
 * same security boundary runs cleanly in browser code, Cloudflare Pages Functions/Workers,
 * and automated Vitest suites without introducing external dependencies.
 */

export const MAX_SOCIAL_URL_LENGTH = 2048;
export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
export const DEFAULT_MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB cap
export const DEFAULT_MAX_REDIRECT_HOPS = 3;

export type SocialApiErrorCode =
  | 'INVALID_URL'
  | 'UNSAFE_URL'
  | 'DISALLOWED_DOMAIN'
  | 'INVALID_REDIRECT'
  | 'AUTH_REQUIRED'
  | 'BACKEND_NOT_CONFIGURED'
  | 'UNSUPPORTED_CONTENT'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'RESPONSE_TOO_LARGE'
  | 'UPSTREAM_ERROR';

export class SocialApiError extends Error {
  readonly code: SocialApiErrorCode;
  readonly httpStatus: number;
  readonly retryAfterSeconds?: number;

  constructor(
    code: SocialApiErrorCode,
    message: string,
    httpStatus = 400,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'SocialApiError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface SafeUrlCheckResult {
  valid: boolean;
  normalizedUrl?: string;
  parsedUrl?: URL;
  errorCode?:
    | 'empty'
    | 'too-long'
    | 'unsafe-protocol'
    | 'invalid-syntax'
    | 'embedded-credentials'
    | 'private-or-local-host'
    | 'missing-public-domain';
  errorMessage?: string;
}

const EXPLICIT_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.+$/, '');
}

export function isHostInAllowlist(hostname: string, allowedDomains: readonly string[]): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return false;
  return allowedDomains.some((rawDomain) => {
    const domain = normalizeHostname(rawDomain);
    return normalized === domain || normalized.endsWith(`.${domain}`);
  });
}

function isPrivateIpv4Octets(octets: number[]): boolean {
  if (octets.length !== 4 || octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) {
    return true;
  }
  const [a, b] = octets;
  return (
    a === 0 || // 0.0.0.0/8 "this network"
    a === 10 || // 10.0.0.0/8 RFC1918
    a === 127 || // 127.0.0.0/8 loopback
    (a === 169 && b === 254) || // 169.254.0.0/16 link-local & cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // 172.16.0.0/12 RFC1918
    (a === 192 && b === 168) || // 192.168.0.0/16 RFC1918
    (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 CGNAT
    (a === 192 && b === 0) || // 192.0.0.0/24 & 192.0.2.0/24
    (a === 198 && (b === 18 || b === 19)) || // 198.18.0.0/15 benchmark
    a >= 224 // multicast & reserved
  );
}

/**
 * Checks whether a hostname or IP literal targets loopback, private, link-local,
 * cloud metadata, or internal network destinations.
 */
export function isPrivateOrInternalHost(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.lan') ||
    host.endsWith('.localdomain') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === '0.0.0.0'
  ) {
    return true;
  }

  // Strip IPv6 brackets if present
  const ipv6Candidate = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (ipv6Candidate.includes(':')) {
    const lowerV6 = ipv6Candidate.toLowerCase();
    // Loopback, unspecified, link-local (fe80::/10), unique local (fc00::/7), multicast (ff00::/8)
    if (
      lowerV6 === '::1' ||
      lowerV6 === '::' ||
      lowerV6 === '0:0:0:0:0:0:0:1' ||
      lowerV6 === '0:0:0:0:0:0:0:0' ||
      /^fe[89ab][0-9a-f]:/.test(lowerV6) ||
      lowerV6.startsWith('fc') ||
      lowerV6.startsWith('fd') ||
      lowerV6.startsWith('ff')
    ) {
      return true;
    }

    // Dotted IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
    const mappedDotted = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lowerV6);
    if (mappedDotted) {
      return isPrivateIpv4Octets(mappedDotted.slice(1).map((p) => Number.parseInt(p, 10)));
    }

    // Hex IPv4-mapped IPv6 e.g. ::ffff:7f00:1 or ::ffff:a9fe:a9fe (URL parser normalizes to hex!)
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(lowerV6);
    if (mappedHex) {
      const hi = Number.parseInt(mappedHex[1], 16);
      const lo = Number.parseInt(mappedHex[2], 16);
      return isPrivateIpv4Octets([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
    }

    // Reject 6to4 / Teredo / unspecified prefixes that can embed private IPv4
    if (lowerV6.startsWith('2002:') || lowerV6.startsWith('2001:0:') || lowerV6.startsWith('::')) {
      return true;
    }

    return false;
  }

  // Reject single numeric/hex/octal IP representations such as 2130706433 or 0x7f000001
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Reject partial/octal/hex dotted IPv4 forms such as 0177.0.0.1 or 127.1
  if (/^[\da-fx]+(?:\.[\da-fx]+){1,3}$/i.test(host) && !/[g-z-]/i.test(host)) {
    const standardV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!standardV4) {
      return true;
    }
    // Reject leading-zero octal ambiguity like 0177.0.0.1
    if (standardV4.slice(1).some((part) => part.length > 1 && part.startsWith('0'))) {
      return true;
    }
    return isPrivateIpv4Octets(standardV4.slice(1).map((part) => Number.parseInt(part, 10)));
  }

  return false;
}

/**
 * Pure URL safety and syntax validation with zero network calls.
 */
export function validateSafePublicHttpUrl(
  rawInput: string,
  options?: { requireExplicitHttps?: boolean },
): SafeUrlCheckResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      errorCode: 'empty',
      errorMessage: 'Paste a public http:// or https:// media link to inspect.',
    };
  }

  if (trimmed.length > MAX_SOCIAL_URL_LENGTH) {
    return {
      valid: false,
      errorCode: 'too-long',
      errorMessage: `URL exceeds the ${MAX_SOCIAL_URL_LENGTH}-character safety limit.`,
    };
  }

  const hasInvalidChar =
    /\s/.test(trimmed) ||
    Array.from(trimmed).some((ch) => {
      const code = ch.charCodeAt(0);
      return code <= 0x1f || code === 0x7f;
    });
  if (hasInvalidChar) {
    return {
      valid: false,
      errorCode: 'invalid-syntax',
      errorMessage: 'URL contains spaces or invalid control characters. Paste a single clean link.',
    };
  }

  let candidate = trimmed;
  const hasExplicitScheme = EXPLICIT_SCHEME_PATTERN.test(trimmed);
  if (hasExplicitScheme) {
    const scheme = trimmed.slice(0, trimmed.indexOf(':')).toLowerCase();
    if (options?.requireExplicitHttps) {
      if (scheme !== 'https') {
        return {
          valid: false,
          errorCode: 'unsafe-protocol',
          errorMessage: `Unsupported protocol "${scheme}:". Only https:// URLs are permitted for API requests.`,
        };
      }
    } else if (scheme !== 'http' && scheme !== 'https') {
      return {
        valid: false,
        errorCode: 'unsafe-protocol',
        errorMessage: `Unsupported protocol "${scheme}:". Only public http:// and https:// URLs are permitted.`,
      };
    }
  } else {
    if (trimmed.startsWith('//') || trimmed.startsWith('/')) {
      return {
        valid: false,
        errorCode: 'invalid-syntax',
        errorMessage: 'Enter a full public URL starting with https:// (for example https://example.com/video.mp4).',
      };
    }
    candidate = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      errorCode: 'invalid-syntax',
      errorMessage: 'That does not look like a valid URL. Check the domain and try again.',
    };
  }

  if (options?.requireExplicitHttps) {
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        errorCode: 'unsafe-protocol',
        errorMessage: 'Only public https:// links are permitted.',
      };
    }
  } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      errorCode: 'unsafe-protocol',
      errorMessage: 'Only public http:// and https:// links are permitted.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      errorCode: 'embedded-credentials',
      errorMessage: 'URLs containing embedded usernames or passwords are blocked for your security.',
    };
  }

  if (isPrivateOrInternalHost(parsed.hostname)) {
    return {
      valid: false,
      errorCode: 'private-or-local-host',
      errorMessage: 'Localhost, intranet, and private IP network addresses are blocked for security.',
    };
  }

  const normalizedHost = normalizeHostname(parsed.hostname);
  if (!normalizedHost.includes('.') || normalizedHost.startsWith('.') || normalizedHost.endsWith('.')) {
    return {
      valid: false,
      errorCode: 'missing-public-domain',
      errorMessage: 'Enter a valid public domain name (such as youtube.com or example.com).',
    };
  }

  // Reject non-standard ports on server-side HTTPS checks to avoid internal service probing
  if (options?.requireExplicitHttps && parsed.port && parsed.port !== '443') {
    return {
      valid: false,
      errorCode: 'private-or-local-host',
      errorMessage: 'Custom network ports are not permitted for external API requests.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    parsedUrl: parsed,
  };
}

/**
 * Validates that a parsed URL points strictly to an allowlisted HTTPS destination.
 */
export function assertAllowedEndpointUrl(
  rawUrl: string,
  allowedDomains: readonly string[],
): URL {
  const check = validateSafePublicHttpUrl(rawUrl, { requireExplicitHttps: true });
  if (!check.valid || !check.parsedUrl) {
    throw new SocialApiError(
      check.errorCode === 'private-or-local-host' || check.errorCode === 'unsafe-protocol'
        ? 'UNSAFE_URL'
        : 'INVALID_URL',
      check.errorMessage ?? 'Invalid target URL.',
      400,
    );
  }
  if (!isHostInAllowlist(check.parsedUrl.hostname, allowedDomains)) {
    throw new SocialApiError(
      'DISALLOWED_DOMAIN',
      `Destination host "${check.parsedUrl.hostname}" is not on the approved platform API allowlist.`,
      403,
    );
  }
  return check.parsedUrl;
}

/**
 * Validates every HTTP 3xx redirect hop before following it.
 * Blocks protocol downgrades, embedded credentials, private/internal hosts,
 * disallowed domains, and excessive redirect loops.
 */
export function validateRedirectTarget(
  currentUrl: URL,
  locationHeader: string | null,
  allowedDomains: readonly string[],
  hopCount: number,
  maxHops: number = DEFAULT_MAX_REDIRECT_HOPS,
): URL {
  if (hopCount >= maxHops) {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      `Upstream request exceeded the maximum of ${maxHops} redirects.`,
      502,
    );
  }
  if (!locationHeader || !locationHeader.trim()) {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      'Upstream redirect response did not include a valid Location header.',
      502,
    );
  }

  let resolved: URL;
  try {
    resolved = new URL(locationHeader.trim(), currentUrl);
  } catch {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      'Upstream redirect Location header is malformed.',
      502,
    );
  }

  if (resolved.protocol !== 'https:') {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      `Blocked unsafe redirect to non-HTTPS protocol "${resolved.protocol}".`,
      403,
    );
  }

  if (resolved.username || resolved.password) {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      'Blocked redirect containing embedded credentials.',
      403,
    );
  }

  if (isPrivateOrInternalHost(resolved.hostname)) {
    throw new SocialApiError(
      'UNSAFE_URL',
      'Blocked redirect targeting a private, loopback, or internal network address.',
      403,
    );
  }

  if (resolved.port && resolved.port !== '443') {
    throw new SocialApiError(
      'INVALID_REDIRECT',
      'Blocked redirect targeting a non-standard port.',
      403,
    );
  }

  if (!isHostInAllowlist(resolved.hostname, allowedDomains)) {
    throw new SocialApiError(
      'DISALLOWED_DOMAIN',
      `Blocked redirect to unapproved domain "${resolved.hostname}".`,
      403,
    );
  }

  return resolved;
}

export interface RestrictedFetchOptions {
  allowedDomains: readonly string[];
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxResponseBytes?: number;
  maxRedirects?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export interface RestrictedFetchResponse {
  status: number;
  finalUrl: string;
  contentType: string;
  bodyText: string;
  byteLength: number;
}

async function readBoundedText(response: Response, maxBytes: number): Promise<{ text: string; byteLength: number }> {
  const declaredLen = response.headers.get('content-length');
  if (declaredLen) {
    const parsedLen = Number.parseInt(declaredLen, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new SocialApiError(
        'RESPONSE_TOO_LARGE',
        `Upstream response (${parsedLen} bytes) exceeds the ${maxBytes}-byte safety limit.`,
        502,
      );
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new SocialApiError(
            'RESPONSE_TOO_LARGE',
            `Upstream response exceeded the ${maxBytes}-byte safety limit.`,
            502,
          );
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { text: new TextDecoder('utf-8').decode(merged), byteLength: totalBytes };
  }

  const text = await response.text();
  const byteLength = new TextEncoder().encode(text).byteLength;
  if (byteLength > maxBytes) {
    throw new SocialApiError(
      'RESPONSE_TOO_LARGE',
      `Upstream response (${byteLength} bytes) exceeds the ${maxBytes}-byte safety limit.`,
      502,
    );
  }
  return { text, byteLength };
}

/**
 * Executes an allowlist-restricted, SSRF-hardened HTTPS fetch with manual redirect
 * validation, strict timeout, rate-limit classification, and bounded response reading.
 */
export async function safeRestrictedFetch(
  rawUrl: string,
  options: RestrictedFetchOptions,
): Promise<RestrictedFetchResponse> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECT_HOPS;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  let currentUrl = assertAllowedEndpointUrl(rawUrl, options.allowedDomains);

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      throw new SocialApiError('TIMEOUT', 'Request was cancelled.', 499);
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      let response: Response;
      try {
        response = await fetchFn(currentUrl.toString(), {
          method: 'GET',
          headers: options.headers,
          redirect: 'manual',
          signal: controller.signal,
        });
      } catch (err) {
        if (timedOut) {
          throw new SocialApiError(
            'TIMEOUT',
            `Platform API request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
            504,
          );
        }
        if (options.signal?.aborted) {
          throw new SocialApiError('TIMEOUT', 'Request was cancelled.', 499);
        }
        throw new SocialApiError(
          'UPSTREAM_ERROR',
          err instanceof Error ? `Upstream request failed: ${err.message}` : 'Upstream request failed.',
          502,
        );
      }

      // Manually validate 3xx redirects before following
      if (response.status >= 300 && response.status < 400) {
        const nextUrl = validateRedirectTarget(
          currentUrl,
          response.headers.get('location'),
          options.allowedDomains,
          hop,
          maxRedirects,
        );
        currentUrl = nextUrl;
        continue;
      }

      if (response.status === 429) {
        const retryHeader = response.headers.get('retry-after');
        const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : Number.NaN;
        const retryAfterSeconds = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 60;
        throw new SocialApiError(
          'RATE_LIMITED',
          `Platform API rate limit reached. Please wait ${retryAfterSeconds}s before retrying.`,
          429,
          retryAfterSeconds,
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new SocialApiError(
          'AUTH_REQUIRED',
          'The platform API rejected the request because authorization or approved credentials are required.',
          response.status,
        );
      }

      const { text, byteLength } = await readBoundedText(response, maxBytes);

      if (!response.ok) {
        throw new SocialApiError(
          'UPSTREAM_ERROR',
          `Platform API returned HTTP ${response.status}.`,
          response.status >= 500 ? 502 : response.status,
        );
      }

      return {
        status: response.status,
        finalUrl: currentUrl.toString(),
        contentType: response.headers.get('content-type') ?? 'application/octet-stream',
        bodyText: text,
        byteLength,
      };
    }

    throw new SocialApiError(
      'INVALID_REDIRECT',
      `Upstream request exceeded the maximum of ${maxRedirects} redirects.`,
      502,
    );
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Lightweight sliding-window rate limiter suitable for Worker isolates and server endpoints.
 */
export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 20, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const windowStart = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    recent.push(nowMs);
    this.hits.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.hits.clear();
  }
}
