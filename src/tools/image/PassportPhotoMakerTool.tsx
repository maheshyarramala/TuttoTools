import {
  Download,
  Eye,
  EyeOff,
  FileDown,
  Grid,
  Move,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, sanitizeFilename } from '../../services/fileService';
import { removeBackgroundLocally } from '../../services/image/imageBackgroundRemoval';
import { SINGLE_IMAGE_VALIDATION } from '../../services/image/imageValidation';
import { validateSingleFile } from '../../services/fileValidationService';
import {
  computeSheetLayout,
  DEFAULT_PASSPORT_CONFIG,
  exportPassportPrintSheet,
  exportSinglePassportPhoto,
  getPrintSheetSpec,
  PASSPORT_BG_COLORS,
  PASSPORT_PRESETS,
  PRINT_SHEETS,
  renderPassportPhotoToCanvas,
  resolvePassportPreset,
  type PassportPhotoConfig,
  type PrintSheetSpec,
} from '../../services/image/passportPhotoService';
import type { ToolWorkspaceProps } from '../../types/tool';

interface LoadedPhoto {
  file: File;
  objectUrl: string;
  image: HTMLImageElement;
  width: number;
  height: number;
}

export default function PassportPhotoMakerTool({ tool }: ToolWorkspaceProps) {
  const { showToast } = useToast();
  const [config, setConfig] = useState<PassportPhotoConfig>(DEFAULT_PASSPORT_CONFIG);
  const [originalPhoto, setOriginalPhoto] = useState<LoadedPhoto | null>(null);
  const [cutoutPhoto, setCutoutPhoto] = useState<LoadedPhoto | null>(null);
  const [useCutout, setUseCutout] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [sheetId, setSheetId] = useState<PrintSheetSpec['id']>('4x6');
  const [singleFormat, setSingleFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [enableTargetKb, setEnableTargetKb] = useState(false);
  const [targetSizeKb, setTargetSizeKb] = useState(50);

  const [bgRemoving, setBgRemoving] = useState(false);
  const [bgStatus, setBgStatus] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragStateRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const bgAbortRef = useRef<AbortController | null>(null);

  const [customUnit, setCustomUnit] = useState<'mm' | 'in'>('mm');

  const activePhoto = useCutout && cutoutPhoto ? cutoutPhoto : originalPhoto;
  const preset = useMemo(
    () =>
      resolvePassportPreset({
        presetId: config.presetId,
        customWidthMm: config.customWidthMm,
        customHeightMm: config.customHeightMm,
      }),
    [config.presetId, config.customWidthMm, config.customHeightMm],
  );
  const sheetSpec = useMemo(() => getPrintSheetSpec(sheetId), [sheetId]);
  const sheetLayout = useMemo(() => computeSheetLayout(sheetSpec, preset), [sheetSpec, preset]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      bgAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (originalPhoto?.objectUrl) URL.revokeObjectURL(originalPhoto.objectUrl);
    };
  }, [originalPhoto]);

  useEffect(() => {
    return () => {
      if (cutoutPhoto?.objectUrl) URL.revokeObjectURL(cutoutPhoto.objectUrl);
    };
  }, [cutoutPhoto]);

  // Re-render live preview canvas whenever source or framing config changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !activePhoto) return;
    renderPassportPhotoToCanvas(
      canvas,
      activePhoto.image,
      activePhoto.width,
      activePhoto.height,
      config,
      showGuide,
    );
  }, [activePhoto, config, showGuide]);

  const loadBlobAsPhoto = async (blob: Blob, name: string): Promise<LoadedPhoto> => {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not decode this image file.'));
        img.src = objectUrl;
      });
      return {
        file: blob instanceof File ? blob : new File([blob], name, { type: blob.type || 'image/png' }),
        objectUrl,
        image,
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  };

  const handleSelectFile = async (file?: File) => {
    if (!file) return;
    setErrorMsg(null);
    const validation = await validateSingleFile(file, SINGLE_IMAGE_VALIDATION);
    if (!validation.valid) {
      setErrorMsg(validation.errors[0]?.message ?? 'Please upload a valid PNG, JPEG, or WebP portrait photo.');
      return;
    }
    try {
      const loaded = await loadBlobAsPhoto(file, file.name);
      setOriginalPhoto(loaded);
      setCutoutPhoto(null);
      setUseCutout(false);
      setConfig((prev) => ({
        ...prev,
        zoom: 1.05,
        offsetX: 0,
        offsetY: 0,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveBackground = async () => {
    if (!originalPhoto) return;
    if (cutoutPhoto) {
      setUseCutout((prev) => !prev);
      return;
    }

    const controller = new AbortController();
    bgAbortRef.current = controller;
    setBgRemoving(true);
    setErrorMsg(null);
    setBgStatus('Loading local AI background remover...');

    try {
      const result = await removeBackgroundLocally(originalPhoto.file, {
        model: 'isnet_quint8',
        signal: controller.signal,
        onProgress: (p) => setBgStatus(p.message),
      });
      const loadedCutout = await loadBlobAsPhoto(result.blob, 'passport-cutout.png');
      setCutoutPhoto(loadedCutout);
      setUseCutout(true);
      showToast({
        title: 'Background removed locally',
        description: 'Pick white, light blue, or gray background color to complete your passport photo.',
        variant: 'success',
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMsg(err instanceof Error ? err.message : 'Local background removal failed.');
      }
    } finally {
      setBgRemoving(false);
      setBgStatus(null);
      bgAbortRef.current = null;
    }
  };

  const handleDownloadSingle = async () => {
    if (!activePhoto) return;
    setExporting('single');
    setErrorMsg(null);
    try {
      const result = await exportSinglePassportPhoto(
        activePhoto.image,
        activePhoto.width,
        activePhoto.height,
        config,
        {
          format: singleFormat,
          targetSizeKb: enableTargetKb && singleFormat === 'image/jpeg' ? targetSizeKb : undefined,
        },
      );
      const base = sanitizeFilename(originalPhoto?.file.name.replace(/\.[^.]+$/, '') ?? 'passport', 'passport');
      const fileName = `${base}-${preset.id}${result.extension}`;
      downloadBlob(result.blob, fileName);
      showToast({
        title: 'Digital passport photo saved',
        description: `${fileName} (${result.width}×${result.height}px · ${formatFileSize(result.sizeBytes)})`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not export single passport photo.');
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadSheet = async (type: 'jpeg' | 'pdf') => {
    if (!activePhoto) return;
    setExporting(`sheet-${type}`);
    setErrorMsg(null);
    try {
      const result = await exportPassportPrintSheet(
        activePhoto.image,
        activePhoto.width,
        activePhoto.height,
        config,
        sheetId,
        type,
      );
      const base = sanitizeFilename(originalPhoto?.file.name.replace(/\.[^.]+$/, '') ?? 'passport', 'passport');
      const fileName = `${base}-${preset.id}-${sheetId}-sheet${result.extension}`;
      downloadBlob(result.blob, fileName);
      showToast({
        title: `Printable ${sheetSpec.label} ready`,
        description: `Saved ${fileName} with ${result.count} passport copies at 300 DPI.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not build printable photo sheet.');
    } finally {
      setExporting(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePhoto) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: config.offsetX,
      origY: config.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragStateRef.current.startX) / Math.max(1, rect.width)) * 100;
    const dyPct = ((e.clientY - dragStateRef.current.startY) / Math.max(1, rect.height)) * 100;
    setConfig((prev) => ({
      ...prev,
      offsetX: Math.max(-50, Math.min(50, Math.round((dragStateRef.current!.origX + dxPct) * 10) / 10)),
      offsetY: Math.max(-50, Math.min(50, Math.round((dragStateRef.current!.origY + dyPct) * 10) / 10)),
    }));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleReset = () => {
    bgAbortRef.current?.abort();
    setOriginalPhoto(null);
    setCutoutPhoto(null);
    setUseCutout(false);
    setConfig(DEFAULT_PASSPORT_CONFIG);
    setErrorMsg(null);
    setBgStatus(null);
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={handleReset}
      workspaceOverride={
        <div className="space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Interactive Framing Canvas & Print Sheet Preview */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                      Live Biometric Crop Preview
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {preset.label} · {preset.physicalLabel} ({preset.widthPx} × {preset.heightPx} px @ 300 DPI)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowGuide((v) => !v)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {showGuide ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      {showGuide ? 'Hide Guide' : 'Show Guide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {originalPhoto ? 'Change Photo' : 'Upload Portrait'}
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      aria-label="Upload portrait photo"
                      className="hidden"
                      onChange={(e) => void handleSelectFile(e.target.files?.[0])}
                    />
                  </div>
                </div>

                {activePhoto ? (
                  <div className="flex flex-col items-center">
                    <div className="relative max-w-full rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-4 dark:border-slate-700 dark:bg-slate-950">
                      <canvas
                        ref={previewCanvasRef}
                        aria-label="Passport photo live preview canvas"
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="max-h-[360px] max-w-full w-auto cursor-grab touch-none rounded border border-slate-300 shadow-sm active:cursor-grabbing dark:border-slate-600"
                      />
                    </div>
                    <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Move className="h-3.5 w-3.5" />
                      Drag photo to center face inside the oval and align eyes with the green line.
                    </p>

                    {/* Framing Sliders */}
                    <div className="mt-4 grid w-full grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                      <label className="block space-y-1">
                        <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span>Zoom</span>
                          <span className="font-mono">{Math.round(config.zoom * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Photo zoom"
                          min={0.75}
                          max={2.6}
                          step={0.02}
                          value={config.zoom}
                          onChange={(e) => setConfig((p) => ({ ...p, zoom: Number(e.target.value) }))}
                          className="w-full accent-indigo-600"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span>Vertical Position</span>
                          <span className="font-mono">{config.offsetY}%</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Vertical position"
                          min={-40}
                          max={40}
                          step={1}
                          value={config.offsetY}
                          onChange={(e) => setConfig((p) => ({ ...p, offsetY: Number(e.target.value) }))}
                          className="w-full accent-indigo-600"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span>Brightness</span>
                          <span className="font-mono">{config.brightness}%</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Photo brightness"
                          min={75}
                          max={130}
                          step={1}
                          value={config.brightness}
                          onChange={(e) => setConfig((p) => ({ ...p, brightness: Number(e.target.value) }))}
                          className="w-full accent-indigo-600"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                          <span>Contrast</span>
                          <span className="font-mono">{config.contrast}%</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Photo contrast"
                          min={75}
                          max={130}
                          step={1}
                          value={config.contrast}
                          onChange={(e) => setConfig((p) => ({ ...p, contrast: Number(e.target.value) }))}
                          className="w-full accent-indigo-600"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleSelectFile(e.dataTransfer.files[0]);
                    }}
                    className="flex min-h-[300px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center transition hover:border-indigo-500 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-indigo-400"
                  >
                    <Upload className="h-9 w-9 text-indigo-600 dark:text-indigo-400" />
                    <span className="mt-3 font-display text-sm font-bold text-slate-900 dark:text-white">
                      Drop a portrait photo or click to upload
                    </span>
                    <span className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      Supports JPG, PNG, and WebP. Processed 100% locally—your ID photo never leaves this device.
                    </span>
                  </button>
                )}
              </div>

              {/* Printable Sheet Summary Visual */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Grid className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                      Printable Multi-Photo Sheet ({sheetLayout.count} copies)
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {sheetLayout.cols} × {sheetLayout.rows} grid on {sheetSpec.label}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {PRINT_SHEETS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSheetId(s.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        sheetId === s.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.showCutGuides}
                      onChange={(e) => setConfig((p) => ({ ...p, showCutGuides: e.target.checked }))}
                      className="rounded accent-indigo-600"
                    />
                    Dashed cut lines
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.showBorder}
                      onChange={(e) => setConfig((p) => ({ ...p, showBorder: e.target.checked }))}
                      className="rounded accent-indigo-600"
                    />
                    Thin photo borders
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!activePhoto || exporting !== null}
                    onClick={() => void handleDownloadSheet('jpeg')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Download className="h-4 w-4" />
                    {exporting === 'sheet-jpeg'
                      ? 'Building Sheet...'
                      : `Download ${sheetSpec.id.toUpperCase()} JPG (${sheetLayout.count} photos)`}
                  </button>
                  <button
                    type="button"
                    disabled={!activePhoto || exporting !== null}
                    onClick={() => void handleDownloadSheet('pdf')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                  >
                    <FileDown className="h-4 w-4" />
                    {exporting === 'sheet-pdf' ? 'Building PDF...' : 'Download Print PDF'}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Presets, Background Replacement, Single Photo Export */}
            <div className="space-y-5 lg:col-span-5">
              {/* Official Country / Document Presets + Custom Dimensions */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  1. Choose Country Preset or Custom Size
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PASSPORT_PRESETS.map((item) => {
                    const active = item.id === config.presetId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setConfig((p) => ({
                            ...p,
                            presetId: item.id,
                            backgroundHex: item.recommendedBg,
                          }))
                        }
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold">{item.label}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.region}
                          </span>
                        </span>
                        <span className="mt-0.5 block font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {item.physicalLabel} ({item.widthPx}×{item.heightPx} px)
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, presetId: 'custom' }))}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      config.presetId === 'custom'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold">Custom Dimensions</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Custom
                      </span>
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Set any mm or inch ID size
                    </span>
                  </button>
                </div>

                {config.presetId === 'custom' && (
                  <div className="mt-3 space-y-2.5 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Custom Photo Dimensions (300 DPI)
                      </span>
                      <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900">
                        {(['mm', 'in'] as const).map((unit) => (
                          <button
                            key={unit}
                            type="button"
                            onClick={() => setCustomUnit(unit)}
                            className={`rounded px-2 py-0.5 ${
                              customUnit === unit
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {unit}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="passport-custom-width"
                          className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Width ({customUnit})
                        </label>
                        <input
                          id="passport-custom-width"
                          type="number"
                          min={customUnit === 'in' ? 0.6 : 15}
                          max={customUnit === 'in' ? 5.9 : 150}
                          step={customUnit === 'in' ? 0.1 : 1}
                          value={
                            customUnit === 'in'
                              ? Math.round(((config.customWidthMm ?? 35) / 25.4) * 100) / 100
                              : Math.round((config.customWidthMm ?? 35) * 10) / 10
                          }
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) return;
                            const mm = customUnit === 'in' ? raw * 25.4 : raw;
                            setConfig((p) => ({
                              ...p,
                              customWidthMm: Math.max(15, Math.min(150, mm)),
                            }));
                          }}
                          className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="passport-custom-height"
                          className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Height ({customUnit})
                        </label>
                        <input
                          id="passport-custom-height"
                          type="number"
                          min={customUnit === 'in' ? 0.6 : 15}
                          max={customUnit === 'in' ? 5.9 : 150}
                          step={customUnit === 'in' ? 0.1 : 1}
                          value={
                            customUnit === 'in'
                              ? Math.round(((config.customHeightMm ?? 45) / 25.4) * 100) / 100
                              : Math.round((config.customHeightMm ?? 45) * 10) / 10
                          }
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) return;
                            const mm = customUnit === 'in' ? raw * 25.4 : raw;
                            setConfig((p) => ({
                              ...p,
                              customHeightMm: Math.max(15, Math.min(150, mm)),
                            }));
                          }}
                          className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {preset.notes}
                </p>
              </div>

              {/* Background Removal & Solid Fill */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  2. Background Color &amp; AI Cutout
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Remove busy room backgrounds locally in your browser and replace with official white, light blue, or gray.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!originalPhoto || bgRemoving}
                    onClick={() => void handleRemoveBackground()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {bgRemoving
                      ? 'Removing Background...'
                      : cutoutPhoto
                        ? useCutout
                          ? 'Switch to Original Photo'
                          : 'Use AI Cutout'
                        : 'AI Remove Background'}
                  </button>

                  <button
                    type="button"
                    disabled={!originalPhoto}
                    onClick={() =>
                      setConfig((p) => ({
                        ...p,
                        zoom: 1.05,
                        offsetX: 0,
                        offsetY: 0,
                        brightness: 100,
                        contrast: 100,
                      }))
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Framing
                  </button>
                </div>

                {bgStatus && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    {bgStatus}
                  </p>
                )}

                <div className="mt-4">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Background Fill Color
                  </span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {PASSPORT_BG_COLORS.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, backgroundHex: swatch.hex }))}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                          config.backgroundHex.toUpperCase() === swatch.hex
                            ? 'border-indigo-600 ring-1 ring-indigo-500 text-slate-950 dark:text-white'
                            : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-slate-300"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        {swatch.label}
                      </button>
                    ))}
                    <input
                      type="color"
                      aria-label="Custom background color"
                      value={config.backgroundHex}
                      onChange={(e) => setConfig((p) => ({ ...p, backgroundHex: e.target.value }))}
                      className="h-8 w-9 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>

              {/* Single Digital Photo Export */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  3. Download Digital Photo (Online Portals)
                </h2>
                <div className="mt-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSingleFormat('image/jpeg')}
                      className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${
                        singleFormat === 'image/jpeg'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-100'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      JPEG (Best for forms)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSingleFormat('image/png');
                        setEnableTargetKb(false);
                      }}
                      className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${
                        singleFormat === 'image/png'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-100'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      PNG (Lossless)
                    </button>
                  </div>

                  {singleFormat === 'image/jpeg' && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={enableTargetKb}
                          onChange={(e) => setEnableTargetKb(e.target.checked)}
                          className="rounded accent-indigo-600"
                        />
                        Limit file size for govt / exam portals
                      </label>
                      {enableTargetKb && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {[20, 50, 100, 200].map((kb) => (
                            <button
                              key={kb}
                              type="button"
                              onClick={() => setTargetSizeKb(kb)}
                              className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                                targetSizeKb === kb
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              ≤ {kb} KB
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!activePhoto || exporting !== null}
                    onClick={() => void handleDownloadSingle()}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Download className="h-4 w-4" />
                    {exporting === 'single'
                      ? 'Exporting Photo...'
                      : `Download Single Photo (${preset.widthPx}×${preset.heightPx}px)`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}
