import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileCode2,
  ShieldAlert,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize } from '../../services/fileService';
import {
  transformEncodedText,
  type EncodingDirection,
  type EncodingScheme,
} from '../../services/security/encodingService';
import type { ToolWorkspaceProps } from '../../types/tool';

const SCHEMES: { id: EncodingScheme; label: string; sample: string }[] = [
  { id: 'base64', label: 'Base64', sample: 'Hello TuttoTools! 🌍 UTF-8 safe' },
  { id: 'url', label: 'URL Encoding', sample: 'https://tuttotools.app/search?q=hello world&lang=en' },
  { id: 'html', label: 'HTML Entities', sample: '<script>alert("TuttoTools & Friends")</script>' },
  { id: 'unicode', label: 'Unicode Escapes', sample: 'Café 🚀 日本語' },
  { id: 'hex', label: 'Hex (UTF-8)', sample: 'TuttoTools Security' },
];

const MAX_BINARY_BASE64_BYTES = 5 * 1024 * 1024;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

function base64ToBytes(rawInput: string): { bytes: Uint8Array; mimeType: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) throw new Error('Paste a Base64 string or Data URI first.');
  let mimeType = 'application/octet-stream';
  let b64 = trimmed;
  const dataUriMatch = /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,([\s\S]+)$/i.exec(trimmed);
  if (dataUriMatch) {
    if (dataUriMatch[1]) mimeType = dataUriMatch[1];
    b64 = dataUriMatch[2];
  }
  const normalized = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.length % 4 === 0 ? normalized : normalized.padEnd(normalized.length + (4 - (normalized.length % 4)), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mimeType };
}

export default function TextEncodingDecodingTool({ tool }: ToolWorkspaceProps) {
  const [workspaceMode, setWorkspaceMode] = useState<'text' | 'file'>('text');
  const [scheme, setScheme] = useState<EncodingScheme>('base64');
  const [direction, setDirection] = useState<EncodingDirection>('encode');
  const [input, setInput] = useState(SCHEMES[0].sample);

  const [base64UrlSafe, setBase64UrlSafe] = useState(false);
  const [urlFullUri, setUrlFullUri] = useState(false);
  const [htmlEncodeNonAscii, setHtmlEncodeNonAscii] = useState(false);
  const [hexSpaceSeparated, setHexSpaceSeparated] = useState(true);
  const [hexUppercase, setHexUppercase] = useState(false);
  const [copied, setCopied] = useState(false);

  // File <-> Base64 state
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number; mime: string } | null>(null);
  const [fileBase64, setFileBase64] = useState('');
  const [fileDataUri, setFileDataUri] = useState('');
  const [decodeBase64Input, setDecodeBase64Input] = useState('');
  const [decodeFileName, setDecodeFileName] = useState('decoded-file.bin');
  const [fileError, setFileError] = useState<string | null>(null);
  const filePickerRef = useRef<HTMLInputElement | null>(null);

  const { showToast } = useToast();

  const computed = useMemo(() => {
    try {
      const result = transformEncodedText(input, scheme, direction, {
        base64UrlSafe,
        urlFullUri,
        htmlEncodeNonAscii,
        hexSpaceSeparated,
        hexUppercase,
      });
      return { result, error: null as string | null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Unable to transform input text.',
      };
    }
  }, [
    input,
    scheme,
    direction,
    base64UrlSafe,
    urlFullUri,
    htmlEncodeNonAscii,
    hexSpaceSeparated,
    hexUppercase,
  ]);

  const handleSwap = () => {
    if (!computed.result) return;
    setInput(computed.result.output);
    setDirection((prev) => (prev === 'encode' ? 'decode' : 'encode'));
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast({
        title: `${label} copied`,
        description: `${label} copied to clipboard.`,
        variant: 'success',
      });
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Select and copy the output text manually.',
        variant: 'error',
      });
    }
  };

  const handleEncodeFile = async (file: File) => {
    setFileError(null);
    if (file.size > MAX_BINARY_BASE64_BYTES) {
      setFileError(
        `File exceeds 5 MB limit (${formatFileSize(file.size)}) for browser Base64 encoding.`,
      );
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const b64 = bytesToBase64(bytes);
      const mime = file.type || 'application/octet-stream';
      setFileMeta({ name: file.name, size: file.size, mime });
      setFileBase64(b64);
      setFileDataUri(`data:${mime};base64,${b64}`);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to encode file to Base64.');
    }
  };

  const handleDecodeToFile = () => {
    setFileError(null);
    try {
      const { bytes, mimeType } = base64ToBytes(decodeBase64Input);
      const safeName = decodeFileName.trim() || 'decoded-file.bin';
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: mimeType }), safeName);
      showToast({
        title: 'File downloaded',
        description: `Decoded ${formatFileSize(bytes.byteLength)} to ${safeName}.`,
        variant: 'success',
      });
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Invalid Base64 data.');
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Encoding vs Encryption Distinction */}
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Encoding is NOT encryption.</strong> Base64, URL, HTML entity, Unicode escape, and Hex transformations are completely reversible without any secret key. Never use encoding to protect passwords, tokens, or confidential data.
            </span>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Encoding mode"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80"
          >
            <button
              role="tab"
              type="button"
              aria-selected={workspaceMode === 'text'}
              onClick={() => setWorkspaceMode('text')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                workspaceMode === 'text'
                  ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                  : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              Text Codec
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={workspaceMode === 'file'}
              onClick={() => setWorkspaceMode('file')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                workspaceMode === 'file'
                  ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                  : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              File ↔ Base64
            </button>
          </div>

          {workspaceMode === 'text' ? (
            <>
              {/* Scheme + Direction Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap gap-2">
                  {SCHEMES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setScheme(s.id)}
                      className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        scheme === s.id
                          ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-500 dark:bg-indigo-600'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setDirection('encode')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      direction === 'encode'
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Encode
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('decode')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      direction === 'decode'
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Decode
                  </button>
                </div>
              </div>

              {/* Codec-specific toggles */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex flex-wrap items-center gap-4">
                  {scheme === 'base64' && direction === 'encode' && (
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={base64UrlSafe}
                        onChange={(e) => setBase64UrlSafe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      URL-safe Base64URL (replaces +/ and trims =)
                    </label>
                  )}
                  {scheme === 'url' && (
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={urlFullUri}
                        onChange={(e) => setUrlFullUri(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      Full URI mode (preserves : / ? &amp; =)
                    </label>
                  )}
                  {scheme === 'html' && direction === 'encode' && (
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={htmlEncodeNonAscii}
                        onChange={(e) => setHtmlEncodeNonAscii(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      Encode non-ASCII characters as hex entities
                    </label>
                  )}
                  {scheme === 'hex' && direction === 'encode' && (
                    <>
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={hexSpaceSeparated}
                          onChange={(e) => setHexSpaceSeparated(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        Space-separated bytes
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={hexUppercase}
                          onChange={(e) => setHexUppercase(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        Uppercase hex
                      </label>
                    </>
                  )}
                  {scheme === 'unicode' && (
                    <span className="text-slate-600 dark:text-slate-400">
                      Uses <code className="font-mono">\uXXXX</code> for BMP and{' '}
                      <code className="font-mono">\u&#123;XXXXX&#125;</code> for emoji / astral code points.
                    </span>
                  )}
                  {direction === 'decode' && scheme !== 'url' && scheme !== 'unicode' && (
                    <span className="text-slate-600 dark:text-slate-400">
                      Strict UTF-8 validation enabled. Invalid encodings are reported cleanly.
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const s = SCHEMES.find((item) => item.id === scheme);
                      if (s) {
                        setDirection('encode');
                        setInput(s.sample);
                      }
                    }}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Load Example
                  </button>
                  <button
                    type="button"
                    disabled={!computed.result}
                    onClick={handleSwap}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    Swap
                  </button>
                  <button
                    type="button"
                    onClick={() => setInput('')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              </div>

              {computed.error && <DevErrorBanner title="Encoding / Decoding Error" message={computed.error} />}

              {/* Side-by-side Input & Output */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                    <label
                      htmlFor="encode-input-box"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      Input ({direction === 'encode' ? 'Plain Text' : `${scheme.toUpperCase()} Encoded`})
                    </label>
                    {computed.result && (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {computed.result.inputCharCount} chars · {computed.result.inputUtf8Bytes} UTF-8 B
                      </span>
                    )}
                  </div>
                  <textarea
                    id="encode-input-box"
                    rows={9}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type or paste text to encode or decode..."
                    className="w-full flex-1 resize-y bg-transparent p-4 font-mono text-xs leading-relaxed text-slate-900 focus:outline-none dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 dark:border-slate-800">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Output ({direction === 'encode' ? `${scheme.toUpperCase()} Encoded` : 'Decoded UTF-8'})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!computed.result}
                        onClick={() => computed.result && void handleCopyText(computed.result.output, 'Output')}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Copy
                      </button>
                      <button
                        type="button"
                        disabled={!computed.result}
                        onClick={() => {
                          if (!computed.result) return;
                          downloadBlob(
                            new Blob([computed.result.output], { type: 'text/plain;charset=utf-8' }),
                            `tuttotools-${scheme}-${direction}d.txt`,
                          );
                        }}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        .txt
                      </button>
                    </div>
                  </div>
                  <pre
                    aria-label="Encoded or decoded output"
                    className="min-h-[212px] flex-1 overflow-auto whitespace-pre-wrap break-all p-4 font-mono text-xs leading-relaxed text-slate-900 select-all dark:text-slate-100"
                  >
                    {computed.result ? computed.result.output : ''}
                  </pre>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {fileError && <DevErrorBanner title="File Base64 Error" message={fileError} />}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* File -> Base64 */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      File → Base64 / Data URI
                    </h3>
                    <span className="text-[11px] text-slate-500">Max 5 MB local file</span>
                  </div>
                  <input
                    ref={filePickerRef}
                    type="file"
                    aria-label="Select file to encode to Base64"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleEncodeFile(f);
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => filePickerRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Choose Local File
                  </button>

                  {fileMeta && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>{fileMeta.name}</strong> ({formatFileSize(fileMeta.size)},{' '}
                      <code className="font-mono">{fileMeta.mime}</code>) · {fileBase64.length.toLocaleString()} Base64 chars
                    </p>
                  )}

                  <textarea
                    readOnly
                    rows={6}
                    value={fileBase64}
                    placeholder="Encoded Base64 output will appear here..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!fileBase64}
                      onClick={() => void handleCopyText(fileBase64, 'Base64')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Raw Base64
                    </button>
                    <button
                      type="button"
                      disabled={!fileDataUri}
                      onClick={() => void handleCopyText(fileDataUri, 'Data URI')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Data URI
                    </button>
                    <button
                      type="button"
                      disabled={!fileBase64}
                      onClick={() =>
                        downloadBlob(
                          new Blob([fileBase64], { type: 'text/plain;charset=utf-8' }),
                          `${fileMeta?.name ?? 'encoded'}.base64.txt`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download .txt
                    </button>
                  </div>
                </div>

                {/* Base64 -> File */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Base64 / Data URI → Downloadable File
                  </h3>
                  <div className="flex items-center gap-2">
                    <label htmlFor="decode-filename" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Output filename
                    </label>
                    <input
                      id="decode-filename"
                      type="text"
                      value={decodeFileName}
                      onChange={(e) => setDecodeFileName(e.target.value)}
                      className="min-h-[34px] flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <textarea
                    rows={6}
                    value={decodeBase64Input}
                    onChange={(e) => setDecodeBase64Input(e.target.value)}
                    placeholder="Paste raw Base64 or data:image/png;base64,... string here..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!decodeBase64Input.trim()}
                    onClick={handleDecodeToFile}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Decode &amp; Download Binary File
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}

