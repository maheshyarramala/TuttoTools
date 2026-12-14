import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATEGORY_MAP } from '../categories/categories';
import { SocialMediaUrlInput } from '../components/social/SocialMediaUrlInput';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug, getToolsByCategory, searchTools, TOOLS_REGISTRY } from '../registry/toolRegistry';
import { AppRoutes } from '../routes/AppRouter';
import {
  analyzeMediaUrl,
  PLATFORM_ADAPTERS,
  validateSafePublicUrl,
} from '../services/social/platformAdapters';
import { FAVORITE_TOOLS_STORAGE_KEY, RECENT_TOOLS_STORAGE_KEY } from '../utils/storage';

function renderRoute(initialRoute: string) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Batch A — Social Media Tools Foundation', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Category & Registry Integrity', () => {
    it('registers Social Media Tools category with exact route, icon, and description', () => {
      const social = CATEGORY_MAP.social;
      expect(social).toBeDefined();
      expect(social.id).toBe('social');
      expect(social.name).toBe('Social Media Tools');
      expect(social.route).toBe('/tools/social');
      expect(social.iconName).toBe('Share2');
      expect(social.description).toBe(
        'Useful browser-based tools for social media content, video processing, media conversion and creator workflows.',
      );
    });

    it('registers 9 unique Social Media tools with honest availability and zero duplicate Video Compressor', () => {
      const socialTools = getToolsByCategory('social');
      expect(socialTools).toHaveLength(9);

      const available = socialTools.filter((t) => t.status === 'available');
      const comingSoon = socialTools.filter((t) => t.status === 'coming-soon');
      expect(available).toHaveLength(9);
      expect(comingSoon).toHaveLength(0);
      expect(available.every((t) => Boolean(t.component))).toBe(true);

      // Verify Video Compressor is NOT duplicated in the registry
      const videoCompressors = TOOLS_REGISTRY.filter(
        (t) => t.slug.includes('video-compressor') || t.name.toLowerCase() === 'video compressor',
      );
      expect(videoCompressors).toHaveLength(1);
      expect(videoCompressors[0]?.slug).toBe('video-compressor');
      expect(videoCompressors[0]?.category).toBe('media');

      expect(getToolBySlug('video-link-downloader')?.status).toBe('available');
      expect(getToolBySlug('social-media-image-saver')?.status).toBe('available');
      expect(getToolBySlug('media-link-preview')?.status).toBe('available');
    });

    it('supports global search discovery for Social Media tools', () => {
      const ratioMatches = searchTools('9:16');
      expect(ratioMatches.some((t) => t.slug === 'video-aspect-ratio-converter')).toBe(true);

      const linkMatches = searchTools('media link preview');
      expect(linkMatches[0]?.slug).toBe('media-link-preview');
    });
  });

  describe('Strict Local URL Validation & SSRF Safeguards (Zero Network Calls)', () => {
    it('blocks unsafe protocols, credentials, and SSRF/private network addresses without making network requests', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const dangerousInputs = [
        '',
        '   ',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'file:///etc/passwd',
        'ftp://example.com/video.mp4',
        'https://user:secret@example.com/video.mp4',
        'http://localhost:3000/test.mp4',
        'http://127.0.0.1/admin',
        'http://192.168.1.10/video.mp4',
        'http://10.0.0.1/internal',
        'http://172.16.0.5/private',
        'http://169.254.169.254/latest/meta-data/',
        'http://[::1]/secret',
        'http://2130706433/loopback',
        'https://intranet/media.mp4',
        `https://example.com/${'a'.repeat(2100)}`,
      ];

      for (const bad of dangerousInputs) {
        const result = validateSafePublicUrl(bad);
        expect(result.valid, `Expected "${bad.slice(0, 40)}" to be rejected`).toBe(false);
        expect(result.errorMessage).toBeTruthy();
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('detects all 7 social platforms, strips tracking parameters, and honestly reports capability without claiming downloads', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      expect(PLATFORM_ADAPTERS).toHaveLength(7);

      const cases: Array<{ url: string; platformId: string; contentType: RegExp; id?: string }> = [
        {
          url: 'https://www.instagram.com/reel/C8AbCdEf12/?igsh=track123&utm_source=ig',
          platformId: 'instagram',
          contentType: /Reel/i,
          id: 'C8AbCdEf12',
        },
        {
          url: 'https://www.facebook.com/watch/?v=1234567890&fbclid=abc',
          platformId: 'facebook',
          contentType: /Watch Video/i,
          id: '1234567890',
        },
        {
          url: 'https://x.com/tuttotools/status/1800000000000000000?s=20',
          platformId: 'x',
          contentType: /Post \/ Status/i,
          id: '1800000000000000000',
        },
        {
          url: 'https://youtu.be/dQw4w9WgXcQ?si=sharetrack',
          platformId: 'youtube',
          contentType: /Video/i,
          id: 'dQw4w9WgXcQ',
        },
        {
          url: 'https://www.tiktok.com/@creator/video/7300000000000000000?is_from_webapp=1',
          platformId: 'tiktok',
          contentType: /Short Video/i,
          id: '7300000000000000000',
        },
        {
          url: 'https://www.pinterest.com/pin/987654321098765/',
          platformId: 'pinterest',
          contentType: /Pin/i,
          id: '987654321098765',
        },
        {
          url: 'https://www.reddit.com/r/videography/comments/abc123/sample_clip/',
          platformId: 'reddit',
          contentType: /Subreddit Post/i,
          id: 'abc123',
        },
      ];

      for (const sample of cases) {
        const analysis = analyzeMediaUrl(sample.url);
        expect(analysis.valid).toBe(true);
        expect(analysis.platformId).toBe(sample.platformId);
        expect(analysis.contentType).toMatch(sample.contentType);
        if (sample.id) expect(analysis.contentId).toBe(sample.id);
        expect(analysis.capability).toBe('official-api');
        expect(analysis.downloadAvailableNow).toBe(false);
        expect(analysis.cleanUrl).not.toContain('utm_source');
        expect(analysis.cleanUrl).not.toContain('fbclid');
        expect(analysis.cleanUrl).not.toContain('igsh=');
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('classifies direct media URLs, restricted login URLs, and unsupported public URLs accurately', () => {
      const directVideo = analyzeMediaUrl('https://cdn.example.com/clips/demo.mp4?utm_medium=social');
      expect(directVideo.valid).toBe(true);
      expect(directVideo.capability).toBe('direct-media-url');
      expect(directVideo.directMediaKind).toBe('video');
      expect(directVideo.removedTrackingParams).toContain('utm_medium');

      const restricted = analyzeMediaUrl('https://www.instagram.com/direct/inbox/');
      expect(restricted.valid).toBe(true);
      expect(restricted.capability).toBe('restricted-or-private');

      const unsupported = analyzeMediaUrl('https://example.org/articles/how-to-edit');
      expect(unsupported.valid).toBe(true);
      expect(unsupported.capability).toBe('unsupported-url');
    });
  });

  describe('Reusable SocialMediaUrlInput Component & Accessibility', () => {
    it('validates live, detects platform, handles keyboard Escape clear, and announces errors accessibly', async () => {
      const user = userEvent.setup();
      const onAnalyze = vi.fn();

      render(<SocialMediaUrlInput onAnalyze={onAnalyze} />);
      const input = screen.getByRole('textbox', { name: /Media or social link URL/i });

      await user.type(input, 'javascript:alert(1)');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported protocol/i);

      // Escape clears the input cleanly
      await user.keyboard('{Escape}');
      expect(input).toHaveValue('');

      await user.type(input, 'https://www.youtube.com/shorts/abc123XYZ');
      expect(screen.getByTestId('detected-platform-pill')).toHaveTextContent(/YouTube/i);

      await user.click(screen.getByRole('button', { name: /Inspect Link/i }));
      expect(onAnalyze).toHaveBeenCalledWith(
        expect.objectContaining({
          valid: true,
          platformId: 'youtube',
          contentId: 'abc123XYZ',
        }),
      );
    });
  });

  describe('Social Media Landing Page (/tools/social) & Tool Routes', () => {
    it('renders /tools/social with searchable tools, status filter, platform matrix, featured creator utilities, and favorites/recent integration', async () => {
      const user = userEvent.setup();
      window.localStorage.setItem(FAVORITE_TOOLS_STORAGE_KEY, JSON.stringify(['media-link-preview']));
      window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, JSON.stringify(['video-compressor']));

      renderRoute('/tools/social');

      expect(
        screen.getByRole('heading', { name: 'Social Media Tools', level: 1 }),
      ).toBeInTheDocument();

      // Quick link analyzer on landing page
      const urlInput = screen.getByRole('textbox', { name: /Quick Social & Media Link Inspector/i });
      await user.type(urlInput, 'https://x.com/creator/status/999888777');
      await user.click(screen.getByRole('button', { name: /Analyze Link/i }));
      expect(screen.getByRole('link', { name: /Open Full Link Preview/i })).toBeInTheDocument();

      // Status filter shows all 9 live social tools
      await user.click(screen.getByRole('button', { name: /Available \(9\)/i }));
      const socialDir = screen.getByRole('heading', { name: 'Social Media Tools Directory' }).closest('section')!;
      expect(within(socialDir).getByText('Video Link Downloader')).toBeInTheDocument();
      expect(within(socialDir).getByText('Social Media Image Saver')).toBeInTheDocument();

      // Search inside Social Media Tools
      await user.click(screen.getByRole('button', { name: /All \(9\)/i }));
      const searchBox = screen.getByRole('searchbox', { name: /Search Social Media Tools/i });
      await user.type(searchBox, 'Aspect Ratio');
      expect(within(socialDir).getByText('Video Aspect Ratio Converter')).toBeInTheDocument();

      // Featured Creator Utilities includes existing Video Compressor without duplication
      const featuredSection = screen
        .getByRole('heading', { name: 'Featured Creator Utilities' })
        .closest('section')!;
      expect(within(featuredSection).getByText('Video Compressor')).toBeInTheDocument();
      expect(within(featuredSection).getByText('YouTube Thumbnail Maker')).toBeInTheDocument();

      // Favorites & Recently Used integration renders stored items
      expect(
        screen.getByRole('heading', { name: /Your Saved & Recent Creator Tools/i }),
      ).toBeInTheDocument();

      // Platform Support Matrix lists all 7 platforms honestly
      const platformSection = screen
        .getByRole('heading', { name: /Platform Support & Honest Capability Model/i })
        .closest('section')!;
      for (const name of ['Instagram', 'Facebook', 'X (Twitter)', 'YouTube', 'TikTok', 'Pinterest', 'Reddit']) {
        expect(within(platformSection).getByText(name)).toBeInTheDocument();
      }
    });

    it('renders live Media Link Preview, Video Link Downloader, and Social Media Image Saver routes', async () => {
      const r1 = renderRoute('/tools/media-link-preview');
      expect(
        await screen.findByRole('heading', { name: 'Media Link Preview', level: 1 }),
      ).toBeInTheDocument();
      r1.unmount();

      const r2 = renderRoute('/tools/video-link-downloader');
      expect(
        await screen.findByRole('heading', { name: 'Video Link Downloader', level: 1 }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();
      r2.unmount();

      renderRoute('/tools/social-media-image-saver');
      expect(
        await screen.findByRole('heading', { name: 'Social Media Image Saver', level: 1 }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();
    });

    it('includes Social Media Tools in footer navigation and supports light/dark theme switching', async () => {
      const user = userEvent.setup();
      renderRoute('/tools/social');

      const footer = screen.getByRole('contentinfo');
      expect(within(footer).getByRole('link', { name: 'Social Media Tools' })).toHaveAttribute(
        'href',
        '/tools/social',
      );

      const themeButton = screen.getByRole('button', { name: /Switch theme/i });
      await user.click(themeButton); // light
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      await user.click(themeButton); // dark
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });
});
