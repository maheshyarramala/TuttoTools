import { ImagePlus, Stamp, Trash2, Type } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import { yieldToMainThread } from '../../services/image/imageCanvas';
import { loadImageSource } from '../../services/image/imageLoader';
import {
  applyImageWatermark,
  type ImageWatermarkPosition,
} from '../../services/image/imageTransforms';
import {
  getSupportedExportFormats,
  MULTI_IMAGE_VALIDATION,
  WATERMARK_LOGO_VALIDATION,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import type { ToolDefinition } from '../../types/tool';

const POSITIONS: { id: ImageWatermarkPosition; label: string }[] = [
  { id: 'center', label: 'Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'top-left', label: 'Top Left' },
  { id: 'tiled', label: 'Tiled Grid' },
];

export default function ImageWatermarkTool({ tool }: { tool: ToolDefinition }) {
  const formats = useMemo(() => getSupportedExportFormats(), []);
  const [kind, setKind] = useState<'text' | 'image'>('text');
  const [text, setText] = useState<string>('© TuttoTools');
  const [fontSize, setFontSize] = useState<number>(42);
  const [colorHex, setColorHex] = useState<string>('#ffffff');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoScalePercent, setLogoScalePercent] = useState<number>(22);
  const [opacity, setOpacity] = useState<number>(55);
  const [rotationDegrees, setRotationDegrees] = useState<number>(-25);
  const [position, setPosition] = useState<ImageWatermarkPosition>('bottom-right');
  const [marginPx, setMarginPx] = useState<number>(32);
  const [outputMime, setOutputMime] = useState<SupportedExportMime>('image/png');
  const [quality, setQuality] = useState<number>(92);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_IMAGE_VALIDATION,
    multiple: true,
  });

  const firstFile = lifecycle.files[0];
  const selectedFormat = formats.find((f) => f.mime === outputMime) ?? formats[0];

  // Live canvas preview for the first uploaded image
  useEffect(() => {
    if (!firstFile) return;
    let cancelled = false;

    const renderPreview = async () => {
      try {
        const base = await loadImageSource(firstFile.file);
        const logo =
          kind === 'image' && logoFile ? await loadImageSource(logoFile) : null;

        try {
          if (cancelled) return;
          const canvas = previewCanvasRef.current;
          if (!canvas) return;

          const maxPreviewSide = 760;
          const scale = Math.min(1, maxPreviewSide / Math.max(base.width, base.height));
          const pw = Math.max(1, Math.round(base.width * scale));
          const ph = Math.max(1, Math.round(base.height * scale));
          canvas.width = pw;
          canvas.height = ph;

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.clearRect(0, 0, pw, ph);
          ctx.drawImage(base.drawable, 0, 0, pw, ph);

          const alpha = Math.max(0.05, Math.min(1, opacity / 100));
          const radians = (rotationDegrees * Math.PI) / 180;
          const scaledMargin = Math.max(0, Math.round(marginPx * scale));
          const scaledFontSize = Math.max(8, Math.round(fontSize * scale));

          const drawStamp = (cx: number, cy: number) => {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cx, cy);
            ctx.rotate(radians);

            if (kind === 'text' && text.trim()) {
              ctx.font = `700 ${scaledFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
              ctx.fillStyle = colorHex;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
              ctx.shadowBlur = Math.max(1, scaledFontSize * 0.08);
              ctx.fillText(text.trim(), 0, 0);
            } else if (kind === 'image' && logo) {
              const targetW = Math.max(12, pw * (logoScalePercent / 100));
              const targetH = targetW * (logo.height / Math.max(1, logo.width));
              ctx.drawImage(logo.drawable, -targetW / 2, -targetH / 2, targetW, targetH);
            }
            ctx.restore();
          };

          let stampW = 80;
          let stampH = 24;
          if (kind === 'text' && text.trim()) {
            ctx.font = `700 ${scaledFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
            stampW = Math.max(20, ctx.measureText(text.trim()).width);
            stampH = scaledFontSize * 1.2;
          } else if (kind === 'image' && logo) {
            stampW = Math.max(12, pw * (logoScalePercent / 100));
            stampH = stampW * (logo.height / Math.max(1, logo.width));
          }

          if (position === 'tiled') {
            const stepX = Math.max(48, Math.round(stampW + Math.max(36, scaledMargin * 2)));
            const stepY = Math.max(42, Math.round(stampH + Math.max(36, scaledMargin * 2)));
            for (let y = stepY / 2; y < ph + stepY; y += stepY) {
              for (let x = stepX / 2; x < pw + stepX; x += stepX) {
                drawStamp(x, y);
              }
            }
          } else {
            let cx = pw / 2;
            let cy = ph / 2;
            if (position === 'top-left') {
              cx = scaledMargin + stampW / 2;
              cy = scaledMargin + stampH / 2;
            } else if (position === 'top-right') {
              cx = Math.max(stampW / 2, pw - scaledMargin - stampW / 2);
              cy = scaledMargin + stampH / 2;
            } else if (position === 'bottom-left') {
              cx = scaledMargin + stampW / 2;
              cy = Math.max(stampH / 2, ph - scaledMargin - stampH / 2);
            } else if (position === 'bottom-right') {
              cx = Math.max(stampW / 2, pw - scaledMargin - stampW / 2);
              cy = Math.max(stampH / 2, ph - scaledMargin - stampH / 2);
            }
            drawStamp(cx, cy);
          }
        } finally {
          base.dispose();
          logo?.dispose();
        }
      } catch {
        // Preview render failure is handled cleanly by export validation
      }
    };

    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [
    firstFile,
    kind,
    text,
    fontSize,
    colorHex,
    logoFile,
    logoScalePercent,
    opacity,
    rotationDegrees,
    position,
    marginPx,
  ]);

  const handleLogoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (incoming.length === 0) return;

    const report = await validateFiles(incoming, [], WATERMARK_LOGO_VALIDATION);
    if (report.errors.length > 0 || report.accepted.length === 0) {
      setLogoError(report.errors[0]?.message ?? 'Invalid logo image file.');
      setLogoFile(null);
      return;
    }

    setLogoError(null);
    setLogoFile(report.accepted[0].file);
  };

  const canProcess =
    lifecycle.files.length > 0 &&
    (kind === 'text' ? text.trim().length > 0 : logoFile !== null);

  const handleApplyWatermark = () => {
    if (!canProcess) return;
    const batch = [...lifecycle.files];

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const outputs = [];

      for (let i = 0; i < batch.length; i += 1) {
        if (signal.aborted) {
          throw new DOMException('Watermarking cancelled.', 'AbortError');
        }
        const item = batch[i];
        reportProgress({
          message: `Watermarking ${item.name} (${i + 1} of ${batch.length})...`,
          percent: Math.round((i / batch.length) * 100),
        });

        const stamped = await applyImageWatermark(item.file, {
          kind,
          text,
          fontSize,
          colorHex,
          logoBlob: logoFile,
          logoScalePercent,
          opacity: opacity / 100,
          rotationDegrees,
          position,
          marginPx,
          outputMime,
          quality: quality / 100,
        });

        outputs.push(
          createBlobOutput(stamped.blob, {
            label: `${item.name} (Watermarked)`,
            fileName: generateOutputFilename(item.name, 'watermarked', stamped.extension),
            mimeType: stamped.mimeType,
            kind: 'image',
            metadata: {
              Dimensions: `${stamped.width} × ${stamped.height} px`,
              Placement: position,
              Opacity: `${opacity}%`,
              Size: formatFileSize(stamped.sizeBytes),
            },
          }),
        );

        await yieldToMainThread();
      }

      reportProgress({
        message: `Watermarked ${batch.length} image${batch.length === 1 ? '' : 's'}.`,
        percent: 100,
      });

      return outputs;
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setLogoFile(null);
    setLogoError(null);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={handleReset}
        validationRules={MULTI_IMAGE_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={true}
        isValidating={lifecycle.status === 'validating'}
        title="Drop images to watermark"
        description="Stamp text or a transparent PNG/SVG logo across one or up to 25 images."
      />

      {firstFile && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
              <Stamp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Live Watermark Preview ({firstFile.name})
            </span>
            <span className="tabular-nums">
              {position} · {opacity}% opacity
            </span>
          </div>

          <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-3 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
            <canvas
              ref={previewCanvasRef}
              aria-label={`Live watermark preview for ${firstFile.name}`}
              className="max-h-[380px] max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
          Watermark Type
        </h2>
        <div className="mt-2.5 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setKind('text')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
              kind === 'text'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Type className="h-3.5 w-3.5" aria-hidden="true" />
            Text
          </button>
          <button
            type="button"
            onClick={() => setKind('image')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
              kind === 'image'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Logo Image
          </button>
        </div>
      </div>

      {kind === 'text' ? (
        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="wm-text"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Watermark Text
            </label>
            <input
              id="wm-text"
              type="text"
              maxLength={120}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. © Your Brand"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wm-font-size"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Font Size ({fontSize}px)
              </label>
              <input
                id="wm-font-size"
                type="range"
                min={14}
                max={160}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="mt-2.5 w-full accent-indigo-600"
              />
            </div>
            <div>
              <label
                htmlFor="wm-color"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Text Color
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="wm-color"
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                />
                <span className="font-mono text-xs text-slate-600 uppercase dark:text-slate-300">
                  {colorHex}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <input
            ref={logoInputRef}
            type="file"
            accept=".png,.webp,.jpg,.jpeg,.svg"
            onChange={(e) => void handleLogoSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200"
          >
            <ImagePlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {logoFile ? 'Replace Logo Image' : 'Upload Logo Image (PNG/SVG/WebP)'}
          </button>

          {logoFile && (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50">
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                {logoFile.name}
              </span>
              <button
                type="button"
                onClick={() => setLogoFile(null)}
                aria-label="Remove logo"
                className="ml-2 text-rose-600 hover:text-rose-700 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {logoError && (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
              {logoError}
            </p>
          )}

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <label htmlFor="wm-logo-scale">Logo Width (% of image)</label>
              <span className="font-mono tabular-nums">{logoScalePercent}%</span>
            </div>
            <input
              id="wm-logo-scale"
              type="range"
              min={5}
              max={60}
              value={logoScalePercent}
              onChange={(e) => setLogoScalePercent(Number(e.target.value))}
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        </div>
      )}

      <div className="space-y-3.5 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Position
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {POSITIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => setPosition(pos.id)}
                className={`min-h-[36px] rounded-md border px-2 text-xs font-semibold transition-colors ${
                  position === pos.id
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="wm-opacity">Opacity</label>
            <span className="font-mono tabular-nums">{opacity}%</span>
          </div>
          <input
            id="wm-opacity"
            type="range"
            min={5}
            max={100}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="mt-1.5 w-full accent-indigo-600"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="wm-rotation">Rotation</label>
            <span className="font-mono tabular-nums">{rotationDegrees}°</span>
          </div>
          <input
            id="wm-rotation"
            type="range"
            min={-180}
            max={180}
            step={5}
            value={rotationDegrees}
            onChange={(e) => setRotationDegrees(Number(e.target.value))}
            className="mt-1.5 w-full accent-indigo-600"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <label htmlFor="wm-margin">Margin / Tile Spacing</label>
            <span className="font-mono tabular-nums">{marginPx}px</span>
          </div>
          <input
            id="wm-margin"
            type="range"
            min={0}
            max={160}
            step={4}
            value={marginPx}
            onChange={(e) => setMarginPx(Number(e.target.value))}
            className="mt-1.5 w-full accent-indigo-600"
          />
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <label
          htmlFor="wm-format"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output Format
        </label>
        <select
          id="wm-format"
          value={outputMime}
          onChange={(e) => setOutputMime(e.target.value as SupportedExportMime)}
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {formats.map((fmt) => (
            <option key={fmt.mime} value={fmt.mime} disabled={!fmt.supportedByBrowser}>
              {fmt.label}
              {!fmt.supportedByBrowser ? ' (Unsupported)' : ''}
            </option>
          ))}
        </select>

        {selectedFormat.supportsQuality && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <label htmlFor="wm-quality">Export Quality</label>
              <span className="font-mono tabular-nums">{quality}%</span>
            </div>
            <input
              id="wm-quality"
              type="range"
              min={50}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel={
        lifecycle.files.length > 1
          ? `Watermark ${lifecycle.files.length} Images`
          : 'Apply Watermark & Export'
      }
      primaryActionDisabled={!canProcess}
      supportsCancel={true}
      supportsZipDownload={true}
      zipFileName="tuttotools-watermarked-images.zip"
      onPrimaryAction={handleApplyWatermark}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleApplyWatermark}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
