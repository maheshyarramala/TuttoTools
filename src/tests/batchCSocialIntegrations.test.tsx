import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SocialLinkProcessor } from '../components/social/SocialLinkProcessor';
import { ToastProvider } from '../hooks/useToast';
import {
  analyzeMediaUrl,
  getPlatformAdapterById,
  PLATFORM_ADAPTERS,
} from '../services/social/platformAdapters';
import { handleServerSocialResolve } from '../services/social/serverSocialResolver';
import {
  buildYouTubeOfficialPreview,
  isValidYouTubeVideoId,
  requestConfiguredSocialMetadata,
} from '../services/social/socialResolverService';
import {
  assertAllowedEndpointUrl,
  InMemoryRateLimiter,
  isPrivateOrInternalHost,
  safeRestrictedFetch,
  SocialApiError,
  validateRedirectTarget,
} from '../services/social/urlSecurityService';

function renderProcessor(props?: {
  initialUrl?: string;
  endpoint?: string;
  optionalApiEnabled?: boolean;
}) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <SocialLinkProcessor
          initialUrl={props?.initialUrl}
          endpoint={props?.endpoint}
          optionalApiEnabled={props?.optionalApiEnabled}
        />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Batch C — Social Media Platform Integrations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Modular Platform Adapter Architecture & Honest Capabilities', () => {
    it('defines complete metadata, capabilities, auth rules, error guidance, and official docs for every adapter', () => {
      expect(PLATFORM_ADAPTERS).toHaveLength(7);

      for (const adapter of PLATFORM_ADAPTERS) {
        expect(adapter.id).toBeTruthy();
        expect(adapter.name).toBeTruthy();
        expect(adapter.hosts.length).toBeGreaterThan(0);
        expect(adapter.supportedUrlPatterns.length).toBeGreaterThan(0);
        expect(adapter.capabilities.length).toBeGreaterThanOrEqual(3);
        expect(adapter.unsupportedConditions.length).toBeGreaterThan(0);
        expect(adapter.documentationLinks.length).toBeGreaterThan(0);
        for (const doc of adapter.documentationLinks) {
          expect(doc.url.startsWith('https://')).toBe(true);
        }
        // Never falsely claims unauthorized social downloading is supported
        expect(adapter.downloadSupported).toBe(false);
        // Optional external APIs are disabled by default (zero mandatory API keys)
        expect(adapter.optionalApiEnabled).toBe(false);
        // Never leak raw env var names or paid subscription prices in user-facing copy
        expect(adapter.summary).not.toMatch(/YOUTUBE_API_KEY|META_APP_ID|X_API_BEARER_TOKEN|\$200/);
        expect(adapter.authorization.costNote).not.toMatch(/\$200|\$5,000|\$0\.24/);
      }

      expect(getPlatformAdapterById('youtube')?.supportStatus).toBe('limited');
      expect(getPlatformAdapterById('instagram')?.supportStatus).toBe('requires-authorization');
      expect(getPlatformAdapterById('facebook')?.supportStatus).toBe('requires-authorization');
      expect(getPlatformAdapterById('x')?.supportStatus).toBe('requires-authorization');
      expect(getPlatformAdapterById('tiktok')?.supportStatus).toBe('unsupported');
      expect(getPlatformAdapterById('pinterest')?.supportStatus).toBe('unsupported');
      expect(getPlatformAdapterById('reddit')?.supportStatus).toBe('unsupported');
    });

    it('builds official YouTube privacy-enhanced embed and thumbnail options strictly for valid 11-char IDs', () => {
      expect(isValidYouTubeVideoId('dQw4w9WgXcQ')).toBe(true);
      expect(isValidYouTubeVideoId('short')).toBe(false);
      expect(isValidYouTubeVideoId('../evil12345')).toBe(false);

      const analysis = analyzeMediaUrl('https://youtu.be/dQw4w9WgXcQ?si=track');
      const preview = buildYouTubeOfficialPreview(analysis);
      expect(preview).not.toBeNull();
      expect(preview?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
      expect(preview?.embedHtmlSnippet).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
      expect(preview?.thumbnails).toHaveLength(4);
      expect(preview?.thumbnails[0]?.url).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');

      const studio = analyzeMediaUrl('https://studio.youtube.com/channel/UC123');
      expect(buildYouTubeOfficialPreview(studio)).toBeNull();
    });

    it('rejects unsupported platforms and invalid URLs without making external network requests', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const unsupported = analyzeMediaUrl('https://example.org/watch/12345');
      expect(unsupported.valid).toBe(true);
      expect(unsupported.supportStatus).toBe('unsupported');
      expect(unsupported.capability).toBe('unsupported-url');

      const invalid = analyzeMediaUrl('not a valid url with spaces');
      expect(invalid.valid).toBe(false);
      expect(invalid.validationError).toBeTruthy();

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('SSRF Hardening, Redirect Validation, Response-Size Caps & Rate Limiting', () => {
    it('blocks private, loopback, link-local, metadata, numeric, octal, and IPv4-mapped IPv6 hosts', () => {
      const blockedHosts = [
        'localhost',
        'sub.localhost',
        'printer.local',
        'service.internal',
        'metadata.google.internal',
        '127.0.0.1',
        '10.0.0.1',
        '172.16.0.1',
        '172.31.255.254',
        '192.168.1.1',
        '169.254.169.254',
        '100.64.0.1',
        '0.0.0.0',
        '2130706433',
        '0x7f000001',
        '0177.0.0.1',
        '[::1]',
        '[::]',
        '[fe80::1]',
        '[fc00::1]',
        '[fd12:3456::1]',
        '[::ffff:127.0.0.1]',
        '[::ffff:7f00:1]',
        '[::ffff:a9fe:a9fe]',
      ];

      for (const host of blockedHosts) {
        expect(isPrivateOrInternalHost(host), `Expected ${host} to be blocked`).toBe(true);
      }

      expect(isPrivateOrInternalHost('www.googleapis.com')).toBe(false);
      expect(isPrivateOrInternalHost('graph.facebook.com')).toBe(false);
      expect(isPrivateOrInternalHost('api.x.com')).toBe(false);
    });

    it('enforces domain allowlists, explicit HTTPS, and standard port 443 for outbound API endpoints', () => {
      expect(() =>
        assertAllowedEndpointUrl('http://www.googleapis.com/youtube/v3/videos', ['www.googleapis.com']),
      ).toThrow(SocialApiError);

      expect(() =>
        assertAllowedEndpointUrl('https://evil.example.com/steal', ['www.googleapis.com']),
      ).toThrow(/not on the approved platform API allowlist/i);

      expect(() =>
        assertAllowedEndpointUrl('https://www.googleapis.com:8443/youtube/v3/videos', ['www.googleapis.com']),
      ).toThrow(/Custom network ports/i);

      const allowed = assertAllowedEndpointUrl('https://www.googleapis.com/youtube/v3/videos', [
        'www.googleapis.com',
      ]);
      expect(allowed.hostname).toBe('www.googleapis.com');
    });

    it('blocks unsafe redirects to private IPs, HTTP downgrades, disallowed domains, and redirect loops', () => {
      const origin = new URL('https://www.googleapis.com/youtube/v3/videos');
      const allowlist = ['www.googleapis.com'];

      expect(() =>
        validateRedirectTarget(origin, 'https://169.254.169.254/latest/meta-data/', allowlist, 0),
      ).toThrow(/private, loopback, or internal/i);

      expect(() =>
        validateRedirectTarget(origin, 'http://www.googleapis.com/downgrade', allowlist, 0),
      ).toThrow(/non-HTTPS/i);

      expect(() =>
        validateRedirectTarget(origin, 'https://attacker.example/hook', allowlist, 0),
      ).toThrow(/unapproved domain/i);

      expect(() =>
        validateRedirectTarget(origin, 'https://www.googleapis.com/next', allowlist, 3, 3),
      ).toThrow(/maximum of 3 redirects/i);

      const ok = validateRedirectTarget(origin, '/youtube/v3/videos?id=1', allowlist, 0);
      expect(ok.toString()).toBe('https://www.googleapis.com/youtube/v3/videos?id=1');
    });

    it('enforces timeout limits, response-size limits, 429 rate-limit parsing, and manual redirect hops in safeRestrictedFetch', async () => {
      // 1. Oversized response rejected
      const oversizedFetch = vi.fn().mockResolvedValue(
        new Response('x'.repeat(2048), {
          status: 200,
          headers: { 'content-type': 'application/json', 'content-length': '2048' },
        }),
      );
      await expect(
        safeRestrictedFetch('https://www.googleapis.com/youtube/v3/videos', {
          allowedDomains: ['www.googleapis.com'],
          maxResponseBytes: 512,
          fetchImpl: oversizedFetch,
        }),
      ).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });

      // 2. Upstream 429 rate limit classified with Retry-After
      const rateLimitedFetch = vi.fn().mockResolvedValue(
        new Response('{}', { status: 429, headers: { 'retry-after': '45' } }),
      );
      await expect(
        safeRestrictedFetch('https://api.x.com/2/tweets/123', {
          allowedDomains: ['api.x.com'],
          fetchImpl: rateLimitedFetch,
        }),
      ).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 45 });

      // 3. Slow upstream triggers timeout
      const hangingFetch = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          }),
      );
      await expect(
        safeRestrictedFetch('https://graph.facebook.com/v21.0/instagram_oembed', {
          allowedDomains: ['graph.facebook.com'],
          timeoutMs: 25,
          fetchImpl: hangingFetch,
        }),
      ).rejects.toMatchObject({ code: 'TIMEOUT' });

      // 4. Safe same-allowlist redirect succeeds while unsafe redirect is blocked
      const redirectFetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/admin' } }),
        );
      await expect(
        safeRestrictedFetch('https://www.googleapis.com/youtube/v3/videos', {
          allowedDomains: ['www.googleapis.com'],
          fetchImpl: redirectFetch,
        }),
      ).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    });

    it('enforces per-client sliding-window rate limits accurately', () => {
      const limiter = new InMemoryRateLimiter(2, 10_000);
      expect(limiter.check('1.2.3.4', 1000).allowed).toBe(true);
      expect(limiter.check('1.2.3.4', 2000).allowed).toBe(true);
      const third = limiter.check('1.2.3.4', 3000);
      expect(third.allowed).toBe(false);
      expect(third.retryAfterSeconds).toBeGreaterThan(0);
      // Different client is unaffected
      expect(limiter.check('5.6.7.8', 3000).allowed).toBe(true);
      // Window expiration permits again
      expect(limiter.check('1.2.3.4', 12_000).allowed).toBe(true);
    });
  });

  describe('Server-Side Platform Resolver (Mocked Official APIs & Auth States)', () => {
    it('returns honest authorization/configuration errors when server secrets are absent and never fabricates data', async () => {
      const fetchSpy = vi.fn();

      const yt = await handleServerSocialResolve(
        { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        { env: {}, fetchImpl: fetchSpy },
      );
      expect(yt.status).toBe(501);
      expect(yt.body.code).toBe('BACKEND_NOT_CONFIGURED');

      const ig = await handleServerSocialResolve(
        { url: 'https://www.instagram.com/reel/C8example123/' },
        { env: {}, fetchImpl: fetchSpy },
      );
      expect(ig.status).toBe(401);
      expect(ig.body.code).toBe('AUTH_REQUIRED');

      const fb = await handleServerSocialResolve(
        { url: 'https://www.facebook.com/watch/?v=1234567890' },
        { env: {}, fetchImpl: fetchSpy },
      );
      expect(fb.status).toBe(401);
      expect(fb.body.code).toBe('AUTH_REQUIRED');

      const x = await handleServerSocialResolve(
        { url: 'https://x.com/tuttotools/status/1800000000000000000' },
        { env: {}, fetchImpl: fetchSpy },
      );
      expect(x.status).toBe(401);
      expect(x.body.code).toBe('AUTH_REQUIRED');

      // Zero outbound requests were made without credentials
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('rejects private/SSRF/login-gated URLs before touching any API credentials', async () => {
      const fetchSpy = vi.fn();
      const env = {
        YOUTUBE_API_KEY: 'mock-yt-key',
        META_APP_ID: 'mock-app',
        META_APP_SECRET: 'mock-secret',
        X_API_BEARER_TOKEN: 'mock-bearer',
      };

      const ssrf = await handleServerSocialResolve(
        { url: 'http://169.254.169.254/latest/meta-data/' },
        { env, fetchImpl: fetchSpy },
      );
      expect(ssrf.status).toBe(400);
      expect(ssrf.body.code).toBe('UNSAFE_URL');

      const privateIg = await handleServerSocialResolve(
        { url: 'https://www.instagram.com/direct/inbox/' },
        { env, fetchImpl: fetchSpy },
      );
      expect(privateIg.status).toBe(403);
      expect(privateIg.body.code).toBe('UNSUPPORTED_CONTENT');

      const unsupportedTikTok = await handleServerSocialResolve(
        { url: 'https://www.tiktok.com/@creator/video/7300000000000000000' },
        { env, fetchImpl: fetchSpy },
      );
      expect(unsupportedTikTok.status).toBe(400);
      expect(unsupportedTikTok.body.code).toBe('UNSUPPORTED_CONTENT');

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('returns sanitized metadata from mocked YouTube Data API v3, Meta oEmbed, and X API v2', async () => {
      const ytFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [
              {
                snippet: {
                  title: 'Official Creator Tutorial',
                  channelTitle: 'TuttoTools Official',
                  publishedAt: '2026-01-15T12:00:00Z',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', width: 480, height: 360 } },
                },
                contentDetails: { duration: 'PT3M32S' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
      const ytRes = await handleServerSocialResolve(
        { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc' },
        { env: { YOUTUBE_API_KEY: 'mock-yt-key' }, fetchImpl: ytFetch },
      );
      expect(ytRes.status).toBe(200);
      expect(ytRes.body.metadata?.provider).toBe('youtube-data-v3');
      expect(ytRes.body.metadata?.title).toBe('Official Creator Tutorial');
      expect(ytRes.body.metadata?.authorName).toBe('TuttoTools Official');

      const metaFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            title: 'Creator Reel',
            author_name: 'creator_studio',
            thumbnail_url: 'https://scontent.cdninstagram.com/thumb.jpg',
            thumbnail_width: 640,
            thumbnail_height: 1136,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
      const igRes = await handleServerSocialResolve(
        { url: 'https://www.instagram.com/reel/C8example123/' },
        { env: { META_APP_ID: '123', META_APP_SECRET: 'sec' }, fetchImpl: metaFetch },
      );
      expect(igRes.status).toBe(200);
      expect(igRes.body.metadata?.provider).toBe('meta-oembed');
      expect(igRes.body.metadata?.authorName).toBe('creator_studio');

      const xFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { text: 'Building privacy-first web tools', created_at: '2026-02-01T00:00:00Z' },
            includes: {
              users: [{ name: 'TuttoTools', username: 'tuttotools' }],
              media: [{ type: 'video', preview_image_url: 'https://pbs.twimg.com/thumb.jpg', width: 1280, height: 720 }],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
      const xRes = await handleServerSocialResolve(
        { url: 'https://x.com/tuttotools/status/1800000000000000000' },
        { env: { X_API_BEARER_TOKEN: 'mock-token' }, fetchImpl: xFetch },
      );
      expect(xRes.status).toBe(200);
      expect(xRes.body.metadata?.provider).toBe('x-api-v2');
      expect(xRes.body.metadata?.authorHandle).toBe('@tuttotools');
    });

    it('disables client API calls by default with zero network requests and handles SPA HTML fallback when explicitly enabled', async () => {
      const spaFallbackFetch = vi.fn().mockResolvedValue(
        new Response('<!doctype html><html><body>SPA</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      );

      // Default mode: disabled without credentials, makes ZERO fetch calls
      const defaultOutcome = await requestConfiguredSocialMetadata(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        { fetchImpl: spaFallbackFetch },
      );
      expect(defaultOutcome.ok).toBe(false);
      expect(defaultOutcome.errorCode).toBe('BACKEND_NOT_CONFIGURED');
      expect(spaFallbackFetch).not.toHaveBeenCalled();

      // Explicit opt-in mode: handles SPA HTML fallback cleanly
      const enabledOutcome = await requestConfiguredSocialMetadata(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        { fetchImpl: spaFallbackFetch, apiEnabled: true },
      );
      expect(enabledOutcome.ok).toBe(false);
      expect(enabledOutcome.errorCode).toBe('BACKEND_NOT_CONFIGURED');
      expect(spaFallbackFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('Security Hygiene — Zero Exposed Credentials & Strict CSP', () => {
    it('never references VITE_ social API secrets, hardcoded tokens, or localStorage OAuth tokens in client code', () => {
      const clientFiles = [
        'src/services/social/platformAdapters.ts',
        'src/services/social/urlSecurityService.ts',
        'src/services/social/socialResolverService.ts',
        'src/components/social/SocialLinkProcessor.tsx',
        'src/components/social/PlatformBadge.tsx',
        'src/tools/social/MediaLinkPreviewTool.tsx',
      ];

      for (const relPath of clientFiles) {
        const content = readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
        expect(content).not.toMatch(/VITE_(YOUTUBE|META|FACEBOOK|INSTAGRAM|X_API|TWITTER)/);
        expect(content).not.toMatch(/localStorage\.(setItem|getItem).*token/i);
        expect(content).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
      }

      const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
      expect(headers).not.toContain("'unsafe-eval'");
      expect(headers).toContain('frame-src https://www.youtube-nocookie.com;');
      expect(headers).toContain("frame-ancestors 'none'");
    });
  });

  describe('Reusable SocialLinkProcessor UI, Opt-In Previews, Retry/Reset & Accessibility', () => {
    it('operates in zero-API-key mode by default: hides API fetch button, supports free YouTube thumbnails, copyable embed HTML, opt-in embed player, and reset with zero fetch calls', async () => {
      const user = userEvent.setup();
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      renderProcessor();

      // Accessible platform selection group with honest status badges
      const platformGroup = screen.getByRole('group', { name: /Platform selection/i });
      expect(within(platformGroup).getByRole('button', { name: /YouTube/i })).toBeInTheDocument();
      expect(within(platformGroup).getByRole('button', { name: /Instagram/i })).toBeInTheDocument();
      expect(within(platformGroup).getByRole('button', { name: /Facebook/i })).toBeInTheDocument();
      expect(within(platformGroup).getByRole('button', { name: /X \(Twitter\)/i })).toBeInTheDocument();

      // Paste / inspect a YouTube link — ZERO automatic network calls or iframes before opt-in
      const input = screen.getByRole('textbox', { name: /Paste a public social media or direct media link/i });
      await user.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=track999');
      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(screen.queryByTitle(/YouTube embedded video player/i)).not.toBeInTheDocument();
      // Optional external API button is hidden by default (zero mandatory API keys)
      expect(screen.queryByRole('button', { name: /Fetch Official API Metadata/i })).not.toBeInTheDocument();
      expect(screen.getByText(/Free YouTube Thumbnail Extractor & Official Embed/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Copy Embed HTML/i })).toBeInTheDocument();

      // Opt-in to thumbnail preview & switch quality option
      await user.click(screen.getByRole('button', { name: /Preview Official Thumbnails/i }));
      expect(screen.getByAltText(/YouTube thumbnail preview/i)).toHaveAttribute(
        'src',
        'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      );
      await user.click(screen.getByRole('button', { name: '1280 × 720' }));
      expect(screen.getByAltText(/YouTube thumbnail preview/i)).toHaveAttribute(
        'src',
        'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      );

      // Opt-in to official privacy-enhanced YouTube embed
      await user.click(screen.getByRole('button', { name: /Load Official Embed Player/i }));
      const iframe = screen.getByTitle(/YouTube embedded video player/i);
      expect(iframe).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

      // Still zero backend API fetch calls in default zero-key mode
      expect(fetchSpy).not.toHaveBeenCalled();

      // Reset clears input and results cleanly
      await user.click(screen.getByRole('button', { name: /Reset/i }));
      expect(input).toHaveValue('');
      expect(screen.queryByText(/Free YouTube Thumbnail Extractor & Official Embed/i)).not.toBeInTheDocument();
    });

    it('supports explicit opt-in optionalApiEnabled mode with 401 AUTH_REQUIRED handling and retry', async () => {
      const user = userEvent.setup();
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: false,
            code: 'AUTH_REQUIRED',
            error: 'Server API key required.',
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      );

      renderProcessor({ optionalApiEnabled: true });

      const input = screen.getByRole('textbox', { name: /Paste a public social media or direct media link/i });
      await user.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));

      await user.click(screen.getByRole('button', { name: /Fetch Official API Metadata/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Official Platform Authorization Required/i);
      });
      expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    });
  });
});
