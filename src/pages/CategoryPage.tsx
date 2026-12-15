import { Search, X } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES, CATEGORY_MAP } from '../categories/categories';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';
import { getToolsByCategory, searchTools } from '../registry/toolRegistry';
import { buildBreadcrumbListSchema, resolveSiteOrigin } from '../services/seo/structuredData';
import type { ToolCategoryId } from '../types/tool';

interface CategoryPageProps {
  categoryId: ToolCategoryId;
}

export function CategoryPage({ categoryId }: CategoryPageProps) {
  const category = CATEGORY_MAP[categoryId];
  const allCategoryTools = getToolsByCategory(categoryId);
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';

  const setQuery = (nextValue: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!nextValue) {
          next.delete('q');
        } else {
          next.set('q', nextValue);
        }
        return next;
      },
      { replace: true },
    );
  };

  const filteredTools = useMemo(() => {
    if (!query.trim()) return allCategoryTools;
    return searchTools(query, { category: categoryId });
  }, [allCategoryTools, categoryId, query]);

  const otherCategories = CATEGORIES.filter((item) => item.id !== categoryId).slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title={category.seo.title}
        description={category.seo.description}
        canonicalPath={category.route}
        structuredData={[
          {
            '@type': 'CollectionPage',
            name: category.name,
            description: category.description,
            url: `${resolveSiteOrigin()}${category.route}`,
          },
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'Categories', to: '/categories' },
            { label: category.name, to: category.route },
          ]),
        ]}
      />

      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Categories', to: '/categories' },
          { label: category.name },
        ]}
      />

      {/* Category Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end dark:border-slate-800">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-xl ${category.accentClass}`}
          >
            <ToolIcon name={category.iconName} className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              {category.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
              {category.description}
            </p>
            <p className="mt-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {allCategoryTools.length} free browser-based tools · Local processing · No sign-up
            </p>
          </div>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search in ${category.shortName}...`}
            aria-label={`Search ${category.name}`}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={`Clear ${category.shortName} search`}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Tool Grid */}
      {filteredTools.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} showCategory={false} />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center dark:border-slate-800 dark:bg-[#0C162B]/60">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No {category.shortName} tools match &ldquo;{query.trim()}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            Show all {allCategoryTools.length} {category.name}
          </button>
        </div>
      )}

      {/* Related Categories */}
      <section className="mt-16 border-t border-slate-200 pt-10 dark:border-slate-800">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Explore Other Categories
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {otherCategories.map((item) => (
            <Link
              key={item.id}
              to={item.route}
              className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300 dark:hover:border-blue-500/60 dark:hover:text-blue-400"
            >
              {item.shortName}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
