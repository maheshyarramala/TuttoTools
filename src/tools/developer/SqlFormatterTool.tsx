import { Database } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DevCodeEditor,
  DevCodeOutput,
  DevErrorBanner,
  DevSuccessBanner,
} from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { validateSqlStructure } from '../../services/developer/developerAdvancedService';
import {
  SAMPLE_SQL,
  SQL_DIALECT_LABELS,
  type SqlDialectOption,
  type SqlIndentOption,
  type SqlKeywordCaseOption,
} from '../../services/developer/sqlConstants';
import type { ToolDefinition } from '../../types/tool';

export default function SqlFormatterTool({ tool }: { tool: ToolDefinition }) {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [language, setLanguage] = useState<SqlDialectOption>('sql');
  const [keywordCase, setKeywordCase] = useState<SqlKeywordCaseOption>('upper');
  const [tabWidth, setTabWidth] = useState<SqlIndentOption>(2);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [formatting, setFormatting] = useState(false);
  const sqlCheck = useMemo(() => (input.trim() ? validateSqlStructure(input) : null), [input]);

  const handleFormat = async () => {
    setError(null);
    setStatusMessage(null);
    setFormatting(true);
    try {
      const { formatSqlQuery } = await import('../../services/developer/sqlService');
      const result = formatSqlQuery(input, { language, keywordCase, tabWidth });
      if (!result.ok) {
        setError(result.error ?? 'Unable to format SQL query.');
        return;
      }
      setOutput(result.output ?? '');
      setStatusMessage(
        `Formatted SQL using ${SQL_DIALECT_LABELS[language]} (${keywordCase} keywords, ${tabWidth}-space indent).`,
      );
    } catch {
      setError('Unable to load the local SQL formatter.');
    } finally {
      setFormatting(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="sql-dialect"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Dialect
                </label>
                <select
                  id="sql-dialect"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SqlDialectOption)}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(SQL_DIALECT_LABELS) as SqlDialectOption[]).map((dialect) => (
                    <option key={dialect} value={dialect}>
                      {SQL_DIALECT_LABELS[dialect]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="sql-keyword-case"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Keywords
                </label>
                <select
                  id="sql-keyword-case"
                  value={keywordCase}
                  onChange={(e) => setKeywordCase(e.target.value as SqlKeywordCaseOption)}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="upper">UPPERCASE</option>
                  <option value="lower">lowercase</option>
                  <option value="preserve">Preserve original</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="sql-indent"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Indent
                </label>
                <select
                  id="sql-indent"
                  value={String(tabWidth)}
                  onChange={(e) => setTabWidth(e.target.value === '4' ? 4 : 2)}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="2">2 spaces</option>
                  <option value="4">4 spaces</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={formatting}
              onClick={() => void handleFormat()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              {formatting ? 'Formatting...' : 'Format SQL'}
            </button>
          </div>

          {error && <DevErrorBanner title="SQL Formatting Error" message={error} />}
          {statusMessage && !error && (
            <DevSuccessBanner title="SQL formatted locally" detail={statusMessage} />
          )}

          {sqlCheck && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                !sqlCheck.valid
                  ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200'
                  : sqlCheck.diagnostics.length > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
              }`}
            >
              <p className="font-semibold">
                SQL Diagnostics: {sqlCheck.valid ? 'Structure valid' : 'Syntax errors detected'} · {sqlCheck.statementCount} statement(s)
              </p>
              {sqlCheck.diagnostics.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                  {sqlCheck.diagnostics.map((d, i) => (
                    <li key={i}>
                      <strong className="uppercase">{d.level}:</strong> {d.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <DevCodeEditor
              label="SQL Query Input"
              value={input}
              onChange={(next) => {
                setInput(next);
                setError(null);
              }}
              placeholder="Paste SELECT, INSERT, UPDATE, DELETE, or JOIN queries here..."
              acceptFileTypes=".sql,.txt,text/plain"
              onLoadExample={() => {
                setInput(SAMPLE_SQL);
                setError(null);
                setStatusMessage(null);
              }}
              onFileError={(msg) => setError(msg)}
            />

            <DevCodeOutput
              label="Formatted SQL Output"
              value={output}
              placeholder="Formatted SQL will appear here."
              downloadFileName="query.sql"
              downloadMimeType="text/plain;charset=utf-8"
            />
          </div>
        </div>
      }
    />
  );
}
