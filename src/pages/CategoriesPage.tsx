import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolIcon } from '../components/ui/ToolIcon';
import { getToolsByCategory, TOTAL_CATEGORIES_COUNT, TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';
import { buildBreadcrumbListSchema, resolveSiteOrigin } from '../services/seo/structuredData';

export function CategoriesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title={`All ${TOTAL_CATEGORIES_COUNT} Tool Categories | TuttoTools`}
        description={`Explore all ${TOTAL_CATEGORIES_COUNT} TuttoTools categories spanning PDF, image, developer, data, business, calculators, text, design, QR codes, media, social media, security, productivity, and education.`}
        canonicalPath="/categories"
        structuredData={[
          {
            '@type': 'CollectionPage',
            name: `All ${TOTAL_CATEGORIES_COUNT} Tool Categories — TuttoTools`,
            url: `${resolveSiteOrigin()}/categories`,
          },
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'Categories', to: '/categories' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Categories' }]} />

      <div className="border-b border-zinc-200 pb-8 dark:border-slate-800">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
          All {TOTAL_CATEGORIES_COUNT} Tool Categories
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-slate-400">
          TuttoTools organizes {TOTAL_TOOLS_COUNT} browser-based utilities into {TOTAL_CATEGORIES_COUNT}{' '}
          focused suites. Select any category to view its complete tool lineup.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((category) => {
          const tools = getToolsByCategory(category.id);
          const liveCount = tools.filter((item) => item.status === 'available').length;
          const comingSoonCount = tools.length - liveCount;
          return (
            <section
              key={category.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-slate-800 dark:bg-[#0D172E]/80 dark:shadow-none"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${category.accentClass}`}
                  >
                    <ToolIcon name={category.iconName} className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                    {comingSoonCount > 0
                      ? `${liveCount} live · ${comingSoonCount} coming soon`
                      : `${tools.length} tools · All live`}
                  </span>
                </div>

                <h2 className="font-display mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
                  <Link
                    to={category.route}
                    className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                  >
                    {category.name}
                  </Link>
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {category.description}
                </p>

                <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm dark:border-slate-800/80">
                  {tools.slice(0, 4).map((tool) => (
                    <li key={tool.id}>
                      <Link
                        to={`/tools/${tool.slug}`}
                        className="text-slate-700 transition-colors hover:text-blue-700 hover:underline dark:text-slate-300 dark:hover:text-blue-400"
                      >
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-2">
                <Link
                  to={category.route}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 transition-colors hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Open {category.name}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
