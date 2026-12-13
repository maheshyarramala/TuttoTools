import {
  CheckCircle2,
  Code2,
  FileCode2,
  GitCompare,
  Minimize2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import {
  DevCodeEditor,
  DevCodeOutput,
  DevErrorBanner,
  DevSuccessBanner,
} from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  diffJsonValues,
  evaluateJsonPath,
  generateTypeScriptFromJson,
  validateJsonAgainstSchema,
  type JsonDiffEntry,
  type JsonSchemaValidationResult,
} from '../../services/data/jsonXmlQueryService';
import {
  processJsonAsync,
  SAMPLE_JSON,
  type JsonErrorLocation,
  type JsonIndentOption,
  type JsonStats,
} from '../../services/developer/jsonService';
import type { ToolDefinition } from '../../types/tool';

type JsonWorkbenchTab = 'format' | 'schema' | 'jsonpath' | 'typescript' | 'diff';

const SAMPLE_SCHEMA = JSON.stringify(
  {
    type: 'object',
    required: ['project', 'features'],
    properties: {
      project: { type: 'string', minLength: 2 },
      version: { type: 'string' },
      features: { type: 'array', minItems: 1, items: { type: 'string' } },
    },
  },
  null,
  2,
);

const SAMPLE_DIFF_RIGHT = JSON.stringify(
  {
    project: 'TuttoTools',
    version: '2.0.0',
    browserLocal: true,
    features: ['Format', 'Validate', 'JSONPath', 'Schema'],
  },
  null,
  2,
);

export default function JsonFormatterTool({ tool }: { tool: ToolDefinition }) {
  const [activeTab, setActiveTab] = useState<JsonWorkbenchTab>('format');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [indent, setIndent] = useState<JsonIndentOption>(2);
  const [sortKeys, setSortKeys] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<JsonErrorLocation | null>(null);
  const [stats, setStats] = useState<JsonStats | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Advanced workbench states
  const [schemaInput, setSchemaInput] = useState(SAMPLE_SCHEMA);
  const [schemaResult, setSchemaResult] = useState<JsonSchemaValidationResult | null>(null);
  const [jsonPathExpr, setJsonPathExpr] = useState('$');
  const [jsonPathOutput, setJsonPathOutput] = useState('');
  const [jsonPathCount, setJsonPathCount] = useState<number | null>(null);
  const [tsRootName, setTsRootName] = useState('RootPayload');
  const [tsOutput, setTsOutput] = useState('');
  const [diffRightInput, setDiffRightInput] = useState(SAMPLE_DIFF_RIGHT);
  const [diffEntries, setDiffEntries] = useState<JsonDiffEntry[] | null>(null);
  const [workbenchError, setWorkbenchError] = useState<string | null>(null);

  const runAction = async (mode: 'format' | 'minify' | 'validate') => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await processJsonAsync(input, mode, { indent, sortKeys });
      if (!result.valid) {
        setError(result.error ?? { message: 'Invalid JSON syntax.' });
        setStats(null);
        return;
      }
      setStats(result.stats ?? null);
      if (mode === 'validate') {
        setStatusMessage(
          `Valid JSON (${result.stats?.topLevelType ?? 'document'}, ${result.stats?.keyCount ?? 0} keys, max depth ${result.stats?.maxDepth ?? 1}).`,
        );
      } else {
        setOutput(result.output ?? '');
        setStatusMessage(
          mode === 'format'
            ? `Formatted valid JSON (${result.stats?.lines ?? 0} lines, ${result.stats?.keyCount ?? 0} keys).`
            : `Minified valid JSON (${result.stats?.bytes ?? 0} bytes).`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const parseSourceJson = (): unknown => {
    const source = input.trim();
    if (!source) {
      throw new Error('Enter or load JSON input first.');
    }
    return JSON.parse(source);
  };

  const runSchemaValidation = () => {
    setWorkbenchError(null);
    try {
      const data = parseSourceJson();
      const schema = JSON.parse(schemaInput);
      setSchemaResult(validateJsonAgainstSchema(data, schema));
    } catch (err) {
      setSchemaResult(null);
      setWorkbenchError(err instanceof Error ? err.message : 'Unable to validate JSON against schema.');
    }
  };

  const runJsonPathQuery = () => {
    setWorkbenchError(null);
    try {
      const data = parseSourceJson();
      const matches = evaluateJsonPath(data, jsonPathExpr);
      setJsonPathCount(matches.length);
      setJsonPathOutput(JSON.stringify(matches, null, 2));
    } catch (err) {
      setJsonPathCount(null);
      setJsonPathOutput('');
      setWorkbenchError(err instanceof Error ? err.message : 'Invalid JSONPath query.');
    }
  };

  const runGenerateTs = () => {
    setWorkbenchError(null);
    try {
      const data = parseSourceJson();
      setTsOutput(generateTypeScriptFromJson(data, tsRootName.trim() || 'RootPayload'));
    } catch (err) {
      setTsOutput('');
      setWorkbenchError(err instanceof Error ? err.message : 'Unable to infer TypeScript interfaces.');
    }
  };

  const runJsonDiff = () => {
    setWorkbenchError(null);
    try {
      const left = parseSourceJson();
      const right = JSON.parse(diffRightInput);
      setDiffEntries(diffJsonValues(left, right));
    } catch (err) {
      setDiffEntries(null);
      setWorkbenchError(err instanceof Error ? err.message : 'Both Left and Right inputs must be valid JSON.');
    }
  };

  const TABS: { id: JsonWorkbenchTab; label: string; icon: typeof Code2 }[] = [
    { id: 'format', label: 'Format & Validate', icon: Code2 },
    { id: 'schema', label: 'JSON Schema', icon: ShieldCheck },
    { id: 'jsonpath', label: 'JSONPath Query', icon: Search },
    { id: 'typescript', label: 'JSON → TypeScript', icon: FileCode2 },
    { id: 'diff', label: 'JSON Diff', icon: GitCompare },
  ];

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Workbench Mode Tabs */}
          <div
            role="tablist"
            aria-label="JSON workbench modes"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setWorkbenchError(null);
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                      : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'format' && (
            <>
              {/* Controls bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="json-indent"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Indent
                    </label>
                    <select
                      id="json-indent"
                      value={indent === '\t' ? 'tab' : String(indent)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIndent(val === 'tab' ? '\t' : val === '4' ? 4 : 2);
                      }}
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="2">2 spaces</option>
                      <option value="4">4 spaces</option>
                      <option value="tab">Tabs</option>
                    </select>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={sortKeys}
                      onChange={(e) => setSortKeys(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Sort keys alphabetically
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('format')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busy ? 'Working...' : 'Format JSON'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('minify')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Minify
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('validate')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Validate
                  </button>
                </div>
              </div>

              {error && (
                <DevErrorBanner
                  title="Invalid JSON"
                  message={error.message}
                  line={error.line}
                  column={error.column}
                />
              )}

              {statusMessage && !error && (
                <DevSuccessBanner
                  title="Valid JSON"
                  detail={
                    stats
                      ? `${statusMessage} Top-level: ${stats.topLevelType}, depth: ${stats.maxDepth}.`
                      : statusMessage
                  }
                />
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="JSON Input"
                  value={input}
                  onChange={(next) => {
                    setInput(next);
                    setError(null);
                  }}
                  placeholder='Paste JSON here, e.g. {"hello": "world"}'
                  acceptFileTypes=".json,application/json,text/plain"
                  maxUploadBytes={15 * 1024 * 1024}
                  onLoadExample={() => {
                    setInput(SAMPLE_JSON);
                    setError(null);
                    setStatusMessage(null);
                  }}
                  onFileError={(msg) => setError({ message: msg })}
                />

                <DevCodeOutput
                  label="Formatted / Minified JSON"
                  value={output}
                  placeholder="Formatted or minified JSON output will appear here."
                  downloadFileName="formatted.json"
                  downloadMimeType="application/json;charset=utf-8"
                />
              </div>
            </>
          )}

          {activeTab !== 'format' && workbenchError && (
            <DevErrorBanner title="JSON Workbench Error" message={workbenchError} />
          )}

          {activeTab === 'schema' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Validate your JSON document locally against a JSON Schema Draft-07 subset (<code className="font-mono">type</code>, <code className="font-mono">required</code>, <code className="font-mono">properties</code>, <code className="font-mono">items</code>, <code className="font-mono">enum</code>, <code className="font-mono">minimum/maximum</code>, <code className="font-mono">pattern</code>).
                </p>
                <button
                  type="button"
                  onClick={runSchemaValidation}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Validate Against Schema
                </button>
              </div>

              {schemaResult && (
                schemaResult.valid ? (
                  <DevSuccessBanner
                    title="Schema Validation Passed"
                    detail="JSON document conforms to all rules defined in the schema."
                  />
                ) : (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                    <p className="text-xs font-bold text-rose-800 dark:text-rose-300">
                      Schema Validation Failed ({schemaResult.issues.length} issue{schemaResult.issues.length === 1 ? '' : 's'})
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-rose-800 dark:text-rose-200">
                      {schemaResult.issues.map((issue, idx) => (
                        <li key={`${issue.path}-${idx}`} className="font-mono">
                          <strong>{issue.path}</strong>: {issue.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="JSON Document"
                  value={input}
                  onChange={setInput}
                  placeholder='Paste JSON document here...'
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => setInput(SAMPLE_JSON)}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
                <DevCodeEditor
                  label="JSON Schema"
                  value={schemaInput}
                  onChange={setSchemaInput}
                  placeholder='Paste JSON Schema object here...'
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => setSchemaInput(SAMPLE_SCHEMA)}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
              </div>
            </div>
          )}

          {activeTab === 'jsonpath' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <label htmlFor="jsonpath-expression" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  JSONPath Expression
                </label>
                <input
                  id="jsonpath-expression"
                  type="text"
                  value={jsonPathExpr}
                  onChange={(e) => setJsonPathExpr(e.target.value)}
                  placeholder="$.features[*]"
                  className="min-h-[38px] min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={runJsonPathQuery}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Run Query
                </button>
              </div>

              {jsonPathCount !== null && (
                <DevSuccessBanner
                  title={`JSONPath Matched ${jsonPathCount} Value${jsonPathCount === 1 ? '' : 's'}`}
                  detail={`Expression "${jsonPathExpr}" evaluated locally against JSON document.`}
                />
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="JSON Input"
                  value={input}
                  onChange={setInput}
                  placeholder='Paste JSON document to query...'
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => {
                    setInput(SAMPLE_JSON);
                    setJsonPathExpr('$.features[*]');
                  }}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
                <DevCodeOutput
                  label="JSONPath Query Matches"
                  value={jsonPathOutput}
                  placeholder="Query results will appear here as a JSON array."
                  downloadFileName="jsonpath-results.json"
                  downloadMimeType="application/json;charset=utf-8"
                />
              </div>
            </div>
          )}

          {activeTab === 'typescript' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-2">
                  <label htmlFor="ts-root-name" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Root Interface Name
                  </label>
                  <input
                    id="ts-root-name"
                    type="text"
                    value={tsRootName}
                    onChange={(e) => setTsRootName(e.target.value)}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={runGenerateTs}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate TypeScript Interfaces
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="JSON Source"
                  value={input}
                  onChange={setInput}
                  placeholder='Paste JSON payload to infer interfaces...'
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => setInput(SAMPLE_JSON)}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
                <DevCodeOutput
                  label="Generated TypeScript Interfaces"
                  value={tsOutput}
                  placeholder="Generated TypeScript declarations will appear here."
                  downloadFileName="types.ts"
                  downloadMimeType="text/typescript;charset=utf-8"
                />
              </div>
            </div>
          )}

          {activeTab === 'diff' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Deep structural comparison ignoring whitespace and key order. Highlights added, removed, and modified JSON paths.
                </p>
                <button
                  type="button"
                  onClick={runJsonDiff}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                  Compare JSON
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="Left JSON (Baseline)"
                  value={input}
                  onChange={setInput}
                  placeholder="Paste baseline JSON..."
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => setInput(SAMPLE_JSON)}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
                <DevCodeEditor
                  label="Right JSON (Updated)"
                  value={diffRightInput}
                  onChange={setDiffRightInput}
                  placeholder="Paste updated JSON..."
                  acceptFileTypes=".json,application/json"
                  onLoadExample={() => setDiffRightInput(SAMPLE_DIFF_RIGHT)}
                  onFileError={(msg) => setWorkbenchError(msg)}
                />
              </div>

              {diffEntries && (
                <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Structural Diff Results ({diffEntries.length} difference{diffEntries.length === 1 ? '' : 's'})
                    </span>
                  </div>
                  {diffEntries.length === 0 ? (
                    <p className="p-4 text-xs text-emerald-700 dark:text-emerald-300">
                      No structural differences found. Both JSON payloads are semantically identical.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-2">Path</th>
                            <th className="px-4 py-2">Change</th>
                            <th className="px-4 py-2">Left</th>
                            <th className="px-4 py-2">Right</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800">
                          {diffEntries.map((entry, idx) => (
                            <tr key={`${entry.path}-${idx}`}>
                              <td className="px-4 py-2 font-semibold text-slate-900 dark:text-slate-100">{entry.path}</td>
                              <td className="px-4 py-2">
                                <span
                                  className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                    entry.kind === 'added'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : entry.kind === 'removed'
                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  }`}
                                >
                                  {entry.kind}
                                </span>
                              </td>
                              <td className="max-w-xs truncate px-4 py-2 text-slate-600 dark:text-slate-400">
                                {entry.leftValue !== undefined ? JSON.stringify(entry.leftValue) : '—'}
                              </td>
                              <td className="max-w-xs truncate px-4 py-2 text-slate-800 dark:text-slate-200">
                                {entry.rightValue !== undefined ? JSON.stringify(entry.rightValue) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      }
    />
  );
}

