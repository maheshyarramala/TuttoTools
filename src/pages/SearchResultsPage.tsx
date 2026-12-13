import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { SearchBox } from '../components/search/SearchBox';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolCard } from '../components/ui/ToolCard';
import { getPopularTools, searchTools, TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';
import type { ToolCategoryId } from '../types/tool';

export function SearchResultsPage() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | 'all'>('all');

  const results = useMemo(
    () => searchTools(query, { category: selectedCategory }),
    [query, selectedCategory],
  );
  const popularFallback = getPopularTools(4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title={query ? `Search: "${query}" | Toolora` : 'Search Tools | Toolora'}
        description={`Search across all ${TOTAL_TOOLS_COUNT} free browser-based tools on Toolora.`}
        canonicalPath="/search"
        robots="noindex, follow"
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Search' }]} />

      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
          {query ? `Results for “${query}”` : 'Search Toolora'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {query
            ? `Found ${results.length} matching ${results.length === 1 ? 'tool' : 'tools'} across our registry.`
            : 'Enter a tool name, file type, or task to locate utilities quickly.'}
        </p>

        <div className="mt-5">
          <SearchBox initialQuery={query} size="md" />
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'bg-indigo-700 text-white dark:bg-indigo-600'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          All Categories
        </button>
        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setSelectedCategory(category.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === category.id
                ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {category.shortName}
          </button>
        ))}
      </div>

      {results.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      ) : (
        <div className="mt-10">
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              No tools found for &ldquo;{query}&rdquo;
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              Try searching for a file format like &ldquo;PDF&rdquo;, &ldquo;CSV&rdquo;, or
              &ldquo;PNG&rdquo;, or browse the full directory.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Search all categories
                </button>
              )}
              <Link
                to="/tools"
                className="inline-flex h-10 items-center rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
              >
                Browse All Tools
              </Link>
            </div>
          </div>

          <h3 className="font-display mt-10 text-base font-bold text-slate-900 dark:text-slate-100">
            Popular tools you might be looking for
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {popularFallback.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
