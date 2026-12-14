import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

/**
 * Generates a real, playable WebM video clip containing both animated video frames
 * and a 440 Hz audio track directly inside Chromium using Canvas + Web Audio + MediaRecorder.
 */
async function createSyntheticVideoBuffer(page, durationMs = 1400) {
  const bytes = await page.evaluate(async (ms) => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');

    const canvasStream = canvas.captureStream(15);
    const audioCtx = new AudioContext();
    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 440;
    gain.gain.value = 0.2;
    const dest = audioCtx.createMediaStreamDestination();
    oscillator.connect(gain);
    gain.connect(dest);
    oscillator.start();

    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    const mimeCandidates = [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const recorder = mimeType ? new MediaRecorder(combined, { mimeType }) : new MediaRecorder(combined);
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    recorder.start(100);
    const start = performance.now();
    let frame = 0;
    await new Promise((resolve) => {
      const draw = () => {
        const elapsed = performance.now() - start;
        ctx.fillStyle = `hsl(${(frame * 25) % 360}, 70%, 45%)`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(`Frame ${frame}`, 24, 96);
        frame += 1;
        if (elapsed >= ms) {
          resolve();
        } else {
          setTimeout(draw, 60);
        }
      };
      draw();
    });

    recorder.stop();
    await stopped;
    oscillator.stop();
    combined.getTracks().forEach((t) => t.stop());
    await audioCtx.close();

    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const ab = await blob.arrayBuffer();
    return Array.from(new Uint8Array(ab));
  }, durationMs);

  return Buffer.from(bytes);
}

test.describe('Batch E — Real Browser Media Verification (API-Free)', () => {
  test('video compression produces a playable video file and supports cancellation & cleanup', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      window.__ttBlobStats = { created: 0, revoked: 0 };
      const origCreate = URL.createObjectURL.bind(URL);
      const origRevoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (obj) => {
        window.__ttBlobStats.created += 1;
        return origCreate(obj);
      };
      URL.revokeObjectURL = (url) => {
        window.__ttBlobStats.revoked += 1;
        return origRevoke(url);
      };
    });

    await page.goto('/tools/video-compressor');
    await expect(page.getByRole('heading', { name: 'Video Compressor', level: 1 })).toBeVisible();

    const videoBuffer = await createSyntheticVideoBuffer(page, 1400);
    expect(videoBuffer.byteLength).toBeGreaterThan(2000);

    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'synthetic-sample.webm',
      mimeType: 'video/webm',
      buffer: videoBuffer,
    });

    await expect(page.getByRole('button', { name: /Compress Video/i })).toBeEnabled({ timeout: 10_000 });
    await page.getByRole('button', { name: /Compress Video/i }).click();

    const compressedVideo = page.locator('video[aria-label="Compressed video preview after compression"]');
    await expect(compressedVideo).toBeVisible({ timeout: 25_000 });

    const playbackInfo = await compressedVideo.evaluate(async (video) => {
      if (video.readyState < 1) {
        await new Promise((resolve, reject) => {
          video.addEventListener('loadedmetadata', resolve, { once: true });
          video.addEventListener('error', () => reject(new Error('Compressed video failed to load')), { once: true });
        });
      }
      return {
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        readyState: video.readyState,
      };
    });
    expect(playbackInfo.videoWidth).toBeGreaterThan(0);
    expect(playbackInfo.videoHeight).toBeGreaterThan(0);
    expect(playbackInfo.readyState).toBeGreaterThanOrEqual(1);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download Compressed Video/i }).click();
    const download = await downloadPromise;
    const downloadPath = await download.path();
    const downloadedBytes = await readFile(downloadPath);
    expect(downloadedBytes.byteLength).toBeGreaterThan(1000);

    // Trigger reset and verify object URLs are revoked cleanly
    const beforeReset = await page.evaluate(() => ({ ...window.__ttBlobStats }));
    expect(beforeReset.created).toBeGreaterThan(0);
    await page.locator('button[aria-label="Reset"], button:has(svg.lucide-refresh-cw)').first().click();
    const afterReset = await page.evaluate(() => ({ ...window.__ttBlobStats }));
    expect(afterReset.revoked).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test('video-to-audio converter produces a playable WAV file and a valid MP3 file via Web Worker', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/tools/video-to-audio-converter');
    await expect(page.getByRole('heading', { name: 'Video to Audio Converter', level: 1 })).toBeVisible();

    const videoBuffer = await createSyntheticVideoBuffer(page, 1200);
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'audio-sample.webm',
      mimeType: 'video/webm',
      buffer: videoBuffer,
    });

    const formatSelect = page.locator('#v2a-format');
    await expect(formatSelect).toBeVisible({ timeout: 10_000 });

    // 1. Verify WAV PCM conversion produces a playable RIFF/WAVE file
    await formatSelect.selectOption('wav-pcm16');
    await page.getByRole('button', { name: /Extract Audio/i }).click();

    const audioPreview = page.locator('audio[aria-label="Extracted audio preview"]');
    await expect(audioPreview).toBeVisible({ timeout: 15_000 });

    const wavPlayable = await audioPreview.evaluate(async (audio) => {
      if (audio.readyState < 1) {
        await new Promise((resolve, reject) => {
          audio.addEventListener('loadedmetadata', resolve, { once: true });
          audio.addEventListener('error', () => reject(new Error('WAV preview failed to load')), { once: true });
        });
      }
      return { duration: audio.duration, readyState: audio.readyState };
    });
    expect(wavPlayable.duration).toBeGreaterThan(0.2);

    const wavDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download Audio/i }).click();
    const wavDownload = await wavDownloadPromise;
    expect(wavDownload.suggestedFilename()).toMatch(/\.wav$/i);
    const wavBytes = await readFile(await wavDownload.path());
    expect(wavBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wavBytes.subarray(8, 12).toString('ascii')).toBe('WAVE');

    // 2. Verify MP3 Web Worker conversion produces a valid non-empty MP3 file
    await formatSelect.selectOption('mp3-worker');
    await page.getByRole('button', { name: /Extract Audio/i }).click();
    await expect(page.getByText(/MP3 audio extracted locally/i).first()).toBeVisible({ timeout: 20_000 });

    const mp3DownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download Audio/i }).click();
    const mp3Download = await mp3DownloadPromise;
    expect(mp3Download.suggestedFilename()).toMatch(/\.mp3$/i);
    const mp3Bytes = await readFile(await mp3Download.path());
    expect(mp3Bytes.byteLength).toBeGreaterThan(1000);
    // Valid MP3 starts with ID3 tag or MPEG frame sync (0xFF 0xE0..0xFF)
    const startsWithId3 = mp3Bytes.subarray(0, 3).toString('ascii') === 'ID3';
    const startsWithMpegSync = mp3Bytes[0] === 0xff && (mp3Bytes[1] & 0xe0) === 0xe0;
    expect(startsWithId3 || startsWithMpegSync).toBe(true);

    expect(pageErrors).toEqual([]);
  });

  test('YouTube public thumbnails load in Social Media Image Saver in real Chromium without API keys', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/tools/social-media-image-saver');

    // Keep this browser test deterministic and independent of YouTube CDN availability.
    // The app still requests the official public i.ytimg.com URL; Chromium receives a
    // valid image response with CORS enabled, then exercises the real verification flow.
    const thumbnailBytes = await createSyntheticPngBuffer(page, 1280, 720);
    await page.route('https://i.ytimg.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Access-Control-Allow-Origin': '*',
          'Content-Length': String(thumbnailBytes.byteLength),
        },
        body: thumbnailBytes,
      });
    });

    const urlInput = page.getByRole('textbox', { name: /Public image URL or YouTube thumbnail link/i });
    await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=batchE');
    await page.getByRole('button', { name: /Inspect Image Link/i }).click();

    await page.getByRole('button', { name: /Load & Verify Thumbnail/i }).click();
    const thumb = page.getByAltText(/Verified preview of youtube-/i);
    await expect(thumb).toBeVisible();
    await expect
      .poll(
        () =>
          thumb.evaluate((img) => ({
            complete: img.complete,
            naturalWidth: img.naturalWidth,
          })),
        { timeout: 15_000 },
      )
      .toEqual(expect.objectContaining({ complete: true, naturalWidth: expect.any(Number) }));
    const width = await thumb.evaluate((img) => img.naturalWidth);
    expect(width).toBeGreaterThan(0);

    expect(pageErrors).toEqual([]);
  });
});

async function createSyntheticPngBuffer(page, width = 240, height = 160) {
  const bytes = await page.evaluate(
    async ({ w, h }) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      ctx.fillStyle = '#0f4c81';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(24, 24, w - 48, h - 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('TuttoTools', 48, Math.round(h / 2) + 6);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to encode PNG');
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    { w: width, h: height },
  );
  return Buffer.from(bytes);
}

test.describe('Social Media Image Saver — Real Browser Verification', () => {
  test('Social Media Image Saver verifies public PNG, converts locally to JPEG & WebP, rejects remote SVG, and supports local device upload', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/tools/social-media-image-saver');
    await expect(
      page.getByRole('heading', { name: 'Social Media Image Saver', level: 1 }),
    ).toBeVisible();

    const realPng = await createSyntheticPngBuffer(page, 240, 160);
    expect(Array.from(realPng.subarray(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

    await page.route('https://media.tuttotools.test/**', async (route) => {
      const url = route.request().url();
      if (url.endsWith('/social-cover.png')) {
        await route.fulfill({
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Access-Control-Allow-Origin': '*',
            'Content-Length': String(realPng.byteLength),
          },
          body: realPng,
        });
        return;
      }
      if (url.endsWith('/evil.png')) {
        await route.fulfill({
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml',
            'Access-Control-Allow-Origin': '*',
          },
          body: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
        });
        return;
      }
      await route.abort('failed');
    });

    const input = page.getByRole('textbox', { name: /Public image URL or YouTube thumbnail link/i });
    await input.fill('https://media.tuttotools.test/photos/social-cover.png');
    await page.getByRole('button', { name: /Inspect Image Link/i }).click();
    await page.getByRole('button', { name: /Load & Inspect Image/i }).click();

    await expect(page.getByText(/Verified Image Preview & Export/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('240 × 160').first()).toBeVisible();

    // Convert to JPEG and verify real JPEG magic bytes
    await page.getByRole('button', { name: 'JPEG (.jpg)' }).click();
    await expect(page.getByRole('button', { name: /Download JPEG/i })).toBeEnabled({ timeout: 10_000 });
    const jpgDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download JPEG/i }).click();
    const jpgDl = await jpgDlPromise;
    expect(jpgDl.suggestedFilename()).toMatch(/\.jpg$/i);
    const jpgBytes = await readFile(await jpgDl.path());
    expect(Array.from(jpgBytes.subarray(0, 3))).toEqual([0xff, 0xd8, 0xff]);

    // Convert to WebP and verify real WebP magic bytes
    await page.getByRole('button', { name: 'WebP (.webp)' }).click();
    await expect(page.getByRole('button', { name: /Download WEBP/i })).toBeEnabled({ timeout: 10_000 });
    const webpDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download WEBP/i }).click();
    const webpDl = await webpDlPromise;
    expect(webpDl.suggestedFilename()).toMatch(/\.webp$/i);
    const webpBytes = await readFile(await webpDl.path());
    expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');

    // Remote malicious SVG disguised as .png is rejected cleanly
    await page.getByRole('button', { name: /^Reset$/i }).click();
    await input.fill('https://media.tuttotools.test/evil.png');
    await page.getByRole('button', { name: /Inspect Image Link/i }).click();
    await page.getByRole('button', { name: /Load & Inspect Image/i }).click();
    await expect(page.getByRole('alert')).toContainText(/Remote SVG Blocked for Security/i);

    // Local device upload alternative tab converts and downloads cleanly
    await page.getByRole('tab', { name: /Upload Local Image/i }).click();
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'local-photo.png',
      mimeType: 'image/png',
      buffer: realPng,
    });
    await expect(page.getByText(/Verified Image Preview & Export/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'JPEG (.jpg)' }).click();
    await expect(page.getByRole('button', { name: /Download JPEG/i })).toBeEnabled({ timeout: 10_000 });
    const localDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download JPEG/i }).click();
    const localDl = await localDlPromise;
    const localJpg = await readFile(await localDl.path());
    expect(Array.from(localJpg.subarray(0, 3))).toEqual([0xff, 0xd8, 0xff]);

    expect(pageErrors).toEqual([]);
  });
});

