import { ArrowRight, ChevronDown, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import {
  getHandoffDestinationsForOutput,
  stageToolHandoff,
  type HandoffDestination,
} from '../../services/toolHandoffService';

export interface SendToToolMenuProps {
  /** Factory or direct Blob/File to stage when user picks a destination. */
  getFilePayload: () =>
    | { blob: Blob | File; fileName: string; mimeType?: string }
    | null
    | Promise<{ blob: Blob | File; fileName: string; mimeType?: string } | null>;
  mimeType: string;
  fileName: string;
  /** Optional override for current tool slug (defaults to current route slug). */
  currentSlug?: string;
  /** Number of inline quick-chain buttons shown alongside the "Send to…" menu. Default 0 (dropdown only). */
  inlineCount?: number;
  /** Button label for the dropdown trigger. Default "Send to…". */
  buttonLabel?: string;
  /** Compact variant for tight toolbars. */
  compact?: boolean;
}

export function SendToToolMenu(props: SendToToolMenuProps) {
  const inRouter = useInRouterContext();
  if (!inRouter) return null;
  return <SendToToolMenuInner {...props} />;
}

function SendToToolMenuInner({
  getFilePayload,
  mimeType,
  fileName,
  currentSlug: slugOverride,
  inlineCount = 0,
  buttonLabel = 'Send to…',
  compact = false,
}: SendToToolMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentSlug =
    slugOverride ??
    (location.pathname.startsWith('/tools/')
      ? location.pathname.replace('/tools/', '').split('/')[0]
      : undefined);

  const destinations = getHandoffDestinationsForOutput(mimeType, fileName, currentSlug);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (destinations.length === 0) return null;

  const quickDestinations: HandoffDestination[] =
    inlineCount > 0 ? destinations.slice(0, inlineCount) : [];

  const handleTransfer = async (dest: HandoffDestination) => {
    try {
      const payload = await getFilePayload();
      if (!payload) {
        setIsOpen(false);
        return;
      }
      setIsOpen(false);
      stageToolHandoff(dest.slug, payload.blob, payload.fileName, currentSlug);
      showToast({
        title: `Sending to ${dest.label}`,
        description: 'File transferred directly in browser memory — no re-upload needed.',
        variant: 'info',
      });
      navigate(`/tools/${dest.slug}`);
    } catch {
      setIsOpen(false);
      showToast({
        title: 'Unable to prepare file',
        description: 'Please export the file directly and try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex flex-wrap items-center gap-1.5">
      {quickDestinations.map((dest) => (
        <button
          key={dest.slug}
          type="button"
          onClick={() => handleTransfer(dest)}
          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
        >
          <span>{dest.label}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      ))}

      <div className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100 whitespace-nowrap shrink-0 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/80 ${
            compact ? 'min-h-8 px-2.5 py-1 text-[11px]' : 'min-h-11 px-3 py-1.5 text-xs'
          }`}
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{buttonLabel}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {isOpen && (
          <div
            role="menu"
            aria-label="Send output to another tool"
            className="absolute right-0 z-40 mt-1.5 w-64 max-h-80 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-slate-500">
              Continue in Another Tool
            </div>
            {destinations.map((dest) => (
              <button
                key={dest.slug}
                type="button"
                role="menuitem"
                onClick={() => handleTransfer(dest)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-blue-50 dark:hover:bg-blue-950/60"
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-zinc-900 dark:text-slate-100">
                    {dest.label}
                  </span>
                  {dest.description && (
                    <span className="block truncate text-[11px] text-zinc-500 dark:text-slate-400">
                      {dest.description}
                    </span>
                  )}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
