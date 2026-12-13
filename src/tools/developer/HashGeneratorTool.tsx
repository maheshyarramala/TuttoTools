import { Check, Copy, FileUp, Hash, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  hashFile,
  hashText,
  isWebCryptoHashSupported,
  MAX_HASH_FILE_BYTES,
  SUPPORTED_HASH_ALGORITHMS,
  type HashComputationOutput,
  type SupportedHashAlgorithm,
} from '../../services/developer/hashService';
import { formatFileSize } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

export default function HashGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [inputMode, setInputMode] = useState<'text' | 'file'>('text');
  const [textInput, setTextInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [algorithms, setAlgorithms] = useState<SupportedHashAlgorithm[]>([
    'SHA-256',
    'SHA-384',
    'SHA-512',
  ]);
  const [uppercase, setUppercase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<HashComputationOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAlgo, setCopiedAlgo] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const webCryptoAvailable = isWebCryptoHashSupported();

  const toggleAlgorithm = (algo: SupportedHashAlgorithm) => {
    setAlgorithms((prev) =>
      prev.includes(algo)
        ? prev.length > 1
          ? prev.filter((item) => item !== algo)
          : prev
        : [...prev, algo],
    );
  };

  const handleCompute = async () => {
    setError(null);
    setBusy(true);
    try {
      if (inputMode === 'text') {
        const result = await hashText(textInput, algorithms);
        setOutput(result);
      } else {
        if (!selectedFile) {
          setError('Select a local file to hash.');
          return;
        }
        const result = await hashFile(selectedFile, algorithms);
        setOutput(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute cryptographic hash.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedAlgo(key);
      showToast({ title: 'Hash copied', description: `${label} copied to clipboard.`, variant: 'success' });
      window.setTimeout(() => setCopiedAlgo(null), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Select and copy the hash string manually.',
        variant: 'error',
      });
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {!webCryptoAvailable && (
            <DevErrorBanner
              title="Web Crypto API Unavailable"
              message="Cryptographic hashing requires a secure browser context (HTTPS or localhost) with crypto.subtle.digest support."
            />
          )}

          {/* Mode + Algorithm controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('text');
                    setError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    inputMode === 'text'
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Text Input
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('file');
                    setError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    inputMode === 'file'
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  File Input
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {SUPPORTED_HASH_ALGORITHMS.map((algo) => (
                  <label
                    key={algo}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    <input
                      type="checkbox"
                      checked={algorithms.includes(algo)}
                      onChange={() => toggleAlgorithm(algo)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    {algo}
                  </label>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => setUppercase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Uppercase hex
              </label>
            </div>

            <button
              type="button"
              disabled={busy || !webCryptoAvailable}
              onClick={handleCompute}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Hash className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Hashing...' : 'Generate Hashes'}
            </button>
          </div>

          {inputMode === 'text' ? (
            <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
              <label
                htmlFor="hash-text-input"
                className="border-b border-slate-200 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300"
              >
                Text to Hash (UTF-8)
              </label>
              <textarea
                id="hash-text-input"
                rows={7}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type or paste text to hash locally with SHA-256, SHA-384, and SHA-512..."
                className="w-full resize-y bg-transparent p-4 font-mono text-xs leading-relaxed text-slate-900 focus:outline-none sm:text-[13px] dark:text-slate-100"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Select file to hash"
                onChange={(e) => {
                  const nextFile = e.target.files?.[0] ?? null;
                  setSelectedFile(nextFile);
                  setError(null);
                }}
                className="hidden"
              />
              <FileUp className="mx-auto h-8 w-8 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {selectedFile
                  ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                  : 'Select a local file to compute SHA checksums'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Processed locally in memory via Web Crypto API (up to {formatFileSize(MAX_HASH_FILE_BYTES)}). Nothing is uploaded.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Choose File
              </button>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>
              TuttoTools provides modern SHA-2 algorithms (SHA-256, SHA-384, SHA-512) powered by the browser&apos;s native Web Crypto API. Legacy MD5 and SHA-1 are intentionally omitted because they are cryptographically broken for security checks.
            </span>
          </div>

          {error && <DevErrorBanner title="Hash Computation Error" message={error} />}

          {output && (
            <>
              <DevSuccessBanner
                title="Digests generated locally"
                detail={`Hashed ${output.sourceLabel} (${formatFileSize(output.byteLength)}) in ${output.elapsedMs.toFixed(1)} ms.`}
              />
              <div className="space-y-3">
                {output.results.map((item) => {
                  const displayHex = uppercase ? item.uppercaseHex : item.hex;
                  return (
                    <div
                      key={item.algorithm}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                          {item.algorithm} ({item.bitLength}-bit)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(displayHex, item.algorithm, item.algorithm)}
                          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {copiedAlgo === item.algorithm ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Copy
                        </button>
                      </div>
                      <p className="mt-2 break-all rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-900 select-all dark:bg-slate-950 dark:text-slate-100">
                        {displayHex}
                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      }
    />
  );
}
