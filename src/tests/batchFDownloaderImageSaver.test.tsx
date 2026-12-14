import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  deriveSafeRemoteFilename,
  fetchVerifiedRemoteMedia,
  inspectRemoteMediaBytes,
  isDisguisedHtmlPayload,
  isRemoteSvgPayload,
  PLATFORM_CAPABILITY_MATRIX,
} from '../services/social/remoteMediaService';
import SocialMediaImageSaverTool from '../tools/social/SocialMediaImageSaverTool';
import VideoLinkDownloaderTool from '../tools/social/VideoLinkDownloaderTool';

function renderWithProviders(ui: React.ReactElement, initialRoute = '/') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

// Valid minimal binary headers for magic-byte signature testing
const SAMPLE_MP4_BYTES = new Uint8Array([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, // ....ftyp
  0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00, // isom....
  0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31, // isommp41
]);

const SAMPLE_WEBM_BYTES = new Uint8Array([
  0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01,
]);

const SAMPLE_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

const SAMPLE_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

function makeStreamResponse(
  bytes: Uint8Array,
  init: { status?: number; contentType?: string; url?: string; contentLength?: number } = {},
): Response {
  const headers = new Headers();
  if (init.contentType) headers.set('content-type', init.contentType);
  if (init.contentLength !== undefined) {
    headers.set('content-length', String(init.contentLength));
  } else {
    headers.set('content-length', String(bytes.byteLength));
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const mid = Math.max(1, Math.floor(bytes.byteLength / 2));
      controller.enqueue(bytes.slice(0, mid));
      if (mid < bytes.byteLength) {
        controller.enqueue(bytes.slice(mid));
      }
      controller.close();
    },
  });

  const response = new Response(stream, {
    status: init.status ?? 200,
    headers,
  });

  if (init.url) {
    Object.defineProperty(response, 'url', { value: init.url, configurable: true });
  }
  return response;
}

describe('Batch F — Video Link Downloader & Social Media Image Saver', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Security: Magic-Byte Validation, HTML/SVG Rejection, SSRF Redirect Blocking & Safe Filenames', () => {
    it('accepts genuine MP4, WebM, PNG, and JPEG signatures while rejecting disguised HTML, SVG, and mismatched types', () => {
      const mp4 = inspectRemoteMediaBytes(SAMPLE_MP4_BYTES, 'video/mp4', 'video', '/clip.mp4');
      expect(mp4.ok).toBe(true);
      if (mp4.ok) {
        expect(mp4.format).toBe('MP4');
        expect(mp4.extension).toBe('.mp4');
      }

      const webm = inspectRemoteMediaBytes(SAMPLE_WEBM_BYTES, 'video/webm', 'video', '/clip.webm');
      expect(webm.ok).toBe(true);
      if (webm.ok) {
        expect(webm.format).toBe('WebM');
        expect(webm.extension).toBe('.webm');
      }

      const png = inspectRemoteMediaBytes(SAMPLE_PNG_BYTES, 'image/png', 'image', '/photo.png');
      expect(png.ok).toBe(true);
      if (png.ok) {
        expect(png.format).toBe('PNG');
        expect(png.extension).toBe('.png');
      }

      // HTML disguised as .mp4 or .jpg
      const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html><body>Login required</body></html>');
      expect(isDisguisedHtmlPayload(htmlBytes, 'video/mp4')).toBe(true);
      const badVideoHtml = inspectRemoteMediaBytes(htmlBytes, 'video/mp4', 'video', '/fake.mp4');
      expect(badVideoHtml.ok).toBe(false);
      if (!badVideoHtml.ok) expect(badVideoHtml.errorCode).toBe('DISGUISED_HTML');

      // Remote malicious SVG blocked
      const evilSvgBytes = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
      );
      expect(isRemoteSvgPayload(evilSvgBytes, 'image/svg+xml')).toBe(true);
      const badSvg = inspectRemoteMediaBytes(evilSvgBytes, 'image/svg+xml', 'image', '/vector.svg');
      expect(badSvg.ok).toBe(false);
      if (!badSvg.ok) expect(badSvg.errorCode).toBe('UNSAFE_SVG');

      // Image bytes served at a video endpoint must be rejected
      const pngAsVideo = inspectRemoteMediaBytes(SAMPLE_PNG_BYTES, 'video/mp4', 'video', '/fake.mp4');
      expect(pngAsVideo.ok).toBe(false);
      if (!pngAsVideo.ok) expect(pngAsVideo.errorCode).toBe('UNSUPPORTED_FORMAT');

      // Video bytes served at an image endpoint must be rejected
      const mp4AsImage = inspectRemoteMediaBytes(SAMPLE_MP4_BYTES, 'image/jpeg', 'image', '/fake.jpg');
      expect(mp4AsImage.ok).toBe(false);
      if (!mp4AsImage.ok) expect(mp4AsImage.errorCode).toBe('UNSUPPORTED_FORMAT');
    });

    it('sanitizes download filenames against traversal, control chars, and forged extensions', () => {
      const f1 = deriveSafeRemoteFilename('https://cdn.example.com/../../evil.exe?foo=bar', '.png');
      expect(f1).not.toContain('..');
      expect(f1).not.toContain('/');
      expect(f1).not.toContain('.exe');
      expect(f1.endsWith('.png')).toBe(true);

      const f2 = deriveSafeRemoteFilename('https://cdn.example.com/clips/my%20video%3Cscript%3E.html', '.mp4');
      expect(f2).not.toContain('<');
      expect(f2).not.toContain('>');
      expect(f2.endsWith('.mp4')).toBe(true);

      const f3 = deriveSafeRemoteFilename('https://cdn.example.com/', '.webm', 'tuttotools-video');
      expect(f3).toBe('tuttotools-video.webm');
    });

    it('blocks private/SSRF URLs, unsafe redirects, oversized streams, CORS failures, and supports cancellation', async () => {
      const mockFetch = vi.fn();

      // SSRF blocked before fetch
      const ssrf = await fetchVerifiedRemoteMedia('http://169.254.169.254/latest/meta-data.mp4', {
        expectedKind: 'video',
        fetchImpl: mockFetch,
      });
      expect(ssrf.ok).toBe(false);
      if (!ssrf.ok) expect(ssrf.errorCode).toBe('INVALID_URL');
      expect(mockFetch).not.toHaveBeenCalled();

      // Redirect to private loopback IP blocked
      mockFetch.mockResolvedValueOnce(
        makeStreamResponse(SAMPLE_MP4_BYTES, {
          contentType: 'video/mp4',
          url: 'http://127.0.0.1:8080/internal.mp4',
        }),
      );
      const unsafeRedirect = await fetchVerifiedRemoteMedia('https://cdn.example.com/open.mp4', {
        expectedKind: 'video',
        fetchImpl: mockFetch,
      });
      expect(unsafeRedirect.ok).toBe(false);
      if (!unsafeRedirect.ok) expect(unsafeRedirect.errorCode).toBe('UNSAFE_REDIRECT');

      // Oversized file rejected before buffering
      mockFetch.mockResolvedValueOnce(
        makeStreamResponse(SAMPLE_MP4_BYTES, {
          contentType: 'video/mp4',
          url: 'https://cdn.example.com/huge.mp4',
          contentLength: 500 * 1024 * 1024,
        }),
      );
      const tooLarge = await fetchVerifiedRemoteMedia('https://cdn.example.com/huge.mp4', {
        expectedKind: 'video',
        maxBytes: 10 * 1024 * 1024,
        fetchImpl: mockFetch,
      });
      expect(tooLarge.ok).toBe(false);
      if (!tooLarge.ok) expect(tooLarge.errorCode).toBe('TOO_LARGE');

      // CORS / network error classified clearly
      mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const corsBlocked = await fetchVerifiedRemoteMedia('https://blocked.example.com/clip.mp4', {
        expectedKind: 'video',
        fetchImpl: mockFetch,
      });
      expect(corsBlocked.ok).toBe(false);
      if (!corsBlocked.ok) {
        expect(corsBlocked.errorCode).toBe('CORS_OR_NETWORK_BLOCKED');
        expect(corsBlocked.corsLikely).toBe(true);
      }

      // Pre-aborted signal returns CANCELLED without fetching
      const ac = new AbortController();
      ac.abort();
      const cancelled = await fetchVerifiedRemoteMedia('https://cdn.example.com/clip.mp4', {
        expectedKind: 'video',
        signal: ac.signal,
        fetchImpl: mockFetch,
      });
      expect(cancelled.ok).toBe(false);
      if (!cancelled.ok) expect(cancelled.errorCode).toBe('CANCELLED');
    });

    it('streams verified video bytes with progress callbacks and returns a usable Blob', async () => {
      const progressCalls: number[] = [];
      const mockFetch = vi.fn().mockResolvedValueOnce(
        makeStreamResponse(SAMPLE_WEBM_BYTES, {
          contentType: 'video/webm',
          url: 'https://cdn.example.com/clips/creator-reel.webm',
        }),
      );

      const res = await fetchVerifiedRemoteMedia('https://cdn.example.com/clips/creator-reel.webm', {
        expectedKind: 'video',
        fetchImpl: mockFetch,
        onProgress: (p) => progressCalls.push(p.loadedBytes),
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.media.format).toBe('WebM');
        expect(res.media.mimeType).toBe('video/webm');
        expect(res.media.fileName).toBe('creator-reel.webm');
        expect(res.media.sizeBytes).toBe(SAMPLE_WEBM_BYTES.byteLength);
      }
      expect(progressCalls.length).toBeGreaterThan(0);
      expect(progressCalls[progressCalls.length - 1]).toBe(SAMPLE_WEBM_BYTES.byteLength);
    });
  });

  describe('2. Video Link Downloader UI — Direct Verified Downloads & Honest Platform Restrictions', () => {
    it('verifies and previews a direct public MP4 URL, handles CORS errors, and never offers fake YouTube/Instagram downloads', async () => {
      const user = userEvent.setup();
      const tool = getToolBySlug('video-link-downloader')!;
      expect(tool.status).toBe('available');

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        makeStreamResponse(SAMPLE_MP4_BYTES, {
          contentType: 'video/mp4',
          url: 'https://cdn.example.com/clips/demo-reel.mp4',
        }),
      );

      renderWithProviders(<VideoLinkDownloaderTool tool={tool} />, '/tools/video-link-downloader');

      const input = screen.getByRole('textbox', { name: /Paste a public direct video URL/i });
      await user.type(input, 'https://cdn.example.com/clips/demo-reel.mp4?utm_source=social');
      await user.click(screen.getByRole('button', { name: /Inspect Video Link/i }));

      // Zero auto-fetch on inspect!
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /Load & Verify Preview/i })).toBeInTheDocument();

      // Explicit click triggers verified fetch
      await user.click(screen.getByRole('button', { name: /Load & Verify Preview/i }));
      await waitFor(() => {
        expect(screen.getByText(/Verified MP4 Video Ready to Save/i)).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: /Download Verified MP4/i })).toBeInTheDocument();

      // Reset & inspect YouTube — MUST NOT offer a direct YouTube video download button
      await user.click(screen.getByRole('button', { name: /^Reset$/i }));
      await user.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      await user.click(screen.getByRole('button', { name: /Inspect Video Link/i }));
      expect(screen.getByText(/YouTube Direct Video Downloading Is Not Supported/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Download Video/i })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Save Public YouTube Thumbnails/i })).toBeInTheDocument();

      // Inspect Instagram — honest Requires Authorization notice
      await user.click(screen.getByRole('button', { name: /^Reset$/i }));
      await user.type(input, 'https://www.instagram.com/reel/C8AbCdEf12/');
      await user.click(screen.getByRole('button', { name: /Inspect Video Link/i }));
      expect(screen.getByText(/Instagram Direct Video Downloading Requires Official Authorization/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Download Video/i })).not.toBeInTheDocument();
    });
  });

  describe('3. Social Media Image Saver UI — Public Images, YouTube Thumbnails & Local Upload Tab', () => {
    it('loads a verified public PNG URL, supports YouTube 4-size thumbnail selection, rejects HTML disguised as JPEG, and exposes Upload Local Image tab', async () => {
      const user = userEvent.setup();
      const tool = getToolBySlug('social-media-image-saver')!;
      expect(tool.status).toBe('available');

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          makeStreamResponse(SAMPLE_PNG_BYTES, {
            contentType: 'image/png',
            url: 'https://cdn.example.com/photos/cover.png',
          }),
        )
        .mockResolvedValueOnce(
          makeStreamResponse(SAMPLE_JPEG_BYTES, {
            contentType: 'image/jpeg',
            url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          }),
        )
        .mockResolvedValueOnce(
          makeStreamResponse(new TextEncoder().encode('<html><body>Blocked</body></html>'), {
            contentType: 'text/html',
            url: 'https://cdn.example.com/fake.jpg',
          }),
        );

      renderWithProviders(<SocialMediaImageSaverTool tool={tool} />, '/tools/social-media-image-saver');

      const input = screen.getByRole('textbox', { name: /Public image URL or YouTube thumbnail link/i });

      // 1) Direct public PNG
      await user.type(input, 'https://cdn.example.com/photos/cover.png');
      await user.click(screen.getByRole('button', { name: /Inspect Image Link/i }));
      expect(fetchSpy).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: /Load & Inspect Image/i }));
      await waitFor(() => {
        expect(screen.getByText(/Verified Image Preview & Export/i)).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: /Download PNG/i })).toBeInTheDocument();

      // 2) YouTube official thumbnails
      await user.click(screen.getByRole('button', { name: /^Reset$/i }));
      await user.type(input, 'https://youtu.be/dQw4w9WgXcQ');
      await user.click(screen.getByRole('button', { name: /Inspect Image Link/i }));
      expect(screen.getByText(/Official Public YouTube Thumbnails/i)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Load & Verify Thumbnail/i }));
      await waitFor(() => {
        expect(screen.getByText(/Verified Image Preview & Export/i)).toBeInTheDocument();
      });

      // 3) Disguised HTML rejected cleanly
      await user.click(screen.getByRole('button', { name: /^Reset$/i }));
      await user.type(input, 'https://cdn.example.com/fake.jpg');
      await user.click(screen.getByRole('button', { name: /Inspect Image Link/i }));
      await user.click(screen.getByRole('button', { name: /Load & Inspect Image/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/HTML Webpage Rejected/i);
      });

      // 4) Local Upload alternative tab renders FileUploader
      await user.click(screen.getByRole('tab', { name: /Upload Local Image/i }));
      expect(screen.getByText(/Upload an image from your device/i)).toBeInTheDocument();
    });
  });

  describe('4. Honest Capability Matrix & Security/CSP Hygiene Audit', () => {
    it('documents all 7 platforms plus direct video/image sources with zero secrets and strict CSP without unsafe-eval', () => {
      expect(PLATFORM_CAPABILITY_MATRIX.length).toBe(9);
      const ids = PLATFORM_CAPABILITY_MATRIX.map((r) => r.id);
      expect(ids).toEqual(
        expect.arrayContaining([
          'direct-video',
          'direct-image',
          'youtube',
          'instagram',
          'facebook',
          'x',
          'tiktok',
          'pinterest',
          'reddit',
        ]),
      );

      for (const relPath of [
        'src/services/social/remoteMediaService.ts',
        'src/tools/social/VideoLinkDownloaderTool.tsx',
        'src/tools/social/SocialMediaImageSaverTool.tsx',
      ]) {
        const src = readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
        expect(src).not.toMatch(/rapidapi\.com|cobalt\.tools|savefrom\.net|yt-dlp|VITE_.*KEY/i);
      }

      const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
      expect(headers).not.toContain("'unsafe-eval'");
      expect(headers).toContain("object-src 'none'");
      expect(headers).toContain("frame-ancestors 'none'");
      expect(headers).toContain("connect-src 'self' blob: data: https:;");
    });
  });
});
