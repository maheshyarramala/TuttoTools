import { Download, Lock, RefreshCw, Unlock } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  CodeExportBlock,
  CopyTokenButton,
  DesignHistoryBar,
} from '../../components/design/DesignShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useHistoryState } from '../../hooks/useHistoryState';
import {
  buildPaletteSvg,
  evaluateWcagContrast,
  generateHarmonyPalette,
  hslaToRgba,
  parseColorString,
  relativeLuminance,
  rgbaToHex,
  type PaletteHarmonyRule,
} from '../../services/design/colorService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

interface PaletteSwatch {
  id: string;
  name: string;
  hex: string;
  locked: boolean;
}

const HARMONY_RULES: { id: PaletteHarmonyRule; label: string }[] = [
  { id: 'complementary', label: 'Complementary' },
  { id: 'analogous', label: 'Analogous' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'split-complementary', label: 'Split-Comp' },
  { id: 'tetradic', label: 'Tetradic' },
  { id: 'monochrome', label: 'Monochrome' },
];

const INITIAL_SWATCHES: PaletteSwatch[] = generateHarmonyPalette('#4F46E5', 'analogous').map(
  (hex, idx) => ({
    id: `sw-${idx + 1}`,
    name: `Color ${idx + 1}`,
    hex,
    locked: false,
  }),
);

export default function ColorPaletteGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [seedColor, setSeedColor] = useState('#4F46E5');
  const [rule, setRule] = useState<PaletteHarmonyRule>('analogous');
  const [exportFormat, setExportFormat] = useState<'css' | 'json' | 'w3c' | 'tailwind'>('css');
  const shuffleStepRef = useRef(0);

  const { state: swatches, set: setSwatches, undo, redo, reset, canUndo, canRedo } =
    useHistoryState<PaletteSwatch[]>(INITIAL_SWATCHES);

  const applyHarmony = (nextSeed: string, nextRule: PaletteHarmonyRule) => {
    const generated = generateHarmonyPalette(nextSeed, nextRule);
    setSwatches((prev) =>
      prev.map((sw, idx) => (sw.locked ? sw : { ...sw, hex: generated[idx] ?? sw.hex })),
    );
  };

  const handleShuffle = () => {
    shuffleStepRef.current += 1;
    // Deterministic golden-angle hue step so every shuffle produces a fresh balanced palette
    const hue = (shuffleStepRef.current * 137 + 42) % 360;
    const nextSeed = rgbaToHex(hslaToRgba({ h: hue, s: 72, l: 52, a: 1 }));
    setSeedColor(nextSeed);
    applyHarmony(nextSeed, rule);
  };

  const toggleLock = (id: string) => {
    setSwatches((prev) => prev.map((sw) => (sw.id === id ? { ...sw, locked: !sw.locked } : sw)));
  };

  const updateSwatchHex = (id: string, hex: string) => {
    setSwatches((prev) =>
      prev.map((sw) => (sw.id === id ? { ...sw, hex: hex.toUpperCase() } : sw)),
    );
  };

  const exportCode = useMemo(() => {
    if (exportFormat === 'json') {
      const obj = Object.fromEntries(
        swatches.map((s, idx) => [`color-${idx + 1}`, { name: s.name, hex: s.hex }]),
      );
      return JSON.stringify(obj, null, 2);
    }
    if (exportFormat === 'w3c') {
      const tokens = {
        color: Object.fromEntries(
          swatches.map((s, idx) => [
            `palette-${idx + 1}`,
            { $value: s.hex, $type: 'color', $description: s.name },
          ]),
        ),
      };
      return JSON.stringify(tokens, null, 2);
    }
    if (exportFormat === 'tailwind') {
      const vars = swatches
        .map((s, idx) => `  --color-brand-${(idx + 1) * 100}: ${s.hex}; /* ${s.name} */`)
        .join('\n');
      return `@theme {\n${vars}\n}`;
    }
    const vars = swatches.map((s, idx) => `  --palette-${idx + 1}: ${s.hex}; /* ${s.name} */`).join('\n');
    return `:root {\n${vars}\n}`;
  }, [swatches, exportFormat]);

  const primarySwatch = swatches[0]?.hex ?? '#4F46E5';
  const accentSwatch = swatches[2]?.hex ?? swatches[1]?.hex ?? '#0EA5E9';
  const primaryRgb = parseColorString(primarySwatch) ?? { r: 79, g: 70, b: 229, a: 1 };
  const primaryFg = relativeLuminance(primaryRgb) > 0.42 ? '#0F172A' : '#FFFFFF';

  const handleExportSvg = () => {
    const svg = buildPaletteSvg(swatches.map((s) => ({ name: s.name, hex: s.hex })));
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'tuttotools-palette.svg');
  };

  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colW = canvas.width / swatches.length;
    swatches.forEach((sw, idx) => {
      const rgb = parseColorString(sw.hex) ?? { r: 0, g: 0, b: 0, a: 1 };
      const fg = relativeLuminance(rgb) > 0.45 ? '#0F172A' : '#FFFFFF';
      ctx.fillStyle = sw.hex;
      ctx.fillRect(Math.floor(idx * colW), 0, Math.ceil(colW), canvas.height);
      ctx.fillStyle = fg;
      ctx.font = 'bold 34px monospace';
      ctx.fillText(sw.hex, idx * colW + 28, canvas.height - 86);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(sw.name, idx * colW + 28, canvas.height - 48);
    });

    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'tuttotools-palette.png');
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
          onReset={() => {
            setSeedColor('#4F46E5');
            setRule('analogous');
            reset(INITIAL_SWATCHES);
          }}
          extraActions={
            <>
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Shuffle Unlocked
              </button>
              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export SVG
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export PNG
              </button>
            </>
          }
        />

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-3">
            <label htmlFor="palette-seed" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Seed Color
            </label>
            <input
              id="palette-seed"
              type="color"
              value={seedColor}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setSeedColor(next);
                applyHarmony(next, rule);
              }}
              className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
            />
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
              {seedColor}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {HARMONY_RULES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRule(r.id);
                  applyHarmony(seedColor, r.id);
                }}
                className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition ${
                  rule === r.id
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Swatch Columns */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {swatches.map((sw) => {
            const rgb = parseColorString(sw.hex) ?? { r: 0, g: 0, b: 0, a: 1 };
            const onWhite = evaluateWcagContrast({ r: 255, g: 255, b: 255, a: 1 }, rgb);
            const onDark = evaluateWcagContrast({ r: 15, g: 23, b: 42, a: 1 }, rgb);
            const lightText = onWhite.ratio >= onDark.ratio;

            return (
              <div
                key={sw.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div
                  className="flex h-44 flex-col justify-between p-3.5"
                  style={{ backgroundColor: sw.hex, color: lightText ? '#FFFFFF' : '#0F172A' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-xs">
                      {lightText ? `White ${onWhite.ratio}:1` : `Dark ${onDark.ratio}:1`}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleLock(sw.id)}
                      aria-label={sw.locked ? `Unlock ${sw.name}` : `Lock ${sw.name}`}
                      className="rounded-md bg-black/15 p-1.5 transition hover:bg-black/25"
                    >
                      {sw.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <div>
                    <div className="font-mono text-base font-extrabold">{sw.hex}</div>
                    <div className="text-xs opacity-85">{sw.name}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <input
                    aria-label={`Adjust ${sw.name} color`}
                    type="color"
                    value={sw.hex}
                    onChange={(e) => updateSwatchHex(sw.id, e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                  />
                  <CopyTokenButton value={sw.hex} label="Copy HEX" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Typography Scale & Surface Contrast Preview */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Typography Scale &amp; Surface Contrast Preview
            </h2>
            <span className="font-mono text-[11px] text-slate-500">
              Primary {primarySwatch} · Accent {accentSwatch}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-slate-900">
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: accentSwatch }}>
                Light Surface · Eyebrow Label (10px)
              </p>
              <h3 className="text-2xl font-extrabold leading-tight" style={{ color: primarySwatch }}>
                Heading H1 · Design System Hierarchy
              </h3>
              <h4 className="text-base font-bold text-slate-800">
                Subheading H2 · Clear Visual Contrast
              </h4>
              <p className="text-sm leading-relaxed text-slate-600">
                Body text (14px) demonstrates how your chosen palette supports scannable editorial layouts and interactive callouts.
              </p>
              <span
                className="inline-block rounded-lg px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: primarySwatch, color: primaryFg }}
              >
                Primary Action Sample
              </span>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-4 text-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: accentSwatch }}>
                Dark Surface · Eyebrow Label (10px)
              </p>
              <h3 className="text-2xl font-extrabold leading-tight text-white">
                Heading H1 · Dark Mode Legibility
              </h3>
              <h4 className="text-base font-bold text-slate-200">
                Subheading H2 · Accent Highlights
              </h4>
              <p className="text-sm leading-relaxed text-slate-300">
                Verify how accent borders and action buttons stand out against deep slate backgrounds before shipping tokens.
              </p>
              <span
                className="inline-block rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{ borderColor: accentSwatch, color: accentSwatch }}
              >
                Outlined Accent Action
              </span>
            </div>
          </div>
        </div>

        {/* Export Tabs */}
        <div className="space-y-3">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {[
              { id: 'css' as const, label: 'CSS Variables' },
              { id: 'json' as const, label: 'JSON Tokens' },
              { id: 'w3c' as const, label: 'W3C Design Tokens' },
              { id: 'tailwind' as const, label: 'Tailwind v4 @theme' },
            ].map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setExportFormat(fmt.id)}
                className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition ${
                  exportFormat === fmt.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>

          <CodeExportBlock
            title={
              exportFormat === 'css'
                ? 'CSS Custom Properties'
                : exportFormat === 'tailwind'
                  ? 'Tailwind CSS v4 @theme Block'
                  : exportFormat === 'w3c'
                    ? 'W3C Design Tokens JSON (DTCG)'
                    : 'JSON Design Tokens'
            }
            code={exportCode}
            downloadFileName={
              exportFormat === 'css' || exportFormat === 'tailwind'
                ? 'tuttotools-palette.css'
                : 'tuttotools-palette.tokens.json'
            }
            downloadMimeType={
              exportFormat === 'css' || exportFormat === 'tailwind'
                ? 'text/css;charset=utf-8'
                : 'application/json;charset=utf-8'
            }
          />
        </div>
      </div>
    </ToolWorkspace>
  );
}
