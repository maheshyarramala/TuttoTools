export type RenameCaseMode = 'keep' | 'lower' | 'upper' | 'title' | 'kebab' | 'snake';
export type RenameDateStamp = 'none' | 'dd-mm-yyyy' | 'yyyy-mm-dd';

export interface RenameRules {
  prefix: string;
  suffix: string;
  find: string;
  replace: string;
  useRegex: boolean;
  caseSensitive: boolean;
  caseMode: RenameCaseMode;
  numberingEnabled: boolean;
  numberStart: number;
  numberStep: number;
  numberPad: number;
  numberPosition: 'prefix' | 'suffix';
  numberSeparator: string;
  dateStamp: RenameDateStamp;
  lowercaseExtension: boolean;
}

export const DEFAULT_RENAME_RULES: RenameRules = {
  prefix: '',
  suffix: '',
  find: '',
  replace: '',
  useRegex: false,
  caseSensitive: false,
  caseMode: 'keep',
  numberingEnabled: false,
  numberStart: 1,
  numberStep: 1,
  numberPad: 3,
  numberPosition: 'suffix',
  numberSeparator: '-',
  dateStamp: 'none',
  lowercaseExtension: false,
};

export interface BatchRenamePreviewItem {
  index: number;
  originalName: string;
  proposedName: string;
  changed: boolean;
  hasConflict: boolean;
  conflictReason?: string;
}

export interface BatchRenamePreviewResult {
  items: BatchRenamePreviewItem[];
  regexError?: string;
  conflictCount: number;
  changedCount: number;
}

function splitNameAndExtension(fileName: string): { stem: string; ext: string } {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return { stem: fileName, ext: '' };
  }
  return {
    stem: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

function sanitizeSegment(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function applyCaseTransform(stem: string, mode: RenameCaseMode): string {
  switch (mode) {
    case 'lower':
      return stem.toLowerCase();
    case 'upper':
      return stem.toUpperCase();
    case 'title':
      return stem
        .toLowerCase()
        .replace(/(^|[\s_-]+)([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    case 'kebab':
      return stem
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();
    case 'snake':
      return stem
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[\s-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .toLowerCase();
    case 'keep':
    default:
      return stem;
  }
}

function formatStamp(mode: RenameDateStamp, date: Date): string {
  if (mode === 'none') return '';
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return mode === 'dd-mm-yyyy' ? `${dd}-${mm}-${yyyy}` : `${yyyy}-${mm}-${dd}`;
}

/**
 * Computes a live preview of batch file renames with collision and invalid-name detection.
 */
export function previewBatchRename(
  fileNames: string[],
  rules: RenameRules,
  manualOverrides: Record<number, string> = {},
  referenceDate: Date = new Date(),
): BatchRenamePreviewResult {
  let compiledRegex: RegExp | null = null;
  let regexError: string | undefined;

  if (rules.find) {
    if (rules.useRegex) {
      try {
        compiledRegex = new RegExp(rules.find, rules.caseSensitive ? 'g' : 'gi');
      } catch (err) {
        regexError = err instanceof Error ? err.message : 'Invalid regular expression.';
      }
    } else {
      const escaped = rules.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      compiledRegex = new RegExp(escaped, rules.caseSensitive ? 'g' : 'gi');
    }
  }

  const stamp = formatStamp(rules.dateStamp, referenceDate);
  const start = Number.isFinite(rules.numberStart) ? Math.max(0, Math.round(rules.numberStart)) : 1;
  const step = Number.isFinite(rules.numberStep) ? Math.max(1, Math.round(rules.numberStep)) : 1;
  const pad = Number.isFinite(rules.numberPad) ? Math.max(1, Math.min(6, Math.round(rules.numberPad))) : 3;

  const rawItems = fileNames.map((originalName, index) => {
    const manual = manualOverrides[index];
    if (typeof manual === 'string' && manual.trim().length > 0) {
      const cleanedManual = sanitizeSegment(manual);
      return {
        index,
        originalName,
        proposedName: cleanedManual || originalName,
      };
    }

    const { stem: initialStem, ext: initialExt } = splitNameAndExtension(originalName);
    let stem = initialStem;

    if (compiledRegex) {
      stem = stem.replace(compiledRegex, rules.replace);
    }

    stem = applyCaseTransform(stem, rules.caseMode);

    if (rules.prefix) {
      stem = `${rules.prefix}${stem}`;
    }
    if (rules.suffix) {
      stem = `${stem}${rules.suffix}`;
    }

    if (stamp) {
      stem = `${stem}-${stamp}`;
    }

    if (rules.numberingEnabled) {
      const seq = String(start + index * step).padStart(pad, '0');
      const sep = rules.numberSeparator ?? '-';
      stem = rules.numberPosition === 'prefix' ? `${seq}${sep}${stem}` : `${stem}${sep}${seq}`;
    }

    stem = sanitizeSegment(stem) || `file-${index + 1}`;
    const ext = rules.lowercaseExtension ? initialExt.toLowerCase() : initialExt;
    const proposedName = `${stem}${ext}`;

    return { index, originalName, proposedName };
  });

  // Detect case-insensitive duplicates across outputs
  const nameCounts = new Map<string, number>();
  for (const item of rawItems) {
    const key = item.proposedName.toLowerCase();
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }

  let conflictCount = 0;
  let changedCount = 0;

  const items: BatchRenamePreviewItem[] = rawItems.map((item) => {
    const key = item.proposedName.toLowerCase();
    const duplicate = (nameCounts.get(key) ?? 0) > 1;
    const invalidEmpty = item.proposedName.trim().length === 0 || item.proposedName === '.' || item.proposedName === '..';
    const hasConflict = duplicate || invalidEmpty;
    if (hasConflict) conflictCount += 1;
    const changed = item.proposedName !== item.originalName;
    if (changed) changedCount += 1;

    return {
      index: item.index,
      originalName: item.originalName,
      proposedName: item.proposedName,
      changed,
      hasConflict,
      conflictReason: invalidEmpty
        ? 'Filename cannot be empty.'
        : duplicate
          ? 'Duplicate output filename — enable sequential numbering or edit manually.'
          : undefined,
    };
  });

  return {
    items,
    regexError,
    conflictCount,
    changedCount,
  };
}

/**
 * Deduplicates conflicting filenames by appending -1, -2, etc. before the file extension.
 */
export function resolveFilenameConflicts(items: BatchRenamePreviewItem[]): BatchRenamePreviewItem[] {
  const used = new Set<string>();
  return items.map((item) => {
    let candidate = item.proposedName;
    const { stem, ext } = splitNameAndExtension(candidate);
    let counter = 1;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${stem}-${counter}${ext}`;
      counter += 1;
    }
    used.add(candidate.toLowerCase());
    return {
      ...item,
      proposedName: candidate,
      changed: candidate !== item.originalName,
      hasConflict: false,
      conflictReason: undefined,
    };
  });
}

function escapePosixSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function escapeWindowsDoubleQuote(value: string): string {
  return `"${value.replace(/"/g, '')}"`;
}

/**
 * Generates a ready-to-run shell script (.sh) or Windows batch script (.bat) for local desktop renaming.
 */
export function buildRenameScript(
  items: BatchRenamePreviewItem[],
  platform: 'unix' | 'windows',
): string {
  const changed = items.filter((item) => item.changed && !item.hasConflict);
  if (platform === 'windows') {
    const lines = ['@echo off', 'REM Generated locally by TuttoTools Batch File Renamer'];
    for (const item of changed) {
      lines.push(`ren ${escapeWindowsDoubleQuote(item.originalName)} ${escapeWindowsDoubleQuote(item.proposedName)}`);
    }
    return lines.join('\r\n');
  }
  const lines = ['#!/usr/bin/env bash', '# Generated locally by TuttoTools Batch File Renamer', 'set -euo pipefail'];
  for (const item of changed) {
    lines.push(`mv -n -- ${escapePosixSingleQuote(item.originalName)} ${escapePosixSingleQuote(item.proposedName)}`);
  }
  return lines.join('\n');
}
