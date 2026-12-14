import type { ProcessingProgress } from '../../types/engine';
import { loadImageSource } from './imageLoader';

export interface BackgroundRemovalResult {
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
}

function describeModelStage(key: string): string {
  const lower = key.toLowerCase();
  if (lower.includes('fetch') || lower.includes('download')) return 'Downloading open-source segmentation model into browser cache...';
  if (lower.includes('onnx') || lower.includes('wasm')) return 'Initializing local WebAssembly inference engine...';
  if (lower.includes('compute') || lower.includes('inference')) return 'Segmenting subject and generating transparent alpha matte locally...';
  return 'Running local neural background removal...';
}

/**
 * Browser-local neural background removal using @imgly/background-removal (ONNX Runtime Web).
 * Cancellation suppresses progress and discards output. The upstream API has no inference
 * cancellation primitive, so active CPU/WebAssembly work may finish in the background.
 */
export async function removeBackgroundLocally(
  imageFile: Blob,
  options: {
    model?: 'isnet_quint8' | 'isnet_fp16';
    onProgress?: (progress: ProcessingProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<BackgroundRemovalResult> {
  if (options.signal?.aborted) throw new DOMException('Background removal cancelled.', 'AbortError');

  options.onProgress?.({ percent: null, message: 'Loading local background-removal module...' });

  let removeBackgroundFn: (image: Blob | string, config?: Record<string, unknown>) => Promise<Blob>;
  try {
    const mod = await import('@imgly/background-removal');
    removeBackgroundFn = mod.removeBackground as unknown as typeof removeBackgroundFn;
  } catch (err) {
    if (options.signal?.aborted) throw new DOMException('Cancellation requested. No output will be kept.', 'AbortError');
    throw new Error(
      'Unable to load the browser-local background removal library. Ensure WebAssembly is enabled in your browser and try again.',
      { cause: err },
    );
  }

  if (options.signal?.aborted) throw new DOMException('Background removal cancelled.', 'AbortError');

  let resultBlob: Blob;
  try {
    resultBlob = await removeBackgroundFn(imageFile, {
      model: options.model ?? 'isnet_quint8',
      output: { format: 'image/png', quality: 1 },
      progress: (key: string, current: number, total: number) => {
        if (options.signal?.aborted) return;
        const pct = typeof total === 'number' && total > 0
          ? Math.max(0, Math.min(99, Math.round((current / total) * 100)))
          : null;
        options.onProgress?.({ percent: pct, message: describeModelStage(key) });
      },
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException(
        'Cancellation requested. The active ONNX inference may continue using CPU until it finishes; its result will be discarded.',
        'AbortError',
      );
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Local neural background removal failed to complete (${detail}). First-time runs require downloading the open-source ONNX model assets to your browser cache and sufficient WebAssembly memory.`,
      { cause: err },
    );
  }

  if (options.signal?.aborted) {
    throw new DOMException(
      'Cancellation requested. The active ONNX inference may have continued until it finished; its result was discarded.',
      'AbortError',
    );
  }

  let width = 0;
  let height = 0;
  try {
    const loaded = await loadImageSource(resultBlob, 'image/png');
    width = loaded.width;
    height = loaded.height;
    loaded.dispose();
  } catch {
    // Dimensions may be unavailable in a headless test environment.
  }

  options.onProgress?.({ percent: 100, message: 'Background removed locally. Transparent PNG ready.' });
  return { blob: resultBlob, width, height, sizeBytes: resultBlob.size };
}
