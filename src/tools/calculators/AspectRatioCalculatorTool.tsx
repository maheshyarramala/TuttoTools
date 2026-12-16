import { Check, Copy, Lock, Maximize2, Unlock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  analyzeAspectRatio,
  ASPECT_RATIO_PRESETS,
  scaleFromHeight,
  scaleFromWidth,
} from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

const STANDARD_TARGETS = [
  { label: '720p HD', w: 1280 },
  { label: '1080p Full HD', w: 1920 },
  { label: '1440p QHD', w: 2560 },
  { label: '4K UHD', w: 3840 },
  { label: 'Social Card (1200w)', w: 1200 },
  { label: 'Mobile (1080w)', w: 1080 },
];

export default function AspectRatioCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [width, setWidth] = useState('1920');
  const [height, setHeight] = useState('1080');
  const [lockRatio, setLockRatio] = useState(true);
  const [lockedW, setLockedW] = useState(16);
  const [lockedH, setLockedH] = useState(9);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const analysis = useMemo(
    () => analyzeAspectRatio(Number(width), Number(height)),
    [width, height],
  );

  const handleWidthChange = (nextWStr: string) => {
    setWidth(nextWStr);
    const nw = Number(nextWStr);
    if (lockRatio && Number.isFinite(nw) && nw > 0) {
      const scaledH = scaleFromWidth(nw, lockedW, lockedH);
      if (Number.isFinite(scaledH)) {
        setHeight(String(Math.round(scaledH * 100) / 100));
      }
    } else if (!lockRatio && Number.isFinite(nw) && nw > 0 && Number(height) > 0) {
      const next = analyzeAspectRatio(nw, Number(height));
      if (next.valid) {
        setLockedW(next.ratioW);
        setLockedH(next.ratioH);
      }
    }
  };

  const handleHeightChange = (nextHStr: string) => {
    setHeight(nextHStr);
    const nh = Number(nextHStr);
    if (lockRatio && Number.isFinite(nh) && nh > 0) {
      const scaledW = scaleFromHeight(nh, lockedW, lockedH);
      if (Number.isFinite(scaledW)) {
        setWidth(String(Math.round(scaledW * 100) / 100));
      }
    } else if (!lockRatio && Number.isFinite(nh) && nh > 0 && Number(width) > 0) {
      const next = analyzeAspectRatio(Number(width), nh);
      if (next.valid) {
        setLockedW(next.ratioW);
        setLockedH(next.ratioH);
      }
    }
  };

  const applyPreset = (pw: number, ph: number) => {
    setLockedW(pw);
    setLockedH(ph);
    setLockRatio(true);
    const curW = Number(width) > 0 ? Number(width) : 1920;
    setWidth(String(curW));
    setHeight(String(Math.round(scaleFromWidth(curW, pw, ph))));
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const previewStyleRatio = analysis.valid
    ? Math.max(0.25, Math.min(4, analysis.decimalRatio))
    : 16 / 9;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setWidth('1920');
        setHeight('1080');
        setLockRatio(true);
        setLockedW(16);
        setLockedH(9);
      }}
    >
      <div className="space-y-4">
        {/* Preset Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Presets:</span>
          {ASPECT_RATIO_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.w, p.h)}
              className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                lockedW === p.w && lockedH === p.h
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {p.id}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Dimensions & Lock Controls */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  Dimensions (px / units)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextLock = !lockRatio;
                    setLockRatio(nextLock);
                    if (nextLock && analysis.valid) {
                      setLockedW(analysis.ratioW);
                      setLockedH(analysis.ratioH);
                    }
                  }}
                  aria-pressed={lockRatio}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    lockRatio
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {lockRatio ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  {lockRatio ? `Ratio Locked (${lockedW}:${lockedH})` : 'Free Resize'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ar-width" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Width
                  </label>
                  <input
                    id="ar-width"
                    type="number"
                    min="1"
                    step="any"
                    value={width}
                    onChange={(e) => handleWidthChange(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ar-height" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Height
                  </label>
                  <input
                    id="ar-height"
                    type="number"
                    min="1"
                    step="any"
                    value={height}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {analysis.valid ? (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                    <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                      Exact Ratio
                    </p>
                    <p data-testid="ar-exact-ratio" className="mt-0.5 font-mono text-xl font-extrabold text-blue-950 dark:text-white">
                      {analysis.ratioW}:{analysis.ratioH}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                      Decimal / Format
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-zinc-900 dark:text-white">
                      {analysis.decimalRatio.toFixed(3)}:1
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                      {analysis.orientation} · {analysis.megapixels.toFixed(2)} MP
                    </p>
                  </div>
                </div>
              ) : (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {analysis.error}
                </p>
              )}

              {analysis.valid && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 py-2 font-mono text-xs dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="truncate text-zinc-700 dark:text-slate-200">
                    aspect-ratio: {analysis.cssAspectRatio};
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('css', `aspect-ratio: ${analysis.cssAspectRatio};`)}
                    className="inline-flex shrink-0 items-center gap-1 font-sans font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {copiedId === 'css' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === 'css' ? 'Copied' : 'Copy CSS'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Visual Frame Preview + Scaled Resolutions */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  <Maximize2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Live Frame Preview
                </span>
                {analysis.valid && (
                  <span className="text-zinc-500 dark:text-slate-400">
                    Nearest standard: <strong className="text-zinc-800 dark:text-slate-200">{analysis.nearestPreset.label}</strong>
                  </span>
                )}
              </div>

              <div className="flex min-h-[190px] items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-[#FAFAF8] p-5 dark:border-slate-700 dark:bg-slate-950/40">
                <div
                  className="flex items-center justify-center rounded-lg border-2 border-blue-600 bg-blue-600/10 p-3 text-center font-mono text-xs font-bold text-blue-900 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-200"
                  style={{
                    width: previewStyleRatio >= 1 ? '220px' : `${Math.round(140 * previewStyleRatio)}px`,
                    height: previewStyleRatio >= 1 ? `${Math.round(220 / previewStyleRatio)}px` : '140px',
                    maxWidth: '100%',
                  }}
                >
                  {analysis.valid ? `${width} × ${height} (${analysis.ratioW}:${analysis.ratioH})` : '—'}
                </div>
              </div>
            </div>

            {analysis.valid && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  Scaled Sizes at {analysis.ratioW}:{analysis.ratioH}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {STANDARD_TARGETS.map((target) => {
                    const scaledH = Math.round(scaleFromWidth(target.w, analysis.ratioW, analysis.ratioH));
                    const dimText = `${target.w} × ${scaledH}`;
                    return (
                      <button
                        key={target.label}
                        type="button"
                        onClick={() => {
                          setWidth(String(target.w));
                          setHeight(String(scaledH));
                        }}
                        className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-blue-700"
                      >
                        <p className="text-[11px] text-zinc-500 dark:text-slate-400">{target.label}</p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-zinc-900 dark:text-white">
                          {dimText} px
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
