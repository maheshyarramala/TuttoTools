import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOOLS_REGISTRY } from '../registry/toolRegistry';

const SITE_ORIGIN = 'https://tuttotools.pages.dev';

function readPublicAsset(name: string): string {
  return readFileSync(path.resolve(process.cwd(), 'public', name), 'utf8');
}

describe('Cloudflare Pages deployment assets', () => {
  it('publishes every registered tool route in the sitemap exactly once', () => {
    const sitemap = readPublicAsset('sitemap.xml');
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    const expectedToolUrls = TOOLS_REGISTRY.map((tool) => `${SITE_ORIGIN}/tools/${tool.slug}`);
    const expectedToolUrlSet = new Set(expectedToolUrls);
    const toolUrls = urls.filter((url) => expectedToolUrlSet.has(url));

    expect(urls).toContain(`${SITE_ORIGIN}/`);
    expect(urls).toContain(`${SITE_ORIGIN}/tools`);
    expect(urls).toContain(`${SITE_ORIGIN}/categories`);
    expect(expectedToolUrls).toHaveLength(TOOLS_REGISTRY.length);
    expect(toolUrls).toHaveLength(TOOLS_REGISTRY.length);
    expect(new Set(urls).size).toBe(urls.length);
    expect(new Set(toolUrls)).toEqual(new Set(expectedToolUrls));
  });

  it('points crawlers to the canonical sitemap host', () => {
    const robots = readPublicAsset('robots.txt');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
  });

  it('ships baseline security headers compatible with the QR camera tool', () => {
    const headers = readPublicAsset('_headers');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('camera=(self)');
    expect(headers).toContain('microphone=(self)');
    expect(headers).toContain('display-capture=(self)');
    expect(headers).toContain('geolocation=()');
  });

  it('keeps client-side route fallback enabled for Cloudflare Pages', () => {
    const redirects = readPublicAsset('_redirects');
    expect(redirects.trim()).toBe('/* /index.html 200');
  });

  it('uses TuttoTools PWA identity and only references existing icon assets', () => {
    const manifest = JSON.parse(readPublicAsset('manifest.webmanifest')) as {
      name: string;
      short_name: string;
      description: string;
      theme_color: string;
      icons: Array<{ src: string }>;
    };
    expect(manifest.name).toBe('TuttoTools');
    expect(manifest.short_name).toBe('TuttoTools');
    expect(manifest.description).toContain('All Tools. One Destination.');
    expect(manifest.theme_color).toBe('#0B152B');
    for (const icon of manifest.icons) {
      expect(icon.src.toLowerCase()).not.toContain('toolora');
      expect(existsSync(path.resolve(process.cwd(), 'public', (icon.src.startsWith('/') ? icon.src.slice(1) : icon.src)))).toBe(true);
    }
  });

  it('pre-caches the TuttoTools icon without requesting the retired icon filename', () => {
    const serviceWorker = readPublicAsset('sw.js');
    expect(serviceWorker).toContain("'/icons/tuttotools-icon.svg'");
    expect(serviceWorker).not.toContain("'/icons/toolora-icon.svg'");
  });

  it('ships static TuttoTools organization, website and application structured data', () => {
    const html = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('data-tuttotools-jsonld="true"');
    expect(html).toContain('"@type": "Organization"');
    expect(html).toContain('"@type": "WebSite"');
    expect(html).toContain('"@type": "WebApplication"');
  });

});
