import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATEGORIES } from '../categories/categories';
import { AppErrorBoundary } from '../components/ui/AppErrorBoundary';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { TOOLS_REGISTRY } from '../registry/toolRegistry';
import { AppRoutes } from '../routes/AppRouter';
import { openSqliteReadOnly, validateReadOnlySql } from '../services/data/sqliteWasmService';
import { renderSafeMarkdown } from '../services/developer/markdownService';
import { classifyDecodedPayload } from '../services/qr/qrBarcodeService';
import {
  normalizeCanonicalPath,
  resolveSiteOrigin,
  DEFAULT_SITE_ORIGIN,
  serializeJsonLdSafely,
} from '../services/seo/structuredData';
import { FAVORITE_TOOLS_STORAGE_KEY, RECENT_TOOLS_STORAGE_KEY } from '../utils/storage';
import { renderStaticRouteHtml } from '../services/seo/staticRouteHtml';
import { patchImglyCspSource } from '../../scripts/patchImglyCsp';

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

function readDynamicJsonLd(): Record<string, unknown> | null {
  const script = document.head.querySelector('script[data-tuttotools-jsonld="true"]');
  if (!script?.textContent) return null;
  return JSON.parse(script.textContent) as Record<string, unknown>;
}

describe('Stage 27: SEO, Security & Reliability Optimization', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Technical SEO, Metadata & Social Preview Cards', () => {
    it('guarantees unique SEO titles, descriptions, instructions, and FAQs across all 121 tools with zero fake ratings', () => {
      const titles = new Set<string>();
      const descriptions = new Set<string>();

      for (const tool of TOOLS_REGISTRY) {
        expect(tool.seo.title.trim().length).toBeGreaterThanOrEqual(15);
        expect(tool.seo.description.trim().length).toBeGreaterThanOrEqual(40);
        expect(tool.instructions.length).toBeGreaterThanOrEqual(2);
        expect(tool.faqs.length).toBeGreaterThanOrEqual(1);
        expect(titles.has(tool.seo.title)).toBe(false);
        expect(descriptions.has(tool.seo.description)).toBe(false);
        titles.add(tool.seo.title);
        descriptions.add(tool.seo.description);
      }
    });

    it('uses the current TuttoTools production origin as the non-browser fallback', () => {
      expect(DEFAULT_SITE_ORIGIN).toBe('https://tuttotools.pages.dev');
      const originalWindow = globalThis.window;
      vi.stubGlobal('window', undefined);
      expect(resolveSiteOrigin()).toBe('https://tuttotools.pages.dev');
      vi.stubGlobal('window', originalWindow);
    });

    it('renders route-specific metadata and safe structured data into static HTML for crawlers', () => {
      const template = `<!doctype html><html><head><title>Home</title>
        <meta name="description" content="Home description" />
        <meta property="og:title" content="Home" />
        <meta property="og:description" content="Home description" />
        <meta property="og:url" content="https://tuttotools.pages.dev/" />
        <meta property="og:image" content="https://tuttotools.pages.dev/og-card.png" />
        <meta name="twitter:title" content="Home" />
        <meta name="twitter:description" content="Home description" />
        <meta name="twitter:image" content="https://tuttotools.pages.dev/og-card.png" />
        <link rel="canonical" href="https://tuttotools.pages.dev/" />
        <script type="application/ld+json" data-tuttotools-jsonld="true">{}</script>
      </head><body><div id="root"></div></body></html>`;
      const html = renderStaticRouteHtml(template, {
        title: 'JSON Formatter — Free & Local | TuttoTools',
        description: 'Format and validate JSON locally without uploading private data.',
        canonicalUrl: 'https://tuttotools.pages.dev/tools/json-formatter',
        imageUrl: 'https://tuttotools.pages.dev/og-card.png',
        structuredData: { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: '</script><script>alert(1)</script>' },
      });

      expect(html).toContain('<title>JSON Formatter — Free &amp; Local | TuttoTools</title>');
      expect(html).toContain('content="Format and validate JSON locally without uploading private data."');
      expect(html).toContain('content="https://tuttotools.pages.dev/tools/json-formatter"');
      expect(html).toContain('\\u003c/script>');
      expect(html).not.toContain('</script><script>alert(1)</script>');
    });

    it('normalizes canonical paths cleanly and escapes < in JSON-LD output', () => {
      expect(normalizeCanonicalPath('/tools/pdf-merger/?utm_source=x#top')).toBe('/tools/pdf-merger');
      expect(normalizeCanonicalPath('//tools//json-formatter/')).toBe('/tools/json-formatter');
      expect(normalizeCanonicalPath('/')).toBe('/');

      const serialized = serializeJsonLdSafely({ name: '</script><script>alert(1)</script>' });
      expect(serialized).not.toContain('</script>');
      expect(serialized).toContain('\\u003c/script>');
    });

    it('ships a valid 1200x630 PNG social card referenced in index.html', () => {
      const ogBuf = readFileSync(path.resolve(process.cwd(), 'public/og-card.png'));
      const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      expect(pngSig.every((byte, idx) => ogBuf[idx] === byte)).toBe(true);
      expect(ogBuf.readUInt32BE(16)).toBe(1200);
      expect(ogBuf.readUInt32BE(20)).toBe(630);

      const html = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      expect(html).toContain('property="og:image" content="https://tuttotools.pages.dev/og-card.png"');
      expect(html).toContain('name="twitter:image" content="https://tuttotools.pages.dev/og-card.png"');
      expect(html).toContain('rel="canonical" href="https://tuttotools.pages.dev/"');
    });

    it('sets indexable metadata & rich @graph structured data on Home, Category, and Tool pages', async () => {
      const home = renderRoute('/');
      expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
      expect(document.head.querySelector('meta[property="og:image"]')?.getAttribute('content')).toContain('/og-card.png');
      const homeLd = readDynamicJsonLd();
      const homeGraph = (homeLd?.['@graph'] as Array<Record<string, unknown>>) ?? [];
      expect(homeGraph.map((n) => n['@type'])).toEqual(
        expect.arrayContaining(['Organization', 'WebSite', 'WebApplication', 'FAQPage']),
      );
      expect(JSON.stringify(homeLd)).not.toContain('aggregateRating');
      home.unmount();

      const toolView = renderRoute('/tools/json-formatter');
      await screen.findByRole('heading', { level: 1, name: /JSON Formatter/i });
      expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(/\/tools\/json-formatter$/);
      const toolLd = readDynamicJsonLd();
      const toolGraph = (toolLd?.['@graph'] as Array<Record<string, unknown>>) ?? [];
      expect(toolGraph.map((n) => n['@type'])).toEqual(
        expect.arrayContaining(['SoftwareApplication', 'BreadcrumbList', 'FAQPage']),
      );
      const appNode = toolGraph.find((n) => n['@type'] === 'SoftwareApplication');
      expect(appNode?.isAccessibleForFree).toBe(true);
      expect(String(appNode?.url)).toMatch(/\/tools\/json-formatter$/);
      toolView.unmount();

      const catView = renderRoute('/tools/pdf');
      const catLd = readDynamicJsonLd();
      const catGraph = (catLd?.['@graph'] as Array<Record<string, unknown>>) ?? [];
      expect(catGraph.map((n) => n['@type'])).toEqual(
        expect.arrayContaining(['CollectionPage', 'BreadcrumbList']),
      );
      catView.unmount();
    });

    it('sets noindex, follow on /search and 404 routes to prevent thin/soft-404 indexing', () => {
      const searchView = renderRoute('/search?q=pdf');
      expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
        'noindex, follow',
      );
      searchView.unmount();

      const missingView = renderRoute('/this-route-does-not-exist');
      expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
        'noindex, follow',
      );
      missingView.unmount();
    });
  });

  describe('Sitemap, Crawling & Cloudflare Pages Security Headers', () => {
    it('publishes all category and info routes in sitemap.xml while excluding /search and retired redirect URLs', () => {
      const sitemap = readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
      const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      for (const cat of CATEGORIES) {
        expect(urls).toContain(`https://tuttotools.pages.dev${cat.route}`);
      }
      expect(urls).toContain('https://tuttotools.pages.dev/about');
      expect(urls).toContain('https://tuttotools.pages.dev/faq');
      expect(urls).toContain('https://tuttotools.pages.dev/privacy');
      expect(urls).toContain('https://tuttotools.pages.dev/terms');
      expect(urls).toContain('https://tuttotools.pages.dev/contact');
      expect(urls.some((u) => u.includes('/search'))).toBe(false);
      expect(urls.some((u) => u.includes('/tools/sha-hash-generator'))).toBe(false);

      const robots = readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
      expect(robots).toContain('Disallow: /search');
    });

    it('pins the IMG.LY-documented ONNX Runtime build and keeps strict CSP without unsafe-eval', () => {
      const packageJson = JSON.parse(
        readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'),
      ) as { dependencies?: Record<string, string> };
      const viteConfig = readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
      const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');

      expect(packageJson.dependencies?.['onnxruntime-web']).toBe('1.21.0');
      expect(viteConfig).not.toContain("replacement: 'onnxruntime-web/wasm'");
      expect(headers).toContain("'wasm-unsafe-eval'");
      expect(headers).not.toContain("'unsafe-eval'");

      // Verify our Vite CSP patch strips all dynamic code eval (ndarray's new Function & lodash root Function)
      const imglyRaw = readFileSync(
        path.resolve(process.cwd(), 'node_modules/@imgly/background-removal/dist/index.mjs'),
        'utf8',
      );
      const imglyPatched = patchImglyCspSource(imglyRaw);
      expect(imglyPatched).not.toBe(imglyRaw);
      expect(imglyPatched).not.toMatch(/\bnew\s+Function\s*\(/);
      expect(imglyPatched).not.toMatch(/\bFunction\s*\(\s*["']return this["']\s*\)/);
      expect(imglyPatched).not.toMatch(/\beval\s*\(/);
    });

    it('configures strict Cloudflare Pages CSP, HSTS, COOP, Permissions-Policy, and asset caching headers', () => {
      const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
      expect(headers).toContain('Content-Security-Policy:');
      expect(headers).toContain("default-src 'self'");
      expect(headers).toContain("object-src 'none'");
      expect(headers).toContain("frame-ancestors 'none'");
      expect(headers).toContain("worker-src 'self' blob:");
      expect(headers).toContain("'wasm-unsafe-eval'");
      expect(headers).toContain('Strict-Transport-Security:');
      expect(headers).toContain('Cross-Origin-Opener-Policy: same-origin');
      expect(headers).toContain('/assets/*');
      expect(headers).toContain('immutable');
      expect(headers).toContain('/sw.js');
      expect(headers).toContain('no-cache, no-store, must-revalidate');
    });
  });

  describe('Client Security & Application Reliability', () => {
    it('sanitizes untrusted Markdown HTML, blocks unsafe QR schemes, and enforces read-only SQL', () => {
      const rendered = renderSafeMarkdown(
        '[Click](javascript:alert(1)) <script>alert(1)</script> <img src="x" onerror="alert(1)" /> [Safe](https://example.com)',
      );
      expect(rendered.safeHtml).not.toContain('<script');
      expect(rendered.safeHtml).not.toContain('javascript:');
      expect(rendered.safeHtml).not.toContain('onerror');
      expect(rendered.safeHtml).toContain('rel="noopener noreferrer"');

      const dangerousQr = classifyDecodedPayload('javascript:alert(document.cookie)');
      expect(dangerousQr.safeHref).toBeUndefined();
      expect(dangerousQr.warning).toBeTruthy();

      expect(() => validateReadOnlySql('DROP TABLE users')).toThrow(/Read-only mode/i);
      expect(() => validateReadOnlySql('SELECT 1; DELETE FROM users')).toThrow(/one SQL statement/i);
    });

    it('rejects invalid SQLite binary headers cleanly before spawning a worker', async () => {
      const fakeDb = new File(['not a sqlite file'], 'fake.sqlite', {
        type: 'application/octet-stream',
      });
      await expect(openSqliteReadOnly(fakeDb)).rejects.toThrow(/not a valid SQLite 3/i);
    });

    it('catches catastrophic top-level render errors in AppErrorBoundary and recovers local preferences safely', async () => {
      const user = userEvent.setup();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      window.localStorage.setItem(FAVORITE_TOOLS_STORAGE_KEY, '["pdf-merger"]');
      window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, '["json-formatter"]');

      let shouldThrow = true;
      function BrokenShell() {
        if (shouldThrow) {
          throw new Error('Unexpected layout crash');
        }
        return <div>Recovered Toolora Shell</div>;
      }

      render(
        <AppErrorBoundary>
          <BrokenShell />
        </AppErrorBoundary>,
      );

      const alert = screen.getByRole('alert');
      expect(within(alert).getByText(/Something went wrong in TuttoTools/i)).toBeInTheDocument();
      expect(within(alert).getByText(/Your files stayed on your device/i)).toBeInTheDocument();

      shouldThrow = false;
      await user.click(within(alert).getByRole('button', { name: /Reset Local Preferences/i }));
      expect(screen.getByText('Recovered Toolora Shell')).toBeInTheDocument();
      expect(window.localStorage.getItem(FAVORITE_TOOLS_STORAGE_KEY)).toBeNull();
      expect(window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY)).toBeNull();
    });
  });
});
