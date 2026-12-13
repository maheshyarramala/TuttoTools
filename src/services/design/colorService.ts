/**
 * Pure browser-local color science, WCAG 2.1 contrast calculation,
 * palette harmony synthesis, and sanitized SVG/Canvas export helpers
 * powering Phase 8 Design Tools (#76–#83).
 */

export interface RgbaColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface HslaColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
  a: number; // 0..1
}

export interface HsvaColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
  a: number; // 0..1
}

export interface CmykColor {
  c: number; // 0..100
  m: number; // 0..100
  y: number; // 0..100
  k: number; // 0..100
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function normalizeHue(h: number): number {
  if (!Number.isFinite(h)) return 0;
  return ((h % 360) + 360) % 360;
}

export function rgbaToHex(color: RgbaColor, includeAlpha = false): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  const base = `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
  if (!includeAlpha) return base.toUpperCase();
  const alphaByte = toHex(clamp(color.a, 0, 1) * 255);
  return `${base}${alphaByte}`.toUpperCase();
}

export function rgbaToHsla(color: RgbaColor): HslaColor {
  const r = clamp(color.r, 0, 255) / 255;
  const g = clamp(color.g, 0, 255) / 255;
  const b = clamp(color.b, 0, 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      default:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }

  return {
    h: Math.round(normalizeHue(h)),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
    a: Math.round(clamp(color.a, 0, 1) * 100) / 100,
  };
}

export function hslaToRgba(hsla: HslaColor): RgbaColor {
  const h = normalizeHue(hsla.h) / 360;
  const s = clamp(hsla.s, 0, 100) / 100;
  const l = clamp(hsla.l, 0, 100) / 100;
  const a = clamp(hsla.a, 0, 1);

  if (s === 0) {
    const val = Math.round(l * 255);
    return { r: val, g: val, b: val, a };
  }

  const hue2rgb = (p: number, q: number, tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    a: Math.round(a * 100) / 100,
  };
}

export function rgbaToHsva(color: RgbaColor): HsvaColor {
  const r = clamp(color.r, 0, 255) / 255;
  const g = clamp(color.g, 0, 255) / 255;
  const b = clamp(color.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (d !== 0) {
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      default:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }

  return {
    h: Math.round(normalizeHue(h)),
    s: Math.round(s * 100),
    v: Math.round(v * 100),
    a: Math.round(clamp(color.a, 0, 1) * 100) / 100,
  };
}

export function hsvaToRgba(hsva: HsvaColor): RgbaColor {
  const h = normalizeHue(hsva.h);
  const s = clamp(hsva.s, 0, 100) / 100;
  const v = clamp(hsva.v, 0, 100) / 100;
  const a = clamp(hsva.a, 0, 1);

  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r1: number;
  let g1: number;
  let b1: number;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
    a: Math.round(a * 100) / 100,
  };
}

export function rgbaToCmyk(color: RgbaColor): CmykColor {
  const r = clamp(color.r, 0, 255) / 255;
  const g = clamp(color.g, 0, 255) / 255;
  const b = clamp(color.b, 0, 255) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const c = (1 - r - k) / (1 - k);
  const m = (1 - g - k) / (1 - k);
  const y = (1 - b - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

/**
 * Parses HEX (#RGB, #RGBA, #RRGGBB, #RRGGBBAA), rgb()/rgba(), hsl()/hsla(), or hsv() strings.
 */
export function parseColorString(raw: string): RgbaColor | null {
  const input = raw.trim();
  if (!input) return null;

  // HEX formats
  const hexMatch = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(input);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .split('')
        .map((ch) => ch + ch)
        .join('');
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? Math.round((parseInt(hex.slice(6, 8), 16) / 255) * 100) / 100 : 1;
    return { r, g, b, a };
  }

  // rgb() / rgba()
  const rgbMatch =
    /^rgba?\(\s*([+-]?\d*\.?\d+)\s*[,\s]\s*([+-]?\d*\.?\d+)\s*[,\s]\s*([+-]?\d*\.?\d+)(?:\s*[,/]\s*([+-]?\d*\.?\d+%?))?\s*\)$/i.exec(
      input,
    );
  if (rgbMatch) {
    const r = clamp(Math.round(Number(rgbMatch[1])), 0, 255);
    const g = clamp(Math.round(Number(rgbMatch[2])), 0, 255);
    const b = clamp(Math.round(Number(rgbMatch[3])), 0, 255);
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = rgbMatch[4].endsWith('%')
        ? clamp(parseFloat(rgbMatch[4]) / 100, 0, 1)
        : clamp(Number(rgbMatch[4]), 0, 1);
    }
    return { r, g, b, a: Math.round(a * 100) / 100 };
  }

  // hsl() / hsla()
  const hslMatch =
    /^hsla?\(\s*([+-]?\d*\.?\d+)(?:deg)?\s*[,\s]\s*([+-]?\d*\.?\d+)%?\s*[,\s]\s*([+-]?\d*\.?\d+)%?(?:\s*[,/]\s*([+-]?\d*\.?\d+%?))?\s*\)$/i.exec(
      input,
    );
  if (hslMatch) {
    const h = normalizeHue(Number(hslMatch[1]));
    const s = clamp(Number(hslMatch[2]), 0, 100);
    const l = clamp(Number(hslMatch[3]), 0, 100);
    let a = 1;
    if (hslMatch[4] !== undefined) {
      a = hslMatch[4].endsWith('%')
        ? clamp(parseFloat(hslMatch[4]) / 100, 0, 1)
        : clamp(Number(hslMatch[4]), 0, 1);
    }
    return hslaToRgba({ h, s, l, a });
  }

  // hsv() / hsb()
  const hsvMatch =
    /^hs[vb]\(\s*([+-]?\d*\.?\d+)(?:deg)?\s*[,\s]\s*([+-]?\d*\.?\d+)%?\s*[,\s]\s*([+-]?\d*\.?\d+)%?\s*\)$/i.exec(
      input,
    );
  if (hsvMatch) {
    return hsvaToRgba({
      h: normalizeHue(Number(hsvMatch[1])),
      s: clamp(Number(hsvMatch[2]), 0, 100),
      v: clamp(Number(hsvMatch[3]), 0, 100),
      a: 1,
    });
  }

  return null;
}

export function formatRgbString(c: RgbaColor): string {
  return c.a < 1 ? `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a})` : `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export function formatHslString(c: RgbaColor): string {
  const hsl = rgbaToHsla(c);
  return hsl.a < 1
    ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${hsl.a})`
    : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

export function formatHsvString(c: RgbaColor): string {
  const hsv = rgbaToHsva(c);
  return `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`;
}

// ---------------------------------------------------------------------------
// WCAG 2.1 Relative Luminance & Contrast Ratio
// ---------------------------------------------------------------------------
export function relativeLuminance(color: RgbaColor): number {
  const linearize = (channel: number) => {
    const c = clamp(channel, 0, 255) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(color.r) + 0.7152 * linearize(color.g) + 0.0722 * linearize(color.b);
}

/**
 * Composites a semi-transparent foreground color over an opaque background color.
 */
export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const a = clamp(fg.a, 0, 1);
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

export interface WcagContrastEvaluation {
  ratio: number;
  aaNormal: boolean; // >= 4.5
  aaLarge: boolean; // >= 3.0
  aaaNormal: boolean; // >= 7.0
  aaaLarge: boolean; // >= 4.5
  uiComponent: boolean; // >= 3.0
  ratingLabel: 'AAA' | 'AA' | 'AA Large Only' | 'Fail';
}

export function evaluateWcagContrast(fg: RgbaColor, bg: RgbaColor): WcagContrastEvaluation {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;

  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3.0;
  const aaaNormal = ratio >= 7.0;
  const aaaLarge = ratio >= 4.5;
  const uiComponent = ratio >= 3.0;

  let ratingLabel: WcagContrastEvaluation['ratingLabel'] = 'Fail';
  if (aaaNormal) ratingLabel = 'AAA';
  else if (aaNormal) ratingLabel = 'AA';
  else if (aaLarge) ratingLabel = 'AA Large Only';

  return { ratio, aaNormal, aaLarge, aaaNormal, aaaLarge, uiComponent, ratingLabel };
}

/**
 * Suggests the nearest lightness adjustment to `fg` that satisfies target contrast against `bg`.
 */
export function suggestAccessibleForeground(
  fg: RgbaColor,
  bg: RgbaColor,
  targetRatio = 4.5,
): RgbaColor {
  const current = evaluateWcagContrast(fg, bg);
  if (current.ratio >= targetRatio) return { ...fg, a: 1 };

  const hsl = rgbaToHsla(fg);
  let best: RgbaColor = relativeLuminance(bg) > 0.5 ? { r: 15, g: 23, b: 42, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  let bestDist = Number.POSITIVE_INFINITY;

  for (let l = 0; l <= 100; l += 1) {
    const candidate = hslaToRgba({ h: hsl.h, s: hsl.s, l, a: 1 });
    if (evaluateWcagContrast(candidate, bg).ratio >= targetRatio) {
      const dist = Math.abs(l - hsl.l);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Tint / Shade Ramp & Palette Harmony Generator (#76 & #77)
// ---------------------------------------------------------------------------
export interface ShadeStop {
  step: number;
  hex: string;
  rgba: RgbaColor;
}

export function generateTintShadeScale(base: RgbaColor): ShadeStop[] {
  const hsl = rgbaToHsla(base);
  const targets: { step: number; lightness: number }[] = [
    { step: 50, lightness: 96 },
    { step: 100, lightness: 91 },
    { step: 200, lightness: 82 },
    { step: 300, lightness: 71 },
    { step: 400, lightness: 59 },
    { step: 500, lightness: clamp(hsl.l, 38, 60) },
    { step: 600, lightness: 42 },
    { step: 700, lightness: 33 },
    { step: 800, lightness: 24 },
    { step: 900, lightness: 16 },
    { step: 950, lightness: 10 },
  ];

  return targets.map(({ step, lightness }) => {
    const rgba = hslaToRgba({ h: hsl.h, s: hsl.s, l: lightness, a: 1 });
    return { step, hex: rgbaToHex(rgba), rgba };
  });
}

export type PaletteHarmonyRule =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic'
  | 'monochrome';

export function generateHarmonyPalette(seedHex: string, rule: PaletteHarmonyRule): string[] {
  const parsed = parseColorString(seedHex) ?? { r: 79, g: 70, b: 229, a: 1 };
  const base = rgbaToHsla(parsed);

  const make = (hDelta: number, sDelta = 0, lDelta = 0) =>
    rgbaToHex(
      hslaToRgba({
        h: normalizeHue(base.h + hDelta),
        s: clamp(base.s + sDelta, 12, 95),
        l: clamp(base.l + lDelta, 14, 88),
        a: 1,
      }),
    );

  switch (rule) {
    case 'complementary':
      return [make(0, 0, -16), make(0), make(0, -12, 24), make(180, -8, 16), make(180)];
    case 'analogous':
      return [make(-40), make(-20), make(0), make(20), make(40)];
    case 'triadic':
      return [make(0), make(0, -10, 22), make(120), make(240), make(240, -10, -16)];
    case 'split-complementary':
      return [make(0), make(0, -8, 22), make(150), make(210), make(180, -20, -20)];
    case 'tetradic':
      return [make(0), make(90), make(180), make(270), make(0, -18, 28)];
    case 'monochrome':
      return [make(0, -8, 32), make(0, -4, 16), make(0), make(0, 4, -14), make(0, 6, -28)];
  }
}

/**
 * Generates a strictly sanitized, self-contained vector SVG palette sheet.
 */
export function buildPaletteSvg(swatches: { name: string; hex: string }[]): string {
  const safeHex = (hex: string) => (/^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : '#000000');
  const escapeXml = (str: string) =>
    str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const width = 1000;
  const height = 420;
  const count = Math.max(1, swatches.length);
  const colW = width / count;

  const rects = swatches
    .map((sw, idx) => {
      const hex = safeHex(sw.hex);
      const rgb = parseColorString(hex) ?? { r: 0, g: 0, b: 0, a: 1 };
      const labelColor = relativeLuminance(rgb) > 0.45 ? '#0F172A' : '#FFFFFF';
      const x = Math.round(idx * colW);
      const w = Math.ceil(colW);
      return [
        `  <rect x="${x}" y="0" width="${w}" height="${height}" fill="${hex}" />`,
        `  <text x="${x + 20}" y="${height - 54}" font-family="ui-monospace, SFMono-Regular, monospace" font-size="22" font-weight="700" fill="${labelColor}">${hex}</text>`,
        `  <text x="${x + 20}" y="${height - 26}" font-family="system-ui, sans-serif" font-size="14" fill="${labelColor}" opacity="0.82">${escapeXml(sw.name)}</text>`,
      ].join('\n');
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="TuttoTools Color Palette">\n${rects}\n</svg>`;
}

// ---------------------------------------------------------------------------
// Gradient, Shadow & Border Radius CSS Synthesizers (#78, #79, #80)
// ---------------------------------------------------------------------------
export interface GradientStop {
  id: string;
  color: string;
  position: number; // 0..100
}

export type GradientType = 'linear' | 'radial' | 'conic';

export function buildGradientCss(params: {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
}): string {
  const ordered = [...params.stops].sort((a, b) => a.position - b.position);
  const stopsStr = ordered
    .map((s) => `${s.color} ${clamp(Math.round(s.position), 0, 100)}%`)
    .join(', ');
  const angle = Math.round(normalizeHue(params.angle));

  if (params.type === 'radial') {
    return `radial-gradient(circle at center, ${stopsStr})`;
  }
  if (params.type === 'conic') {
    return `conic-gradient(from ${angle}deg at center, ${stopsStr})`;
  }
  return `linear-gradient(${angle}deg, ${stopsStr})`;
}

export function buildGradientSvg(params: {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
  width: number;
  height: number;
}): string {
  const w = clamp(Math.round(params.width), 64, 4096);
  const h = clamp(Math.round(params.height), 64, 4096);
  const ordered = [...params.stops].sort((a, b) => a.position - b.position);
  const stopTags = ordered
    .map((s) => {
      const hex = /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : '#4F46E5';
      return `      <stop offset="${clamp(Math.round(s.position), 0, 100)}%" stop-color="${hex}" />`;
    })
    .join('\n');

  if (params.type === 'radial') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="g" cx="50%" cy="50%" r="70%">
${stopTags}
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)" />
</svg>`;
  }

  // Convert CSS angle (0deg = bottom-to-top) to SVG x1,y1 -> x2,y2
  const rad = ((normalizeHue(params.angle) - 90) * Math.PI) / 180;
  const x1 = Math.round((50 - Math.cos(rad) * 50) * 10) / 10;
  const y1 = Math.round((50 - Math.sin(rad) * 50) * 10) / 10;
  const x2 = Math.round((50 + Math.cos(rad) * 50) * 10) / 10;
  const y2 = Math.round((50 + Math.sin(rad) * 50) * 10) / 10;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="g" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">
${stopTags}
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)" />
</svg>`;
}

export interface ShadowLayer {
  id: string;
  enabled: boolean;
  inset: boolean;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number; // 0..1
}

export function buildBoxShadowCss(layers: ShadowLayer[]): string {
  const active = layers.filter((l) => l.enabled);
  if (active.length === 0) return 'none';
  return active
    .map((layer) => {
      const rgb = parseColorString(layer.color) ?? { r: 15, g: 23, b: 42, a: 1 };
      const rgbaStr = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${clamp(Math.round(layer.opacity * 100) / 100, 0, 1)})`;
      const parts = [
        layer.inset ? 'inset' : '',
        `${Math.round(layer.offsetX)}px`,
        `${Math.round(layer.offsetY)}px`,
        `${Math.max(0, Math.round(layer.blur))}px`,
        `${Math.round(layer.spread)}px`,
        rgbaStr,
      ].filter(Boolean);
      return parts.join(' ');
    })
    .join(',\n    ');
}

export interface BorderRadiusConfig {
  unit: 'px' | '%';
  elliptical: boolean;
  tl: number;
  tr: number;
  br: number;
  bl: number;
  tlV: number;
  trV: number;
  brV: number;
  blV: number;
}

export function simplifyFourCornerValues(
  tl: number,
  tr: number,
  br: number,
  bl: number,
  unit: 'px' | '%',
): string {
  const fmt = (v: number) => (v === 0 ? '0' : `${Math.max(0, Math.round(v))}${unit}`);
  const a = Math.max(0, Math.round(tl));
  const b = Math.max(0, Math.round(tr));
  const c = Math.max(0, Math.round(br));
  const d = Math.max(0, Math.round(bl));

  if (a === b && b === c && c === d) return fmt(a);
  if (a === c && b === d) return `${fmt(a)} ${fmt(b)}`;
  if (b === d) return `${fmt(a)} ${fmt(b)} ${fmt(c)}`;
  return `${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)}`;
}

export function buildBorderRadiusCss(cfg: BorderRadiusConfig): string {
  const horiz = simplifyFourCornerValues(cfg.tl, cfg.tr, cfg.br, cfg.bl, cfg.unit);
  if (!cfg.elliptical) return horiz;
  const vert = simplifyFourCornerValues(cfg.tlV, cfg.trV, cfg.brV, cfg.blV, cfg.unit);
  if (horiz === vert) return horiz;
  return `${horiz} / ${vert}`;
}
