import { Check, Copy, Dices, Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import { downloadBlob } from '../../services/fileService';
import {
  generateSecureRandomValues,
  isSecureRandomSupported,
  type SecureRandomMode,
} from '../../services/security/secureRandomService';
import type { ToolWorkspaceProps } from '../../types/tool';

const MODES: { id: SecureRandomMode; label: string; hint: string }[] = [
  { id: 'integer', label: 'Bounded Integers', hint: 'Unbiased rejection-sampled integers in [min, max]' },
  { id: 'hex', label: 'Hex Tokens', hint: 'Cryptographic hexadecimal key strings' },
  { id: 'base64url', label: 'Base64URL Tokens', hint: 'URL-safe API keys and session secrets' },
  { id: 'base64', label: 'Base64 Tokens', hint: 'Standard Base64 encoded random bytes' },
  { id: 'bytes', label: 'Random Bytes', hint: 'Raw byte arrays in decimal or 0x hex' },
  { id: 'uuid', label: 'UUID v4', hint: 'RFC 4122 cryptographically random UUIDs' },
];

export default function SecureRandomGeneratorTool({ tool }: ToolWorkspaceProps) {
  const cryptoSupported = isSecureRandomSupported();
  const [mode, setMode] = useState<SecureRandomMode>('hex');
  const [count, setCount] = useState(5);
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(1000);
  const [byteLength, setByteLength] = useState(32);
  const [uppercaseHex, setUppercaseHex] = useState(false);
  const [byteFormat, setByteFormat] = useState<'decimal' | 'hex'>('hex');

  const [values, setValues] = useState<string[]>(() =>
    cryptoSupported ? generateSecureRandomValues({ mode: 'hex', count: 5, byteLength: 32 }) : [],
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleGenerate = (nextMode: SecureRandomMode = mode) => {
    setError(null);
    try {
      const next = generateSecureRandomValues({
        mode: nextMode,
        count,
        min,
        max,
        byteLength,
        uppercaseHex,
        byteFormat,
      });
      setValues(next);
    } catch (err) {
      setValues([]);
      setError(err instanceof Error ? err.message : 'Unable to generate secure random values.');
    }
  };

  const handleCopyAll = async () => {
    if (values.length === 0) return;
    try {
      await navigator.clipboard.writeText(values.join('\n'));
      setCopied(true);
      showToast({
        title: 'Copied',
        description: `Copied ${values.length} random value${values.length === 1 ? '' : 's'}.`,
        variant: 'success',
      });
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Copy output manually from the box below.',
        variant: 'error',
      });
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {!cryptoSupported && (
            <DevErrorBanner
              title="Web Crypto CSPRNG Unavailable"
              message="Secure random generation requires crypto.getRandomValues() in a supported browser context. TuttoTools never falls back to Math.random()."
            />
          )}

          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  handleGenerate(m.id);
                }}
                className={`min-h-[38px] rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  mode === m.id
                    ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-500 dark:bg-indigo-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Options Panel */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {MODES.find((m) => m.id === mode)?.hint}
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="sr-count"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Output Count (1–100)
                </label>
                <input
                  id="sr-count"
                  type="number"
                  min={1}
                  max={100}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {mode === 'integer' && (
                <>
                  <div>
                    <label
                      htmlFor="sr-min"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Minimum Integer (inclusive)
                    </label>
                    <input
                      id="sr-min"
                      type="number"
                      step={1}
                      value={min}
                      onChange={(e) => setMin(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sr-max"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Maximum Integer (inclusive)
                    </label>
                    <input
                      id="sr-max"
                      type="number"
                      step={1}
                      value={max}
                      onChange={(e) => setMax(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              {(mode === 'hex' || mode === 'base64' || mode === 'base64url' || mode === 'bytes') && (
                <div>
                  <label
                    htmlFor="sr-bytes"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Byte Length ({byteLength} bytes = {byteLength * 8} bits)
                  </label>
                  <input
                    id="sr-bytes"
                    type="number"
                    min={1}
                    max={256}
                    value={byteLength}
                    onChange={(e) =>
                      setByteLength(Math.max(1, Math.min(256, Number(e.target.value) || 16)))
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              )}

              {mode === 'hex' && (
                <div className="flex items-end">
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={uppercaseHex}
                      onChange={(e) => setUppercaseHex(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Uppercase Hex
                  </label>
                </div>
              )}

              {mode === 'bytes' && (
                <div>
                  <label
                    htmlFor="sr-byte-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Byte Display Format
                  </label>
                  <select
                    id="sr-byte-format"
                    value={byteFormat}
                    onChange={(e) => setByteFormat(e.target.value as 'decimal' | 'hex')}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="hex">Hexadecimal (0x00..0xFF)</option>
                    <option value="decimal">Decimal (0..255)</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!cryptoSupported}
                onClick={() => handleGenerate()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                Generate Secure Output
              </button>

              {values.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyAll()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Copy All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        new Blob([values.join('\n')], { type: 'text/plain;charset=utf-8' }),
                        `tuttotools-random-${mode}.txt`,
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setValues([])}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          {error && <DevErrorBanner title="Invalid Generator Parameters" message={error} />}

          {values.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Generated Output ({values.length})
                </span>
              </div>
              <pre className="max-h-[360px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-900 select-all dark:text-slate-100">
                {values.join('\n')}
              </pre>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Uses your operating system’s CSPRNG via <code className="font-mono">crypto.getRandomValues()</code>. Bounded integers apply strict rejection sampling so every value in <code className="font-mono">[min, max]</code> has exact uniform probability without modulo bias.
            </span>
          </div>
        </div>
      }
    />
  );
}
