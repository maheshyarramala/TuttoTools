import { ArrowRight, ChevronDown, Clock, Lock, ShieldCheck, Star, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { SearchBox } from '../components/search/SearchBox';
import { SeoHead } from '../components/seo/SeoHead';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import { useToast } from '../hooks/useToast';
import {
  getPopularTools,
  getToolStatusCounts,
  getToolsByCategory,
  TOTAL_CATEGORIES_COUNT,
  TOTAL_TOOLS_COUNT,
} from '../registry/toolRegistry';
import {
  buildFaqPageSchema,
  buildOrganizationSchema,
  buildWebApplicationSchema,
  buildWebSiteSchema,
  resolveSiteOrigin,
} from '../services/seo/structuredData';

const QUICK_SEARCH_LINKS = [
  { label: 'PDF Merger', to: '/tools/pdf-merger' },
  { label: 'Image Compressor', to: '/tools/image-compressor' },
  { label: 'JSON Formatter', to: '/tools/json-formatter' },
  { label: 'Invoice Generator', to: '/tools/invoice-generator' },
  { label: 'GST Calculator', to: '/tools/gst-calculator' },
  { label: 'Word Counter', to: '/tools/word-counter' },
];

const WHY_TUTTOTOOLS_ITEMS = [
  {
    index: '01',
    title: '100% Free Tools',
    description:
      'Every utility on TuttoTools is free to use with no paywalls, trial timers, usage quotas, or subscription tiers.',
  },
  {
    index: '02',
    title: 'No Registration Required',
    description:
      'Open any tool and get straight to work without creating an account, confirming emails, or sharing personal details.',
  },
  {
    index: '03',
    title: 'Privacy-First Processing',
    description:
      'Tools are architected to process files locally in your browser so sensitive PDFs, spreadsheets, and images stay on your device.',
  },
  {
    index: '04',
    title: 'Simple, Focused Interface',
    description:
      'Consistent layouts, clear validation messages, keyboard navigation, and light/dark themes keep complex tasks calm and straightforward.',
  },
  {
    index: '05',
    title: 'Fast Browser-Based Processing',
    description:
      'Skip slow server upload queues. Local Web APIs and Web Workers keep processing responsive even for multi-file workflows.',
  },
];

const HOME_FAQS = [
  {
    question: 'Are all tools on TuttoTools really free?',
    answer:
      `Yes. TuttoTools is designed with zero subscriptions, zero premium locks, and no mandatory sign-up. All ${TOTAL_TOOLS_COUNT} tools are freely accessible.`,
  },
  {
    question: `Are all ${TOTAL_TOOLS_COUNT} tools live today?`,
    answer:
      `Yes. All ${TOTAL_TOOLS_COUNT} tools across all ${TOTAL_CATEGORIES_COUNT} categories—PDF, Image, Developer, Data & Spreadsheets, Business, Calculators, Text, Design, QR & Barcode, Media, Security, and Productivity—are live and run locally in your browser, subject to the limitations disclosed on each tool page.`,
  },
  {
    question: 'Are my files uploaded to a remote server?',
    answer:
      'TuttoTools follows a strict browser-first architecture. Files stay on your device whenever technically possible, and any future exception or browser limitation will be explicitly disclosed on the tool page before you begin.',
  },
  {
    question: 'How does the "Recently Used Tools" section work without an account?',
    answer:
      'TuttoTools stores a short list of your recently visited tool IDs strictly inside your browser’s localStorage. That list never leaves your device and can be cleared in one click at any time.',
  },
  {
    question: 'Will TuttoTools work on phones and tablets?',
    answer:
      'Yes. Every page, navigation menu, search flow, and tool workspace is built mobile-first with accessible contrast and touch-friendly controls.',
  },
];

export function HomePage() {
  const popularTools = getPopularTools(12);
  const statusCounts = getToolStatusCounts();
  const { recentTools, clearRecentTools } = useRecentTools();
  const { favoriteTools, clearFavorites } = useFavoriteTools();
  const { showToast } = useToast();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const handleClearHistory = () => {
    clearRecentTools();
    showToast({
      title: 'History cleared',
      description: 'Your local recently viewed tools list has been reset.',
      variant: 'info',
    });
  };

  const handleClearFavorites = () => {
    clearFavorites();
    showToast({
      title: 'Favorites cleared',
      description: 'Your saved favorite tools list has been cleared locally.',
      variant: 'info',
    });
  };

  return (
    <>
      <SeoHead
        title="TuttoTools — All Tools. One Destination."
        description="Everything you need to create, convert, edit and simplify your digital work — all in one place. Free, privacy-first browser-based tools across 12 categories."
        canonicalPath="/"
        structuredData={[
          buildOrganizationSchema(resolveSiteOrigin()),
          buildWebSiteSchema(resolveSiteOrigin()),
          buildWebApplicationSchema(
            resolveSiteOrigin(),
            TOTAL_TOOLS_COUNT,
            TOTAL_CATEGORIES_COUNT,
          ),
          buildFaqPageSchema(HOME_FAQS),
        ]}
      />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-blue-50/70 via-white to-slate-50/60 dark:border-slate-800/90 dark:from-[#0B1733] dark:via-[#081226] dark:to-[#070E1D]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.12),transparent_68%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.16),transparent_65%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold tracking-wide text-blue-700 dark:text-sky-400">
              Create · Convert · Edit · Simplify
            </p>

            <h1 className="font-display text-balance mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:mt-4 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] dark:text-white">
              All Tools. One Destination.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Everything you need to create, convert, edit and simplify your digital work — all in
              one place.
            </p>

            {/* Primary Search Box */}
            <div className="mx-auto mt-6 max-w-2xl text-left sm:mt-9">
              <SearchBox size="lg" />
            </div>

            {/* Quick Search Suggestions */}
            <div className="mt-4 flex flex-nowrap items-center justify-start gap-x-3 overflow-x-auto pb-2 text-xs text-slate-600 sm:flex-wrap sm:justify-center sm:overflow-visible dark:text-slate-400">
              <span className="shrink-0 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                Popular:
              </span>
              {QUICK_SEARCH_LINKS.map((item, idx) => (
                <span key={item.to} className="inline-flex shrink-0 items-center gap-3 whitespace-nowrap">
                  <Link
                    to={item.to}
                    className="inline-flex min-h-9 items-center transition-colors hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                  >
                    {item.label}
                  </Link>
                  {idx < QUICK_SEARCH_LINKS.length - 1 && (
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                  )}
                </span>
              ))}
            </div>

            {/* Primary CTA & Honest Suite Summary */}
            <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:mt-9 sm:flex-row sm:items-center">
              <Link
                to="/tools"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Explore All {TOTAL_TOOLS_COUNT} Tools
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/categories"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100 dark:hover:border-blue-500/60 dark:hover:bg-slate-800"
              >
                Browse {TOTAL_CATEGORIES_COUNT} Categories
              </Link>
            </div>

            {/* Transparent Platform Summary */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-200/80 pt-6 text-xs text-slate-600 tabular-nums dark:border-slate-800/90 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Browser-first privacy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                No sign-up or paywalls
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                All {statusCounts.available} Tools Live · 12 Suites Complete
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Favorite Tools Section */}
      {favoriteTools.length > 0 && (
        <section
          id="favorite-tools"
          aria-labelledby="favorite-tools-heading"
          className="border-b border-slate-200 bg-amber-50/30 dark:border-slate-800/90 dark:bg-amber-950/10"
        >
          <div className="mx-auto max-w-7xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="favorite-tools-heading"
                  className="font-display inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
                >
                  <Star className="h-5 w-5 text-amber-500" fill="currentColor" aria-hidden="true" />
                  Saved Favorite Tools
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Your pinned everyday tools stored locally in this browser for instant access.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearFavorites}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear favorites
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {favoriteTools.slice(0, 8).map((tool) => (
                <ToolCard key={tool.id} tool={tool} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Recently Used Tools Section */}
      <section id="recent-tools" aria-labelledby="recent-tools-heading" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="recent-tools-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Recently Viewed Tools
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Stored privately in your browser for quick access on return visits.
            </p>
          </div>
          {recentTools.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          )}
        </div>

        {recentTools.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentTools.slice(0, 4).map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#0D172E]/50">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No recently viewed tools yet
                </p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  Open any tool page below and it will appear here automatically using local browser storage.
                </p>
              </div>
            </div>
            <Link
              to="/tools"
              className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
            >
              Browse directory →
            </Link>
          </div>
        )}
      </section>

      {/* Popular Tools Section */}
      <section
        aria-labelledby="popular-tools-heading"
        className="border-t border-slate-200 bg-slate-50/50 dark:border-slate-800/80 dark:bg-[#050A16]/70"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="popular-tools-heading"
                className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
              >
                Popular Everyday Tools
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                The most requested utilities across documents, images, code, spreadsheets, and finance.
              </p>
            </div>
            <Link
              to="/tools"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 transition-colors hover:text-blue-900 whitespace-nowrap shrink-0 dark:text-blue-400 dark:hover:text-blue-300"
            >
              View all {TOTAL_TOOLS_COUNT} tools
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {popularTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      {/* Categories Grid Section */}
      <section aria-labelledby="categories-heading" className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="categories-heading"
                className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
              >
                Explore All {TOTAL_CATEGORIES_COUNT} Categories
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Organized cleanly by workflow so you can locate the right utility in seconds.
              </p>
            </div>
            <Link
              to="/categories"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 transition-colors hover:text-blue-900 whitespace-nowrap shrink-0 dark:text-blue-400 dark:hover:text-blue-300"
            >
              Category overview
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {CATEGORIES.map((category) => {
              const count = getToolsByCategory(category.id).length;
              return (
                <Link
                  key={category.id}
                  to={category.route}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-blue-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-[#0D172E]/80 dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A]"
                >
                  <div>
                    <div
                      className={`mb-4 flex h-11 w-11 items-center justify-center rounded-lg ${category.accentClass}`}
                    >
                      <ToolIcon name={category.iconName} className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-400">
                      {category.name}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {category.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 tabular-nums dark:border-slate-800/80 dark:text-slate-400">
                    <span>
                      {count} tools · All live
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why TuttoTools Section */}
      <section
        aria-labelledby="why-tuttotools-heading"
        className="border-t border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#050A16]/70"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2
              id="why-tuttotools-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
            >
              Why TuttoTools
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
              Built around straightforward engineering principles: genuine utility, honest disclosures,
              and respect for your files.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {WHY_TUTTOTOOLS_ITEMS.map((item) => (
              <div
                key={item.index}
                className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0D172E]/80"
              >
                <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                  {item.index}.
                </p>
                <h3 className="font-display mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section aria-labelledby="home-faq-heading" className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="home-faq-heading"
                className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
              >
                Frequently Asked Questions
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Clear answers on pricing, privacy, and how TuttoTools works.
              </p>
            </div>
            <Link
              to="/faq"
              className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              All FAQs →
            </Link>
          </div>

          <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {HOME_FAQS.map((faq, index) => {
              const isExpanded = openFaqIndex === index;
              const panelId = `home-faq-panel-${index}`;
              return (
                <div key={faq.question} className="py-3">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => setOpenFaqIndex(isExpanded ? null : index)}
                    className="flex min-h-11 w-full items-center justify-between gap-4 py-1.5 text-left"
                  >
                    <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-150 ${
                        isExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isExpanded && (
                    <p
                      id={panelId}
                      className="mt-2 pr-4 pb-1 text-sm leading-relaxed text-slate-600 sm:pr-8 dark:text-slate-400"
                    >
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
