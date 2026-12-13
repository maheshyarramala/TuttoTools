import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SearchBox } from '../components/search/SearchBox';
import { SeoHead } from '../components/seo/SeoHead';
import { TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6 lg:px-8">
      <SeoHead
        title="Page Not Found | Toolora"
        description={`The requested Toolora page could not be found. Search all ${TOTAL_TOOLS_COUNT} tools or return to the homepage.`}
        robots="noindex, follow"
      />

      <p className="font-mono text-sm font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
        404
      </p>
      <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        Page not found
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
        We couldn&apos;t find the tool or page you were looking for. Try searching our {TOTAL_TOOLS_COUNT}-tool
        directory below or return home.
      </p>

      <div className="mx-auto mt-8 max-w-lg text-left">
        <SearchBox size="md" />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>
        <Link
          to="/tools"
          className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Browse All Tools
        </Link>
      </div>
    </div>
  );
}
