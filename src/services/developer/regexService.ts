import {
  WorkerCancelledError,
  WorkerExecutionError,
  WorkerTaskRunner,
  type WorkerLike,
} from '../../workers/workerClient';

export type RegexFlag = 'g' | 'i' | 'm' | 's' | 'u';

export interface RegexMatchItem {
  index: number;
  endIndex: number;
  length: number;
  value: string;
  groups: Array<string | undefined>;
  namedGroups: Record<string, string | undefined>;
}

export interface RegexWorkerPayload {
  pattern: string;
  flags: string;
  testString: string;
  maxMatches: number;
}

export interface RegexTestResult {
  ok: boolean;
  matches: RegexMatchItem[];
  truncated: boolean;
  elapsedMs: number;
  timedOut?: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface RegexExamplePreset {
  id: string;
  label: string;
  pattern: string;
  flags: RegexFlag[];
  sampleText: string;
  description: string;
}

export const REGEX_EXAMPLE_PRESETS: RegexExamplePreset[] = [
  {
    id: 'email',
    label: 'Email addresses',
    pattern: '(?<user>[a-zA-Z0-9._%+-]+)@(?<domain>[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})',
    flags: ['g'],
    sampleText: 'Contact support@tuttotools.app or billing.team@example.org for invoices.',
    description: 'Matches emails with named user and domain capture groups.',
  },
  {
    id: 'iso-date',
    label: 'ISO 8601 dates',
    pattern: '\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b',
    flags: ['g'],
    sampleText: 'Releases: 2026-03-14 (Phase 3), 2026-04-02 (Phase 4), 2026-05-19 (Phase 5).',
    description: 'Extracts YYYY-MM-DD dates with year, month, and day groups.',
  },
  {
    id: 'ipv4',
    label: 'IPv4 addresses',
    pattern: '\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b',
    flags: ['g'],
    sampleText: 'Allowed origins: 127.0.0.1, 10.0.0.42, and 192.168.1.254 (invalid: 999.1.2.3).',
    description: 'Matches valid dotted-quad IPv4 addresses.',
  },
  {
    id: 'hex-color',
    label: 'Hex colors',
    pattern: '#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b',
    flags: ['g', 'i'],
    sampleText: 'Palette tokens: primary #4F46E5, accent #0ea5e9, neutral #fff.',
    description: 'Finds 3-digit and 6-digit CSS hex color codes.',
  },
  {
    id: 'semver',
    label: 'Semantic versions',
    pattern: 'v?(?<major>\\d+)\\.(?<minor>\\d+)\\.(?<patch>\\d+)(?:-(?<pre>[0-9A-Za-z.-]+))?',
    flags: ['g'],
    sampleText: 'Upgraded from v0.4.0 to 0.5.0-beta.1 and finally 1.0.0.',
    description: 'Captures major, minor, patch, and optional prerelease tags.',
  },
];

const ALLOWED_FLAGS = new Set<string>(['g', 'i', 'm', 's', 'u']);
const DEFAULT_MAX_MATCHES = 2000;
const DEFAULT_TIMEOUT_MS = 1500;
const MAX_TEST_TEXT_LENGTH = 500_000;

export function sanitizeRegexFlags(flags: string): string {
  const unique = new Set<string>();
  for (const ch of flags) {
    if (ALLOWED_FLAGS.has(ch)) {
      unique.add(ch);
    }
  }
  return Array.from(unique).join('');
}

export function validateRegexPattern(pattern: string, flags: string): { valid: boolean; error?: string } {
  if (!pattern) {
    return { valid: false, error: 'Enter a regular expression pattern to test.' };
  }
  for (const ch of flags) {
    if (!ALLOWED_FLAGS.has(ch)) {
      return { valid: false, error: `Unsupported regex flag "${ch}". Supported flags: g, i, m, s, u.` };
    }
  }
  try {
    new RegExp(pattern, flags);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid regular expression syntax.',
    };
  }
}

/**
 * Heuristic check used ONLY as a secondary safeguard when Web Workers are unavailable
 * (e.g. non-worker test runtimes). In browsers, execution always runs in a dedicated
 * Worker with a strict wall-clock termination timeout.
 */
export function hasHighBacktrackingRisk(pattern: string): boolean {
  // Detect classic nested quantifier patterns such as (a+)+, (\w+)*, (.*a){10,}, (a|aa)+
  return /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/.test(pattern);
}

/**
 * Core matching routine executed inside the dedicated regex Web Worker (or safely in
 * non-worker environments with strict guardrails).
 */
export function executeRegexMatches(
  payload: RegexWorkerPayload,
  isCancelled?: () => boolean,
): RegexTestResult {
  const start = performance.now();
  const { pattern, flags, testString, maxMatches } = payload;

  const validation = validateRegexPattern(pattern, flags);
  if (!validation.valid) {
    return {
      ok: false,
      matches: [],
      truncated: false,
      elapsedMs: performance.now() - start,
      error: validation.error,
    };
  }

  const regex = new RegExp(pattern, flags);
  const matches: RegexMatchItem[] = [];
  let truncated = false;

  if (!flags.includes('g')) {
    const execResult = regex.exec(testString);
    if (execResult) {
      matches.push({
        index: execResult.index,
        endIndex: execResult.index + execResult[0].length,
        length: execResult[0].length,
        value: execResult[0],
        groups: execResult.slice(1),
        namedGroups: execResult.groups ? { ...execResult.groups } : {},
      });
    }
    return {
      ok: true,
      matches,
      truncated: false,
      elapsedMs: performance.now() - start,
    };
  }

  let execResult: RegExpExecArray | null;
  while ((execResult = regex.exec(testString)) !== null) {
    if (isCancelled?.()) {
      return {
        ok: false,
        matches,
        truncated: false,
        cancelled: true,
        elapsedMs: performance.now() - start,
        error: 'Regex execution was cancelled.',
      };
    }

    matches.push({
      index: execResult.index,
      endIndex: execResult.index + execResult[0].length,
      length: execResult[0].length,
      value: execResult[0],
      groups: execResult.slice(1),
      namedGroups: execResult.groups ? { ...execResult.groups } : {},
    });

    if (matches.length >= maxMatches) {
      truncated = true;
      break;
    }

    // Advance lastIndex on zero-length matches to avoid infinite loops.
    if (execResult[0].length === 0) {
      if (regex.lastIndex >= testString.length) {
        break;
      }
      regex.lastIndex += 1;
    }
  }

  return {
    ok: true,
    matches,
    truncated,
    elapsedMs: performance.now() - start,
  };
}

export interface RunRegexOptions {
  timeoutMs?: number;
  maxMatches?: number;
  signal?: AbortSignal;
  workerFactory?: () => WorkerLike;
}

/**
 * Executes a regular expression inside an isolated Web Worker with a hard timeout
 * and immediate worker termination to protect the UI from ReDoS / catastrophic backtracking.
 */
export async function testRegexSafely(
  pattern: string,
  flags: string,
  testString: string,
  options: RunRegexOptions = {},
): Promise<RegexTestResult> {
  const cleanFlags = sanitizeRegexFlags(flags);
  const validation = validateRegexPattern(pattern, cleanFlags);
  if (!validation.valid) {
    return {
      ok: false,
      matches: [],
      truncated: false,
      elapsedMs: 0,
      error: validation.error,
    };
  }

  if (testString.length > MAX_TEST_TEXT_LENGTH) {
    return {
      ok: false,
      matches: [],
      truncated: false,
      elapsedMs: 0,
      error: `Test string exceeds the ${MAX_TEST_TEXT_LENGTH.toLocaleString()} character browser-safe limit.`,
    };
  }

  const payload: RegexWorkerPayload = {
    pattern,
    flags: cleanFlags,
    testString,
    maxMatches: options.maxMatches ?? DEFAULT_MAX_MATCHES,
  };

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const canUseWorker = Boolean(options.workerFactory) || typeof Worker !== 'undefined';

  if (canUseWorker) {
    const factory: () => WorkerLike =
      options.workerFactory ??
      (() =>
        new Worker(new URL('../../workers/regex.worker.ts', import.meta.url), {
          type: 'module',
        }) as unknown as WorkerLike);
    const runner = new WorkerTaskRunner<RegexWorkerPayload, RegexTestResult>(factory);

    try {
      const result = await runner.run(payload, {
        timeoutMs,
        signal: options.signal,
      });
      return result;
    } catch (err) {
      if (err instanceof WorkerCancelledError) {
        return {
          ok: false,
          matches: [],
          truncated: false,
          cancelled: true,
          elapsedMs: 0,
          error: 'Regex evaluation was cancelled.',
        };
      }
      if (err instanceof WorkerExecutionError && /timed out/i.test(err.message)) {
        return {
          ok: false,
          matches: [],
          truncated: false,
          timedOut: true,
          elapsedMs: timeoutMs,
          error: `Regex evaluation timed out after ${timeoutMs} ms and was terminated to prevent catastrophic backtracking (ReDoS). Simplify nested quantifiers and try again.`,
        };
      }
      return {
        ok: false,
        matches: [],
        truncated: false,
        elapsedMs: 0,
        error: err instanceof Error ? err.message : 'Regex worker execution failed.',
      };
    }
  }

  // Fallback for non-worker environments (e.g. JSDOM tests): block known nested-quantifier ReDoS patterns.
  if (hasHighBacktrackingRisk(pattern) && testString.length > 20) {
    return {
      ok: false,
      matches: [],
      truncated: false,
      timedOut: true,
      elapsedMs: 0,
      error:
        'Pattern contains nested quantifiers with high catastrophic backtracking (ReDoS) risk and was blocked because Web Worker isolation is unavailable in this environment.',
    };
  }

  return executeRegexMatches(payload);
}
