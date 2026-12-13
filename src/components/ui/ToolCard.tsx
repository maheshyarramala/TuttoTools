import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORY_MAP } from '../../categories/categories';
import { getStatusLabel } from '../../registry/toolRegistry';
import type { ToolDefinition } from '../../types/tool';
import { ToolIcon } from './ToolIcon';

interface ToolCardProps {
  tool: ToolDefinition;
  showCategory?: boolean;
}

export function ToolCard({ tool, showCategory = true }: ToolCardProps) {
  const category = CATEGORY_MAP[tool.category];
  const isAvailable = tool.status === 'available';

  return (
    <Link
      to={`/tools/${tool.slug}`}
      className="group flex min-h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:border-indigo-300 hover:bg-slate-50/70 focus-visible:border-indigo-600 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-500/60 dark:hover:bg-slate-900"
    >
      <div>
        <div className="mb-3.5 flex items-start justify-between gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${category.accentClass}`}
          >
            <ToolIcon name={tool.iconName} className="h-5 w-5" />
          </div>
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
            aria-hidden="true"
          />
        </div>

        <h3 className="font-display text-base font-semibold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-400">
          {tool.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {tool.shortDescription}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        {showCategory && (
          <>
            <span>{category.shortName}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span
          className={
            isAvailable
              ? 'font-medium text-emerald-700 dark:text-emerald-400'
              : 'font-medium text-amber-700 dark:text-amber-400'
          }
        >
          {getStatusLabel(tool.status)}
        </span>
        {!isAvailable && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Phase {tool.phase}</span>
          </>
        )}
      </div>
    </Link>
  );
}
