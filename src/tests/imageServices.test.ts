import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectMimeFromSignature } from '../services/fileService';
import { removeBackgroundLocally } from '../services/image/imageBackgroundRemoval';
import { decodeBase64ToImage, encodeImageFileToBase64 } from '../services/image/imageBase64';
import { canvasToBlob, releaseCanvas, releaseCanvasCollection } from '../services/image/imageCanvas';
import { loadImageSource } from '../services/image/imageLoader';
import {
  extractDominantColorsFromPixels,
  formatPaletteExport,
  rgbToHex,
  rgbToHsl,
} from '../services/image/imageColorExtractor';
import {
  applyPixelFiltersToBuffer,
  DEFAULT_IMAGE_FILTERS,
} from '../services/image/imageFilters';
import {
  formatAspectRatio,
  inspectImageMetadata,
  stripImageMetadata,
} from '../services/image/imageMetadata';
import {
  applyImageWatermark,
  compressImage,
  computeTargetResizeDimensions,
  convertImageFormat,
  cropImage,
  resizeImage,
  rotateAndFlipImage,
} from '../services/image/imageTransforms';
import {
  MAX_SAFE_IMAGE_DIMENSION,
  sanitizeSvgText,
  validateOutputDimensions,
} from '../services/image/imageValidation';

const mockRemoveBackground = vi.fn();
vi.mock('@imgly/background-removal', () => ({
  removeBackground: (...args: unknown[]) => mockRemoveBackground(...args),
}));

const mockExifrParse = vi.fn();
vi.mock('exifr', () => ({
  default: {
    parse: (...args: unknown[]) => mockExifrParse(...args),
  },
}));

// Valid 4x4 PNG bytes
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8DAwMDAxAAJAAn8AQH3t3t0AAAAAElFTkSuQmCC';

function makePngBytes(): Uint8Array {
  const bin = window.atob(VALID_PNG_BASE64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function makePngFile(name = 'sample.png'): File {
  return new File([new Uint8Array(makePngBytes())], name, { type: 'image/png' });
}

interface RecordedCanvas {
  width: number;
  height: number;
  ops: string[];
}

describe('Phase 4 Image Processing Engine', () => {
  let recordedCanvases: RecordedCanvas[];
  let closeSpy: ReturnType<typeof vi.fn>;
  let originalCreateImageBitmap: typeof window.createImageBitmap | undefined;
  let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;
  let originalToBlob: typeof HTMLCanvasElement.prototype.toBlob;

  beforeEach(() => {
    recordedCanvases = [];
    closeSpy = vi.fn();
    mockRemoveBackground.mockReset();
    mockExifrParse.mockReset();
    mockExifrParse.mockResolvedValue(null);

    originalCreateImageBitmap = window.createImageBitmap;
    window.createImageBitmap = vi.fn(async () => ({
      width: 400,
      height: 200,
      close: closeSpy,
    })) as unknown as typeof window.createImageBitmap;

    originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
      const record: RecordedCanvas = { width: this.width, height: this.height, ops: [] };
      recordedCanvases.push(record);
      return {
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
        globalAlpha: 1,
        font: '',
        fillStyle: '',
        textAlign: 'center',
        textBaseline: 'middle',
        shadowColor: '',
        shadowBlur: 0,
        fillRect: () => record.ops.push('fillRect'),
        clearRect: () => record.ops.push('clearRect'),
        drawImage: () => record.ops.push('drawImage'),
        save: () => record.ops.push('save'),
        restore: () => record.ops.push('restore'),
        translate: () => record.ops.push('translate'),
        rotate: () => record.ops.push('rotate'),
        scale: () => record.ops.push('scale'),
        fillText: (txt: string) => record.ops.push(`fillText:${txt}`),
        measureText: (txt: string) => ({ width: txt.length * 10 }),
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
          // Fill with opaque pixels by default
          for (let i = 0; i < data.length; i += 4) {
            data[i] = 100;
            data[i + 1] = 150;
            data[i + 2] = 200;
            data[i + 3] = 255;
          }
          return { data, width: w, height: h };
        },
        putImageData: () => record.ops.push('putImageData'),
      } as unknown as CanvasRenderingContext2D;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    originalToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = vi.fn(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
      type?: string,
      quality?: number,
    ) {
      const mime = type || 'image/png';
      // Produce smaller payload when lower lossy quality is chosen
      const payloadSize = mime === 'image/png' ? 240 : Math.max(24, Math.round((quality ?? 0.9) * 180));
      cb(new Blob([new Uint8Array(payloadSize)], { type: mime }));
    });
  });

  afterEach(() => {
    window.createImageBitmap = originalCreateImageBitmap as typeof window.createImageBitmap;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toBlob = originalToBlob;
    vi.unstubAllGlobals();
  });

  it('validates output dimensions strictly and blocks excessive memory allocations', () => {
    expect(validateOutputDimensions(1920, 1080).valid).toBe(true);
    expect(validateOutputDimensions(0, 500).valid).toBe(false);
    expect(validateOutputDimensions(-10, 500).valid).toBe(false);
    expect(validateOutputDimensions(MAX_SAFE_IMAGE_DIMENSION + 1, 500).valid).toBe(false);
    expect(validateOutputDimensions(7500, 7500).valid).toBe(false); // 56.25MP > 40MP cap
  });

  it('releases HTML image resources after successful use and failed dimension validation', async () => {
    const originalImage = globalThis.Image;
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let imageWidth = 400;
    let imageHeight = 200;
    let latestImage: {
      src: string;
      onload: ((event: Event) => void) | null;
      onerror: ((event: Event) => void) | null;
    } | null = null;

    class FakeImage {
      decoding = '';
      get naturalWidth() { return imageWidth; }
      get naturalHeight() { return imageHeight; }
      width = 400;
      height = 200;
      onload: ((event: Event) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      private currentSrc = '';
      constructor() { latestImage = this; }
      set src(value: string) {
        this.currentSrc = value;
        if (value) queueMicrotask(() => this.onload?.(new Event('load')));
      }
      get src() { return this.currentSrc; }
    }

    vi.stubGlobal('Image', FakeImage as unknown as typeof Image);
    const getLatestImage = () => latestImage as {
      src: string;
      onload: ((event: Event) => void) | null;
      onerror: ((event: Event) => void) | null;
    } | null;

    try {
      const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'], {
        type: 'image/svg+xml',
      });
      const loaded = await loadImageSource(svg);
      expect(revokeSpy).toHaveBeenCalledTimes(1);
      loaded.dispose();
      expect(getLatestImage()?.src).toBe('');

      // A decoded image rejected by the pixel safety limit must also release its source.
      imageWidth = 10_000;
      imageHeight = 10_000;
      await expect(loadImageSource(svg)).rejects.toThrow(/40 megapixels|exceed|dimensions/i);
      expect(getLatestImage()?.src).toBe('');
      expect(revokeSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.stubGlobal('Image', originalImage);
      revokeSpy.mockRestore();
    }
  });

  it('strictly sanitizes malicious SVG scripts, event handlers, and javascript: URIs', () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" onload="alert(1)">
      <script>alert('xss')</script>
      <foreignObject><div>evil</div></foreignObject>
      <a href="javascript:alert(2)"><rect width="50" height="50" onclick="steal()" fill="#4f46e5" /></a>
    </svg>`;

    const clean = sanitizeSvgText(dirtySvg);
    expect(clean).toContain('<rect');
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('onload');
    expect(clean.toLowerCase()).not.toContain('onclick');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean.toLowerCase()).not.toContain('foreignobject');

    expect(() => sanitizeSvgText('<html><body>not svg</body></html>')).toThrow();
  });

  it('removes SVG styles and external resource references while preserving local fragment references', () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg">
      <style>@import url(https://attacker.example/evil.css); .x { fill: url(https://attacker.example/p.svg#paint) }</style>
      <defs><linearGradient id="safe-gradient"><stop offset="0" /></linearGradient></defs>
      <rect class="x" style="background-image:url(https://attacker.example/pixel)" fill="url(#safe-gradient)" />
      <image href="https://attacker.example/tracker.png" />
      <use href="#safe-gradient" />
    </svg>`;
    const clean = sanitizeSvgText(dirtySvg).toLowerCase();
    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('@import');
    expect(clean).not.toContain('attacker.example');
    expect(clean).not.toContain('style=');
    expect(clean).toContain('fill="url(#safe-gradient)"');
    expect(clean).toContain('href="#safe-gradient"');
  });

  it('detects binary signatures for PNG, JPEG, WebP, AVIF, and SVG headers', () => {
    expect(detectMimeFromSignature(makePngBytes())?.format).toBe('PNG');
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.format).toBe('JPEG');

    const avifHeader = new Uint8Array([
      0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66,
    ]);
    expect(detectMimeFromSignature(avifHeader)?.format).toBe('AVIF');

    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectMimeFromSignature(svgBytes)?.format).toBe('SVG');
  });

  it('compresses images honestly, disposes bitmaps, and explains PNG vs lossy changes', async () => {
    const largeSource = new Blob([new Uint8Array(600)], { type: 'image/jpeg' });
    const compressed = await compressImage(largeSource, {
      outputMime: 'image/jpeg',
      quality: 0.6,
    });

    expect(compressed.mimeType).toBe('image/jpeg');
    expect(compressed.width).toBe(400);
    expect(compressed.height).toBe(200);
    expect(compressed.reduced).toBe(true);
    expect(compressed.savedBytes).toBeGreaterThan(0);
    expect(closeSpy).toHaveBeenCalled();

    // Small source re-encoded as PNG may grow -> reported honestly
    const tinySource = new Blob([new Uint8Array(50)], { type: 'image/jpeg' });
    const pngRes = await compressImage(tinySource, { outputMime: 'image/png', quality: 1 });
    expect(pngRes.reduced).toBe(false);
    expect(pngRes.explanation).toMatch(/lossless/i);
  });

  it('computes and applies image resizing by locked aspect ratio, free dimensions, and percentage', async () => {
    expect(
      computeTargetResizeDimensions(400, 200, {
        mode: 'dimensions',
        width: 200,
        maintainAspectRatio: true,
      }),
    ).toEqual({ width: 200, height: 100 });

    expect(
      computeTargetResizeDimensions(400, 200, {
        mode: 'percentage',
        percentage: 50,
      }),
    ).toEqual({ width: 200, height: 100 });

    const resized = await resizeImage(makePngFile(), {
      mode: 'dimensions',
      width: 300,
      height: 300,
      maintainAspectRatio: false,
      outputMime: 'image/webp',
      quality: 0.85,
    });
    expect(resized.width).toBe(300);
    expect(resized.height).toBe(300);
    expect(resized.mimeType).toBe('image/webp');

    await expect(
      resizeImage(makePngFile(), {
        mode: 'dimensions',
        width: 12000,
        height: 12000,
        maintainAspectRatio: false,
        outputMime: 'image/png',
      }),
    ).rejects.toThrow(/cannot exceed/i);
  });

  it('crops images to clamped pixel rectangles and verifies output dimensions', async () => {
    const cropped = await cropImage(makePngFile(), {
      rect: { x: 50, y: 25, width: 120, height: 80 },
      outputMime: 'image/png',
    });
    expect(cropped.width).toBe(120);
    expect(cropped.height).toBe(80);
    expect(cropped.mimeType).toBe('image/png');
  });

  it('converts formats accurately and tracks transparency preservation', async () => {
    const asJpeg = await convertImageFormat(makePngFile(), {
      outputMime: 'image/jpeg',
      quality: 0.9,
      backgroundHex: '#ffffff',
    });
    expect(asJpeg.mimeType).toBe('image/jpeg');
    expect(asJpeg.transparencyPreserved).toBe(false);
    expect(recordedCanvases.at(-1)?.ops).toContain('fillRect');

    const asWebp = await convertImageFormat(makePngFile(), {
      outputMime: 'image/webp',
      quality: 0.9,
    });
    expect(asWebp.mimeType).toBe('image/webp');
    expect(asWebp.transparencyPreserved).toBe(true);
  });

  it('rotates 90/180/270 degrees (swapping axes on 90/270) and flips images', async () => {
    const rot90 = await rotateAndFlipImage(makePngFile(), {
      rotationDegrees: 90,
      flipHorizontal: true,
      flipVertical: false,
      outputMime: 'image/png',
    });
    // Source is 400x200 -> 90deg swaps to 200x400
    expect(rot90.width).toBe(200);
    expect(rot90.height).toBe(400);

    const rot180 = await rotateAndFlipImage(makePngFile(), {
      rotationDegrees: 180,
      flipHorizontal: false,
      flipVertical: true,
      outputMime: 'image/png',
    });
    expect(rot180.width).toBe(400);
    expect(rot180.height).toBe(200);
  });

  it('applies text and logo watermarks including tiled mode and rejects empty inputs', async () => {
    await expect(
      applyImageWatermark(makePngFile(), {
        kind: 'text',
        text: '   ',
        opacity: 0.5,
        rotationDegrees: 0,
        position: 'center',
        marginPx: 20,
        outputMime: 'image/png',
      }),
    ).rejects.toThrow(/Enter watermark text/i);

    const textWm = await applyImageWatermark(makePngFile(), {
      kind: 'text',
      text: 'TOOLORA',
      fontSize: 32,
      colorHex: '#ffffff',
      opacity: 0.6,
      rotationDegrees: -20,
      position: 'tiled',
      marginPx: 24,
      outputMime: 'image/png',
    });
    expect(textWm.width).toBe(400);
    expect(recordedCanvases.at(-1)?.ops.some((op) => op === 'fillText:TOOLORA')).toBe(true);

    const logoWm = await applyImageWatermark(makePngFile(), {
      kind: 'image',
      logoBlob: makePngFile('logo.png'),
      logoScalePercent: 20,
      opacity: 0.8,
      rotationDegrees: 0,
      position: 'bottom-right',
      marginPx: 16,
      outputMime: 'image/png',
    });
    expect(logoWm.sizeBytes).toBeGreaterThan(0);
  });

  it('applies deterministic pixel filters non-destructively (invert, grayscale, brightness, sepia, blur, sharpen)', () => {
    // 2x2 pixel block: pure red, pure green, pure blue, mid gray
    const src = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 255,
      100, 100, 100, 255,
    ]);
    const copyBefore = new Uint8ClampedArray(src);

    const inverted = applyPixelFiltersToBuffer(src, 2, 2, {
      ...DEFAULT_IMAGE_FILTERS,
      invert: 100,
    });
    expect(Array.from(src)).toEqual(Array.from(copyBefore)); // non-destructive
    expect(inverted[0]).toBe(0);
    expect(inverted[1]).toBe(255);
    expect(inverted[2]).toBe(255);
    expect(inverted[3]).toBe(255); // alpha untouched

    const gray = applyPixelFiltersToBuffer(src, 2, 2, {
      ...DEFAULT_IMAGE_FILTERS,
      grayscale: 100,
    });
    expect(gray[0]).toBe(gray[1]);
    expect(gray[1]).toBe(gray[2]);

    const brightened = applyPixelFiltersToBuffer(src, 2, 2, {
      ...DEFAULT_IMAGE_FILTERS,
      brightness: 50,
    });
    expect(brightened[12]).toBeGreaterThan(100);

    const blurredAndSharp = applyPixelFiltersToBuffer(src, 2, 2, {
      ...DEFAULT_IMAGE_FILTERS,
      blur: 1,
      sharpen: 40,
      warmth: 30,
      sepia: 20,
    });
    expect(blurredAndSharp.length).toBe(src.length);
  });

  it('extracts dominant colors via K-Means++ clustering and exports CSS & JSON palettes', () => {
    // 60% indigo (#4F46E5 = 79,70,229), 40% emerald (#10B981 = 16,185,129)
    const pixels = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i += 1) {
      const idx = i * 4;
      if (i < 60) {
        pixels[idx] = 79;
        pixels[idx + 1] = 70;
        pixels[idx + 2] = 229;
        pixels[idx + 3] = 255;
      } else {
        pixels[idx] = 16;
        pixels[idx + 1] = 185;
        pixels[idx + 2] = 129;
        pixels[idx + 3] = 255;
      }
    }

    expect(rgbToHex(79, 70, 229)).toBe('#4F46E5');
    expect(rgbToHsl(255, 0, 0)).toEqual({ h: 0, s: 100, l: 50 });

    const swatches = extractDominantColorsFromPixels(pixels, 4);
    expect(swatches).toHaveLength(2);
    expect(swatches[0].hex).toBe('#4F46E5');
    expect(swatches[0].percentage).toBeCloseTo(60, 0);
    expect(swatches[1].hex).toBe('#10B981');

    const css = formatPaletteExport(swatches, 'css');
    expect(css).toContain('--palette-color-1: #4F46E5;');
    const json = JSON.parse(formatPaletteExport(swatches, 'json'));
    expect(json[0].hex).toBe('#4F46E5');
  });

  it('runs browser-local neural background removal with progress, error handling, and cancellation', async () => {
    const outPng = new Blob([new Uint8Array(makePngBytes())], { type: 'image/png' });
    mockRemoveBackground.mockImplementationOnce(async (_img, cfg) => {
      cfg.progress('fetch:model', 50, 100);
      cfg.progress('compute:inference', 90, 100);
      return outPng;
    });

    const progressUpdates: Array<number | null> = [];
    const result = await removeBackgroundLocally(makePngFile(), {
      model: 'isnet_quint8',
      onProgress: (p) => progressUpdates.push(p.percent),
    });

    expect(result.blob.type).toBe('image/png');
    expect(result.width).toBe(400);
    expect(progressUpdates).toContain(50);
    expect(progressUpdates).toContain(100);

    // Honest error handling when WASM/model fails
    mockRemoveBackground.mockRejectedValueOnce(new Error('WASM OOM'));
    await expect(removeBackgroundLocally(makePngFile())).rejects.toThrow(/WASM OOM/i);

    // A pre-aborted request is rejected before the model is invoked.
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      removeBackgroundLocally(makePngFile(), { signal: preAborted.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    // If cancellation happens during inference, no output is returned even though
    // the upstream ONNX operation itself may continue until it settles.
    const duringInference = new AbortController();
    mockRemoveBackground.mockImplementationOnce(async (_img, cfg) => {
      cfg.progress('compute:inference', 90, 100);
      duringInference.abort();
      return outPng;
    });
    await expect(
      removeBackgroundLocally(makePngFile(), { signal: duringInference.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    // If the upstream operation rejects after cancellation, preserve AbortError
    // instead of reporting a misleading processing failure.
    const rejectedAfterAbort = new AbortController();
    mockRemoveBackground.mockImplementationOnce(async () => {
      rejectedAfterAbort.abort();
      throw new Error('inference rejected');
    });
    await expect(
      removeBackgroundLocally(makePngFile(), { signal: rejectedAfterAbort.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('inspects genuine EXIF metadata without inventing missing fields and strips metadata cleanly', async () => {
    expect(formatAspectRatio(1920, 1080)).toBe('16:9');
    expect(formatAspectRatio(1080, 1080)).toBe('1:1');

    // No EXIF present -> all EXIF fields stay null
    mockExifrParse.mockResolvedValueOnce(null);
    const plainReport = await inspectImageMetadata(makePngFile('screenshot.png'));
    expect(plainReport.width).toBe(400);
    expect(plainReport.height).toBe(200);
    expect(plainReport.aspectRatio).toBe('2:1');
    expect(plainReport.hasExifData).toBe(false);
    expect(plainReport.cameraMake).toBeNull();
    expect(plainReport.gpsCoordinates).toBeNull();

    // Real EXIF present -> parsed faithfully
    mockExifrParse.mockResolvedValueOnce({
      Make: 'Fujifilm',
      Model: 'X-T5',
      FNumber: 2.8,
      ISO: 400,
      ExposureTime: 0.004,
      FocalLength: 35,
      latitude: 37.7749,
      longitude: -122.4194,
    });
    const exifReport = await inspectImageMetadata(makePngFile('photo.jpg'));
    expect(exifReport.hasExifData).toBe(true);
    expect(exifReport.cameraMake).toBe('Fujifilm');
    expect(exifReport.cameraModel).toBe('X-T5');
    expect(exifReport.fNumber).toBe('f/2.8');
    expect(exifReport.exposureTime).toBe('1/250s');
    expect(exifReport.gpsCoordinates).toBe('37.77490, -122.41940');

    const stripped = await stripImageMetadata(makePngFile(), 'image/jpeg');
    expect(stripped.mimeType).toBe('image/jpeg');
    expect(stripped.sizeBytes).toBeGreaterThan(0);
  });

  it('performs clean Base64 encode/decode round-trips, sanitizes SVGs, and rejects invalid inputs', async () => {
    const file = makePngFile('icon.png');
    const encoded = await encodeImageFileToBase64(file);
    expect(encoded.mimeType).toBe('image/png');
    expect(encoded.dataUri).toBe(`data:image/png;base64,${VALID_PNG_BASE64}`);
    expect(encoded.htmlImgTag).toContain('<img src="data:image/png;base64,');
    expect(encoded.cssBackground).toContain('background-image: url("data:image/png;base64,');

    // Decode full Data URI
    const decodedFromUri = decodeBase64ToImage(encoded.dataUri);
    expect(decodedFromUri.mimeType).toBe('image/png');
    expect(decodedFromUri.extension).toBe('.png');
    expect(decodedFromUri.sizeBytes).toBe(file.size);

    // Decode raw Base64 without data: prefix (binary magic byte detection)
    const decodedRaw = decodeBase64ToImage(encoded.rawBase64);
    expect(decodedRaw.mimeType).toBe('image/png');
    expect(decodedRaw.format).toBe('PNG');

    // SVG Base64 sanitization
    const evilSvgB64 = window.btoa('<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script><circle r="5"/></svg>');
    const decodedSvg = decodeBase64ToImage(`data:image/svg+xml;base64,${evilSvgB64}`);
    const decodedSvgText = new TextDecoder().decode(decodedSvg.bytes);
    expect(decodedSvgText).toContain('<circle');
    expect(decodedSvgText.toLowerCase()).not.toContain('<script');

    // Reject malformed Base64 and non-image bytes
    expect(() => decodeBase64ToImage('not@@@valid!!!base64')).toThrow(/invalid Base64/i);
    expect(() => decodeBase64ToImage(window.btoa('plain hello world text'))).toThrow(/supported image format/i);
    expect(() => decodeBase64ToImage('data:text/html;base64,PGgxPkhlbGxvPC9oMT4=')).toThrow(/Unsupported Data URI MIME/i);
  });

  it('releases canvas dimensions cleanly to free backing pixel buffers', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    releaseCanvas(canvas);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it('releases all retained editor canvases and clears their ownership set', () => {
    const first = document.createElement('canvas');
    const second = document.createElement('canvas');
    first.width = 1200;
    first.height = 900;
    second.width = 2400;
    second.height = 1600;
    const retained = new Set([first, second]);

    releaseCanvasCollection(retained);

    expect(first.width).toBe(0);
    expect(first.height).toBe(0);
    expect(second.width).toBe(0);
    expect(second.height).toBe(0);
    expect(retained.size).toBe(0);
  });

  it('uses browser Blob decoding instead of allocating Base64 and binary-string copies when toBlob fails', async () => {
    const canvas = {
      toBlob: (callback: BlobCallback) => callback(null),
      toDataURL: vi.fn(() => 'data:image/png;base64,AA=='),
    } as unknown as HTMLCanvasElement;
    const expectedBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => expectedBlob });
    vi.stubGlobal('fetch', fetchMock);

    const result = await canvasToBlob(canvas, 'image/png');

    expect(result).toBe(expectedBlob);
    expect(fetchMock).toHaveBeenCalledWith('data:image/png;base64,AA==');
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png', undefined);
  });

});
