import { readFileAsText } from '../fileService';
import { sanitizeSvgText, validateOutputDimensions } from './imageValidation';

export interface LoadedImageSource {
  width: number;
  height: number;
  mimeType: string;
  /** Underlying ImageBitmap or HTMLImageElement usable with CanvasRenderingContext2D.drawImage. */
  drawable: CanvasImageSource;
  /** Releases ImageBitmap / temporary resources immediately when done. */
  dispose: () => void;
}

async function prepareSafeImageBlob(file: Blob, mimeHint?: string): Promise<{ blob: Blob; mimeType: string }> {
  const mime = (mimeHint || file.type || '').toLowerCase();
  const name = file instanceof File ? file.name.toLowerCase() : '';
  const isSvg = mime === 'image/svg+xml' || name.endsWith('.svg');

  if (isSvg) {
    const rawSvg = await readFileAsText(file);
    const cleanSvg = sanitizeSvgText(rawSvg);
    return {
      blob: new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' }),
      mimeType: 'image/svg+xml',
    };
  }

  return {
    blob: file,
    mimeType: mime || 'image/png',
  };
}

function loadViaHtmlImage(blob: Blob, mimeType: string): Promise<LoadedImageSource> {
  return new Promise<LoadedImageSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';

    let urlRevoked = false;
    const cleanupUrl = () => {
      if (urlRevoked) return;
      urlRevoked = true;
      URL.revokeObjectURL(objectUrl);
    };
    const releaseImage = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
    };

    img.onload = () => {
      cleanupUrl();
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const check = validateOutputDimensions(width, height);
      if (!check.valid) {
        releaseImage();
        reject(new Error(check.error ?? 'Image dimensions are invalid or too large.'));
        return;
      }
      resolve({
        width,
        height,
        mimeType,
        drawable: img,
        dispose: releaseImage,
      });
    };

    img.onerror = () => {
      cleanupUrl();
      releaseImage();
      reject(
        new Error(
          'Unable to decode this image in your browser. The file may be corrupted or in an unsupported format.',
        ),
      );
    };

    img.src = objectUrl;
  });
}

/**
 * Loads an image Blob or File into a Canvas-ready source.
 * Sanitizes SVGs prior to decoding, prefers createImageBitmap for raster images when available,
 * and guarantees clean resource disposal via `.dispose()`.
 */
export async function loadImageSource(
  file: Blob,
  mimeHint?: string,
): Promise<LoadedImageSource> {
  const { blob, mimeType } = await prepareSafeImageBlob(file, mimeHint);

  // Use createImageBitmap for raster images where supported (skip SVG because some browsers don't bitmap-decode SVG)
  if (mimeType !== 'image/svg+xml' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const check = validateOutputDimensions(bitmap.width, bitmap.height);
      if (!check.valid) {
        bitmap.close();
        throw new Error(check.error ?? 'Image dimensions exceed browser safety limits.');
      }
      return {
        width: bitmap.width,
        height: bitmap.height,
        mimeType,
        drawable: bitmap,
        dispose: () => {
          bitmap.close();
        },
      };
    } catch (err) {
      // Fall back to HTMLImageElement if createImageBitmap fails on a format (e.g. BMP/GIF in some browsers),
      // unless it was our explicit dimension-limit rejection.
      if (err instanceof Error && /exceed|valid numbers|at least 1 pixel/i.test(err.message)) {
        throw err;
      }
    }
  }

  return loadViaHtmlImage(blob, mimeType);
}
