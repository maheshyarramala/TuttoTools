export type JsonIndentOption = 2 | 4 | '\t';

export interface JsonErrorLocation {
  message: string;
  line?: number;
  column?: number;
  position?: number;
}

export interface JsonStats {
  bytes: number;
  lines: number;
  topLevelType: string;
  keyCount: number;
  maxDepth: number;
}

export interface JsonProcessResult {
  valid: boolean;
  output?: string;
  stats?: JsonStats;
  error?: JsonErrorLocation;
}

const MAX_JSON_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB browser-safe ceiling

export const SAMPLE_JSON = `{
  "platform": "TuttoTools",
  "version": "0.5.0",
  "localProcessing": true,
  "categories": ["PDF", "Image", "Developer"],
  "limits": {
    "subscriptionRequired": false,
    "accountRequired": false,
    "maxConcurrentWorkers": 4
  }
}`;

function computeLineAndColumn(source: string, position: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(position, source.length));
  let line = 1;
  let column = 1;
  for (let i = 0; i < clamped; i += 1) {
    if (source.charCodeAt(i) === 10) {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column };
}

export function extractJsonErrorLocation(source: string, error: unknown): JsonErrorLocation {
  const rawMessage = error instanceof Error ? error.message : 'Invalid JSON syntax.';

  // Match V8 / Node 22+ format: "(line 3 column 12)" or "line 3, column 12"
  const lineColMatch = /line\s+(\d+)(?:,)?\s+column\s+(\d+)/i.exec(rawMessage);
  if (lineColMatch) {
    return {
      message: rawMessage,
      line: Number.parseInt(lineColMatch[1], 10),
      column: Number.parseInt(lineColMatch[2], 10),
    };
  }

  // Match classic V8 format: "at position 42"
  const positionMatch = /position\s+(\d+)/i.exec(rawMessage);
  if (positionMatch) {
    const pos = Number.parseInt(positionMatch[1], 10);
    const { line, column } = computeLineAndColumn(source, pos);
    return {
      message: rawMessage,
      line,
      column,
      position: pos,
    };
  }

  return { message: rawMessage };
}

function sortJsonKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const sorted: Record<string, unknown> = {};
    for (const [key, val] of entries) {
      sorted[key] = sortJsonKeysDeep(val);
    }
    return sorted;
  }
  return value;
}

function inspectJsonStructure(value: unknown): {
  topLevelType: string;
  keyCount: number;
  maxDepth: number;
} {
  const topLevelType = Array.isArray(value)
    ? `Array (${value.length} items)`
    : value === null
      ? 'null'
      : typeof value === 'object'
        ? `Object (${Object.keys(value as Record<string, unknown>).length} keys)`
        : typeof value;

  let keyCount = 0;
  let maxDepth = 0;

  // Iterative stack traversal prevents call-stack overflow on deeply nested inputs.
  const stack: Array<{ node: unknown; depth: number }> = [{ node: value, depth: 1 }];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    if (current.depth > maxDepth) {
      maxDepth = current.depth;
    }
    const { node, depth } = current;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        stack.push({ node: node[i], depth: depth + 1 });
      }
    } else if (node !== null && typeof node === 'object') {
      const entries = Object.entries(node as Record<string, unknown>);
      keyCount += entries.length;
      for (let i = 0; i < entries.length; i += 1) {
        stack.push({ node: entries[i][1], depth: depth + 1 });
      }
    }
  }

  return { topLevelType, keyCount, maxDepth };
}

function countBytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function validateJson(input: string): JsonProcessResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: { message: 'Input is empty. Paste or upload a JSON document to validate.' },
    };
  }
  const inputBytes = countBytes(input);
  if (inputBytes > MAX_JSON_INPUT_BYTES) {
    return {
      valid: false,
      error: {
        message: 'Input exceeds the 15 MB browser-safe JSON limit. Try splitting the file first.',
      },
    };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    const structure = inspectJsonStructure(parsed);
    return {
      valid: true,
      stats: {
        bytes: inputBytes,
        lines: input.split(/\r\n|\r|\n/).length,
        ...structure,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: extractJsonErrorLocation(input, err),
    };
  }
}

export function formatJson(
  input: string,
  options: { indent?: JsonIndentOption; sortKeys?: boolean } = {},
): JsonProcessResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: { message: 'Input is empty. Paste or upload JSON to format.' },
    };
  }
  const inputBytes = countBytes(input);
  if (inputBytes > MAX_JSON_INPUT_BYTES) {
    return {
      valid: false,
      error: {
        message: 'Input exceeds the 15 MB browser-safe JSON limit. Try a smaller file.',
      },
    };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    const prepared = options.sortKeys ? sortJsonKeysDeep(parsed) : parsed;
    const indent = options.indent ?? 2;
    const formatted = JSON.stringify(prepared, null, indent);
    const structure = inspectJsonStructure(prepared);
    return {
      valid: true,
      output: formatted,
      stats: {
        bytes: countBytes(formatted),
        lines: formatted.split('\n').length,
        ...structure,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: extractJsonErrorLocation(input, err),
    };
  }
}

export function minifyJson(input: string, options: { sortKeys?: boolean } = {}): JsonProcessResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: { message: 'Input is empty. Paste or upload JSON to minify.' },
    };
  }
  const inputBytes = countBytes(input);
  if (inputBytes > MAX_JSON_INPUT_BYTES) {
    return {
      valid: false,
      error: {
        message: 'Input exceeds the 15 MB browser-safe JSON limit. Try a smaller file.',
      },
    };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    const prepared = options.sortKeys ? sortJsonKeysDeep(parsed) : parsed;
    const minified = JSON.stringify(prepared);
    const structure = inspectJsonStructure(prepared);
    return {
      valid: true,
      output: minified,
      stats: {
        bytes: countBytes(minified),
        lines: 1,
        ...structure,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: extractJsonErrorLocation(input, err),
    };
  }
}

/**
 * Yields briefly before heavy synchronous JSON parsing on large payloads so the
 * browser can paint processing state before running JSON.parse/stringify.
 */
export async function processJsonAsync(
  input: string,
  mode: 'format' | 'minify' | 'validate',
  options: { indent?: JsonIndentOption; sortKeys?: boolean } = {},
): Promise<JsonProcessResult> {
  if (input.length > 100_000) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }
  if (mode === 'validate') return validateJson(input);
  if (mode === 'minify') return minifyJson(input, options);
  return formatJson(input, options);
}
