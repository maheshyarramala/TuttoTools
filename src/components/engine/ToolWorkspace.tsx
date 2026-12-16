import {
  AlertTriangle,
  ChevronDown,
  Copy,
  Play,
  RotateCcw,
  Star,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_MAP } from '../../categories/categories';
import { useFavoriteTools } from '../../hooks/useFavoriteTools';
import { useToast } from '../../hooks/useToast';
import { getRelatedTools, getStatusLabel } from '../../registry/toolRegistry';
import type {
  ProcessingError,
  ProcessingProgress,
  ProcessingStatus,
  ToolOutputItem,
} from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';
import { Breadcrumbs } from '../ui/Breadcrumbs';
import { ToolCard } from '../ui/ToolCard';
import { ToolIcon } from '../ui/ToolIcon';
import { OutputPanel } from './OutputPanel';
import { ProcessingStatusBar } from './ProcessingStatusBar';

export interface ToolWorkspaceProps {
  tool: ToolDefinition;
  /** Primary input UI (e.g. FileUploader, text editor, calculator inputs). */
  inputPanel?: ReactNode;
  /** Optional configuration/settings panel rendered alongside or below input. */
  configPanel?: ReactNode;
  /** Custom workspace replacement (e.g. honest Coming Soon panel or live interactive tool). */
  workspaceOverride?: ReactNode;
  /** Processing lifecycle props when using the standard engine action flow. */
  status?: ProcessingStatus;
  progress?: ProcessingProgress | null;
  error?: ProcessingError | null;
  outputs?: ToolOutputItem[];
  primaryActionLabel?: string;
  primaryActionDisabled?: boolean;
  supportsCancel?: boolean;
  supportsZipDownload?: boolean;
  zipFileName?: string;
  onPrimaryAction?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  onReset?: () => void;
  onRemoveOutput?: (outputId: string) => void;
  /** Optional inline interactive workspace children (used by interactive form/calculator/text tools). */
  children?: ReactNode;
  /** Compact actions associated with the tool, rendered alongside category metadata. */
  headerActions?: ReactNode;
  /** Hide default Reset Workspace button when the tool renders its own reset toolbar. */
  hideResetButton?: boolean;
  /** Hide lower sections if embedded inside a compact preview/test harness. */
  showDetailsSections?: boolean;
}

export function ToolWorkspace({
  tool,
  inputPanel,
  configPanel,
  workspaceOverride,
  status = 'idle',
  progress = null,
  error = null,
  outputs = [],
  primaryActionLabel = 'Process',
  primaryActionDisabled = false,
  supportsCancel = false,
  supportsZipDownload = true,
  zipFileName,
  onPrimaryAction,
  onCancel,
  onRetry,
  onReset,
  onRemoveOutput,
  children,
  headerActions,
  hideResetButton = false,
  showDetailsSections = true,
}: ToolWorkspaceProps) {
  const category = CATEGORY_MAP[tool.category];
  const relatedTools = getRelatedTools(tool, 4);
  const { showToast } = useToast();
  const { isFavorite, toggleFavorite } = useFavoriteTools();
  const savedFavorite = isFavorite(tool.id);

  const handleToggleFavorite = () => {
    const added = toggleFavorite(tool.id);
    showToast({
      title: added ? 'Saved to favorites' : 'Removed from favorites',
      description: added
        ? `${tool.name} is now pinned to your local favorites.`
        : `${tool.name} was removed from your local favorites.`,
      variant: 'info',
    });
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast({
        title: 'Link copied',
        description: `Direct URL for ${tool.name} copied to clipboard.`,
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'Unable to copy automatically',
        description: 'Copy the URL directly from your browser address bar.',
        variant: 'error',
      });
    }
  };

  const isProcessing = status === 'processing' || status === 'validating';

  return (
    <div className="toolora-tool-workspace mx-auto w-full max-w-6xl min-w-0 px-3 py-2.5 sm:px-5 sm:py-4 lg:px-6 lg:py-4">
      <Breadcrumbs
        className="mb-1.5 lg:hidden"
        items={[
          { label: 'Home', to: '/' },
          { label: 'All Tools', to: '/tools' },
          { label: category.shortName, to: category.route },
        ]}
      />

      {/* Compact Utility Tool Header */}
      <header className="flex min-w-0 flex-col gap-2 border-b border-zinc-200 pb-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pb-3 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2.5 sm:flex-1 sm:gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${category.accentClass}`}
          >
            <ToolIcon name={tool.iconName} className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h1 className="font-display text-balance text-lg font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-xl lg:text-2xl dark:text-white">
                {tool.name}
              </h1>
              <div className="hidden items-center gap-1.5 text-[11px] font-medium text-zinc-500 tabular-nums sm:inline-flex dark:text-slate-400">
                <span aria-hidden="true">·</span>
                <span>{category.shortName}</span>
                <span aria-hidden="true">·</span>
                {tool.status === 'available' ? (
                  <>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {tool.processingMode === 'browser-local' ? 'Browser-local' : 'Hybrid'}
                    </span>
                    {tool.engine?.inputMode === 'multiple-files' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Batch</span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    {getStatusLabel(tool.status)} (Phase {tool.phase})
                  </span>
                )}
              </div>
            </div>
            <p className="mt-0.5 hidden truncate text-xs text-zinc-600 sm:block dark:text-slate-400">
              {tool.shortDescription || tool.description}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:flex-nowrap sm:justify-end">
          <div className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-medium text-slate-500 tabular-nums sm:hidden dark:text-slate-400">
            <span className="truncate">{category.shortName}</span>
            <span aria-hidden="true">·</span>
            {tool.status === 'available' ? (
              <span className="text-emerald-700 dark:text-emerald-400">
                {tool.processingMode === 'browser-local' ? 'Browser-local' : 'Hybrid'}
              </span>
            ) : (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {getStatusLabel(tool.status)}
              </span>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap sm:gap-2">
            {headerActions && <div className="shrink-0">{headerActions}</div>}
            {tool.status === 'available' && (
              <button
                type="button"
                aria-label={savedFavorite ? 'Favorited' : 'Favorite'}
                title={savedFavorite ? 'Remove from favorites' : 'Save to favorites'}
                aria-pressed={savedFavorite}
                onClick={handleToggleFavorite}
                className={`inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:min-h-9 sm:min-w-0 ${
                  savedFavorite
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Star
                  className="h-3.5 w-3.5 shrink-0"
                  fill={savedFavorite ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">{savedFavorite ? 'Favorited' : 'Favorite'}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Copy tool link"
              title="Copy tool link"
              onClick={handleCopyLink}
              className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 sm:min-h-9 sm:min-w-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Copy link</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Tool Workspace */}
      <section aria-label="Tool workspace" className="mt-3 min-w-0 space-y-4 sm:mt-4 sm:space-y-5">
        {workspaceOverride ? (
          workspaceOverride
        ) : (
          <>
            <div className={`grid grid-cols-1 gap-5 ${configPanel ? 'lg:grid-cols-12' : ''}`}>
              <div className={configPanel ? 'min-w-0 lg:col-span-8' : 'min-w-0'}>{children ?? inputPanel}</div>
              {configPanel && (
                <aside
                  aria-label="Tool options"
                  className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04)] sm:p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none"
                >
                  {configPanel}
                </aside>
              )}
            </div>

            {/* Processing Controls */}
            {(onPrimaryAction || (onReset && !hideResetButton)) && (
              <div className="flex flex-col items-stretch justify-between gap-3 border-t border-slate-200 pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:pt-4 dark:border-slate-800">
                <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  {onPrimaryAction && (
                    <button
                      type="button"
                      disabled={primaryActionDisabled || isProcessing}
                      onClick={onPrimaryAction}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-6 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {isProcessing ? 'Processing...' : primaryActionLabel}
                    </button>
                  )}

                  {onReset && !hideResetButton && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={onReset}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 sm:w-auto whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Reset Workspace
                    </button>
                  )}
                </div>
              </div>
            )}

            <ProcessingStatusBar
              status={status}
              progress={progress}
              error={error}
              supportsCancel={supportsCancel}
              onCancel={onCancel}
              onRetry={onRetry}
            />

            <OutputPanel
              outputs={outputs}
              supportsZipDownload={supportsZipDownload}
              zipFileName={zipFileName ?? `${tool.slug}-outputs.zip`}
              onRemoveOutput={onRemoveOutput}
              onReset={onReset}
            />
          </>
        )}
      </section>

      {/* External processing is important and remains visible before details. */}
      {tool.engine?.externalProcessingDisclosure && (
        <section
          aria-label="External processing disclosure"
          className="mt-4 flex min-w-0 items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2.5 text-xs leading-relaxed text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p><strong>External processing:</strong> {tool.engine.externalProcessingDisclosure}</p>
        </section>
      )}

      {showDetailsSections && (
        <div className="mt-6 space-y-2 border-t border-zinc-200 pt-4 dark:border-slate-800">
          {(tool.description || tool.limitationsNote) && (
            <details className="group rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:text-slate-100">
                About this tool · Features &amp; limitations
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              {tool.description && (
                <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {tool.description}
                </p>
              )}
              {tool.limitationsNote && (
                <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {tool.limitationsNote}
                </p>
              )}
            </details>
          )}

          <details className="group rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:text-slate-100">
              {tool.status === 'available' ? 'How to use this tool' : 'Planned workflow'}
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {tool.instructions.map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </details>

          <details className="group rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:text-slate-100">
              Privacy &amp; processing details
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {tool.privacyNote}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Read our{' '}
              <Link to="/privacy" className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                Privacy Policy
              </Link>{' '}
              for more details.
            </p>
          </details>

          {tool.faqs.length > 0 && (
            <details className="group rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:text-slate-100">
                Frequently asked questions
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {tool.faqs.map((faq) => (
                  <div key={faq.question}>
                    <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">{faq.question}</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{faq.answer}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
      )}

      {showDetailsSections && (
        <>




          {/* Related Tools */}
          {relatedTools.length > 0 && (
            <section className="mt-12 border-t border-slate-200 pt-10 dark:border-slate-800">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Related {category.name}
                </h2>
                <Link
                  to={category.route}
                  className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all →
                </Link>
              </div>
              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                {relatedTools.map((related) => (
                  <ToolCard key={related.id} tool={related} showCategory={false} showFavoriteButton={false} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
