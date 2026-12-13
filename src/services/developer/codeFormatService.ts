export type CodeIndentOption = 2 | 4;

export interface CodeFormatError {
  message: string;
  line?: number;
  column?: number;
}

export interface CodeFormatResult {
  ok: boolean;
  output?: string;
  originalBytes: number;
  outputBytes?: number;
  error?: CodeFormatError;
}

const MAX_CODE_BYTES = 5 * 1024 * 1024; // 5 MB safe browser limit

export const SAMPLE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>TuttoTools Sample</title></head><body><main class="container"><h1>Hello TuttoTools</h1><p>Format and minify HTML locally in your browser.</p><pre>  preserved   whitespace  </pre></main></body></html>`;

export const SAMPLE_CSS = `.card{display:flex;flex-direction:column;gap:1rem;padding:calc(1rem + 4px);background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;}
@media (max-width: 768px){.card{padding:0.75rem;}}`;

export const SAMPLE_JAVASCRIPT = `export function calculateSummary(items){const valid=items.filter((item)=>item.amount>0);const total=valid.reduce((sum,item)=>sum+item.amount,0);return {count:valid.length,total:Number(total.toFixed(2))};}`;

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function extractLocationError(err: unknown, fallback: string): CodeFormatError {
  if (err && typeof err === 'object') {
    const record = err as {
      message?: string;
      loc?: { start?: { line?: number; column?: number } };
      line?: number;
      col?: number;
      column?: number;
    };
    const rawMessage = typeof record.message === 'string' ? record.message : fallback;
    const cleanMessage = rawMessage.split('\n')[0] || fallback;
    const line = record.loc?.start?.line ?? record.line;
    const column = record.loc?.start?.column ?? record.col ?? record.column;
    return {
      message: cleanMessage,
      line: typeof line === 'number' ? line : undefined,
      column: typeof column === 'number' ? column : undefined,
    };
  }
  return { message: fallback };
}

/* -------------------------------------------------------------------------- */
/* HTML Formatter & Minifier (#27)                                            */
/* -------------------------------------------------------------------------- */

export async function formatHtml(
  input: string,
  tabWidth: CodeIndentOption = 2,
): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter HTML markup to format.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'HTML input exceeds the 5 MB browser-safe limit.' },
    };
  }

  try {
    const [prettier, htmlPlugin] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/html'),
    ]);
    const formatted = await prettier.format(input, {
      parser: 'html',
      plugins: [htmlPlugin.default ?? htmlPlugin],
      tabWidth,
      printWidth: 100,
    });
    const output = formatted.trimEnd();
    return {
      ok: true,
      output,
      originalBytes,
      outputBytes: byteLength(output),
    };
  } catch (err) {
    return {
      ok: false,
      originalBytes,
      error: extractLocationError(err, 'Invalid HTML syntax detected.'),
    };
  }
}

/**
 * Minifies HTML strictly as text (never executes or mounts user HTML in the DOM)
 * while preserving whitespace inside <pre>, <code>, <textarea>, <script>, and <style>.
 */
export async function minifyHtml(input: string): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter HTML markup to minify.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'HTML input exceeds the 5 MB browser-safe limit.' },
    };
  }

  // Validate syntax via Prettier HTML parser first so broken tags report an honest error.
  const syntaxCheck = await formatHtml(input, 2);
  if (!syntaxCheck.ok) {
    return syntaxCheck;
  }

  const preservedBlocks: string[] = [];
  const placeholderPrefix = '__TOOLORA_HTML_PRESERVE_';

  const withPlaceholders = input.replace(
    /<(pre|code|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (match) => {
      const idx = preservedBlocks.length;
      preservedBlocks.push(match);
      return `${placeholderPrefix}${idx}__`;
    },
  );

  let minified = withPlaceholders
    // Strip standard HTML comments (keep conditional comments like <!--[if ...]>)
    .replace(/<!--(?!\[if[\s\S]*?)[\s\S]*?-->/g, '')
    // Collapse runs of whitespace outside preserved elements
    .replace(/\s+/g, ' ')
    // Remove whitespace between tags
    .replace(/>\s+</g, '><')
    // Trim whitespace inside tag brackets before closing >
    .replace(/\s+>/g, '>')
    .trim();

  minified = minified.replace(
    /__TOOLORA_HTML_PRESERVE_(\d+)__/g,
    (_full, rawIndex: string) => preservedBlocks[Number.parseInt(rawIndex, 10)] ?? '',
  );

  return {
    ok: true,
    output: minified,
    originalBytes,
    outputBytes: byteLength(minified),
  };
}

/* -------------------------------------------------------------------------- */
/* CSS Formatter & Minifier (#28)                                             */
/* -------------------------------------------------------------------------- */

export async function formatCss(
  input: string,
  tabWidth: CodeIndentOption = 2,
): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter CSS code to format.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'CSS input exceeds the 5 MB browser-safe limit.' },
    };
  }

  try {
    const [prettier, postcssPlugin] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/postcss'),
    ]);
    const formatted = await prettier.format(input, {
      parser: 'css',
      plugins: [postcssPlugin.default ?? postcssPlugin],
      tabWidth,
      printWidth: 100,
    });
    const output = formatted.trimEnd();
    return {
      ok: true,
      output,
      originalBytes,
      outputBytes: byteLength(output),
    };
  } catch (err) {
    return {
      ok: false,
      originalBytes,
      error: extractLocationError(err, 'Invalid CSS syntax detected.'),
    };
  }
}

/**
 * Validates CSS syntax via Prettier's PostCSS parser first, then minifies safely
 * while preserving strings, calc() operator spacing, and @media queries.
 */
export async function minifyCss(input: string): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter CSS code to minify.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'CSS input exceeds the 5 MB browser-safe limit.' },
    };
  }

  // Validate CSS grammar first so malformed stylesheets return a clear line/column error.
  const syntaxCheck = await formatCss(input, 2);
  if (!syntaxCheck.ok) {
    return syntaxCheck;
  }

  const protectedStrings: string[] = [];
  const withoutStrings = input.replace(/(["'])(?:\\.|(?!\1).)*\1/g, (match) => {
    const idx = protectedStrings.length;
    protectedStrings.push(match);
    return `__TOOLORA_CSS_STR_${idx}__`;
  });

  // Remove /* ... */ comments
  let css = withoutStrings.replace(/\/\*[\s\S]*?\*\//g, '');

  // Preserve calc(...) expressions with valid + / - spacing
  const protectedCalcs: string[] = [];
  css = css.replace(/calc\(([^()]*)\)/gi, (_full, expr: string) => {
    const normalized = expr.replace(/\s+/g, ' ').trim();
    const idx = protectedCalcs.length;
    protectedCalcs.push(`calc(${normalized})`);
    return `__TOOLORA_CSS_CALC_${idx}__`;
  });

  css = css
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~])\s*/g, '$1')
    .replace(/;}/g, '}')
    // Ensure space after "and"/"not"/"only" in @media queries (e.g. `@media screen and (max-width:768px)`)
    .replace(/@media\s*/g, '@media ')
    .replace(/\band\(/g, 'and (')
    .replace(/\bnot\(/g, 'not (')
    .trim();

  css = css.replace(
    /__TOOLORA_CSS_CALC_(\d+)__/g,
    (_full, rawIndex: string) => protectedCalcs[Number.parseInt(rawIndex, 10)] ?? '',
  );
  css = css.replace(
    /__TOOLORA_CSS_STR_(\d+)__/g,
    (_full, rawIndex: string) => protectedStrings[Number.parseInt(rawIndex, 10)] ?? '',
  );

  return {
    ok: true,
    output: css,
    originalBytes,
    outputBytes: byteLength(css),
  };
}

/* -------------------------------------------------------------------------- */
/* JavaScript Formatter & Minifier (#29)                                      */
/* -------------------------------------------------------------------------- */

export async function formatJavaScript(
  input: string,
  tabWidth: CodeIndentOption = 2,
): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter JavaScript code to format.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'JavaScript input exceeds the 5 MB browser-safe limit.' },
    };
  }

  try {
    const [prettier, babelPlugin, estreePlugin] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
    ]);
    const formatted = await prettier.format(input, {
      parser: 'babel',
      plugins: [babelPlugin.default ?? babelPlugin, estreePlugin.default ?? estreePlugin],
      tabWidth,
      printWidth: 100,
      singleQuote: true,
    });
    const output = formatted.trimEnd();
    return {
      ok: true,
      output,
      originalBytes,
      outputBytes: byteLength(output),
    };
  } catch (err) {
    return {
      ok: false,
      originalBytes,
      error: extractLocationError(err, 'Invalid JavaScript syntax detected.'),
    };
  }
}

/**
 * Minifies JavaScript purely via Terser's AST pipeline. Never evaluates or executes
 * user JavaScript code.
 */
export async function minifyJavaScript(input: string): Promise<CodeFormatResult> {
  const originalBytes = byteLength(input);
  if (!input.trim()) {
    return { ok: false, originalBytes, error: { message: 'Enter JavaScript code to minify.' } };
  }
  if (originalBytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      originalBytes,
      error: { message: 'JavaScript input exceeds the 5 MB browser-safe limit.' },
    };
  }

  try {
    const { minify } = await import('terser');
    const result = await minify(input, {
      module: true,
      compress: {
        dead_code: true,
        drop_debugger: false,
      },
      mangle: true,
      format: {
        comments: false,
      },
    });
    const output = result.code ?? '';
    return {
      ok: true,
      output,
      originalBytes,
      outputBytes: byteLength(output),
    };
  } catch (err) {
    return {
      ok: false,
      originalBytes,
      error: extractLocationError(err, 'Unable to minify JavaScript due to a syntax error.'),
    };
  }
}
