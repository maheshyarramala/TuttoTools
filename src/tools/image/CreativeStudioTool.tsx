import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, LayoutGrid, Type } from 'lucide-react';
import { canvasToBlob, createManagedCanvas, releaseCanvas } from '../../services/image/imageCanvas';
import { loadImageSource } from '../../services/image/imageLoader';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

type CreativeMode = 'collage' | 'post' | 'thumbnail';
type ExportMime = 'image/png' | 'image/jpeg' | 'image/webp';

const PRESETS: Record<CreativeMode, { label: string; width: number; height: number }> = {
  collage: { label: 'Square collage', width: 1600, height: 1600 },
  post: { label: 'Instagram post', width: 1080, height: 1080 },
  thumbnail: { label: 'YouTube thumbnail', width: 1280, height: 720 },
};
const MAX_FILES = 12;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export default function CreativeStudioTool({ tool }: ToolWorkspaceProps) {
  const mode: CreativeMode = tool.slug === 'photo-collage-maker' ? 'collage' : tool.slug === 'youtube-thumbnail-maker' ? 'thumbnail' : 'post';
  const preset = PRESETS[mode];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedRef = useRef<Array<{ drawable: CanvasImageSource; dispose: () => void }>>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [headline, setHeadline] = useState(mode === 'thumbnail' ? 'YOUR BIG IDEA' : 'Your headline');
  const [subtitle, setSubtitle] = useState('');
  const [background, setBackground] = useState('#172554');
  const [gap, setGap] = useState(16);
  const [format, setFormat] = useState<ExportMime>('image/png');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dimensions = useMemo(() => preset, [preset.width, preset.height]);

  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      loadedRef.current.forEach((item) => item.dispose());
      loadedRef.current = [];
      const { canvas: work, ctx } = createManagedCanvas(dimensions.width, dimensions.height);
      ctx.fillStyle = background;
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
          const cols = Math.ceil(Math.sqrt(sources.length));
          const rows = Math.ceil(sources.length / cols);
          const cellW = (work.width - gap * (cols + 1)) / cols;
          const cellH = (work.height - gap * (rows + 1)) / rows;
          sources.forEach((source, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = gap + col * (cellW + gap);
            const y = gap + row * (cellH + gap);
            const scale = Math.max(cellW / source.width, cellH / source.height);
            const sw = cellW / scale, sh = cellH / scale;
            ctx.save();
            ctx.beginPath(); ctx.rect(x, y, cellW, cellH); ctx.clip();
            ctx.drawImage(source.drawable, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, x, y, cellW, cellH);
            ctx.restore();
          });
        } else if (sources.length) {
          const source = sources[0];
          const scale = Math.max(work.width / source.width, work.height / source.height);
          const sw = work.width / scale, sh = work.height / scale;
          ctx.drawImage(source.drawable, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, 0, 0, work.width, work.height);
          if (mode === 'thumbnail') {
            const shade = ctx.createLinearGradient(0, work.height * .35, 0, work.height);
            shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.78)');
            ctx.fillStyle = shade; ctx.fillRect(0, 0, work.width, work.height);
          }
        }
        if (mode !== 'collage') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 12;
          ctx.font = `900 ${Math.round(work.width * (mode === 'thumbnail' ? .075 : .065))}px system-ui, sans-serif`;
          ctx.fillText(headline.slice(0, 70), work.width / 2, work.height * (mode === 'thumbnail' ? .78 : .78), work.width * .9);
          if (subtitle.trim()) {
            ctx.shadowBlur = 5;
            ctx.font = `600 ${Math.round(work.width * .027)}px system-ui, sans-serif`;
            ctx.fillText(subtitle.slice(0, 100), work.width / 2, work.height * .88, work.width * .88);
          }
        }
        if (!cancelled) {
          canvas.width = work.width; canvas.height = work.height;
          const preview = canvas.getContext('2d');
          if (preview) preview.drawImage(work, 0, 0);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not render this design.');
      } finally {
        releaseCanvas(work);
      }
    };
    void render();
    return () => { cancelled = true; };
  }, [files, headline, subtitle, background, gap, dimensions, mode]);

  useEffect(() => () => loadedRef.current.forEach((item) => item.dispose()), []);

  const addFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    setError('');
    if (files.length + selected.length > MAX_FILES) { setError(`Choose up to ${MAX_FILES} images.`); return; }
    const invalid = selected.find((file) => !file.type.startsWith('image/') || file.size > MAX_FILE_BYTES);
    if (invalid) { setError('Choose image files no larger than 20 MB each.'); return; }
    setFiles((current) => [...current, ...selected]);
    event.target.value = '';
  };

  const exportImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true); setError('');
    try {
      const blob = await canvasToBlob(canvas, format, .92);
      downloadBlob(blob, `${sanitizeFilename(tool.name.toLowerCase().replace(/\s+/g, '-'))}.${format === 'image/jpeg' ? 'jpg' : format.split('/')[1]}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Try a smaller design.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
          <ImagePlus size={18} /> Add images
          <input className="sr-only" type="file" accept="image/*" multiple={mode === 'collage'} onChange={addFiles} />
        </label>
        <span className="text-sm text-muted-foreground">{files.length} / {mode === 'collage' ? MAX_FILES : 1} images selected</span>
        <button type="button" className="min-h-11 rounded-lg border px-4 py-2 text-sm" onClick={() => setFiles([])}>Clear images</button>
      </div>
      {mode !== 'collage' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm"><span className="flex items-center gap-2 font-medium"><Type size={16}/> Headline</span><input className="w-full rounded-lg border bg-background px-3 py-2" maxLength={70} value={headline} onChange={(e) => setHeadline(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span className="font-medium">Subtitle</span><input className="w-full rounded-lg border bg-background px-3 py-2" maxLength={100} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Optional supporting text" /></label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">Background <input type="color" value={background} onChange={(e) => setBackground(e.target.value)} /></label>
        {mode === 'collage' && <label className="flex items-center gap-2 text-sm">Spacing <input type="range" min="0" max="48" value={gap} onChange={(e) => setGap(Number(e.target.value))}/><span>{gap}px</span></label>}
        <label className="flex items-center gap-2 text-sm">Format <select className="rounded-md border bg-background px-2 py-2" value={format} onChange={(e) => setFormat(e.target.value as ExportMime)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>
      </div>
      <div className="rounded-xl border bg-muted/30 p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground"><span className="flex items-center gap-2"><LayoutGrid size={16}/>{preset.label}</span><span>{preset.width} × {preset.height}</span></div>
        <div className="mx-auto max-w-3xl overflow-hidden rounded-lg shadow-sm"><canvas ref={canvasRef} className="block h-auto w-full" /></div>
      </div>
      {files.length === 0 && <p className="text-sm text-muted-foreground">Add images to start. Designs are rendered and exported on this device.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy || (mode === 'collage' ? files.length < 2 : files.length < 1)} onClick={() => void exportImage()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Download size={18}/>{busy ? 'Exporting…' : 'Download design'}</button><span className="text-xs text-muted-foreground">Maximum 12 images · 20 MB each · browser-local processing</span></div>
    </div>
  );
}
