import { Check, Copy, Download, Key, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import { downloadBlob } from '../../services/fileService';
import {
  generateSecurePasswords,
  isSecureRandomSupported,
  type GeneratedPasswordsOutput,
} from '../../services/security/secureRandomService';
import type { ToolWorkspaceProps } from '../../types/tool';

export default function PasswordGeneratorTool({ tool }: ToolWorkspaceProps) {
  const cryptoSupported = isSecureRandomSupported();
  const [length, setLength] = useState(20);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [customCharset, setCustomCharset] = useState('');
  const [count, setCount] = useState(5);
  const [copiedIndex, setCopiedIndex] = useState<number | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { showToast } = useToast();

  const buildInitial = useCallback((): GeneratedPasswordsOutput | null => {
    if (!cryptoSupported) return null;
    try {
      return generateSecurePasswords({
        length: 20,
        uppercase: true,
        lowercase: true,
        numbers: true,
        symbols: true,
        excludeAmbiguous: false,
        customCharset: '',
        count: 5,
      });
    } catch {
      return null;
    }
  }, [cryptoSupported]);

  const [output, setOutput] = useState<GeneratedPasswordsOutput | null>(() => buildInitial());

  const handleGenerate = () => {
    setError(null);
    try {
      const next = generateSecurePasswords({
        length,
        uppercase,
        lowercase,
        numbers,
        symbols,
        excludeAmbiguous,
        customCharset,
        count,
      });
      setOutput(next);
    } catch (err) {
      setOutput(null);
      setError(err instanceof Error ? err.message : 'Could not generate passwords.');
    }
  };

  const handleClear = () => {
    setOutput(null);
    setCustomCharset('');
    setError(null);
  };

  const handleCopy = async (text: string, idx: number | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      showToast({
        title: 'Copied to clipboard',
        description: idx === 'all' ? 'All generated passwords copied.' : 'Password copied.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Select and copy the password manually.',
        variant: 'error',
      });
    }
  };

  const strengthColor = useMemo(() => {
    if (!output) return '';
    switch (output.strength.label) {
      case 'Very Strong':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300';
      case 'Strong':
        return 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300';
      case 'Fair':
        return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300';
      default:
        return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300';
    }
  }, [output]);

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {!cryptoSupported && (
            <DevErrorBanner
              title="Web Crypto API Unavailable"
              message="Cryptographic password generation requires crypto.getRandomValues(). TuttoTools never falls back to insecure Math.random()."
            />
          )}

          {/* Configuration panel */}
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="pw-length"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Password Length
                  </label>
                  <span className="font-mono text-sm font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                    {length} chars
                  </span>
                </div>
                <input
                  id="pw-length"
                  type="range"
                  min={4}
                  max={128}
                  value={length}
                  onChange={(e) => setLength(Number(e.target.value))}
                  className="mt-2 w-full accent-indigo-600"
                />
                <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400">
                  <span>4</span>
                  <span>16</span>
                  <span>32</span>
                  <span>64</span>
                  <span>128</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="pw-count"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Quantity to Generate
                  </label>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {count}
                  </span>
                </div>
                <input
                  id="pw-count"
                  type="number"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: 'Uppercase (A–Z)', checked: uppercase, set: setUppercase },
                { label: 'Lowercase (a–z)', checked: lowercase, set: setLowercase },
                { label: 'Numbers (0–9)', checked: numbers, set: setNumbers },
                { label: 'Symbols (!@#$...)', checked: symbols, set: setSymbols },
                {
                  label: 'Exclude Ambiguous (0O1lI|)',
                  checked: excludeAmbiguous,
                  set: setExcludeAmbiguous,
                },
              ].map((opt) => (
                <label
                  key={opt.label}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    disabled={customCharset.trim().length > 0 && opt.label !== 'Exclude Ambiguous (0O1lI|)'}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            <div>
              <label
                htmlFor="pw-custom-charset"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Optional Custom Character Set (overrides checkboxes above when non-empty)
              </label>
              <input
                id="pw-custom-charset"
                type="text"
                value={customCharset}
                onChange={(e) => setCustomCharset(e.target.value)}
                placeholder="e.g., ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!cryptoSupported}
                onClick={handleGenerate}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Key className="h-4 w-4" aria-hidden="true" />
                Generate Passwords
              </button>

              {output && output.passwords.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopy(output.passwords.join('\n'), 'all')}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {copiedIndex === 'all' ? (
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
                        new Blob([output.passwords.join('\n')], { type: 'text/plain;charset=utf-8' }),
                        'tuttotools-passwords.txt',
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download .txt
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          {error && <DevErrorBanner title="Password Options Error" message={error} />}

          {output && (
            <>
              {/* Strength & entropy explanation */}
              <div className={`rounded-xl border p-4 ${strengthColor}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Strength Guidance: {output.strength.label}
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums">
                    ~{output.strength.entropyBits.toFixed(1)} bits · Pool: {output.strength.poolSize} chars
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed opacity-90">
                  {output.strength.explanation}
                </p>
              </div>

              {/* Password list */}
              <div className="space-y-2.5">
                {output.passwords.map((pw, idx) => (
                  <div
                    key={`${idx}-${pw.slice(0, 6)}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <code className="break-all font-mono text-sm font-semibold text-slate-950 select-all dark:text-slate-100">
                      {pw}
                    </code>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(pw, idx)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {copiedIndex === idx ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Copy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Powered exclusively by <code className="font-mono">crypto.getRandomValues()</code> with unbiased rejection sampling and Fisher–Yates shuffling (never <code className="font-mono">Math.random()</code>). Passwords live strictly in volatile browser memory, are never saved to localStorage, and are never transmitted over the network.
            </span>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Regenerate batch
            </button>
          </div>
        </div>
      }
    />
  );
}
