import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { TOTAL_CATEGORIES_COUNT, TOTAL_TOOLS_COUNT, getToolsByCategory } from '../registry/toolRegistry';
import { CATEGORIES } from '../categories/categories';
import {
  buildBreadcrumbListSchema,
  buildOrganizationSchema,
  resolveSiteOrigin,
} from '../services/seo/structuredData';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="About TuttoTools — All Tools. One Destination."
        description={`Learn about TuttoTools's ${TOTAL_TOOLS_COUNT} genuinely functional, free, browser-based utilities with no accounts or paywalls.`}
        canonicalPath="/about"
        structuredData={[
          buildOrganizationSchema(resolveSiteOrigin()),
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'About', to: '/about' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'About' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        About TuttoTools
      </h1>
      <p className="mt-2 text-sm font-semibold text-blue-700 dark:text-blue-400">
        All Tools. One Destination. · Create · Convert · Edit · Simplify
      </p>
      <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
        TuttoTools is an independent, free online tools platform built around a simple premise:
        everyday digital work should not require subscriptions, mandatory accounts, intrusive file
        uploads, or cluttered websites.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            {TOTAL_TOOLS_COUNT}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Available everyday tools across {TOTAL_CATEGORIES_COUNT} categories
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            100% Free
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Zero paywalls, zero trials, no registration required
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            Browser-First
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Files stay on your device whenever technically possible
          </p>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Our Engineering Principles
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Genuine functionality only.
            </strong>{' '}
            Every tool listed in TuttoTools runs real, browser-local processing with verifiable
            outputs — never placeholder screens, fake progress bars, or unimplemented stubs.
          </p>
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Honest technical disclosures.
            </strong>{' '}
            When browser capabilities have natural limits—such as codec support in media tools,
            manual exchange rates in currency math, or local vs. AI background removal—TuttoTools
            states those limits plainly.
          </p>
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Sustainable, low-overhead architecture.
            </strong>{' '}
            By running computations directly in modern browsers using Web APIs and Web Workers,
            TuttoTools avoids costly server infrastructure so tools stay permanently free.
          </p>
        </div>
      </section>

      <section className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-[#0D172E]/70">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Created & Developed by
        </h2>
        <p className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
          Mahesh Yarramala
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          TuttoTools is an independent project created to make useful everyday digital tools
          accessible in one simple, privacy-conscious place.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
          <a
            href="https://buymeacoffee.com/maheshyarramala"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-4 text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Buy me a coffee
          </a>
          <a
            href="https://www.instagram.com/mahesh.yarramala/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-400"
          >
            Instagram · @mahesh.yarramala
          </a>
          <a
            href="https://www.facebook.com/maheshbabuyarramala"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-400"
          >
            Facebook · Mahesh Yarramala
          </a>
        </div>
      </section>

      <section className="mt-12 border-t border-slate-200 pt-10 dark:border-slate-800">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Features & Tools
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Explore {TOTAL_TOOLS_COUNT} practical tools across {TOTAL_CATEGORIES_COUNT} categories.
          Choose a category below to see the tools available in TuttoTools.
        </p>
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {CATEGORIES.map((category) => {
            const categoryTools = getToolsByCategory(category.id);
            return (
              <div
                key={category.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/70"
              >
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {category.name}
                  <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {categoryTools.length} tools
                  </span>
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {category.description}
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {categoryTools.map((tool) => (
                    <li key={tool.id}>
                      <Link
                        to={`/tools/${tool.slug}`}
                        className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link
                  to={category.route}
                  className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Explore {category.shortName}
                  <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-10">
        <Link
          to="/tools"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Explore the Tool Directory
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
