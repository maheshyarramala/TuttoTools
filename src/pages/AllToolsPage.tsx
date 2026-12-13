import { Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORIES } from '../categories/categories';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolCard } from '../components/ui/ToolCard';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import {
  getToolStatusCounts,
  searchTools,
  TOTAL_CATEGORIES_COUNT,
  TOTAL_TOOLS_COUNT,
} from '../registry/toolRegistry';
import { buildBreadcrumbListSchema, resolveSiteOrigin } from '../services/seo/structuredData';
import type { ToolCategoryId, ToolStatus } from '../types/tool';

type SortOrder = 'default' | 'alpha' | 'phase';

export function AllToolsPage() {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<ToolStatus | 'all'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOrder>('default');
  const { favoriteIds } = useFavoriteTools();

  const statusCounts = getToolStatusCounts();

  const filteredTools = useMemo(() => {
    let matches = searchTools(query, {
      category: selectedCategory,
      status: selectedStatus,
    });

    if (favoritesOnly) {
      const favSet = new Set(favoriteIds);
      matches = matches.filter((tool) => favSet.has(tool.id));
    }

    if (sortBy === 'alpha') {
      return [...matches].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'phase') {
      return [...matches].sort((a, b) => a.phase - b.phase || a.number - b.number);
    }
    return matches;
  }, [query, selectedCategory, selectedStatus, favoritesOnly, favoriteIds, sortBy]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setFavoritesOnly(false);
    setSortBy('default');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title={`All ${TOTAL_TOOLS_COUNT} Online Tools Directory | Toolora`}
        description={`Browse the complete Toolora directory of ${TOTAL_TOOLS_COUNT} free browser-based tools across ${TOTAL_CATEGORIES_COUNT} categories including PDF, image, developer, data, business, and finance.`}
        canonicalPath="/tools"
        structuredData={[
          {
            '@type': 'CollectionPage',
            name: `All ${TOTAL_TOOLS_COUNT} Online Tools — Toolora`,
            url: `${resolveSiteOrigin()}/tools`,
          },
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'All Tools', to: '/tools' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'All Tools' }]} />

      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-8 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            All Tools Directory
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            Browse all {TOTAL_TOOLS_COUNT} free browser-based tools across Toolora&apos;s{' '}
            {TOTAL_CATEGORIES_COUNT} categories—ready to use immediately with no sign-up required.
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          <span>{TOTAL_TOOLS_COUNT} total tools</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            {statusCounts.available} available
          </span>
          {statusCounts['coming-soon'] > 0 && (
            <>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="font-medium text-amber-700 dark:text-amber-400">
                {statusCounts['coming-soon']} coming soon
              </span>
            </>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="mt-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter tools by name, keyword, or description..."
              aria-label="Filter tools"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter text"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Status segmented filter (shown only when coming-soon tools exist) */}
            {statusCounts['coming-soon'] > 0 && (
              <div
                role="group"
                aria-label="Filter by availability status"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'available', label: 'Available' },
                    { id: 'coming-soon', label: 'Coming Soon' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSelectedStatus(option.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedStatus === option.id
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sort:</span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortOrder)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="default">Registry Order</option>
                <option value="alpha">Alphabetical (A–Z)</option>
                <option value="phase">Rollout Phase</option>
              </select>
            </label>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div
          role="group"
          aria-label="Filter by category"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => setFavoritesOnly((prev) => !prev)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950'
                : 'border border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <Star className="h-3.5 w-3.5" fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" />
            Favorites ({favoriteIds.length})
          </button>
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            All Categories ({TOTAL_TOOLS_COUNT})
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === category.id
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {category.shortName}
            </button>
          ))}
        </div>
      </div>

      {/* Results Count */}
      <div className="mt-6 flex items-center justify-between text-xs text-slate-600 tabular-nums dark:text-slate-400">
        <p role="status" aria-live="polite">
          Showing <span className="font-semibold text-slate-900 dark:text-slate-100">{filteredTools.length}</span>{' '}
          {filteredTools.length === 1 ? 'tool' : 'tools'}
        </p>
        {(query || selectedCategory !== 'all' || selectedStatus !== 'all' || favoritesOnly) && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-9 font-medium text-indigo-700 hover:underline dark:text-indigo-400"
          >
            Reset all filters
          </button>
        )}
      </div>

      {/* Grid or Empty State */}
      {filteredTools.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            No tools match your current filters
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Try broadening your search keywords or switching back to all categories.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex h-10 items-center rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Show all {TOTAL_TOOLS_COUNT} tools
          </button>
        </div>
      )}
    </div>
  );
}
