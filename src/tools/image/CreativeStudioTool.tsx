import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, LayoutGrid, Redo2, Type, Undo2 } from 'lucide-react';
import { canvasToBlob, createManagedCanvas, releaseCanvas } from '../../services/image/imageCanvas';
import { loadImageSource } from '../../services/image/imageLoader';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

type CreativeMode = 'collage' | 'post' | 'thumbnail';
type ExportMime = 'image/png' | 'image/jpeg' | 'image/webp';
type Layout = 'balanced' | 'portrait-focus' | 'landscape-focus';
type Design = {
  headline: string; subtitle: string; background: string; gap: number; format: ExportMime;
  preset: string; layout: Layout; headlineX: number; headlineY: number; subtitleX: number; subtitleY: number;
};
type SizePreset = { label: string; width: number; height: number };

const SIZE_PRESETS: Record<string, SizePreset> = {
  square: { label: 'Instagram / Facebook square', width: 1080, height: 1080 },
  portrait: { label: 'Instagram portrait', width: 1080, height: 1350 },
  story: { label: 'Story / Reel cover', width: 1080, height: 1920 },
  landscape: { label: 'Facebook / LinkedIn landscape', width: 1200, height: 630 },
  thumbnail: { label: 'YouTube thumbnail', width: 1280, height: 720 },
};
const MAX_FILES = 12;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const INITIAL: Design = {
  headline: 'Your headline', subtitle: '', background: '#172554', gap: 16, format: 'image/png',
  preset: 'square', layout: 'balanced', headlineX: .5, headlineY: .78, subtitleX: .5, subtitleY: .88,
};

export default function CreativeStudioTool({ tool }: ToolWorkspaceProps) {
  const mode: CreativeMode = tool.slug === 'photo-collage-maker' ? 'collage' : tool.slug === 'youtube-thumbnail-maker' ? 'thumbnail' : 'post';
  const initial = { ...INITIAL, preset: mode === 'thumbnail' ? 'thumbnail' : 'square', headline: mode === 'thumbnail' ? 'YOUR BIG IDEA' : 'Your headline' };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedRef = useRef<Array<{ drawable: CanvasImageSource; dispose: () => void }>>([]);
  const dragRef = useRef<{ target: 'headline' | 'subtitle'; start: Design } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [design, setDesign] = useState<Design>(initial);
  const [past, setPast] = useState<Design[]>([]);
  const [future, setFuture] = useState<Design[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const size = SIZE_PRESETS[design.preset] ?? SIZE_PRESETS.square;

  const update = (patch: Partial<Design>) => {
    setPast((items) => [...items.slice(-29), design]);
    setFuture([]);
    setDesign((current) => ({ ...current, ...patch }));
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((items) => [design, ...items].slice(0, 30));
    setDesign(past[past.length - 1]);
    setPast((items) => items.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((items) => [...items, design].slice(-30));
    setDesign(future[0]);
    setFuture((items) => items.slice(1));
  };

  const dimensions = useMemo(() => ({ width: size.width, height: size.height }), [size.width, size.height]);

  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      loadedRef.current.forEach((item) => item.dispose());
      loadedRef.current = [];
      const { canvas: work, ctx } = createManagedCanvas(dimensions.width, dimensions.height);
      ctx.fillStyle = design.background;
      ctx.fillRect(0, 0, work.width, work.height);
      try {
        const sources = [];
        for (const file of files) {
          const loaded = await loadImageSource(file);
          if (cancelled) { loaded.dispose(); return; }
          loadedRef.current.push(loaded);
          sources.push(loaded);
        }
        if (mode === 'collage' && sources.length) {
          const cols = design.layout === 'portrait-focus' ? 2 : design.layout === 'landscape-focus' ? Math.min(3, sources.length) : Math.ceil(Math.sqrt(sources.length));
          const rows = Math.ceil(sources.length / cols);
          const cellW = (work.width - design.gap * (cols + 1)) / cols;
          const cellH = (work.height - design.gap * (rows + 1)) / rows;
          sources.forEach((source, index) => {
            const col = index % cols, row = Math.floor(index / cols);
            const x = design.gap + col * (cellW + design.gap), y = design.gap + row * (cellH + design.gap);
            const scale = Math.max(cellW / source.width, cellH / source.height);
            const sw = cellW / scale, sh = cellH / scale;
            ctx.save(); ctx.beginPath(); ctx.rect(x, y, cellW, cellH); ctx.clip();
            ctx.drawImage(source.drawable, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, x, y, cellW, cellH);
            ctx.restore();
          });
        } else if (sources.length) {
          const source = sources[0];
          const scale = Math.max(work.width / source.width, work.height / source.height);
          const sw = work.width / scale, sh = work.height / scale;
          ctx.drawImage(source.drawable, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, 0, 0, work.width, work.height);
          const shade = ctx.createLinearGradient(0, work.height * .35, 0, work.height);
          shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.72)');
          ctx.fillStyle = shade; ctx.fillRect(0, 0, work.width, work.height);
        }
        if (mode !== 'collage') {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
          ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = Math.max(6, work.width * .009);
          ctx.font = `900 ${Math.round(work.width * (mode === 'thumbnail' ? .075 : .065))}px system-ui, sans-serif`;
          ctx.fillText(design.headline.slice(0, 70), design.headlineX * work.width, design.headlineY * work.height, work.width * .9);
          if (design.subtitle.trim()) {
            ctx.shadowBlur = 5; ctx.font = `600 ${Math.round(work.width * .027)}px system-ui, sans-serif`;
            ctx.fillText(design.subtitle.slice(0, 100), design.subtitleX * work.width, design.subtitleY * work.height, work.width * .88);
          }
        }
        if (!cancelled) {
          canvas.width = work.width; canvas.height = work.height;
          const preview = canvas.getContext('2d');
          if (preview) preview.drawImage(work, 0, 0);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not render this design.');
      } finally { releaseCanvas(work); }
    };
    void render();
    return () => { cancelled = true; };
  }, [files, design, dimensions, mode]);

  useEffect(() => () => loadedRef.current.forEach((item) => item.dispose()), []);

  const addFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    setError('');
    const limit = mode === 'collage' ? MAX_FILES : 1;
    if (files.length + selected.length > limit) { setError(`Choose up to ${limit} image${limit === 1 ? '' : 's'}.`); return; }
    const invalid = selected.find((file) => !file.type.startsWith('image/') || file.size > MAX_FILE_BYTES);
    if (invalid) { setError('Choose image files no larger than 20 MB each.'); return; }
    setFiles((current) => [...current, ...selected]);
    event.target.value = '';
  };

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
  };
  const startDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'collage' || !design.headline) return;
    const p = point(event);
    const headlineNear = Math.abs(p.y - design.headlineY) < .09;
    const subtitleNear = Boolean(design.subtitle.trim()) && Math.abs(p.y - design.subtitleY) < .06;
    if (!headlineNear && !subtitleNear) return;
    const target = subtitleNear && (!headlineNear || Math.abs(p.y - design.subtitleY) < Math.abs(p.y - design.headlineY)) ? 'subtitle' : 'headline';
    dragRef.current = { target, start: design };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const moveDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = point(event);
    setDesign((current) => ({ ...current, [drag.target === 'headline' ? 'headlineX' : 'subtitleX']: p.x, [drag.target === 'headline' ? 'headlineY' : 'subtitleY']: p.y }));
  };
  const endDrag = () => {
    if (!dragRef.current) return;
    setPast((items) => [...items.slice(-29), dragRef.current!.start]);
    setFuture([]);
    dragRef.current = null;
  };

  const exportImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true); setError('');
    try {
      const blob = await canvasToBlob(canvas, design.format, .92);
      downloadBlob(blob, `${sanitizeFilename(tool.name.toLowerCase().replace(/\s+/g, '-'))}.${design.format === 'image/jpeg' ? 'jpg' : design.format.split('/')[1]}`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Export failed. Try a smaller design.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
          <ImagePlus size={18} /> Add {mode === 'collage' ? 'images' : 'image'}
          <input className="sr-only" type="file" accept="image/*" multiple={mode === 'collage'} onChange={addFiles} />
        </label>
        <span className="text-sm text-muted-foreground">{files.length} / {mode === 'collage' ? MAX_FILES : 1} images selected</span>
        <button type="button" className="min-h-11 rounded-lg border px-4 py-2 text-sm" onClick={() => setFiles([])}>Clear images</button>
        <div className="ml-auto flex gap-2">
          <button type="button" aria-label="Undo" title="Undo" disabled={!past.length} onClick={undo} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border disabled:opacity-40"><Undo2 size={18}/></button>
          <button type="button" aria-label="Redo" title="Redo" disabled={!future.length} onClick={redo} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border disabled:opacity-40"><Redo2 size={18}/></button>
        </div>
      </div>
      {mode !== 'collage' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm"><span className="flex items-center gap-2 font-medium"><Type size={16}/> Headline</span><input className="w-full rounded-lg border bg-background px-3 py-2" maxLength={70} value={design.headline} onChange={(e) => update({ headline: e.target.value })} /></label>
          <label className="space-y-1 text-sm"><span className="font-medium">Subtitle</span><input className="w-full rounded-lg border bg-background px-3 py-2" maxLength={100} value={design.subtitle} onChange={(e) => update({ subtitle: e.target.value })} placeholder="Optional supporting text" /></label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {mode !== 'collage' && <label className="flex items-center gap-2 text-sm">Canvas size <select className="min-h-11 rounded-md border bg-background px-2" value={design.preset} onChange={(e) => update({ preset: e.target.value })}>{Object.entries(SIZE_PRESETS).map(([key, value]) => <option key={key} value={key}>{value.label} · {value.width}×{value.height}</option>)}</select></label>}
        {mode === 'collage' && <label className="flex items-center gap-2 text-sm">Collage layout <select className="min-h-11 rounded-md border bg-background px-2" value={design.layout} onChange={(e) => update({ layout: e.target.value as Layout })}><option value="balanced">Balanced grid</option><option value="portrait-focus">Two-column grid</option><option value="landscape-focus">Three-column grid</option></select></label>}
        <label className="flex items-center gap-2 text-sm">Background <input type="color" value={design.background} onChange={(e) => update({ background: e.target.value })} /></label>
        {mode === 'collage' && <label className="flex items-center gap-2 text-sm">Spacing <input type="range" min="0" max="48" value={design.gap} onChange={(e) => update({ gap: Number(e.target.value) })}/><span>{design.gap}px</span></label>}
        <label className="flex items-center gap-2 text-sm">Format <select className="min-h-11 rounded-md border bg-background px-2" value={design.format} onChange={(e) => update({ format: e.target.value as ExportMime })}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>
      </div>
      <div className="rounded-xl border bg-muted/30 p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3 text-sm text-muted-foreground"><span className="flex items-center gap-2"><LayoutGrid size={16}/>{mode === 'collage' ? 'Photo collage' : 'Creative canvas'}</span><span>{dimensions.width} × {dimensions.height}</span></div>
        <div className="mx-auto max-w-3xl overflow-hidden rounded-lg shadow-sm">
          <canvas ref={canvasRef} className={`block h-auto w-full ${mode === 'collage' ? '' : 'touch-none cursor-move'}`} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />
        </div>
        {mode !== 'collage' && <p className="mt-2 text-center text-xs text-muted-foreground">Tip: touch, drag, or use your mouse to reposition the headline and subtitle on the preview.</p>}
      </div>
      {files.length === 0 && <p className="text-sm text-muted-foreground">Add images to start. You can also create a text-only design by editing the headline and subtitle. Designs are rendered on this device.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy || (mode === 'collage' ? files.length < 2 : false)} onClick={() => void exportImage()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Download size={18}/>{busy ? 'Exporting…' : 'Download design'}</button><span className="text-xs text-muted-foreground">Maximum 12 images · 20 MB each · browser-local processing</span></div>
    </div>
  );
}
