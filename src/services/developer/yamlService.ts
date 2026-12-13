import { dump, load, YAMLException } from 'js-yaml';

export type YamlIndentOption = 2 | 4;

export interface YamlErrorInfo {
  message: string;
  line?: number;
  column?: number;
}

export interface YamlProcessResult {
  ok: boolean;
  output?: string;
  error?: YamlErrorInfo;
}

const MAX_YAML_BYTES = 5 * 1024 * 1024; // 5 MB safe limit

export const SAMPLE_YAML = `service: tuttotools-web
version: 0.5.0
privacy:
  uploads: false
  processing: browser-local
categories:
  - name: Developer Tools
    toolsCount: 15
    phase: 5
  - name: PDF Tools
    toolsCount: 12
    phase: 3
`;

function containsUnsafeYamlTags(input: string): boolean {
  return /!!js\/|tag:yaml\.org,2002:js\//i.test(input);
}

function extractYamlError(err: unknown): YamlErrorInfo {
  if (err instanceof YAMLException) {
    const line = typeof err.mark?.line === 'number' ? err.mark.line + 1 : undefined;
    const column = typeof err.mark?.column === 'number' ? err.mark.column + 1 : undefined;
    return {
      message: err.reason || err.message || 'Invalid YAML syntax.',
      line,
      column,
    };
  }
  return {
    message: err instanceof Error ? err.message : 'Invalid YAML syntax.',
  };
}

function parseYamlSafely(input: string): unknown {
  if (containsUnsafeYamlTags(input)) {
    throw new Error(
      'Unsafe YAML code-execution tags (e.g. !!js/function) are blocked. Only pure data YAML is accepted.',
    );
  }
  // js-yaml v4 load() uses safe YAML 1.2 DEFAULT_SCHEMA by default with zero code execution.
  return load(input);
}

export function validateYaml(input: string): YamlProcessResult {
  if (!input.trim()) {
    return { ok: false, error: { message: 'Enter YAML content to validate.' } };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_YAML_BYTES) {
    return { ok: false, error: { message: 'YAML input exceeds the 5 MB browser-safe limit.' } };
  }

  try {
    parseYamlSafely(input);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractYamlError(err) };
  }
}

export function formatYaml(input: string, indent: YamlIndentOption = 2): YamlProcessResult {
  if (!input.trim()) {
    return { ok: false, error: { message: 'Enter YAML content to format.' } };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_YAML_BYTES) {
    return { ok: false, error: { message: 'YAML input exceeds the 5 MB browser-safe limit.' } };
  }

  try {
    const parsed = parseYamlSafely(input);
    const dumped = dump(parsed, {
      indent,
      lineWidth: 100,
      noRefs: true,
      sortKeys: false,
    });
    return {
      ok: true,
      output: dumped.trimEnd(),
    };
  } catch (err) {
    return { ok: false, error: extractYamlError(err) };
  }
}

export function convertYamlToJson(input: string, indent: YamlIndentOption = 2): YamlProcessResult {
  if (!input.trim()) {
    return { ok: false, error: { message: 'Enter YAML content to convert to JSON.' } };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_YAML_BYTES) {
    return { ok: false, error: { message: 'YAML input exceeds the 5 MB browser-safe limit.' } };
  }

  try {
    const parsed = parseYamlSafely(input);
    return {
      ok: true,
      output: JSON.stringify(parsed, null, indent),
    };
  } catch (err) {
    return { ok: false, error: extractYamlError(err) };
  }
}

export function convertJsonToYaml(input: string, indent: YamlIndentOption = 2): YamlProcessResult {
  if (!input.trim()) {
    return { ok: false, error: { message: 'Enter JSON content to convert to YAML.' } };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_YAML_BYTES) {
    return { ok: false, error: { message: 'JSON input exceeds the 5 MB browser-safe limit.' } };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    const dumped = dump(parsed, {
      indent,
      lineWidth: 100,
      noRefs: true,
    });
    return {
      ok: true,
      output: dumped.trimEnd(),
    };
  } catch (err) {
    return {
      ok: false,
      error: {
        message: err instanceof Error ? `Invalid JSON input: ${err.message}` : 'Invalid JSON input.',
      },
    };
  }
}
