import { Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATEGORIES, CATEGORY_MAP } from '../categories/categories';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolCard } from '../components/ui/ToolCard';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import {
  getToolStatusCounts,
  searchTools,
  TOTAL_CATEGORIES_COUNT,
  TOTAL_TOOLS_COUNT,
} from '../registry/toolRegistry';
import { buildBreadcrumbListSchema, resolveSiteOrigin } from '../services/seo/structuredData';
import type { ToolCategoryId, ToolStatus } from '../types/tool';

type SortOrder = 'default' | 'popular' | 'alpha' | 'recent';

const VALID_SORTS = new Set<SortOrder>(['default', 'popular', 'alpha', 'recent']);
const VALID_STATUSES = new Set<ToolStatus | 'all'>(['all', 'available', 'partial', 'coming-soon']);

export function AllToolsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { favoriteIds } = useFavoriteTools();
  const { recentIds } = useRecentTools();

  const query = searchParams.get('q') ?? '';
  const rawCategory = searchParams.get('cat');
  const selectedCategory: ToolCategoryId | 'all' =
    rawCategory && rawCategory in CATEGORY_MAP ? (rawCategory as ToolCategoryId) : 'all';
  const rawStatus = searchParams.get('status') as ToolStatus | 'all' | null;
  const selectedStatus: ToolStatus | 'all' =
    rawStatus && VALID_STATUSES.has(rawStatus) ? rawStatus : 'all';
  const favoritesOnly = searchParams.get('fav') === '1';
  const rawSort = searchParams.get('sort') as SortOrder | null;
  const sortBy: SortOrder = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'default';

  const updateParam = useCallback(
    (key: string, value: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value) {
            next.delete(key);
          } else {
            next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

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
    if (sortBy === 'popular') {
      return [...matches].sort(
        (a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)) || a.number - b.number,
      );
    }
    if (sortBy === 'recent') {
      const recentRank = new Map(recentIds.map((id, idx) => [id, idx]));
      return [...matches].sort((a, b) => {
        const ra = recentRank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = recentRank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb || a.number - b.number;
      });
    }
    return matches;
  }, [query, selectedCategory, selectedStatus, favoritesOnly, favoriteIds, recentIds, sortBy]);

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <SeoHead
        title={`All ${TOTAL_TOOLS_COUNT} Online Tools Directory | TuttoTools`}
        description={`Browse the complete TuttoTools directory of ${TOTAL_TOOLS_COUNT} free browser-based tools across ${TOTAL_CATEGORIES_COUNT} categories including PDF, image, developer, data, business, and finance.`}
        canonicalPath="/tools"
        structuredData={[
          {
            '@type': 'CollectionPage',
            name: `All ${TOTAL_TOOLS_COUNT} Online Tools — TuttoTools`,
            url: `${resolveSiteOrigin()}/tools`,
          },
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'All Tools', to: '/tools' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'All Tools' }]} />

      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:pb-8 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            All Tools Directory
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            Browse all {TOTAL_TOOLS_COUNT} free browser-based tools across TuttoTools&apos;s{' '}
            {TOTAL_CATEGORIES_COUNT} categories—ready to use immediately with no sign-up required.
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          <span>{TOTAL_TOOLS_COUNT} local tools</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>{TOTAL_CATEGORIES_COUNT} categories</span>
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
              onChange={(event) => updateParam('q', event.target.value || null)}
              placeholder="Filter tools by name, keyword, or task..."
              aria-label="Filter tools"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => updateParam('q', null)}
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
                    onClick={() => updateParam('status', option.id === 'all' ? null : option.id)}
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
                onChange={(event) =>
                  updateParam('sort', event.target.value === 'default' ? null : event.target.value)
                }
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100"
              >
                <option value="default">Featured Order</option>
                <option value="popular">Most Popular</option>
                <option value="alpha">Alphabetical (A–Z)</option>
                <option value="recent">Recently Used</option>
              </select>
            </label>
          </div>
        </div>

        {/* Category Filter Bar — horizontally scrollable on narrow phones, wrapped on sm+ */}
        <div
          role="group"
          aria-label="Filter by category"
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => updateParam('fav', favoritesOnly ? null : '1')}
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
            onClick={() => updateParam('cat', null)}
            className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white dark:bg-blue-600'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            All Categories ({TOTAL_TOOLS_COUNT})
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => updateParam('cat', category.id)}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === category.id
                  ? 'bg-blue-600 text-white dark:bg-blue-600'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300 dark:hover:bg-slate-800'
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
        {(query || selectedCategory !== 'all' || selectedStatus !== 'all' || favoritesOnly || sortBy !== 'default') && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-9 font-medium text-blue-700 hover:underline dark:text-blue-400"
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
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center dark:border-slate-800 dark:bg-[#0C162B]/60">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            No tools match your current filters
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Try broadening your search keywords or switching back to all categories.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex h-10 items-center rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Show all {TOTAL_TOOLS_COUNT} tools
          </button>
        </div>
      )}
    </div>
  );
}
