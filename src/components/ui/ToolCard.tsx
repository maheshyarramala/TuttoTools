import { ArrowUpRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORY_MAP } from '../../categories/categories';
import { useFavoriteTools } from '../../hooks/useFavoriteTools';
import { getStatusLabel } from '../../registry/toolRegistry';
import type { ToolDefinition } from '../../types/tool';
import { ToolIcon } from './ToolIcon';

interface ToolCardProps {
  tool: ToolDefinition;
  showCategory?: boolean;
  showFavoriteButton?: boolean;
}

export function ToolCard({
  tool,
  showCategory = true,
  showFavoriteButton = true,
}: ToolCardProps) {
  const category = CATEGORY_MAP[tool.category];
  const isAvailable = tool.status === 'available';
  const { isFavorite, toggleFavorite } = useFavoriteTools();
  const saved = isFavorite(tool.id);

  const capabilityCue = !isAvailable
    ? getStatusLabel(tool.status)
    : tool.name.toLowerCase().includes('studio')
      ? 'Studio'
      : tool.engine?.inputMode === 'multiple-files'
        ? 'Batch · Local'
        : 'Browser-local';

  return (
    <div className="group relative flex min-h-full flex-col rounded-xl border border-slate-200/95 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-12px_rgba(15,23,42,0.12)] transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_8px_24px_-12px_rgba(37,99,235,0.24)] focus-within:border-blue-600 dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none dark:hover:translate-y-0 dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A]">
      <Link
        to={`/tools/${tool.slug}`}
        className="flex min-h-full flex-1 flex-col justify-between rounded-xl p-4 sm:p-5 focus-visible:outline-offset-[-2px]"
      >
        <div>
          <div className="mb-3.5 flex items-start justify-between gap-3 pr-9">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${category.accentClass}`}
            >
              <ToolIcon name={tool.iconName} className="h-5 w-5" />
            </div>
            {!showFavoriteButton && (
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-blue-400"
                aria-hidden="true"
              />
            )}
          </div>

          <h3 className="font-display text-base font-semibold tracking-tight text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-400">
            {tool.name}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {tool.shortDescription}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {showCategory && (
              <>
                <span>{category.shortName}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span
              className={
                isAvailable
                  ? 'font-medium text-slate-600 dark:text-slate-300'
                  : 'font-medium text-amber-700 dark:text-amber-400'
              }
            >
              {capabilityCue}
            </span>
            {!isAvailable && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Phase {tool.phase}</span>
              </>
            )}
          </div>
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-blue-400"
            aria-hidden="true"
          />
        </div>
      </Link>

      {showFavoriteButton && isAvailable && (
        <button
          type="button"
          data-compact-control
          aria-pressed={saved}
          aria-label={saved ? `Remove ${tool.name} from favorites` : `Save ${tool.name} to favorites`}
          title={saved ? 'Remove from favorites' : 'Save to favorites'}
          onClick={() => toggleFavorite(tool.id)}
          className={`absolute top-2.5 right-2.5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
            saved
              ? 'bg-amber-50 text-amber-600 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-400 dark:hover:bg-amber-900/60'
              : 'text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-amber-400'
          }`}
        >
          <Star
            className="h-4 w-4"
            fill={saved ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}
