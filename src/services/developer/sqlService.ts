import { format, type KeywordCase, type SqlLanguage } from 'sql-formatter';
import type { SqlFormatOptions, SqlFormatResult } from './sqlConstants';

export {
  SAMPLE_SQL,
  SQL_DIALECT_LABELS,
  type SqlDialectOption,
  type SqlFormatOptions,
  type SqlFormatResult,
  type SqlIndentOption,
  type SqlKeywordCaseOption,
} from './sqlConstants';

const MAX_SQL_BYTES = 2 * 1024 * 1024; // 2 MB safe cap

export function formatSqlQuery(input: string, options: SqlFormatOptions = {}): SqlFormatResult {
  if (!input.trim()) {
    return {
      ok: false,
      error: 'Enter a SQL query to format.',
    };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_SQL_BYTES) {
    return {
      ok: false,
      error: 'SQL input exceeds the 2 MB browser-safe formatting limit.',
    };
  }

  try {
    const formatted = format(input, {
      language: (options.language ?? 'sql') as SqlLanguage,
      keywordCase: (options.keywordCase ?? 'upper') as KeywordCase,
      tabWidth: options.tabWidth ?? 2,
      linesBetweenQueries: 2,
    });
    return {
      ok: true,
      output: formatted,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to format SQL query.',
    };
  }
}
