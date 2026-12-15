import {
  ArrowRight,
  ChevronDown,
  Clock,
  Coffee,
  LayoutGrid,
  Lock,
  Mail,
  ShieldCheck,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { SearchBox } from '../components/search/SearchBox';
import { SeoHead } from '../components/seo/SeoHead';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';
import { BUY_ME_A_COFFEE_URL, CREATOR_NAME } from '../constants/links';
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
];

const FEATURED_DESKTOP_STUDIOS = [
  {
    name: 'Photo Editor Studio',
    summary: 'Layered editing, filters & export',
    to: '/tools/photo-editor-studio',
    iconName: 'Image',
    accentClass:
      'bg-blue-100/90 text-blue-700 ring-1 ring-blue-200/80 dark:bg-blue-950/70 dark:text-blue-400 dark:ring-blue-800/60',
    hoverClass: 'hover:bg-blue-50/70 dark:hover:bg-[#111E3A]',
  },
  {
    name: 'Advanced PDF Studio',
    summary: 'Merge, annotate, sign & inspect',
    to: '/tools/advanced-pdf-studio',
    iconName: 'FileText',
    accentClass:
      'bg-rose-100/90 text-rose-700 ring-1 ring-rose-200/80 dark:bg-rose-950/70 dark:text-rose-400 dark:ring-rose-800/60',
    hoverClass: 'hover:bg-rose-50/70 dark:hover:bg-[#111E3A]',
  },
  {
    name: 'Media Studio',
    summary: 'Trim, convert audio, video & GIFs',
    to: '/tools/media-studio',
    iconName: 'Film',
    accentClass:
      'bg-orange-100/90 text-orange-700 ring-1 ring-orange-200/80 dark:bg-orange-950/70 dark:text-orange-400 dark:ring-orange-800/60',
    hoverClass: 'hover:bg-orange-50/70 dark:hover:bg-[#111E3A]',
  },
  {
    name: 'Advanced Data Studio',
    summary: 'CSV, Excel, JSON & SQLite tools',
    to: '/tools/advanced-data-studio',
    iconName: 'FileSpreadsheet',
    accentClass:
      'bg-emerald-100/90 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-400 dark:ring-emerald-800/60',
    hoverClass: 'hover:bg-emerald-50/70 dark:hover:bg-[#111E3A]',
  },
  {
    name: 'Document Studio',
    summary: 'Write, format & export clean docs',
    to: '/tools/document-studio',
    iconName: 'Type',
    accentClass:
      'bg-violet-100/90 text-violet-700 ring-1 ring-violet-200/80 dark:bg-violet-950/70 dark:text-violet-400 dark:ring-violet-800/60',
    hoverClass: 'hover:bg-violet-50/70 dark:hover:bg-[#111E3A]',
  },
  {
    name: 'YouTube Thumbnail Maker',
    summary: 'Bold templates, badges & cutouts',
    to: '/tools/youtube-thumbnail-maker',
    iconName: 'Palette',
    accentClass:
      'bg-fuchsia-100/90 text-fuchsia-700 ring-1 ring-fuchsia-200/80 dark:bg-fuchsia-950/70 dark:text-fuchsia-400 dark:ring-fuchsia-800/60',
    hoverClass: 'hover:bg-fuchsia-50/70 dark:hover:bg-[#111E3A]',
  },
] as const;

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
    answer: `Yes. TuttoTools is designed with zero subscriptions, zero premium locks, and no mandatory sign-up. All ${TOTAL_TOOLS_COUNT} tools are freely accessible.`,
  },
  {
    question: `Are all ${TOTAL_TOOLS_COUNT} tools live today?`,
    answer: `Nearly all tools across all ${TOTAL_CATEGORIES_COUNT} categories—PDF, Image, Developer, Data & Spreadsheets, Business, Calculators, Text, Design, QR & Barcode, Media, Social Media, Security, and Productivity—are live and run locally in your browser. Any planned utility still under development is clearly labeled Coming Soon on its card and tool page.`,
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
        description={`Everything you need to create, convert, edit and simplify your digital work — all in one place. Free, privacy-first browser-based tools across ${TOTAL_CATEGORIES_COUNT} categories.`}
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

      {/* Hero Section: Layered Studio Slate desktop hero + crisp mobile landing */}
      <section className="relative overflow-hidden border-b border-slate-200/90 bg-gradient-to-b from-[#E6EFFD] via-[#F0F5FC] to-[#F2F5FA] dark:border-slate-800/90 dark:from-[#0C1833] dark:via-[#070E1D] dark:to-[#070E1D]">
        {/* Architectural dot-matrix backdrop + soft dual atmospheric light wash */}
        <div
          aria-hidden="true"
          className="tuttotools-hero-grid pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-[34rem] rounded-full bg-blue-500/15 blur-3xl dark:bg-sky-500/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 right-0 h-72 w-[30rem] rounded-full bg-sky-400/15 blur-3xl dark:bg-indigo-500/12"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-10 lg:py-12">
          <div className="lg:grid lg:grid-cols-12 lg:items-center lg:gap-10">
            {/* Hero Primary Column */}
            <div className="mx-auto max-w-3xl text-center lg:col-span-7 lg:mx-0 lg:max-w-none lg:text-left">
              {/* Quiet unboxed eyebrow metadata */}
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-700 tabular-nums lg:justify-start dark:text-slate-400">
                <span className="font-semibold tracking-wide text-blue-700 dark:text-sky-400">
                  Create · Convert · Edit · Simplify
                </span>
                <span aria-hidden="true" className="hidden text-slate-400 lg:inline dark:text-slate-700">
                  ·
                </span>
                <span className="hidden items-center gap-1 lg:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  {statusCounts.available} free browser-local tools across {TOTAL_CATEGORIES_COUNT} categories
                </span>
              </div>

              <h1 className="font-display text-balance mt-3 text-3xl font-extrabold tracking-tight text-[#0A1628] sm:mt-4 sm:text-5xl lg:mt-3 lg:text-[3.15rem] lg:leading-[1.08] dark:text-white">
                All Tools.{' '}
                <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-sky-600 bg-clip-text text-transparent dark:from-sky-400 dark:via-blue-400 dark:to-indigo-300">
                  One Destination.
                </span>
              </h1>

              <p className="mx-auto mt-3.5 max-w-2xl text-base leading-relaxed text-slate-700 sm:text-[17px] lg:mx-0 lg:max-w-xl lg:text-[15.5px] dark:text-slate-300">
                Edit photos, merge and sign PDFs, clean spreadsheets, and format code directly in
                your browser — fast, private, and free with zero uploads or sign-up.
              </p>

              {/* Primary Search Box — dominant floating focal anchor */}
              <div className="mx-auto mt-6 max-w-2xl text-left sm:mt-7 lg:mx-0 lg:max-w-xl">
                <SearchBox size="lg" />
              </div>

              {/* Single-row Popular Shortcuts */}
              <div className="mt-4 flex flex-nowrap items-center justify-start gap-2 overflow-x-auto pb-1 text-xs sm:flex-wrap sm:justify-center sm:overflow-visible lg:justify-start lg:pb-0">
                <span className="shrink-0 whitespace-nowrap font-semibold text-slate-600 dark:text-slate-400">
                  Popular:
                </span>
                {QUICK_SEARCH_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="inline-flex h-7 shrink-0 items-center rounded-lg border border-slate-200/90 bg-white/90 px-2.5 font-medium text-slate-700 shadow-2xs transition-all hover:border-blue-300 hover:bg-blue-50/80 hover:text-blue-700 whitespace-nowrap dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A] dark:hover:text-sky-300"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {/* Desktop Primary & Secondary Actions */}
              <div className="mt-6 hidden flex-wrap items-center gap-3 lg:flex">
                <Link
                  to="/tools"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)] transition-all hover:-translate-y-px hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:shadow-none dark:hover:bg-blue-500"
                >
                  <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                  All {TOTAL_TOOLS_COUNT} tools
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300/90 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition-all hover:border-blue-300 hover:bg-blue-50/50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                  Contact
                </Link>
                <a
                  href={BUY_ME_A_COFFEE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-white/80 hover:text-blue-700 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-[#0C162B] dark:hover:text-sky-300"
                >
                  <Coffee className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  Buy me a coffee
                </a>
              </div>

              {/* Quiet independent creator trust line (Desktop) */}
              <p className="mt-4 hidden items-center gap-1.5 text-xs text-slate-500 lg:flex dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                <span>
                  Independent &amp; privacy-first by{' '}
                  <Link
                    to="/about"
                    className="font-medium text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-blue-700 dark:text-slate-200 dark:decoration-slate-600 dark:hover:text-sky-400"
                  >
                    {CREATOR_NAME}
                  </Link>
                  {' · '}Files stay directly on your device.
                </span>
              </p>

              {/* Mobile & Tablet Primary CTA (< lg) */}
              <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:items-center lg:hidden">
                <Link
                  to="/tools"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Explore All {TOTAL_TOOLS_COUNT} Tools
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/categories"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100 dark:hover:border-blue-500/60 dark:hover:bg-slate-800"
                >
                  Browse {TOTAL_CATEGORIES_COUNT} Categories
                </Link>
              </div>

              {/* Mobile & Tablet Transparent Platform Summary (< lg) */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-200/80 pt-5 text-xs text-slate-600 tabular-nums lg:hidden dark:border-slate-800/90 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="h-4 w-4 text-blue-600 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  Browser-first privacy
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  No sign-up or paywalls
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  {statusCounts.available} Live Tools · {TOTAL_CATEGORIES_COUNT} Categories
                </span>
              </div>
            </div>

            {/* Desktop-only Right Bento Card: Featured Flagship Studios + Support Banner */}
            <div className="hidden lg:col-span-5 lg:block">
              <div className="overflow-hidden rounded-2xl border border-slate-200/95 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06),0_18px_40px_-18px_rgba(15,23,42,0.16)] dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none">
                {/* Section Header */}
                <div className="flex items-center justify-between border-b border-slate-200/90 bg-[#F4F7FC] px-4 py-3 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#0A1326] dark:text-slate-300">
                  <span>Featured studios</span>
                  <Link
                    to="/tools"
                    className="font-semibold text-blue-700 transition-colors hover:text-blue-900 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    Browse all →
                  </Link>
                </div>

                {/* 2x3 Hairline Grid of Real TuttoTools Studios (zero title truncation) */}
                <div className="grid grid-cols-2 divide-y divide-slate-200/90 dark:divide-slate-800">
                  {FEATURED_DESKTOP_STUDIOS.map((studio, index) => (
                    <Link
                      key={studio.to}
                      to={studio.to}
                      className={`group flex items-start gap-2.5 p-3.5 transition-colors ${studio.hoverClass} ${
                        index % 2 === 1 ? 'border-l border-slate-200/90 dark:border-slate-800' : ''
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${studio.accentClass}`}
                      >
                        <ToolIcon name={studio.iconName} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <p className="font-display text-[13px] leading-snug font-bold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                            {studio.name}
                          </p>
                          <ArrowRight
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 opacity-50 transition-all group-hover:translate-x-0.5 group-hover:text-blue-600 group-hover:opacity-100 dark:text-slate-500 dark:group-hover:text-sky-400"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                          {studio.summary}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Quiet Support Footer inside Bento Card */}
                <a
                  href={BUY_ME_A_COFFEE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-3 border-t border-slate-200/90 bg-gradient-to-r from-[#F4F7FC] to-[#EEF4FF] px-4 py-3 transition-colors hover:from-blue-50 hover:to-sky-50 dark:border-slate-800 dark:from-[#0A1326] dark:to-[#0C1833] dark:hover:from-[#111E3A] dark:hover:to-[#111E3A]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs dark:bg-blue-950/80 dark:text-sky-400 dark:shadow-none">
                      <Coffee className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-xs font-bold text-slate-900 dark:text-white">
                        Support TuttoTools
                      </p>
                      <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                        Keep all {TOTAL_TOOLS_COUNT} local tools free &amp; independent
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 text-blue-600 transition-transform group-hover:translate-x-0.5 dark:text-sky-400"
                    aria-hidden="true"
                  />
                </a>
              </div>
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
          <div className="mx-auto max-w-7xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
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
      <section
        id="recent-tools"
        aria-labelledby="recent-tools-heading"
        className="mx-auto max-w-7xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-14 lg:px-10"
      >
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
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200/95 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-slate-800 dark:text-slate-400 dark:ring-0">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No recently viewed tools yet
                </p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  Open any tool page below and it will appear here automatically using local browser
                  storage.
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
        className="border-t border-slate-200/90 bg-[#E9EFF8]/70 dark:border-slate-800/80 dark:bg-[#0A1326]/70"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="popular-tools-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#0A1628] sm:text-3xl dark:text-white"
              >
                Popular Everyday Tools
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                The most requested utilities across documents, images, code, spreadsheets, and
                finance.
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
      <section
        aria-labelledby="categories-heading"
        className="border-t border-slate-200/90 dark:border-slate-800"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="categories-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#0A1628] sm:text-3xl dark:text-white"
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
              const categoryTools = getToolsByCategory(category.id);
              const count = categoryTools.length;
              const liveCount = categoryTools.filter((item) => item.status === 'available').length;
              const comingSoonCount = count - liveCount;
              return (
                <Link
                  key={category.id}
                  to={category.route}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200/95 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-12px_rgba(15,23,42,0.12)] transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_6px_22px_-10px_rgba(37,99,235,0.22)] dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none dark:hover:translate-y-0 dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A]"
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
                      {comingSoonCount > 0
                        ? `${liveCount} live · ${comingSoonCount} coming soon`
                        : `${count} local tools`}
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
        className="border-t border-slate-200/90 bg-[#E9EFF8]/70 dark:border-slate-800 dark:bg-[#0A1326]/70"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10">
          <div className="max-w-2xl">
            <h2
              id="why-tuttotools-heading"
              className="font-display text-2xl font-bold tracking-tight text-[#0A1628] sm:text-3xl dark:text-white"
            >
              Why TuttoTools
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
              Built around straightforward engineering principles: genuine utility, honest
              disclosures, and respect for your files.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {WHY_TUTTOTOOLS_ITEMS.map((item) => (
              <div
                key={item.index}
                className="rounded-xl border border-slate-200/95 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-12px_rgba(15,23,42,0.10)] dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none"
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
      <section
        aria-labelledby="home-faq-heading"
        className="border-t border-slate-200/90 dark:border-slate-800"
      >
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="home-faq-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#0A1628] sm:text-3xl dark:text-white"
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

          <div className="mt-8 divide-y divide-slate-200/90 rounded-2xl border border-slate-200/95 bg-white px-6 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-14px_rgba(15,23,42,0.10)] dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0C162B] dark:shadow-none">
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
