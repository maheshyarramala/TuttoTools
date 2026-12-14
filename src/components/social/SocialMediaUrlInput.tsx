import { AlertCircle, CheckCircle2, ClipboardPaste, Globe, Loader2, ShieldCheck, X } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useId, useMemo, useState } from 'react';
import { analyzeMediaUrl, type MediaLinkAnalysis } from '../../services/social/platformAdapters';

interface SocialMediaUrlInputProps {
  value?: string;
  onChange?: (value: string) => void;
  onAnalyze?: (analysis: MediaLinkAnalysis) => void;
  submitLabel?: string;
  placeholder?: string;
  label?: string;
  helperText?: string;
  isProcessing?: boolean;
  compact?: boolean;
  idPrefix?: string;
}

const TONE_BADGE_CLASSES: Record<MediaLinkAnalysis['statusTone'], string> = {
  emerald:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300',
  blue: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/50 dark:text-sky-300',
  amber:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300',
  rose: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300',
  slate:
    'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function SocialMediaUrlInput({
  value: controlledValue,
  onChange,
  onAnalyze,
  submitLabel = 'Inspect Link',
  placeholder = 'Paste a public social or direct media URL (e.g. https://youtube.com/watch?v=...)',
  label = 'Media or social link URL',
  helperText = 'Validated locally in your browser. No network requests, logins, or tracking.',
  isProcessing = false,
  compact = false,
  idPrefix,
}: SocialMediaUrlInputProps) {
  const autoId = useId();
  const baseId = idPrefix ?? autoId;
  const inputId = `${baseId}-url-input`;
  const helpId = `${baseId}-url-help`;
  const errorId = `${baseId}-url-error`;

  const [internalValue, setInternalValue] = useState('');
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;

  const updateValue = (next: string) => {
    setClipboardNotice(null);
    if (controlledValue === undefined) {
      setInternalValue(next);
    }
    onChange?.(next);
  };

  const liveAnalysis = useMemo<MediaLinkAnalysis | null>(() => {
    if (!currentValue.trim()) return null;
    return analyzeMediaUrl(currentValue);
  }, [currentValue]);

  const showError = Boolean(
    (touched && !currentValue.trim()) || (liveAnalysis && !liveAnalysis.valid),
  );
  const errorMessage =
    liveAnalysis && !liveAnalysis.valid
      ? liveAnalysis.validationError
      : touched && !currentValue.trim()
        ? 'Paste a public http:// or https:// link before inspecting.'
        : undefined;

  const handlePaste = async () => {
    setClipboardNotice(null);
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      setClipboardNotice('Clipboard paste is unavailable in this browser. Press Ctrl+V or Cmd+V in the field.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardNotice('Your clipboard is empty. Copy a public link first and try again.');
        return;
      }
      const trimmed = text.trim();
      updateValue(trimmed);
      setTouched(true);
      const analysis = analyzeMediaUrl(trimmed);
      onAnalyze?.(analysis);
    } catch {
      setClipboardNotice('Browser blocked clipboard access. Paste the link manually with Ctrl+V or Cmd+V.');
    }
  };

  const handleClear = () => {
    updateValue('');
    setTouched(false);
    setClipboardNotice(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    const analysis = analyzeMediaUrl(currentValue);
    onAnalyze?.(analysis);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && currentValue) {
      event.preventDefault();
      handleClear();
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <label
        htmlFor={inputId}
        className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300"
      >
        <span>{label}</span>
        {liveAnalysis && liveAnalysis.valid && (
          <span
            data-testid="detected-platform-pill"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold normal-case ${TONE_BADGE_CLASSES[liveAnalysis.statusTone]}`}
          >
            <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
            {liveAnalysis.platformName} · {liveAnalysis.contentType}
          </span>
        )}
      </label>

      <div
        className={`flex flex-col gap-2 sm:flex-row sm:items-stretch ${
          compact ? '' : 'rounded-2xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-[#0D172E]'
        }`}
      >
        <div className="relative flex-1">
          <input
            id={inputId}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={currentValue}
            onChange={(event) => updateValue(event.target.value)}
            onBlur={() => {
              if (currentValue.trim()) setTouched(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-invalid={showError}
            aria-describedby={showError ? `${errorId} ${helpId}` : helpId}
            className={`min-h-12 w-full rounded-xl border bg-white pr-11 pl-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-[#070E1D] dark:text-slate-100 dark:placeholder:text-slate-500 ${
              showError
                ? 'border-rose-400 focus:border-rose-500 dark:border-rose-600 dark:focus:border-rose-500'
                : 'border-slate-300 focus:border-blue-600 dark:border-slate-700 dark:focus:border-blue-400'
            }`}
          />
          {currentValue && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear URL input"
              className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={handlePaste}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/60 sm:flex-none whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:bg-slate-800"
          >
            <ClipboardPaste className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Paste</span>
          </button>

          <button
            type="submit"
            disabled={isProcessing}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Analyzing...</span>
              </>
            ) : (
              <span>{submitLabel}</span>
            )}
          </button>
        </div>
      </div>

      {/* Live validation / feedback messages */}
      {showError && errorMessage && (
        <div
          id={errorId}
          role="alert"
          className="mt-2.5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {clipboardNotice && (
        <p
          role="status"
          aria-live="polite"
          className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300"
        >
          {clipboardNotice}
        </p>
      )}

      {liveAnalysis && liveAnalysis.valid && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {liveAnalysis.capabilityLabel}
          </span>
          {liveAnalysis.removedTrackingParams.length > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              · {liveAnalysis.removedTrackingParams.length} tracking{' '}
              {liveAnalysis.removedTrackingParams.length === 1 ? 'parameter' : 'parameters'} detected
            </span>
          )}
        </div>
      )}

      <p
        id={helpId}
        className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <span>{helperText}</span>
      </p>
    </form>
  );
}
