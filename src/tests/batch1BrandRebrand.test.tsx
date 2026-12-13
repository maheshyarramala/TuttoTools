import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TuttoToolsLogo } from '../components/brand/TuttoToolsLogo';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { AppRoutes } from '../routes/AppRouter';

const ROOT = process.cwd();

function renderAppAt(route: string) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Batch 1 — TuttoTools Brand Identity & Website Rebranding', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders TuttoToolsLogo cleanly across desktop, mobile, icon, and social variants with unique gradient IDs', () => {
    const { container } = render(
      <div>
        <TuttoToolsLogo variant="desktop" size="md" />
        <TuttoToolsLogo variant="mobile" size="sm" />
        <TuttoToolsLogo variant="icon" size="md" />
        <TuttoToolsLogo variant="social" size="lg" />
      </div>,
    );

    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBe(4);

    // Every rendered logo mark must generate unique gradient IDs (2 per SVG × 4 variants = 8)
    const gradientIds = Array.from(container.querySelectorAll('linearGradient')).map((el) => el.id);
    expect(gradientIds.length).toBe(8);
    expect(new Set(gradientIds).size).toBe(gradientIds.length);

    expect(container.querySelector('[data-brand-logo="desktop"]')).toBeInTheDocument();
    expect(container.querySelector('[data-brand-logo="mobile"]')).toBeInTheDocument();
    expect(container.querySelector('[data-brand-logo="icon"]')).toBeInTheDocument();
    expect(container.querySelector('[data-brand-logo="social"]')).toBeInTheDocument();

    // desktop + mobile render the wordmark; icon + social render icon-only marks
    expect(screen.getAllByText('Tutto')).toHaveLength(2);
    expect(screen.getAllByText('Tools')).toHaveLength(2);
  });

  it('provides all standalone TuttoTools SVG brand assets and favicon with valid SVG markup', () => {
    const expectedBrandAssets = [
      'public/favicon.svg',
      'public/icons/toolora-icon.svg',
      'public/brand/tuttotools-icon.svg',
      'public/brand/tuttotools-logo-full.svg',
      'public/brand/tuttotools-logo-dark.svg',
      'public/brand/tuttotools-social-square.svg',
    ];

    for (const relPath of expectedBrandAssets) {
      const fullPath = resolve(ROOT, relPath);
      expect(existsSync(fullPath), `Missing brand asset: ${relPath}`).toBe(true);
      const raw = readFileSync(fullPath, 'utf8');
      expect(raw).toContain('<svg');
      expect(raw).toContain('</svg>');
      expect(raw.toLowerCase()).not.toContain('toolora');
    }
  });

  it('updates index.html and manifest.webmanifest with TuttoTools branding and navy/electric-blue colors', () => {
    const indexHtml = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
    expect(indexHtml).toContain('<title>TuttoTools — All Tools. One Destination.</title>');
    expect(indexHtml).toContain('property="og:site_name" content="TuttoTools"');
    expect(indexHtml).toContain('name="apple-mobile-web-app-title" content="TuttoTools"');
    expect(indexHtml).toContain('"name": "TuttoTools"');
    expect(indexHtml).toContain('content="#0B152B"');

    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/manifest.webmanifest'), 'utf8')) as {
      name: string;
      short_name: string;
      description: string;
      background_color: string;
      theme_color: string;
    };
    expect(manifest.name).toBe('TuttoTools — All Tools. One Destination.');
    expect(manifest.short_name).toBe('TuttoTools');
    expect(manifest.description).toContain('create, convert, edit and simplify');
    expect(manifest.background_color).toBe('#070E1D');
    expect(manifest.theme_color).toBe('#2563EB');
  });

  it('displays TuttoTools brand identity, tagline, and supporting message on the homepage with zero visible Toolora copy', () => {
    const { container } = renderAppAt('/');

    expect(screen.getAllByRole('link', { name: /TuttoTools Home/i }).length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole('heading', { level: 1, name: /All Tools\. One Destination\./i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Create · Convert · Edit · Simplify/i).length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByText(/Everything you need to create, convert, edit and simplify your digital work/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('heading', { name: /Why TuttoTools/i })).toBeInTheDocument();

    expect(container.textContent ?? '').not.toMatch(/\btoolora\b/i);
  });

  it('rebrands secondary pages (About, Contact, FAQ, Terms, All Tools, Categories) with zero visible Toolora copy', () => {
    const routes = ['/about', '/contact', '/faq', '/terms', '/tools', '/categories'];
    for (const route of routes) {
      const { container, unmount } = renderAppAt(route);
      expect(container.textContent ?? '', `Found leftover Toolora copy on ${route}`).not.toMatch(
        /\btoolora\b/i,
      );
      unmount();
    }
  });
});
