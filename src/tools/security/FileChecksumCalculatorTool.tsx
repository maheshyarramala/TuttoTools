import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDigit,
  FileUp,
  Info,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { MediaProgressBar } from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import {
  hashFile,
  isWebCryptoHashSupported,
  MAX_HASH_FILE_BYTES,
  SUPPORTED_HASH_ALGORITHMS,
  verifyExpectedChecksum,
  type HashComputationOutput,
  type SupportedHashAlgorithm,
} from '../../services/developer/hashService';
import { downloadBlob, formatFileSize, generateOutputFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

export default function FileChecksumCalculatorTool({ tool }: ToolWorkspaceProps) {
  const webCryptoAvailable = isWebCryptoHashSupported();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [algorithms, setAlgorithms] = useState<SupportedHashAlgorithm[]>([
    'SHA-256',
    'SHA-384',
    'SHA-512',
  ]);
  const [expectedHash, setExpectedHash] = useState('');
  const [uppercase, setUppercase] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [output, setOutput] = useState<HashComputationOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAlgo, setCopiedAlgo] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  const verification = useMemo(
    () => (output ? verifyExpectedChecksum(output.results, expectedHash) : null),
    [output, expectedHash],
  );

  const toggleAlgorithm = (algo: SupportedHashAlgorithm) => {
    setAlgorithms((prev) =>
      prev.includes(algo)
        ? prev.length > 1
          ? prev.filter((item) => item !== algo)
          : prev
        : [...prev, algo],
    );
  };

  const computeForFile = async (file: File, algos: SupportedHashAlgorithm[] = algorithms) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSelectedFile(file);
    setError(null);
    setOutput(null);
    setBusy(true);
    setProgress({ percent: 5, message: `Preparing to hash "${file.name}"...` });

    try {
      const result = await hashFile(file, algos, {
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });
      setOutput(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate file checksum.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setSelectedFile(null);
    setExpectedHash('');
    setOutput(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedAlgo(key);
      showToast({
        title: 'Checksum copied',
        description: `${key} digest copied to clipboard.`,
        variant: 'success',
      });
      window.setTimeout(() => setCopiedAlgo(null), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Select and copy the checksum manually.',
        variant: 'error',
      });
    }
  };

  const handleDownloadReport = () => {
    if (!output || !selectedFile) return;
    const lines = [
      'TuttoTools Local File Checksum Report',
      `File Name: ${selectedFile.name}`,
      `File Size: ${formatFileSize(output.byteLength)} (${output.byteLength} bytes)`,
      `Generated Locally: ${new Date().toISOString()}`,
      '',
      ...output.results.map(
        (item) => `${item.algorithm}: ${uppercase ? item.uppercaseHex : item.hex}`,
      ),
    ];

    if (verification && verification.status !== 'empty') {
      lines.push(
        '',
        `Expected Reference Checksum: ${verification.normalizedExpected}`,
        `Verification Status: ${verification.status.toUpperCase()} — ${verification.message}`,
      );
    }

    lines.push(
      '',
      'Note: A matching cryptographic checksum confirms byte-for-byte equality against the supplied reference digest. It does not scan for malware or guarantee file safety.',
    );

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, generateOutputFilename(selectedFile.name, 'checksums', '.txt'));
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {!webCryptoAvailable && (
            <DevErrorBanner
              title="Web Crypto API Unavailable"
              message="File checksum calculation requires a secure context (HTTPS or localhost) with crypto.subtle.digest support."
            />
          )}

          {/* Algorithm Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {SUPPORTED_HASH_ALGORITHMS.map((algo) => (
                  <label
                    key={algo}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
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
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => setUppercase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Uppercase hex
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedFile && (
                <button
                  type="button"
                  disabled={busy || !webCryptoAvailable}
                  onClick={() => void computeForFile(selectedFile)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <FileDigit className="h-3.5 w-3.5" aria-hidden="true" />
                  {busy ? 'Calculating...' : 'Recalculate'}
                </button>
              )}
              {(selectedFile || expectedHash) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* File Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void computeForFile(dropped);
            }}
            className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center transition-colors hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/70"
          >
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Select a local file to calculate checksums"
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) void computeForFile(next);
              }}
              className="hidden"
            />
            <FileUp className="mx-auto h-9 w-9 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
              {selectedFile
                ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                : 'Drop or select any local file to calculate SHA-256 / SHA-384 / SHA-512 checksums'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Uses browser-native Web Crypto API (single-buffer cap: {formatFileSize(MAX_HASH_FILE_BYTES)}). Nothing leaves your device.
            </p>
            <button
              type="button"
              disabled={busy || !webCryptoAvailable}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Choose File
            </button>
          </div>

          {busy && (
            <MediaProgressBar
              percent={progress.percent}
              message={progress.message}
              onCancel={() => abortRef.current?.abort()}
            />
          )}

          {error && <DevErrorBanner title="Checksum Error" message={error} />}

          {/* Expected Checksum Verification Box */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <label
              htmlFor="expected-checksum-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Verify Against Expected Checksum (Optional)
            </label>
            <input
              id="expected-checksum-input"
              type="text"
              value={expectedHash}
              onChange={(e) => setExpectedHash(e.target.value)}
              placeholder="Paste published SHA-256 (64 hex), SHA-384 (96 hex), or SHA-512 (128 hex) digest..."
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            {verification && verification.status !== 'empty' && (
              <div
                role="status"
                className={`mt-3 flex items-start gap-2.5 rounded-lg border p-3 text-xs font-medium ${
                  verification.status === 'match'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : verification.status === 'mismatch'
                      ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                      : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
                }`}
              >
                {verification.status === 'match' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : verification.status === 'mismatch' ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{verification.message}</span>
              </div>
            )}
          </div>

          {output && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <DevSuccessBanner
                    title="File checksums calculated locally"
                    detail={`${output.sourceLabel} (${formatFileSize(output.byteLength)}) hashed in ${output.elapsedMs.toFixed(1)} ms.`}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Checksum Report (.txt)
                </button>
              </div>

              {output.results.map((item) => {
                const displayHex = uppercase ? item.uppercaseHex : item.hex;
                const isMatchedAlgo = verification?.matchedAlgorithm === item.algorithm;
                return (
                  <div
                    key={item.algorithm}
                    className={`rounded-xl border p-4 ${
                      isMatchedAlgo
                        ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                        {item.algorithm} ({item.bitLength}-bit)
                        {isMatchedAlgo ? ' · MATCHED' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(displayHex, item.algorithm)}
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
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Integrity vs. Safety:</strong> A matching SHA-256, SHA-384, or SHA-512 checksum proves only that your local file matches the exact bytes of the publisher’s reference hash—it does <strong>not</strong> verify that a file is malware-free or trustworthy. Legacy MD5 and SHA-1 are intentionally excluded from security verification.
            </span>
          </div>
        </div>
      }
    />
  );
}
