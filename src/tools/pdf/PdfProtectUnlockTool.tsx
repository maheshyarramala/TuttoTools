import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import {
  evaluatePasswordStrength,
  generateStrongPassword,
  inspectPdfSecurity,
  protectPdfWithPassword,
  unlockPdfWithPassword,
  type PdfProtectEncryption,
  type PdfSecurityInspection,
} from '../../services/pdf/pdfCryptoService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type Mode = 'protect' | 'unlock';

export default function PdfProtectUnlockTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<Mode>('protect');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [encryption, setEncryption] = useState<PdfProtectEncryption>('aes-256');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(true);
  const [allowModifying, setAllowModifying] = useState(false);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);
  const [detectedSecurity, setDetectedSecurity] = useState<PdfSecurityInspection | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const modeRef = useRef<Mode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Auto-inspect uploaded PDF and auto-switch to Unlock mode if encrypted
  useEffect(() => {
    if (!activeFile) {
      return;
    }
    let cancelled = false;
    void readFileAsArrayBuffer(activeFile.file)
      .then((buf) => inspectPdfSecurity(new Uint8Array(buf)))
      .then((sec) => {
        if (cancelled) return;
        setDetectedSecurity(sec);
        if (sec.isEncrypted && modeRef.current !== 'unlock') {
          setMode('unlock');
          setPassword('');
          setConfirmPassword('');
          setOwnerPassword('');
          setPreviewBytes(null);
          setPreviewPages(0);
        }
      })
      .catch(() => {
        if (!cancelled) setDetectedSecurity(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFile]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const confirmMismatch =
    mode === 'protect' && confirmPassword.length > 0 && confirmPassword !== password;

  const handleModeChange = (nextMode: Mode) => {
    setMode(nextMode);
    setPreviewBytes(null);
    setPreviewPages(0);
    setPassword('');
    setConfirmPassword('');
    setOwnerPassword('');
    lifecycle.clearOutputs();
  };

  const handleGeneratePassword = () => {
    const generated = generateStrongPassword(16);
    setPassword(generated);
    setConfirmPassword(generated);
    setShowPassword(true);
  };

  const handleExecute = () => {
    if (!activeFile || !password) return;
    if (confirmMismatch) return;
    const targetFile = activeFile;

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      reportProgress({ percent: 15, message: 'Reading PDF document locally...' });
      const rawBytes = new Uint8Array(await readFileAsArrayBuffer(targetFile.file));

      if (mode === 'protect') {
        reportProgress({
          percent: 45,
          message: `Encrypting PDF with ${encryption.toUpperCase()}...`,
        });
        const protectedResult = await protectPdfWithPassword(rawBytes, {
          userPassword: password,
          ownerPassword: ownerPassword || undefined,
          allowPrinting,
          allowCopying,
          allowModifying,
          encryption,
        });
        setPreviewBytes(null);
        setPreviewPages(0);
        reportProgress({ percent: 100, message: 'PDF encrypted locally.' });

        const algoLabel =
          protectedResult.encryption === 'aes-256'
            ? 'AES-256 (ISO 32000-2 V=5/R=6)'
            : protectedResult.encryption === 'aes-128'
              ? 'AES-128 (V=4/R=4)'
              : 'RC4-128 (V=2/R=3)';

        return [
          createBlobOutput(new Uint8Array(protectedResult.bytes), {
            label: 'Password-Protected PDF',
            fileName: generateOutputFilename(targetFile.name, 'protected', '.pdf'),
            mimeType: 'application/pdf',
            kind: 'file',
            metadata: {
              Pages: protectedResult.pageCount,
              Encryption: algoLabel,
              Printing: allowPrinting ? 'Allowed' : 'Restricted',
              Copying: allowCopying ? 'Allowed' : 'Restricted',
            },
          }),
        ];
      }

      reportProgress({ percent: 45, message: 'Verifying password and decrypting objects...' });
      const unlocked = await unlockPdfWithPassword(rawBytes, password);
      if (!unlocked.ok || !unlocked.bytes) {
        throw new Error(unlocked.message);
      }

      setPreviewBytes(unlocked.bytes);
      setPreviewPages(unlocked.pageCount ?? 1);
      reportProgress({ percent: 100, message: unlocked.message });

      return [
        createBlobOutput(new Uint8Array(unlocked.bytes), {
          label: 'Unlocked PDF',
          fileName: generateOutputFilename(targetFile.name, 'unlocked', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: unlocked.pageCount ?? 1,
            Status: 'Unlocked losslessly',
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPassword('');
    setConfirmPassword('');
    setOwnerPassword('');
    setPreviewBytes(null);
    setPreviewPages(0);
    setDetectedSecurity(null);
  };

  const inputPanel = (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="PDF security operation"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'protect'}
          onClick={() => handleModeChange('protect')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            mode === 'protect'
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Protect PDF
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'unlock'}
          onClick={() => handleModeChange('unlock')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            mode === 'unlock'
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
          Unlock PDF
        </button>
      </div>

      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewBytes(null);
          setDetectedSecurity(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setPreviewBytes(null);
          setDetectedSecurity(null);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title={
          mode === 'protect'
            ? 'Select a PDF file to password-protect'
            : 'Select a password-protected PDF to unlock'
        }
      />

      {detectedSecurity && activeFile && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            detectedSecurity.isEncrypted
              ? 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200'
          }`}
        >
          <span className="font-medium">
            Detected Security Status: {detectedSecurity.encryptionLabel}
            {detectedSecurity.pageCount > 0 ? ` · ${detectedSecurity.pageCount} page(s)` : ''}
          </span>
          {detectedSecurity.isEncrypted && mode === 'protect' && (
            <button
              type="button"
              onClick={() => setMode('unlock')}
              className="shrink-0 font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              Switch to Unlock
            </button>
          )}
        </div>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">
            100% Local Web Crypto Security — Authorized Use Only
          </p>
          <p className="mt-0.5">
            Protect supports modern <strong>AES-256</strong>, <strong>AES-128</strong>, and legacy{' '}
            <strong>RC4-128</strong> encryption. Unlock supports Standard{' '}
            <strong>RC4-40/128, AES-128, and AES-256</strong> PDFs when you supply the authorized
            password. Passwords never leave your device, and TuttoTools never cracks unknown passwords.
          </p>
        </div>
      </div>

      {previewBytes && mode === 'unlock' && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title="Unlocked PDF Preview"
        />
      )}
    </div>
  );

  const strengthColors = [
    'bg-slate-200 dark:bg-slate-800',
    'bg-rose-500',
    'bg-amber-500',
    'bg-sky-500',
    'bg-emerald-500',
  ];

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          {mode === 'protect' ? 'Encryption & Permissions' : 'Unlock Credentials'}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {mode === 'protect'
            ? 'Set an open password and choose encryption strength. Store your password safely — it cannot be recovered.'
            : 'Enter the authorized user or owner password to remove encryption and export an unlocked PDF.'}
        </p>
      </div>

      {mode === 'protect' && (
        <div>
          <label
            htmlFor="pdf-encryption-algo"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Encryption standard
          </label>
          <select
            id="pdf-encryption-algo"
            value={encryption}
            onChange={(e) => setEncryption(e.target.value as PdfProtectEncryption)}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="aes-256">AES-256 (Recommended · ISO 32000-2)</option>
            <option value="aes-128">AES-128 (High compatibility · PDF 1.6+)</option>
            <option value="rc4-128">RC4-128 (Legacy viewer compatibility)</option>
          </select>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="pdf-security-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {mode === 'protect' ? 'Document password (required)' : 'Authorized PDF password'}
          </label>
          {mode === 'protect' && (
            <button
              type="button"
              onClick={handleGeneratePassword}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              <KeyRound className="h-3 w-3" aria-hidden="true" />
              Generate strong
            </button>
          )}
        </div>
        <div className="relative mt-1.5">
          <input
            id="pdf-security-password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'protect' ? 'Enter strong password' : 'Enter PDF password'}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {mode === 'protect' && password.length > 0 && (
          <div className="mt-2 space-y-1">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((bar) => (
                <div
                  key={bar}
                  className={`h-1.5 rounded-full transition-colors ${
                    bar <= strength.score ? strengthColors[strength.score] : strengthColors[0]
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Password strength: <span className="font-semibold">{strength.label}</span>
            </p>
          </div>
        )}
      </div>

      {mode === 'protect' && (
        <>
          <div>
            <label
              htmlFor="pdf-confirm-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Confirm password (optional verification)
            </label>
            <input
              id="pdf-confirm-password"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password to verify"
              autoComplete="off"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {confirmMismatch && (
              <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                Passwords do not match.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="pdf-owner-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Owner password (optional)
            </label>
            <input
              id="pdf-owner-password"
              type={showPassword ? 'text' : 'password'}
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder="Defaults to document password"
              autoComplete="off"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <fieldset className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Viewer permissions
            </legend>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowPrinting}
                onChange={(e) => setAllowPrinting(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Allow printing
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowCopying}
                onChange={(e) => setAllowCopying(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Allow text &amp; image copying
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowModifying}
                onChange={(e) => setAllowModifying(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Allow document modification
            </label>
          </fieldset>
        </>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel={mode === 'protect' ? 'Protect PDF' : 'Unlock PDF'}
      primaryActionDisabled={!activeFile || !password || confirmMismatch}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleExecute}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleExecute}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
