import { Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { SinglePdfSourceResult } from '../../hooks/useSinglePdfSource';

export interface PdfInlineUnlockBannerProps {
  source: SinglePdfSourceResult;
}

/**
 * Displays either a password-unlock form (for encrypted PDFs that can be unlocked locally)
 * or a clear error alert (for invalid/corrupted/unsupported PDFs).
 */
export function PdfInlineUnlockBanner({ source }: PdfInlineUnlockBannerProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  if (!source.error) {
    if (source.unlockedInline) {
      return (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Password-protected PDF unlocked locally in memory. Your original file on disk is unchanged.
          </span>
        </div>
      );
    }
    return null;
  }

  const canUnlock = Boolean(source.security?.isEncrypted && source.security?.canUnlockLocally);

  if (!canUnlock) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
      >
        {source.error}
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    const ok = await source.unlockWithPassword(password);
    if (ok) {
      setPassword('');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/90 p-4 dark:border-amber-900/60 dark:bg-amber-950/30"
    >
      <div className="flex items-start gap-2.5">
        <Lock
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
            Password-Protected PDF ({source.security?.encryptionLabel})
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
            Enter your authorized password to unlock this document directly inside this tool. Processing stays 100% local in your browser.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter PDF password…"
            aria-label="Inline PDF unlock password"
            autoComplete="off"
            className="min-h-10 w-full rounded-lg border border-amber-300 bg-white pr-10 pl-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-amber-800 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button
          type="submit"
          disabled={!password || source.isUnlocking}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
          {source.isUnlocking ? 'Unlocking…' : 'Unlock & Continue'}
        </button>
      </div>

      {source.unlockError && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
          {source.unlockError}
        </p>
      )}
    </form>
  );
}
