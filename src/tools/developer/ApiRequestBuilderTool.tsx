import { useEffect, useRef, useState } from 'react';
import { DevCodeEditor, DevCodeOutput, DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import type { ToolDefinition } from '../../types/tool';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
interface ApiResponse {
  status: number;
  statusText: string;
  ok: boolean;
  durationMs: number;
  url: string;
  headers: string;
  body: string;
  truncated: boolean;
}
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const SAMPLE_HEADERS = JSON.stringify({ Accept: 'application/json' }, null, 2);
const SAMPLE_BODY = JSON.stringify({ title: 'TuttoTools API test', completed: false }, null, 2);

async function readLimitedResponse(response: Response): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: '', truncated: false };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        const allowed = Math.max(0, value.byteLength - (total - MAX_RESPONSE_BYTES));
        text += decoder.decode(value.subarray(0, allowed), { stream: true });
        truncated = true;
        await reader.cancel();
        break;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { text, truncated };
  } finally {
    reader.releaseLock();
  }
}

export default function ApiRequestBuilderTool({ tool }: { tool: ToolDefinition }) {
  const [url, setUrl] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [headersText, setHeadersText] = useState(SAMPLE_HEADERS);
  const [body, setBody] = useState(SAMPLE_BODY);
  const [bodyMode, setBodyMode] = useState<'json' | 'text'>('json');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<ApiResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => () => abortRef.current?.abort(), []);

  const sendRequest = async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    setError(null);
    setResponse(null);

    let target: URL;
    try {
      target = new URL(url.trim());
      if (target.protocol !== 'https:' && target.protocol !== 'http:') throw new Error('Only HTTP and HTTPS URLs are supported.');
      if (target.username || target.password) throw new Error('For safety, credentials embedded in URLs are not accepted. Use an Authorization header instead.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid HTTP or HTTPS URL.');
      return;
    }

    let parsedHeaders: unknown;
    try {
      parsedHeaders = JSON.parse(headersText || '{}');
      if (!parsedHeaders || typeof parsedHeaders !== 'object' || Array.isArray(parsedHeaders)) throw new Error('Headers must be a JSON object with string values.');
      for (const [name, value] of Object.entries(parsedHeaders)) {
        if (typeof value !== 'string') throw new Error('Header "' + name + '" must have a string value.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Headers JSON is invalid.');
      return;
    }

    const headers = new Headers();
    try {
      for (const [name, value] of Object.entries(parsedHeaders as Record<string, string>)) headers.set(name, value);
    } catch {
      setError('One or more request headers are invalid. Check header names and values.');
      return;
    }

    const hasBody = !['GET', 'HEAD'].includes(method);
    if (hasBody && body.trim()) {
      if (bodyMode === 'json') {
        try { JSON.parse(body); } catch (cause) {
          setError('Request body is not valid JSON: ' + (cause instanceof Error ? cause.message : 'Parse error.'));
          return;
        }
        if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      } else if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'text/plain;charset=UTF-8');
      }
    }
    if (new TextEncoder().encode(body).byteLength > 1_048_576) {
      setError('Request body is limited to 1 MB.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(new DOMException('Request timed out after 30 seconds.', 'TimeoutError')), 30_000);
    setBusy(true);
    const started = performance.now();
    try {
      const result = await fetch(target.toString(), {
        method,
        headers,
        body: hasBody && body ? body : undefined,
        signal: controller.signal,
        redirect: 'follow',
        credentials: 'omit',
        cache: 'no-store',
      });
      const read = await readLimitedResponse(result);
      let responseBody = read.text;
      const contentType = result.headers.get('content-type') ?? '';
      if (responseBody && (contentType.includes('json') || responseBody.trimStart().startsWith('{') || responseBody.trimStart().startsWith('['))) {
        try { responseBody = JSON.stringify(JSON.parse(responseBody), null, 2); } catch { /* keep original response text */ }
      }
      const responseHeaders = [...result.headers.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => name + ': ' + value).join('\n');
      if (requestId === requestIdRef.current) {
        setResponse({
          status: result.status,
          statusText: result.statusText,
          ok: result.ok,
          durationMs: Math.round(performance.now() - started),
          url: result.url || target.toString(),
          headers: responseHeaders,
          body: responseBody,
          truncated: read.truncated,
        });
      }
    } catch (cause) {
      if (requestId === requestIdRef.current) {
        if (controller.signal.aborted) {
          setError(controller.signal.reason instanceof Error && controller.signal.reason.name === 'TimeoutError'
            ? 'Request timed out after 30 seconds.'
            : 'Request cancelled.');
        } else {
          setError('The request could not be completed. The endpoint may be offline or may block browser requests through CORS. This browser tool cannot bypass CORS or act as a server-side proxy. Details: ' + (cause instanceof Error ? cause.message : 'Network error.'));
        }
      }
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === controller) abortRef.current = null;
      if (requestId === requestIdRef.current) setBusy(false);
    }
  };

  const cancel = () => abortRef.current?.abort();
  const canSendBody = !['GET', 'HEAD'].includes(method);

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                HTTP method
                <select value={method} onChange={(event) => setMethod(event.target.value as HttpMethod)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                  {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'] as HttpMethod[]).map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Request URL
                <input value={url} onChange={(event) => setUrl(event.target.value)} type="url" inputMode="url" placeholder="https://api.example.com/resource" className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={sendRequest} disabled={busy} className="min-h-11 rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Sending…' : 'Send request'}</button>
              {busy && <button type="button" onClick={cancel} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>}
              <span className="self-center text-xs text-slate-500">30-second timeout · 1 MB request body limit</span>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DevCodeEditor label="Request headers (JSON object)" value={headersText} onChange={setHeadersText} rows={9} onLoadExample={() => setHeadersText(SAMPLE_HEADERS)} />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Request body</label>
                <select value={bodyMode} onChange={(event) => setBodyMode(event.target.value as 'json' | 'text')} disabled={!canSendBody} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                  <option value="json">JSON</option><option value="text">Raw text</option>
                </select>
              </div>
              <textarea value={body} onChange={(event) => setBody(event.target.value)} disabled={!canSendBody} rows={9} spellCheck={false} className="w-full rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-800" aria-label="Request body" />
              {!canSendBody && <p className="text-xs text-slate-500">GET and HEAD requests do not send a body.</p>}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            Requests are sent directly from your browser to the URL you enter. Use only APIs you trust. Authorization tokens and request data are sent to that endpoint, not to TuttoTools. Browser CORS rules still apply; this tool does not bypass them or use a proxy.
          </div>

          {error && <DevErrorBanner message={error} />}
          {response && (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Response</h2>
                  <p className="mt-1 break-all text-xs text-slate-500">{response.url}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={'rounded-full px-3 py-1 font-semibold ' + (response.ok ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300')}>{response.status} {response.statusText || (response.ok ? 'Success' : 'Error')}</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{response.durationMs} ms</span>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950"><p className="text-[11px] font-semibold uppercase text-slate-500">Response headers</p><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs text-slate-700 dark:text-slate-300">{response.headers || 'No readable response headers.'}</pre></div>
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950"><p className="text-[11px] font-semibold uppercase text-slate-500">Response body</p><pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs text-slate-700 dark:text-slate-300">{response.body || '(empty response body)'}</pre>{response.truncated && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Response preview stopped at 2 MB.</p>}</div>
              </div>
              {response.body && <DevCodeOutput label="Response body export" value={response.body} downloadFileName="api-response.txt" rows={8} />}
            </section>
          )}
        </div>
      }
    />
  );
}
