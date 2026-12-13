import { Code2, Minimize2, Play, ShieldCheck, Terminal, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DevCodeEditor,
  DevCodeOutput,
  DevErrorBanner,
  DevSuccessBanner,
} from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatHtml,
  minifyHtml,
  SAMPLE_HTML,
  type CodeFormatError,
  type CodeIndentOption,
} from '../../services/developer/codeFormatService';
import { buildSandboxedPlaygroundSrcDoc } from '../../services/developer/developerAdvancedService';
import { formatFileSize } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

type HtmlMode = 'format' | 'playground';

interface SandboxConsoleEntry {
  id: number;
  level: 'log' | 'warn' | 'error' | 'info';
  message: string;
}

const DEFAULT_PLAYGROUND_HTML = `<div class="card">
  <h2>TuttoTools Isolated Sandbox</h2>
  <p>Edit HTML, CSS, and JavaScript safely inside an opaque-origin iframe.</p>
  <button id="demo-btn" type="button">Trigger Event</button>
</div>`;

const DEFAULT_PLAYGROUND_CSS = `.card {
  max-width: 420px;
  padding: 20px;
  border-radius: 12px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
}
h2 { margin: 0 0 8px; color: #1e293b; font-size: 18px; }
p { margin: 0 0 14px; color: #475569; font-size: 14px; }
button {
  background: #4338ca;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 8px 14px;
  font-weight: 600;
  cursor: pointer;
}`;

const DEFAULT_PLAYGROUND_JS = `let clicks = 0;
console.info('Sandbox initialized.');
document.getElementById('demo-btn')?.addEventListener('click', () => {
  clicks += 1;
  console.log('Button clicked', clicks, 'time(s)');
});`;

export default function HtmlFormatterTool({ tool }: { tool: ToolDefinition }) {
  const [modeTab, setModeTab] = useState<HtmlMode>('format');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [tabWidth, setTabWidth] = useState<CodeIndentOption>(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CodeFormatError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Sandboxed Playground state
  const [pgHtml, setPgHtml] = useState(DEFAULT_PLAYGROUND_HTML);
  const [pgCss, setPgCss] = useState(DEFAULT_PLAYGROUND_CSS);
  const [pgJs, setPgJs] = useState(DEFAULT_PLAYGROUND_JS);
  const [sandboxSrcDoc, setSandboxSrcDoc] = useState<string>('');
  const [runCounter, setRunCounter] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<SandboxConsoleEntry[]>([]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const payload = event.data as
        | { source?: unknown; level?: unknown; message?: unknown }
        | null
        | undefined;
      if (!payload || payload.source !== 'toolora-sandbox') return;
      const level =
        payload.level === 'warn' || payload.level === 'error' || payload.level === 'info'
          ? payload.level
          : 'log';
      const message = typeof payload.message === 'string' ? payload.message : String(payload.message ?? '');
      setConsoleLogs((prev) => [
        ...prev.slice(-49),
        { id: Date.now() + Math.random(), level, message },
      ]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleAction = async (mode: 'format' | 'minify') => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = mode === 'format' ? await formatHtml(input, tabWidth) : await minifyHtml(input);
      if (!result.ok) {
        setError(result.error ?? { message: 'Unable to process HTML.' });
        return;
      }
      setOutput(result.output ?? '');
      const outBytes = result.outputBytes ?? 0;
      const delta = result.originalBytes - outBytes;
      const pct = result.originalBytes > 0 ? Math.round((delta / result.originalBytes) * 100) : 0;
      setStatusMessage(
        mode === 'format'
          ? `Formatted HTML (${formatFileSize(result.originalBytes)} → ${formatFileSize(outBytes)}).`
          : `Minified HTML (${formatFileSize(result.originalBytes)} → ${formatFileSize(outBytes)}, ${pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`}). Code is never executed in the DOM.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunSandbox = () => {
    setConsoleLogs([]);
    setRunCounter((c) => c + 1);
    setSandboxSrcDoc(buildSandboxedPlaygroundSrcDoc(pgHtml, pgCss, pgJs));
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="HTML tool modes"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80"
          >
            <button
              role="tab"
              type="button"
              aria-selected={modeTab === 'format'}
              onClick={() => setModeTab('format')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                modeTab === 'format'
                  ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                  : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Format &amp; Minify
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={modeTab === 'playground'}
              onClick={() => setModeTab('playground')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                modeTab === 'playground'
                  ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                  : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Sandboxed Playground
            </button>
          </div>

          {modeTab === 'format' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="html-indent"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Indent
                  </label>
                  <select
                    id="html-indent"
                    value={String(tabWidth)}
                    onChange={(e) => setTabWidth(e.target.value === '4' ? 4 : 2)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="2">2 spaces</option>
                    <option value="4">4 spaces</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('format')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busy ? 'Formatting...' : 'Format HTML'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('minify')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Minify HTML
                  </button>
                </div>
              </div>

              {error && (
                <DevErrorBanner
                  title="HTML Syntax Error"
                  message={error.message}
                  line={error.line}
                  column={error.column}
                />
              )}

              {statusMessage && !error && (
                <DevSuccessBanner title="HTML processed locally" detail={statusMessage} />
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <DevCodeEditor
                  label="HTML Input"
                  value={input}
                  onChange={(next) => {
                    setInput(next);
                    setError(null);
                  }}
                  placeholder="Paste HTML markup here..."
                  acceptFileTypes=".html,.htm,text/html"
                  onLoadExample={() => {
                    setInput(SAMPLE_HTML);
                    setError(null);
                    setStatusMessage(null);
                  }}
                  onFileError={(msg) => setError({ message: msg })}
                />

                <DevCodeOutput
                  label="HTML Output (Plain Text — Never Executed)"
                  value={output}
                  placeholder="Formatted or minified HTML will appear here as plain text."
                  downloadFileName="formatted.html"
                  downloadMimeType="text/html;charset=utf-8"
                />
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <div className="flex items-start gap-2.5 text-xs text-emerald-950 dark:text-emerald-200">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Strict iframe isolation:</strong> Preview runs only when you click <em>Run in Sandbox</em> inside <code className="font-mono">sandbox=&quot;allow-scripts&quot;</code> without <code className="font-mono">allow-same-origin</code>, so scripts cannot access parent DOM, cookies, or localStorage.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunSandbox}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Run in Sandbox
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxSrcDoc('');
                      setConsoleLogs([]);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <label
                    htmlFor="pg-html"
                    className="border-b border-slate-200 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300"
                  >
                    HTML
                  </label>
                  <textarea
                    id="pg-html"
                    rows={8}
                    value={pgHtml}
                    onChange={(e) => setPgHtml(e.target.value)}
                    className="w-full flex-1 resize-y bg-transparent p-3 font-mono text-xs text-slate-900 focus:outline-none dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <label
                    htmlFor="pg-css"
                    className="border-b border-slate-200 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300"
                  >
                    CSS
                  </label>
                  <textarea
                    id="pg-css"
                    rows={8}
                    value={pgCss}
                    onChange={(e) => setPgCss(e.target.value)}
                    className="w-full flex-1 resize-y bg-transparent p-3 font-mono text-xs text-slate-900 focus:outline-none dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <label
                    htmlFor="pg-js"
                    className="border-b border-slate-200 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300"
                  >
                    JavaScript
                  </label>
                  <textarea
                    id="pg-js"
                    rows={8}
                    value={pgJs}
                    onChange={(e) => setPgJs(e.target.value)}
                    className="w-full flex-1 resize-y bg-transparent p-3 font-mono text-xs text-slate-900 focus:outline-none dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="border-b border-slate-200 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300">
                    Isolated Preview Frame
                  </div>
                  {sandboxSrcDoc ? (
                    <iframe
                      key={runCounter}
                      title="Sandboxed HTML preview"
                      sandbox="allow-scripts"
                      srcDoc={sandboxSrcDoc}
                      className="h-[320px] w-full bg-white"
                    />
                  ) : (
                    <div className="flex h-[260px] items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Click <strong>Run in Sandbox</strong> to render your HTML, CSS, and JavaScript inside the isolated preview frame.
                    </div>
                  )}
                </div>

                <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                      Sandbox Console ({consoleLogs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setConsoleLogs([])}
                      className="text-[11px] font-medium text-slate-400 hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="h-[280px] overflow-y-auto p-3 font-mono text-xs">
                    {consoleLogs.length === 0 ? (
                      <p className="text-slate-500">Console output from the sandboxed frame appears here.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {consoleLogs.map((entry) => (
                          <li
                            key={entry.id}
                            className={
                              entry.level === 'error'
                                ? 'text-rose-400'
                                : entry.level === 'warn'
                                  ? 'text-amber-300'
                                  : entry.level === 'info'
                                    ? 'text-sky-300'
                                    : 'text-emerald-300'
                            }
                          >
                            <span className="mr-1.5 uppercase opacity-70">[{entry.level}]</span>
                            {entry.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}

