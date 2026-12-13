import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  ImagePlus,
  Play,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { downloadBlob, formatFileSize } from '../../../services/fileService';
import {
  DEFAULT_IMAGE_FILTERS,
  PHOTO_EFFECT_PRESETS,
} from '../../../services/image/imageFilters';
import {
  getSupportedExportFormats,
  type SupportedExportMime,
} from '../../../services/image/imageValidation';
import {
  DEFAULT_BATCH_JOB_CONFIG,
  formatBatchOutputName,
  processBatchImageFile,
  type BatchAspectRatio,
  type BatchImageJobConfig,
  type BatchImageOutput,
  type BatchResizeMode,
  type BatchWatermarkPosition,
} from '../../../services/image/photoBatchService';

interface BatchQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  selected: boolean;
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
  output?: BatchImageOutput;
}

export const PhotoEditorBatchPanel: React.FC = () => {
  const [items, setItems] = useState<BatchQueueItem[]>([]);
  const [config, setConfig] = useState<BatchImageJobConfig>({ ...DEFAULT_BATCH_JOB_CONFIG });
  const [activePresetId, setActivePresetId] = useState('original');
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [isDragOver, setIsDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<BatchQueueItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const supportedFormats = getSupportedExportFormats();

  // Strict memory cleanup of all Object URLs on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const created: BatchQueueItem[] = incoming.map((file, idx) => ({
      id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      selected: true,
      status: 'pending',
    }));

    setItems((prev) => [...prev, ...created]);
    setStatusMessage(`Added ${created.length} file${created.length === 1 ? '' : 's'} to batch queue.`);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearAll = () => {
    abortRef.current?.abort();
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
    setProgress({ completed: 0, total: 0 });
    setStatusMessage(null);
  };

  const toggleSelectAll = (checked: boolean) => {
    setItems((prev) => prev.map((item) => ({ ...item, selected: checked })));
  };

  const applyFilterPreset = (presetId: string) => {
    setActivePresetId(presetId);
    const preset = PHOTO_EFFECT_PRESETS.find((p) => p.id === presetId);
    setConfig((prev) => ({
      ...prev,
      filters: {
        ...DEFAULT_IMAGE_FILTERS,
        ...(preset?.values ?? {}),
      },
    }));
  };

  const runBatch = async (onlyIds?: string[]) => {
    const targets = items.filter((item) => (onlyIds ? onlyIds.includes(item.id) : item.selected));
    if (targets.length === 0) {
      setStatusMessage('Select at least one image in the queue to process.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setProgress({ completed: 0, total: targets.length });
    setStatusMessage(null);

    let succeeded = 0;
    let failed = 0;

    for (let idx = 0; idx < targets.length; idx += 1) {
      const current = targets[idx];
      if (controller.signal.aborted) break;

      setItems((prev) => prev.map((item) => (
        item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
      )));

      try {
        const output = await processBatchImageFile(current.file, config, idx, controller.signal);
        succeeded += 1;
        setItems((prev) => prev.map((item) => (
          item.id === current.id ? { ...item, status: 'done', output, error: undefined } : item
        )));
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setItems((prev) => prev.map((item) => (
            item.id === current.id ? { ...item, status: 'pending' } : item
          )));
          break;
        }
        failed += 1;
        const message = err instanceof Error ? err.message : 'Failed to process this image.';
        setItems((prev) => prev.map((item) => (
          item.id === current.id ? { ...item, status: 'error', error: message } : item
        )));
      } finally {
        setProgress({ completed: idx + 1, total: targets.length });
      }
    }

    setIsRunning(false);
    abortRef.current = null;
    if (controller.signal.aborted) {
      setStatusMessage(`Batch cancelled after ${succeeded} completed file${succeeded === 1 ? '' : 's'}.`);
    } else if (failed > 0) {
      setStatusMessage(`Completed ${succeeded} image${succeeded === 1 ? '' : 's'} with ${failed} error${failed === 1 ? '' : 's'}.`);
    } else {
      setStatusMessage(`Batch completed: ${succeeded} image${succeeded === 1 ? '' : 's'} ready for download.`);
    }
  };

  const handleDownloadZip = async () => {
    const completed = items.filter((item) => item.status === 'done' && item.output);
    if (completed.length === 0) return;

    const zip = new JSZip();
    const usedNames = new Set<string>();
    for (const item of completed) {
      if (!item.output) continue;
      let name = item.output.fileName;
      let suffix = 2;
      while (usedNames.has(name.toLowerCase())) {
        const dotIdx = item.output.fileName.lastIndexOf('.');
        name = dotIdx > 0
          ? `${item.output.fileName.slice(0, dotIdx)}-${suffix}${item.output.fileName.slice(dotIdx)}`
          : `${item.output.fileName}-${suffix}`;
        suffix += 1;
      }
      usedNames.add(name.toLowerCase());
      zip.file(name, item.output.blob);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, `tuttotools-batch-images-${Date.now()}.zip`);
  };

  const selectedCount = items.filter((i) => i.selected).length;
  const completedCount = items.filter((i) => i.status === 'done' && i.output).length;
  const allSelected = items.length > 0 && selectedCount === items.length;
  const samplePreviewName = formatBatchOutputName(
    items[0]?.file.name ?? 'photo.jpg',
    config.renamePattern,
    0,
    config.outputMime === 'image/jpeg' ? '.jpg' : config.outputMime.replace('image/', '.'),
  );

  return (
    <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
      {/* Left: Queue & Dropzone */}
      <div className="flex flex-col gap-3 lg:col-span-7">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragOver(false);
            if (event.dataTransfer.files) addFiles(event.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragOver
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
              : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/40'
          }`}
        >
          <ImagePlus className="mb-2 h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            Drop multiple images here for local batch editing
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            PNG, JPEG, WebP, AVIF, GIF, BMP, or SVG · Processed 100% in your browser
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Select batch images
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.svg"
            aria-label="Upload batch images"
            className="hidden"
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>

        {/* Queue Toolbar */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(event) => toggleSelectAll(event.target.checked)}
                className="h-3.5 w-3.5 accent-blue-600"
              />
              Select all ({selectedCount}/{items.length})
            </label>
            <div className="flex items-center gap-2">
              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleDownloadZip()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Download ZIP ({completedCount})
                </button>
              )}
              <button
                type="button"
                disabled={isRunning}
                onClick={clearAll}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:text-red-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear all
              </button>
            </div>
          </div>
        )}

        {/* Progress Bar */}
        {progress.total > 0 && (isRunning || progress.completed > 0) && (
          <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {isRunning ? 'Processing batch...' : 'Batch progress'}
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {progress.completed} / {progress.total}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{ width: `${Math.round((progress.completed / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {statusMessage && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            {statusMessage}
          </p>
        )}

        {/* Thumbnail Grid */}
        {items.length > 0 && (
          <ul aria-label="Batch image queue" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950"
              >
                <input
                  type="checkbox"
                  aria-label={`Include ${item.file.name}`}
                  checked={item.selected}
                  onChange={() => setItems((prev) => prev.map((it) => (
                    it.id === item.id ? { ...it, selected: !it.selected } : it
                  )))}
                  className="mt-1 h-3.5 w-3.5 accent-blue-600"
                />
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-14 w-14 shrink-0 rounded-md border border-slate-200 bg-slate-100 object-cover dark:border-slate-800 dark:bg-slate-900"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {item.file.name}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {formatFileSize(item.file.size)}
                    {item.output && ` → ${item.output.width}×${item.output.height} (${formatFileSize(item.output.outputBytes)})`}
                  </div>
                  {item.status === 'done' && item.output && (
                    <div className="mt-1 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Ready
                      </span>
                      <button
                        type="button"
                        onClick={() => item.output && downloadBlob(item.output.blob, item.output.fileName)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        Save
                      </button>
                    </div>
                  )}
                  {item.status === 'error' && (
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400">
                      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.error}</span>
                      <button
                        type="button"
                        onClick={() => void runBatch([item.id])}
                        className="inline-flex items-center gap-0.5 underline shrink-0"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Retry
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => removeItem(item.id)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Right: Batch Operations Config */}
      <div className="flex flex-col gap-3 lg:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Batch Operations
          </h3>

          <div className="space-y-3">
            {/* Format & Quality */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                Output Format
                <select
                  aria-label="Batch output format"
                  value={config.outputMime}
                  onChange={(event) => setConfig((prev) => ({
                    ...prev,
                    outputMime: event.target.value as SupportedExportMime,
                  }))}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {supportedFormats.map((fmt) => (
                    <option key={fmt.mime} value={fmt.mime} disabled={!fmt.supportedByBrowser}>
                      {fmt.label}{!fmt.supportedByBrowser ? ' (Unsupported)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Quality</span>
                  <span className="font-mono tabular-nums">{Math.round(config.quality * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Batch compression quality"
                  min={15}
                  max={100}
                  value={Math.round(config.quality * 100)}
                  onChange={(event) => setConfig((prev) => ({ ...prev, quality: Number(event.target.value) / 100 }))}
                  className="mt-1.5 accent-blue-600"
                />
              </label>
            </div>

            {/* Aspect Ratio Crop */}
            <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
              Center Aspect Crop
              <select
                aria-label="Batch aspect crop"
                value={config.aspectRatio}
                onChange={(event) => setConfig((prev) => ({
                  ...prev,
                  aspectRatio: event.target.value as BatchAspectRatio,
                }))}
                className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="none">No crop (preserve original aspect)</option>
                <option value="1:1">1:1 Square</option>
                <option value="4:5">4:5 Portrait</option>
                <option value="16:9">16:9 Widescreen</option>
                <option value="9:16">9:16 Vertical Story</option>
                <option value="4:3">4:3 Standard</option>
                <option value="3:2">3:2 Photo</option>
              </select>
            </label>

            {/* Resize Mode */}
            <div className="space-y-2">
              <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                Resize Mode
                <select
                  aria-label="Batch resize mode"
                  value={config.resizeMode}
                  onChange={(event) => setConfig((prev) => ({
                    ...prev,
                    resizeMode: event.target.value as BatchResizeMode,
                  }))}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="none">Keep original dimensions</option>
                  <option value="max-dimension">Fit within max longest side (px)</option>
                  <option value="percentage">Scale by percentage (%)</option>
                  <option value="exact">Exact width × height (px)</option>
                </select>
              </label>

              {config.resizeMode === 'max-dimension' && (
                <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                  Max dimension (px)
                  <input
                    type="number"
                    aria-label="Batch max dimension"
                    min={64}
                    max={8192}
                    value={config.maxDimension}
                    onChange={(event) => setConfig((prev) => ({ ...prev, maxDimension: Math.max(64, Number(event.target.value) || 64) }))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              )}

              {config.resizeMode === 'percentage' && (
                <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                  Scale ({config.percentage}%)
                  <input
                    type="range"
                    aria-label="Batch scale percentage"
                    min={10}
                    max={200}
                    value={config.percentage}
                    onChange={(event) => setConfig((prev) => ({ ...prev, percentage: Number(event.target.value) }))}
                    className="accent-blue-600"
                  />
                </label>
              )}

              {config.resizeMode === 'exact' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    aria-label="Batch exact width"
                    min={16}
                    max={8192}
                    value={config.exactWidth}
                    onChange={(event) => setConfig((prev) => ({ ...prev, exactWidth: Math.max(16, Number(event.target.value) || 16) }))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    aria-label="Batch exact height"
                    min={16}
                    max={8192}
                    value={config.exactHeight}
                    onChange={(event) => setConfig((prev) => ({ ...prev, exactHeight: Math.max(16, Number(event.target.value) || 16) }))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            {/* Batch Look Preset & Quick Adjustments */}
            <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                Look Preset
                <select
                  aria-label="Batch filter preset"
                  value={activePresetId}
                  onChange={(event) => applyFilterPreset(event.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {PHOTO_EFFECT_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'brightness', label: 'Bright' },
                    { key: 'contrast', label: 'Contrast' },
                    { key: 'saturation', label: 'Sat' },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="flex flex-col gap-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="flex justify-between">
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums">{config.filters[item.key]}</span>
                    </span>
                    <input
                      type="range"
                      aria-label={`Batch ${item.label}`}
                      min={-100}
                      max={100}
                      value={config.filters[item.key]}
                      onChange={(event) => setConfig((prev) => ({
                        ...prev,
                        filters: { ...prev.filters, [item.key]: Number(event.target.value) },
                      }))}
                      className="accent-blue-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Text Watermark */}
            <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>Text Watermark</span>
                <input
                  type="checkbox"
                  aria-label="Enable batch watermark"
                  checked={config.watermarkEnabled}
                  onChange={(event) => setConfig((prev) => ({ ...prev, watermarkEnabled: event.target.checked }))}
                  className="h-3.5 w-3.5 accent-blue-600"
                />
              </label>
              {config.watermarkEnabled && (
                <div className="space-y-2">
                  <input
                    type="text"
                    aria-label="Batch watermark text"
                    value={config.watermarkText}
                    onChange={(event) => setConfig((prev) => ({ ...prev, watermarkText: event.target.value }))}
                    placeholder="Watermark text..."
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Watermark position"
                      value={config.watermarkPosition}
                      onChange={(event) => setConfig((prev) => ({
                        ...prev,
                        watermarkPosition: event.target.value as BatchWatermarkPosition,
                      }))}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                      <option value="center">Center</option>
                    </select>
                    <label className="flex items-center justify-between rounded-md border border-slate-200 px-2 py-1 text-xs dark:border-slate-700">
                      <span>Color</span>
                      <input
                        type="color"
                        aria-label="Watermark color"
                        value={config.watermarkColor}
                        onChange={(event) => setConfig((prev) => ({ ...prev, watermarkColor: event.target.value }))}
                        className="h-5 w-7 cursor-pointer bg-transparent"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Rename Pattern */}
            <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
                Rename Pattern (<code className="font-mono text-[11px]">{'{name}'}</code>, <code className="font-mono text-[11px]">{'{index}'}</code>)
                <input
                  type="text"
                  aria-label="Batch rename pattern"
                  value={config.renamePattern}
                  onChange={(event) => setConfig((prev) => ({ ...prev, renamePattern: event.target.value }))}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                Preview: <span className="font-mono text-slate-700 dark:text-slate-300">{samplePreviewName}</span>
              </div>
            </div>

            {/* Run / Cancel */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isRunning || selectedCount === 0}
                onClick={() => void runBatch()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Process {selectedCount} selected image{selectedCount === 1 ? '' : 's'}
              </button>
              {isRunning && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
