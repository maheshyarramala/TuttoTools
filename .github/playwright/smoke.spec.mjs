import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('homepage renders and primary navigation works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('All Tools. One Destination.');
  await expect(page.getByRole('link', { name: /all tools/i }).first()).toBeVisible();
  await page.goto('/tools');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('All Tools Directory');
  await expect(page.getByText(/\d+ total tools/)).toBeVisible();
});

test('direct links to key tool routes load without a server-side 404', async ({ page }) => {
  for (const [route, heading] of [
    ['/tools/pdf-merger', 'PDF Merger'],
    ['/tools/document-studio', 'Document Studio'],
  ]) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
  }
});

test('homepage has no critical WCAG 2.1 accessibility violations', async ({ page }) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const critical = results.violations.filter((violation) => violation.impact === 'critical');
  expect(critical, critical.map((item) => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

test('mobile navigation remains usable on narrow phone viewports', async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/');
    const quickNav = page.getByRole('navigation', { name: 'Quick navigation' });
    await expect(quickNav).toBeVisible();
    for (const label of ['Home', 'Tools', 'Categories', 'Recent']) {
      await expect(quickNav.getByRole('link', { name: label })).toBeVisible();
    }

    const searchButton = quickNav.getByRole('button', { name: 'Search tools' });
    await expect(searchButton).toBeVisible();
    const searchBounds = await searchButton.boundingBox();
    expect(searchBounds?.height).toBeGreaterThanOrEqual(44);

    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(documentWidth, `Unexpected horizontal overflow at ${width}px viewport`).toBeLessThanOrEqual(viewportWidth + 1);

    await searchButton.click();
    await expect(page.getByRole('dialog', { name: 'Search TuttoTools' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Global tool search' })).toHaveCount(0);
  }
});

test('mobile tool workspace avoids page-level horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ['/tools/pdf-merger', '/tools/document-studio', '/tools/csv-viewer-editor']) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    const widths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    expect(widths.document, `Horizontal overflow on ${route}`).toBeLessThanOrEqual(widths.viewport + 1);
  }
});

test('production PWA manifest and service worker are available', async ({ page, request }) => {
  const manifestResponse = await request.get('/manifest.webmanifest');
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest.name).toBe('TuttoTools');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThan(0);

  const workerResponse = await request.get('/sw.js');
  expect(workerResponse.ok()).toBeTruthy();
  expect(await workerResponse.text()).toContain('addEventListener(\'fetch\'');
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => 'serviceWorker' in navigator)).toBeTruthy();
});

test('mobile file upload and PDF queue controls meet touch target size', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/tools/pdf-merger');

  const browseButton = page.getByRole('button', { name: 'Browse Files' });
  await expect(browseButton).toBeVisible();
  expect((await browseButton.boundingBox())?.height).toBeGreaterThanOrEqual(44);

  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'mobile-audit.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\\n% mobile viewport audit\\n'),
  });

  const removeButton = page.getByRole('button', { name: 'Remove mobile-audit.pdf' });
  await expect(removeButton).toBeVisible();
  expect((await removeButton.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect((await removeButton.boundingBox())?.width).toBeGreaterThanOrEqual(44);
});

test('mobile viewport stays within screen on representative tools across categories', async ({ page }) => {
  const routes = [
    '/tools/pdf-splitter',
    '/tools/image-compressor',
    '/tools/image-resizer',
    '/tools/json-formatter',
    '/tools/csv-viewer-editor',
    '/tools/invoice-generator',
    '/tools/loan-emi-calculator',
    '/tools/word-counter',
    '/tools/qr-code-generator',
    '/tools/audio-trimmer',
    '/tools/video-trimmer',
    '/tools/password-generator',
    '/tools/advanced-pdf-studio',
    '/tools/photo-editor-studio',
    '/tools/advanced-data-studio',
    '/tools/meme-maker',
    '/tools/passport-photo-maker',
  ];

  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('main').first(), route).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      expect(
        dimensions.document,
        `Horizontal overflow at ${width}px on ${route}: ${JSON.stringify(dimensions)}`,
      ).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  }
});

test('mobile bottom navigation does not cover the final page content', async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/tools');
    const quickNav = page.getByRole('navigation', { name: 'Quick navigation' });
    await expect(quickNav).toBeVisible();

    const finalToolLink = page.locator('main a[href^="/tools/"]').last();
    await expect(finalToolLink).toBeVisible();
    await finalToolLink.scrollIntoViewIfNeeded();

    const targetBounds = await finalToolLink.boundingBox();
    const navBounds = await quickNav.boundingBox();
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);

    expect(targetBounds, 'Expected the final tool link to have visible bounds').not.toBeNull();
    expect(navBounds, 'Expected the bottom navigation to have visible bounds').not.toBeNull();
    expect(
      targetBounds.y + targetBounds.height,
      `Final tool link is obscured by bottom navigation at ${width}px`,
    ).toBeLessThanOrEqual(navBounds.y);
    expect(documentWidth).toBeLessThanOrEqual(width + 1);
  }
});

test('heavy tool code is downloaded only when its tool page is opened', async ({ page }) => {
  const requestedUrls = [];
  page.on('request', (request) => requestedUrls.push(request.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('All Tools. One Destination.');

  const heavyToolChunk = /AdvancedPdfStudioTool|PhotoEditorStudioTool|AdvancedDataStudioTool/i;
  expect(
    requestedUrls.some((url) => heavyToolChunk.test(url)),
    'The homepage should not download advanced PDF, image, or data studio code',
  ).toBeFalsy();

  await page.goto('/tools/advanced-pdf-studio');
  await expect(page.getByText(/Advanced PDF Studio/i).first()).toBeVisible();

  await expect.poll(() => requestedUrls.some((url) => /AdvancedPdfStudioTool/i.test(url))).toBeTruthy();
});

test('Social Media Tools operates API-free with YouTube thumbnails, embeds, and honest platform statuses', async ({ page }) => {
  const apiResolveCalls = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/social/resolve')) {
      apiResolveCalls.push(request.url());
    }
  });

  await page.goto('/tools/social');
  await expect(page.getByRole('heading', { name: 'Social Media Tools', level: 1 })).toBeVisible();
  for (const name of ['YouTube', 'Instagram', 'Facebook', 'X (Twitter)', 'TikTok', 'Pinterest', 'Reddit']) {
    await expect(page.getByText(name).first()).toBeVisible();
  }

  await page.goto('/tools/media-link-preview');
  await expect(page.getByRole('heading', { name: 'Media Link Preview', level: 1 })).toBeVisible();

  const urlInput = page.getByRole('textbox', { name: /Paste a public social media or direct media link/i });
  await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracktest');
  await page.getByRole('button', { name: /Inspect Link/i }).click();

  await expect(page.getByText(/Free YouTube Thumbnail Extractor & Official Embed/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Fetch Official API Metadata/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Copy Embed HTML/i })).toBeVisible();

  await page.getByRole('button', { name: /Preview Official Thumbnails/i }).click();
  await expect(page.getByAltText(/YouTube thumbnail preview/i)).toBeVisible();

  await page.getByRole('button', { name: /Load Official Embed Player/i }).click();
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]')).toBeVisible();

  // Check Instagram URL shows honest authorization limitation without claiming download support
  await page.getByRole('button', { name: /Reset/i }).click();
  await urlInput.fill('https://www.instagram.com/reel/C8AbCdEf12/?igsh=track123');
  await page.getByRole('button', { name: /Inspect Link/i }).click();
  await expect(page.getByText(/Requires Authorization/i).first()).toBeVisible();

  expect(apiResolveCalls).toEqual([]);
});

test('Social Media Tools routes stay overflow-free across mobile viewports', async ({ page }) => {
  const socialRoutes = [
    '/tools/social',
    '/tools/media-link-preview',
    '/tools/video-compressor',
    '/tools/video-frame-extractor',
    '/tools/video-thumbnail-extractor',
    '/tools/video-metadata-inspector',
    '/tools/video-to-audio-converter',
    '/tools/video-format-converter',
    '/tools/video-aspect-ratio-converter',
    '/tools/video-link-downloader',
    '/tools/social-media-image-saver',
  ];

  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of socialRoutes) {
      await page.goto(route);
      await expect(page.locator('main').first(), route).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      expect(
        dimensions.document,
        `Horizontal overflow at ${width}px on ${route}: ${JSON.stringify(dimensions)}`,
      ).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  }
});
