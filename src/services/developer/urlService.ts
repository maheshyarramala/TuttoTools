export type UrlEncodingMode = 'component' | 'full-url';

export interface UrlTransformResult {
  ok: boolean;
  output?: string;
  error?: string;
}

export interface UrlExample {
  label: string;
  mode: UrlEncodingMode;
  value: string;
}

export const URL_EXAMPLES: UrlExample[] = [
  {
    label: 'Query parameter value',
    mode: 'component',
    value: 'redirect=/search?q=pdf & image tools&lang=en-US#top',
  },
  {
    label: 'Full URL with spaces & UTF-8',
    mode: 'full-url',
    value: 'https://tuttotools.app/tools/search?query=café résumé&page=2#results',
  },
  {
    label: 'Percent-encoded query',
    mode: 'component',
    value: 'https%3A%2F%2Ftuttotools.app%2Ftools%3Fcategory%3Ddeveloper%26free%3Dtrue',
  },
];

function findMalformedPercentSequence(input: string): { sequence: string; index: number } | null {
  for (let i = 0; i < input.length; i += 1) {
    if (input[i] === '%') {
      const hex = input.slice(i + 1, i + 3);
      if (hex.length < 2 || !/^[0-9a-fA-F]{2}$/.test(hex)) {
        return { sequence: input.slice(i, i + 3), index: i };
      }
      i += 2;
    }
  }
  return null;
}

export function encodeUrlValue(
  input: string,
  mode: UrlEncodingMode = 'component',
): UrlTransformResult {
  if (!input) {
    return { ok: false, error: 'Enter text or a URL to encode.' };
  }
  try {
    const output = mode === 'component' ? encodeURIComponent(input) : encodeURI(input);
    return { ok: true, output };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Encoding failed: ${err.message}`
          : 'Unable to encode input (invalid Unicode surrogate pair).',
    };
  }
}

export function decodeUrlValue(
  input: string,
  mode: UrlEncodingMode = 'component',
  options: { plusAsSpace?: boolean } = {},
): UrlTransformResult {
  if (!input) {
    return { ok: false, error: 'Enter a percent-encoded string or URL to decode.' };
  }

  const badPercent = findMalformedPercentSequence(input);
  if (badPercent) {
    return {
      ok: false,
      error: `Malformed percent-encoding "${badPercent.sequence}" at character position ${badPercent.index + 1}. Percent signs must be followed by two hex digits (e.g. %20).`,
    };
  }

  const prepared = options.plusAsSpace && mode === 'component' ? input.replace(/\+/g, '%20') : input;

  try {
    const output = mode === 'component' ? decodeURIComponent(prepared) : decodeURI(prepared);
    return { ok: true, output };
  } catch {
    return {
      ok: false,
      error:
        'Malformed UTF-8 byte sequence in percent-encoded input. Verify that all %XX bytes form valid UTF-8 characters.',
    };
  }
}
