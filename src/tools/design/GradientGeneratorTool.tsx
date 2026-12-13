import { ArrowLeftRight, Download, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { CodeExportBlock, DesignHistoryBar } from '../../components/design/DesignShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useHistoryState } from '../../hooks/useHistoryState';
import {
  buildGradientCss,
  buildGradientSvg,
  clamp,
  type GradientStop,
  type GradientType,
} from '../../services/design/colorService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

interface GradientState {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
}

const INITIAL_GRADIENT: GradientState = {
  type: 'linear',
  angle: 135,
  stops: [
    { id: 'st-1', color: '#4F46E5', position: 0 },
    { id: 'st-2', color: '#06B6D4', position: 55 },
    { id: 'st-3', color: '#10B981', position: 100 },
  ],
};

const GRADIENT_PRESETS: { name: string; state: GradientState }[] = [
  { name: 'Indigo Horizon', state: INITIAL_GRADIENT },
  {
    name: 'Sunset Coral',
    state: {
      type: 'linear',
      angle: 120,
      stops: [
        { id: 'p2-1', color: '#F97316', position: 0 },
        { id: 'p2-2', color: '#EC4899', position: 100 },
      ],
    },
  },
  {
    name: 'Midnight Slate',
    state: {
      type: 'linear',
      angle: 160,
      stops: [
        { id: 'p3-1', color: '#0F172A', position: 0 },
        { id: 'p3-2', color: '#312E81', position: 50 },
        { id: 'p3-3', color: '#1E293B', position: 100 },
      ],
    },
  },
  {
    name: 'Soft Aurora',
    state: {
      type: 'radial',
      angle: 90,
      stops: [
        { id: 'p4-1', color: '#A78BFA', position: 0 },
        { id: 'p4-2', color: '#38BDF8', position: 60 },
        { id: 'p4-3', color: '#0F172A', position: 100 },
      ],
    },
  },
];

export default function GradientGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const { state, set, undo, redo, reset, canUndo, canRedo } =
    useHistoryState<GradientState>(INITIAL_GRADIENT);
  const [exportW, setExportW] = useState(1920);
  const [exportH, setExportH] = useState(1080);
  const nextStopIdRef = useRef(10);

  const cssValue = useMemo(() => buildGradientCss(state), [state]);
  const fullCss = `background-color: ${state.stops[0]?.color ?? '#4F46E5'};\nbackground-image: ${cssValue};`;

  const addStop = () => {
    if (state.stops.length >= 8) return;
    nextStopIdRef.current += 1;
    set({
      ...state,
      stops: [
        ...state.stops,
        { id: `st-${nextStopIdRef.current}`, color: '#F59E0B', position: 50 },
      ],
    });
  };

  const updateStop = (id: string, patch: Partial<GradientStop>) => {
    set({
      ...state,
      stops: state.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const removeStop = (id: string) => {
    if (state.stops.length <= 2) return;
    set({ ...state, stops: state.stops.filter((s) => s.id !== id) });
  };

  const reverseStops = () => {
    set({
      ...state,
      stops: state.stops.map((s) => ({ ...s, position: 100 - s.position })),
    });
  };

  const handleExportSvg = () => {
    const svg = buildGradientSvg({ ...state, width: exportW, height: exportH });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'tuttotools-gradient.svg');
  };

  const handleExportPng = () => {
    const w = clamp(exportW, 64, 4096);
    const h = clamp(exportH, 64, 4096);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ordered = [...state.stops].sort((a, b) => a.position - b.position);
    let grad: CanvasGradient;

    if (state.type === 'radial') {
      grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
    } else if (state.type === 'conic' && typeof ctx.createConicGradient === 'function') {
      const startRad = ((state.angle - 90) * Math.PI) / 180;
      grad = ctx.createConicGradient(startRad, w / 2, h / 2);
    } else {
      const rad = ((state.angle - 90) * Math.PI) / 180;
      const dx = Math.cos(rad) * (w / 2);
      const dy = Math.sin(rad) * (h / 2);
      grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
    }

    for (const stop of ordered) {
      grad.addColorStop(clamp(stop.position / 100, 0, 1), stop.color);
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `tuttotools-gradient-${w}x${h}.png`);
      canvas.width = 0;
      canvas.height = 0;
    }, 'image/png');
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-5">
        <DesignHistoryBar
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
          onReset={() => reset(INITIAL_GRADIENT)}
          extraActions={
            <>
              <button
                type="button"
                onClick={reverseStops}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Reverse Stops
              </button>
              {state.type !== 'conic' && (
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export SVG
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export PNG ({exportW}×{exportH})
              </button>
            </>
          }
        />

        {/* Full-Scale Preview */}
        <div
          aria-label="Live gradient preview"
          className="h-60 w-full rounded-2xl border border-slate-200 shadow-sm sm:h-72 dark:border-slate-800"
          style={{ backgroundImage: cssValue }}
        />

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Presets:</span>
          {GRADIENT_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => set(preset.state)}
              className="inline-flex min-h-[32px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/60"
                style={{ backgroundImage: buildGradientCss(preset.state) }}
              />
              {preset.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Type, Angle & Export Size */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Gradient Type
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['linear', 'radial', 'conic'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => set({ ...state, type: t })}
                    className={`min-h-[36px] rounded-lg border text-xs font-semibold capitalize transition ${
                      state.type === t
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {state.type !== 'radial' && (
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <label htmlFor="grad-angle">Angle</label>
                  <span className="font-mono">{state.angle}°</span>
                </div>
                <input
                  id="grad-angle"
                  type="range"
                  min={0}
                  max={360}
                  value={state.angle}
                  onChange={(e) => set({ ...state, angle: Number(e.target.value) })}
                  className="mt-1 w-full accent-indigo-600"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div>
                <label htmlFor="grad-export-w" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Export Width (px)
                </label>
                <input
                  id="grad-export-w"
                  type="number"
                  min={64}
                  max={4096}
                  value={exportW}
                  onChange={(e) => setExportW(Number(e.target.value) || 1920)}
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="grad-export-h" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Export Height (px)
                </label>
                <input
                  id="grad-export-h"
                  type="number"
                  min={64}
                  max={4096}
                  value={exportH}
                  onChange={(e) => setExportH(Number(e.target.value) || 1080)}
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Multi-Stop Editor */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Color Stops ({state.stops.length}/8)
              </h2>
              <button
                type="button"
                disabled={state.stops.length >= 8}
                onClick={addStop}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Stop
              </button>
            </div>

            <div className="space-y-2.5">
              {state.stops.map((stop, idx) => (
                <div
                  key={stop.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <input
                    aria-label={`Stop ${idx + 1} color`}
                    type="color"
                    value={stop.color}
                    onChange={(e) => updateStop(stop.id, { color: e.target.value.toUpperCase() })}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                  />
                  <span className="w-16 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {stop.color}
                  </span>
                  <input
                    aria-label={`Stop ${idx + 1} position`}
                    type="range"
                    min={0}
                    max={100}
                    value={stop.position}
                    onChange={(e) => updateStop(stop.id, { position: Number(e.target.value) })}
                    className="min-w-[120px] flex-1 accent-indigo-600"
                  />
                  <span className="w-10 text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                    {stop.position}%
                  </span>
                  <button
                    type="button"
                    disabled={state.stops.length <= 2}
                    onClick={() => removeStop(stop.id)}
                    aria-label={`Remove stop ${idx + 1}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <CodeExportBlock title="CSS Gradient Code" code={fullCss} downloadFileName="gradient.css" />
      </div>
    </ToolWorkspace>
  );
}
