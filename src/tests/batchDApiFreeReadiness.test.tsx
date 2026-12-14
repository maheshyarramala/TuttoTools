import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SocialLinkProcessor } from '../components/social/SocialLinkProcessor';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  encodeWavFromChannels,
  inspectWavHeader,
} from '../services/media/audioEngineService';
import { detectVideoInputSupport } from '../services/media/codecSupportService';
import {
  analyzeMediaUrl,
  PLATFORM_ADAPTERS,
  type PlatformSupportStatus,
  type SocialPlatformId,
} from '../services/social/platformAdapters';
import { handleServerSocialResolve } from '../services/social/serverSocialResolver';
import {
  buildYouTubeOfficialPreview,
  OPTIONAL_SOCIAL_API_ENABLED,
  requestConfiguredSocialMetadata,
} from '../services/social/socialResolverService';
import VideoCompressorTool from '../tools/media/VideoCompressorTool';
import VideoAspectRatioConverterTool from '../tools/social/VideoAspectRatioConverterTool';
import VideoFormatConverterTool from '../tools/social/VideoFormatConverterTool';
import VideoFrameExtractorTool from '../tools/social/VideoFrameExtractorTool';
import VideoMetadataInspectorTool from '../tools/social/VideoMetadataInspectorTool';
import VideoThumbnailExtractorTool from '../tools/social/VideoThumbnailExtractorTool';
import VideoToAudioConverterTool from '../tools/social/VideoToAudioConverterTool';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

describe('Batch D — API-Free Verification & Production Readiness', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Zero Mandatory API Keys, Secret Hygiene & No Unofficial Scrapers', () => {
    it('disables all external social APIs by default and never makes network requests without opt-in', async () => {
      expect(OPTIONAL_SOCIAL_API_ENABLED).toBe(false);
      expect(PLATFORM_ADAPTERS).toHaveLength(7);

      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const sampleUrls = [
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://www.instagram.com/reel/C8AbCdEf12/',
        'https://www.facebook.com/watch/?v=1234567890',
        'https://x.com/tuttotools/status/1800000000000000000',
        'https://www.tiktok.com/@creator/video/7300000000000000000',
        'https://www.pinterest.com/pin/987654321098765/',
        'https://www.reddit.com/r/videography/comments/abc123/sample/',
      ];

      for (const adapter of PLATFORM_ADAPTERS) {
        expect(adapter.optionalApiEnabled).toBe(false);
        expect(adapter.downloadSupported).toBe(false);
      }

      for (const url of sampleUrls) {
        const res = await requestConfiguredSocialMetadata(url, { fetchImpl: fetchSpy });
        expect(res.ok).toBe(false);
        expect(res.errorCode).toBe('BACKEND_NOT_CONFIGURED');
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('contains zero frontend API secrets, zero unofficial scraping services, and preserves strict CSP without unsafe-eval', () => {
      const filesToAudit = [
        'src/services/social/platformAdapters.ts',
        'src/services/social/socialResolverService.ts',
        'src/services/social/urlSecurityService.ts',
        'src/components/social/SocialLinkProcessor.tsx',
        'src/components/social/SocialMediaUrlInput.tsx',
        'src/components/social/PlatformBadge.tsx',
        'src/pages/SocialMediaCategoryPage.tsx',
        'src/tools/social/MediaLinkPreviewTool.tsx',
        'src/tools/social/VideoFormatConverterTool.tsx',
        'src/tools/social/VideoFrameExtractorTool.tsx',
        'src/tools/social/VideoThumbnailExtractorTool.tsx',
        'src/tools/social/VideoMetadataInspectorTool.tsx',
        'src/tools/social/VideoToAudioConverterTool.tsx',
        'src/tools/social/VideoAspectRatioConverterTool.tsx',
      ];

      const forbiddenPatterns = [
        /VITE_(YOUTUBE|META|FACEBOOK|INSTAGRAM|X_API|TWITTER|GEMINI)/,
        /rapidapi\.com/i,
        /cobalt\.tools/i,
        /savefrom\.net/i,
        /ssyoutube/i,
        /yt-dlp/i,
        /localStorage\.(setItem|getItem).*token/i,
        /AIza[0-9A-Za-z_-]{35}/,
      ];

      for (const relPath of filesToAudit) {
        const source = readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
        for (const pattern of forbiddenPatterns) {
          expect(source, `${relPath} matched forbidden pattern ${pattern}`).not.toMatch(pattern);
        }
      }

      const envExample = readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
      expect(envExample).toMatch(/NO API KEYS ARE REQUIRED/i);
      expect(envExample).not.toContain('GEMINI_API_KEY');

      const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
      expect(headers).not.toContain("'unsafe-eval'");
      expect(headers).toContain("frame-ancestors 'none'");
      expect(headers).toContain("object-src 'none'");
      expect(headers).toContain('frame-src https://www.youtube-nocookie.com;');
      expect(headers).toContain('X-Content-Type-Options: nosniff');
      expect(headers).toContain('X-Frame-Options: DENY');
    });
  });

  describe('2. All 7 Platforms — URL Recognition, Tracking Cleanup, Private Detection & Honest Capabilities', () => {
    const platformMatrix: Array<{
      platformId: SocialPlatformId;
      expectedStatus: PlatformSupportStatus;
      publicUrl: string;
      expectedContentId: string;
      strippedParam: string;
      privateUrl: string;
    }> = [
      {
        platformId: 'youtube',
        expectedStatus: 'limited',
        publicUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=track01&utm_source=share',
        expectedContentId: 'dQw4w9WgXcQ',
        strippedParam: 'si',
        privateUrl: 'https://studio.youtube.com/channel/UC12345',
      },
      {
        platformId: 'instagram',
        expectedStatus: 'requires-authorization',
        publicUrl: 'https://www.instagram.com/reel/C8AbCdEf12/?igsh=track02&utm_medium=copy',
        expectedContentId: 'C8AbCdEf12',
        strippedParam: 'igsh',
        privateUrl: 'https://www.instagram.com/direct/inbox/',
      },
      {
        platformId: 'facebook',
        expectedStatus: 'requires-authorization',
        publicUrl: 'https://www.facebook.com/watch/?v=1234567890&fbclid=IwAR_track03',
        expectedContentId: '1234567890',
        strippedParam: 'fbclid',
        privateUrl: 'https://www.facebook.com/messages/t/123456/',
      },
      {
        platformId: 'x',
        expectedStatus: 'requires-authorization',
        publicUrl: 'https://x.com/tuttotools/status/1800000000000000000?s=20&t=track04',
        expectedContentId: '1800000000000000000',
        strippedParam: 's',
        privateUrl: 'https://x.com/messages/compose',
      },
      {
        platformId: 'tiktok',
        expectedStatus: 'unsupported',
        publicUrl: 'https://www.tiktok.com/@creator/video/7300000000000000000?is_from_webapp=1&sender_device=pc',
        expectedContentId: '7300000000000000000',
        strippedParam: 'is_from_webapp',
        privateUrl: 'https://www.tiktok.com/messages',
      },
      {
        platformId: 'pinterest',
        expectedStatus: 'unsupported',
        publicUrl: 'https://www.pinterest.com/pin/987654321098765/?utm_campaign=pinshare',
        expectedContentId: '987654321098765',
        strippedParam: 'utm_campaign',
        privateUrl: 'https://www.pinterest.com/login/',
      },
      {
        platformId: 'reddit',
        expectedStatus: 'unsupported',
        publicUrl: 'https://www.reddit.com/r/videography/comments/abc123/sample_clip/?utm_source=share',
        expectedContentId: 'abc123',
        strippedParam: 'utm_source',
        privateUrl: 'https://www.reddit.com/message/inbox/',
      },
    ];

    it('accurately detects all 7 platforms, strips tracking params, flags private URLs, and never presents URL recognition as video-download support', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      for (const entry of platformMatrix) {
        const result = analyzeMediaUrl(entry.publicUrl);
        expect(result.valid).toBe(true);
        expect(result.platformId).toBe(entry.platformId);
        expect(result.supportStatus).toBe(entry.expectedStatus);
        expect(result.contentId).toBe(entry.expectedContentId);
        expect(result.removedTrackingParams).toContain(entry.strippedParam);
        // Critical: URL recognition MUST NOT claim video downloading is available
        expect(result.downloadAvailableNow).toBe(false);

        const restricted = analyzeMediaUrl(entry.privateUrl);
        expect(restricted.valid).toBe(true);
        expect(restricted.platformId).toBe(entry.platformId);
        expect(restricted.capability).toBe('restricted-or-private');
        expect(restricted.downloadAvailableNow).toBe(false);
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('displays honest platform capability notices in SocialLinkProcessor without API-key prompts or fake download buttons', async () => {
      const user = userEvent.setup();
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      renderWithProviders(<SocialLinkProcessor />);
      const input = screen.getByRole('textbox', { name: /Paste a public social media or direct media link/i });

      // Test Instagram (Requires Authorization)
      await user.type(input, 'https://www.instagram.com/reel/C8AbCdEf12/?igsh=abc');
      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));
      expect(screen.queryByRole('button', { name: /Fetch Official API Metadata/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Download Video/i })).not.toBeInTheDocument();
      expect(screen.getAllByText(/Requires Authorization/i).length).toBeGreaterThan(0);

      // Test TikTok (Unsupported)
      await user.click(screen.getByRole('button', { name: /Reset/i }));
      await user.type(input, 'https://www.tiktok.com/@creator/video/7300000000000000000');
      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));
      expect(screen.queryByRole('button', { name: /Download Video/i })).not.toBeInTheDocument();
      expect(screen.getAllByText(/Unsupported/i).length).toBeGreaterThan(0);

      // Test direct public HTTPS media preview (explicit opt-in, zero auto-fetch)
      await user.click(screen.getByRole('button', { name: /Reset/i }));
      await user.type(input, 'https://cdn.example.com/clips/creator-demo.mp4?utm_source=test');
      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));
      const previewDirectBtn = screen.getByRole('button', { name: /Preview Direct Media/i });
      expect(previewDirectBtn).toBeInTheDocument();
      await user.click(previewDirectBtn);
      expect(screen.getByRole('button', { name: /Hide Preview/i })).toBeInTheDocument();

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('3. Free Functionality Verification (Zero API Keys & Zero Silent Uploads)', () => {
    it('verifies free YouTube thumbnail extraction (4 sizes) and privacy-enhanced embed snippet generation', () => {
      const analysis = analyzeMediaUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share');
      const preview = buildYouTubeOfficialPreview(analysis);
      expect(preview).not.toBeNull();
      expect(preview?.thumbnails.map((t) => t.id)).toEqual([
        'maxresdefault',
        'sddefault',
        'hqdefault',
        'mqdefault',
      ]);
      expect(preview?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
      expect(preview?.embedHtmlSnippet).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
    });

    it('verifies local WAV audio PCM generation produces a valid RIFF/WAVE header without network calls', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const sampleRate = 44_100;
      const sine = new Float32Array(sampleRate / 4); // 0.25s test tone
      for (let i = 0; i < sine.length; i += 1) {
        sine[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
      }

      const wavBuffer = encodeWavFromChannels([sine, sine], sampleRate, 16);
      const info = inspectWavHeader(wavBuffer);

      expect(info.valid).toBe(true);
      expect(info.audioFormat).toBe(1); // PCM
      expect(info.numChannels).toBe(2);
      expect(info.sampleRate).toBe(44_100);
      expect(info.bitsPerSample).toBe(16);
      expect(info.durationSeconds).toBeCloseTo(0.25, 2);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('verifies all free local video utilities mount cleanly without API keys or network calls', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const tools = [
        { slug: 'video-compressor', Component: VideoCompressorTool },
        { slug: 'video-frame-extractor', Component: VideoFrameExtractorTool },
        { slug: 'video-thumbnail-extractor', Component: VideoThumbnailExtractorTool },
        { slug: 'video-metadata-inspector', Component: VideoMetadataInspectorTool },
        { slug: 'video-to-audio-converter', Component: VideoToAudioConverterTool },
        { slug: 'video-format-converter', Component: VideoFormatConverterTool },
        { slug: 'video-aspect-ratio-converter', Component: VideoAspectRatioConverterTool },
      ] as const;

      for (const { slug, Component } of tools) {
        const tool = getToolBySlug(slug);
        expect(tool, `Expected tool "${slug}" in registry`).toBeDefined();
        const { unmount } = renderWithProviders(<Component tool={tool!} />);
        expect(screen.getByRole('heading', { name: tool!.name, level: 1 })).toBeInTheDocument();
        unmount();
      }

      expect(detectVideoInputSupport().length).toBeGreaterThanOrEqual(4);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('preserves optional server-side SSRF protections even when credentials are configured', async () => {
      const fetchSpy = vi.fn();
      const env = {
        YOUTUBE_API_KEY: 'test-key',
        META_APP_ID: 'test-id',
        META_APP_SECRET: 'test-secret',
        X_API_BEARER_TOKEN: 'test-token',
      };

      for (const dangerousUrl of [
        'http://127.0.0.1/secret',
        'http://169.254.169.254/latest/meta-data/',
        'https://localhost:8443/api',
        'https://[::1]/internal',
      ]) {
        const res = await handleServerSocialResolve({ url: dangerousUrl }, { env, fetchImpl: fetchSpy });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('UNSAFE_URL');
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});
