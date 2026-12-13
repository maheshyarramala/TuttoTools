import { Clock3, Star, X } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../../categories/categories';
import { useFavoriteTools } from '../../hooks/useFavoriteTools';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useRecentTools } from '../../hooks/useRecentTools';
import { SearchBox } from './SearchBox';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const { favoriteTools } = useFavoriteTools();
  const { recentTools } = useRecentTools();

  useFocusTrap(dialogRef, isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-3 pt-4 pb-6 backdrop-blur-xs sm:px-4 sm:pt-20"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5 dark:border-slate-800 dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3.5 flex items-center justify-between gap-4 sm:mb-4">
          <h2
            id="global-search-modal-title"
            className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            Search Toolora
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <SearchBox autoFocus size="md" onSelectComplete={onClose} />

        {(favoriteTools.length > 0 || recentTools.length > 0) && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            {favoriteTools.length > 0 && (
              <div>
                <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" aria-hidden="true" />
                  Saved Favorites
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {favoriteTools.slice(0, 6).map((tool) => (
                    <Link
                      key={tool.id}
                      to={`/tools/${tool.slug}`}
                      onClick={onClose}
                      className="inline-flex min-h-9 items-center rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      {tool.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {recentTools.length > 0 && (
              <div>
                <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Clock3 className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
                  Recently Used
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recentTools.slice(0, 6).map((tool) => (
                    <Link
                      key={tool.id}
                      to={`/tools/${tool.slug}`}
                      onClick={onClose}
                      className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {tool.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="mb-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Browse by category
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {CATEGORIES.map((category) => (
              <Link
                key={category.id}
                to={category.route}
                onClick={onClose}
                className="flex min-h-10 items-center rounded-lg px-2.5 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-100 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-indigo-400"
              >
                {category.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
