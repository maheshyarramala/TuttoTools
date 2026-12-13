import { Eye, EyeOff, Lock, ShieldAlert, Unlock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import {
  inspectPdfSecurity,
  protectPdfWithPassword,
  unlockPdfWithPassword,
  type PdfSecurityInspection,
} from '../../services/pdf/pdfCryptoService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type CryptoMode = 'protect' | 'unlock';

export default function PdfProtectUnlockTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<CryptoMode>('protect');
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(true);
  const [allowModifying, setAllowModifying] = useState(false);
  const [inspectionEntry, setInspectionEntry] = useState<{
    file: File;
    result: PdfSecurityInspection;
  } | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const inspection =
    activeFile && inspectionEntry?.file === activeFile.file ? inspectionEntry.result : null;

  useEffect(() => {
    if (!activeFile) {
      return;
    }
    let cancelled = false;
    const targetFile = activeFile.file;
    const inspect = async () => {
      try {
        const buffer = await readFileAsArrayBuffer(targetFile);
        const result = await inspectPdfSecurity(new Uint8Array(buffer));
        if (!cancelled) setInspectionEntry({ file: targetFile, result });
      } catch {
        if (!cancelled) setInspectionEntry(null);
      }
    };
    void inspect();
    return () => {
      cancelled = true;
    };
  }, [activeFile]);

  const handleRun = () => {
    if (!activeFile) return;

    if (mode === 'protect') {
      const pwd = userPassword;
      const ownerPwd = ownerPassword;
      void lifecycle.startProcessing(async ({ reportProgress }) => {
        reportProgress({ percent: 25, message: 'Reading PDF bytes locally...' });
        const buffer = await readFileAsArrayBuffer(activeFile.file);
        reportProgress({ percent: 60, message: 'Encrypting PDF with Standard RC4-128 handler...' });
        const protectedPdf = await protectPdfWithPassword(new Uint8Array(buffer), {
          userPassword: pwd,
          ownerPassword: ownerPwd || undefined,
          allowPrinting,
          allowCopying,
          allowModifying,
        });
        reportProgress({ percent: 100, message: 'Password protection applied.' });

        return [
          createBlobOutput(new Uint8Array(protectedPdf.bytes), {
            label: 'Protected PDF',
            fileName: generateOutputFilename(activeFile.name, 'protected', '.pdf'),
            mimeType: 'application/pdf',
            kind: 'file',
            metadata: {
              Pages: protectedPdf.pageCount,
              Encryption: 'Standard RC4-128 (V2/R3)',
            },
          }),
        ];
      });
    } else {
      const pwd = unlockPassword;
      void lifecycle.startProcessing(async ({ reportProgress }) => {
        reportProgress({ percent: 25, message: 'Inspecting PDF security handler...' });
        const buffer = await readFileAsArrayBuffer(activeFile.file);
        reportProgress({ percent: 60, message: 'Verifying password and decrypting streams...' });
        const unlocked = await unlockPdfWithPassword(new Uint8Array(buffer), pwd);

        if (!unlocked.ok || !unlocked.bytes) {
          throw new Error(unlocked.message);
        }

        reportProgress({ percent: 100, message: unlocked.message });
        return [
          createBlobOutput(new Uint8Array(unlocked.bytes), {
            label: 'Unlocked PDF',
            fileName: generateOutputFilename(activeFile.name, 'unlocked', '.pdf'),
            mimeType: 'application/pdf',
            kind: 'file',
            metadata: {
              Pages: unlocked.pageCount ?? 'Unknown',
              Status: 'Decrypted losslessly',
            },
          }),
        ];
      });
    }
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setUserPassword('');
    setOwnerPassword('');
    setUnlockPassword('');
  };

  const canRun =
    Boolean(activeFile) &&
    (mode === 'protect' ? userPassword.length > 0 : unlockPassword.length > 0);

  const inputPanel = (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="PDF security mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'protect'}
          onClick={() => {
            setMode('protect');
            lifecycle.clearFiles();
          }}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
            mode === 'protect'
              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          Protect PDF
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'unlock'}
          onClick={() => {
            setMode('unlock');
            lifecycle.clearFiles();
          }}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
            mode === 'unlock'
              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <Unlock className="h-4 w-4" aria-hidden="true" />
          Unlock PDF
        </button>
      </div>

      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => void lifecycle.addFiles(incoming)}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title={
          mode === 'protect'
            ? 'Select a PDF to password-protect'
            : 'Select a password-protected PDF to unlock'
        }
        description="Encryption and decryption run strictly in your browser. Neither your file nor your password is ever transmitted."
      />

      {inspection && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
            !inspection.isValidPdf || (inspection.isEncrypted && !inspection.canUnlockLocally)
              ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <p className="font-semibold text-slate-950 dark:text-white">
            Detected Security Status: {inspection.encryptionLabel}
          </p>
          <p className="mt-1">{inspection.guidance}</p>
        </div>
      )}

      {/* Transparent Security & Compatibility Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            Browser-Local Encryption Compatibility
          </p>
          <p>
            <strong>Protect mode</strong> applies ISO 32000-1 Standard RC4-128 (V=2, R=3) encryption compatible with Chrome, Edge, Firefox, Safari, Apple Preview, and Adobe Reader. For high-security compliance workflows requiring AES-256, use a dedicated desktop encryption tool.
          </p>
          <p>
            <strong>Unlock mode</strong> requires your valid user or owner password and losslessly decrypts supported Standard RC4-40/RC4-128 PDFs. TuttoTools never attempts to crack unknown passwords and clearly reports unsupported AES-128/AES-256 files.
          </p>
        </div>
      </div>
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          {mode === 'protect' ? 'Password & Permissions' : 'Unlock Credentials'}
        </h2>
        <button
          type="button"
          onClick={() => setShowPasswords((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
        >
          {showPasswords ? (
            <>
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Hide
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Show
            </>
          )}
        </button>
      </div>

      {mode === 'protect' ? (
        <>
          <div>
            <label
              htmlFor="pdf-user-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Document open password (required)
            </label>
            <input
              id="pdf-user-password"
              type={showPasswords ? 'text' : 'password'}
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
              placeholder="Enter password to open PDF"
              autoComplete="new-password"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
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
              type={showPasswords ? 'text' : 'password'}
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder="Defaults to open password"
              autoComplete="new-password"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <fieldset className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Viewer permissions
            </legend>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowPrinting}
                onChange={(e) => setAllowPrinting(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              Allow printing
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowCopying}
                onChange={(e) => setAllowCopying(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              Allow copying text &amp; graphics
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowModifying}
                onChange={(e) => setAllowModifying(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              Allow modifying document
            </label>
          </fieldset>
        </>
      ) : (
        <div>
          <label
            htmlFor="pdf-unlock-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Authorized PDF password
          </label>
          <input
            id="pdf-unlock-password"
            type={showPasswords ? 'text' : 'password'}
            value={unlockPassword}
            onChange={(e) => setUnlockPassword(e.target.value)}
            placeholder="Enter user or owner password"
            autoComplete="current-password"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Unlocking only removes encryption when you supply the valid password for a document you are authorized to access.
          </p>
        </div>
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
      primaryActionDisabled={!canRun}
      supportsCancel={false}
      supportsZipDownload={false}
      onPrimaryAction={handleRun}
      onRetry={handleRun}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
