export interface ParsedRangeGroup {
  label: string;
  pages: number[];
}

export interface PageSelectionResult {
  valid: boolean;
  pages: number[];
  error?: string;
}

export interface SplitGroupsResult {
  valid: boolean;
  groups: ParsedRangeGroup[];
  error?: string;
}

/**
 * Parses a page selection string like "1, 3, 5-8" into sorted unique 1-based page numbers.
 * Strictly validates bounds against 1..maxPages without throwing on malformed input.
 */
export function parsePageSelection(input: string, maxPages: number): PageSelectionResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, pages: [], error: 'Please enter at least one page number or range.' };
  }
  if (maxPages < 1) {
    return { valid: false, pages: [], error: 'The document has no valid pages.' };
  }

  const tokens = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, pages: [], error: 'Please enter at least one page number or range.' };
  }

  const pageSet = new Set<number>();
  const orderedPages: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const page = Number.parseInt(token, 10);
      if (page < 1 || page > maxPages) {
        return {
          valid: false,
          pages: [],
          error: `Page ${page} is out of range. This PDF has ${maxPages} ${maxPages === 1 ? 'page' : 'pages'}.`,
        };
      }
      if (!pageSet.has(page)) {
        pageSet.add(page);
        orderedPages.push(page);
      }
      continue;
    }

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return {
          valid: false,
          pages: [],
          error: `Range "${token}" is out of range (1–${maxPages}).`,
        };
      }
      if (start > end) {
        return {
          valid: false,
          pages: [],
          error: `Invalid range "${token}": start page (${start}) must be less than or equal to end page (${end}).`,
        };
      }
      for (let p = start; p <= end; p += 1) {
        if (!pageSet.has(p)) {
          pageSet.add(p);
          orderedPages.push(p);
        }
      }
      continue;
    }

    return {
      valid: false,
      pages: [],
      error: `Invalid page syntax "${token}". Use numbers and ranges like "1, 3, 5-8".`,
    };
  }

  return { valid: true, pages: orderedPages };
}

/**
 * Parses a page selection string like "3-1, 2, 2" preserving exact user order,
 * reverse ranges (e.g. "3-1"), and repeated pages (useful for custom PDF merging).
 */
export function parseOrderedPageSelection(input: string, maxPages: number): PageSelectionResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, pages: [], error: 'Please enter at least one page number or range.' };
  }
  if (maxPages < 1) {
    return { valid: false, pages: [], error: 'The document has no valid pages.' };
  }

  const tokens = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, pages: [], error: 'Please enter at least one page number or range.' };
  }

  const orderedPages: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const page = Number.parseInt(token, 10);
      if (page < 1 || page > maxPages) {
        return {
          valid: false,
          pages: [],
          error: `Page ${page} is out of range. This PDF has ${maxPages} ${maxPages === 1 ? 'page' : 'pages'}.`,
        };
      }
      orderedPages.push(page);
      continue;
    }

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return {
          valid: false,
          pages: [],
          error: `Range "${token}" is out of range (1–${maxPages}).`,
        };
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        orderedPages.push(p);
      }
      continue;
    }

    return {
      valid: false,
      pages: [],
      error: `Invalid page syntax "${token}". Use numbers and ranges like "1, 3-1, 5".`,
    };
  }

  return { valid: true, pages: orderedPages };
}

/**
 * Parses comma-separated or newline-separated split groups (e.g. "1-3, 4-6, 7")
 * where each token becomes its own output PDF.
 */
export function parseSplitRanges(input: string, maxPages: number): SplitGroupsResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, groups: [], error: 'Enter at least one range (for example: 1-3, 4-6).' };
  }

  const tokens = trimmed
    .split(/[,\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, groups: [], error: 'Enter at least one valid page or range.' };
  }

  const groups: ParsedRangeGroup[] = [];

  for (const token of tokens) {
    const parsed = parsePageSelection(token, maxPages);
    if (!parsed.valid) {
      return { valid: false, groups: [], error: parsed.error };
    }
    const label =
      parsed.pages.length === 1
        ? `page-${parsed.pages[0]}`
        : `pages-${parsed.pages[0]}-to-${parsed.pages[parsed.pages.length - 1]}`;
    groups.push({ label, pages: parsed.pages });
  }

  return { valid: true, groups };
}

/**
 * Converts hex color like "#1e40af" into normalized 0..1 RGB tuple for pdf-lib.
 */
export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace(/^#/, '').trim();
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;

  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 0.15, g: 0.15, b: 0.2 };
  }

  return {
    r: Number.parseInt(expanded.slice(0, 2), 16) / 255,
    g: Number.parseInt(expanded.slice(2, 4), 16) / 255,
    b: Number.parseInt(expanded.slice(4, 6), 16) / 255,
  };
}
