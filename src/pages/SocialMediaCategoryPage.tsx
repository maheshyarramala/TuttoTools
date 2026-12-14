import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, CATEGORY_MAP } from '../categories/categories';
import { SeoHead } from '../components/seo/SeoHead';
import { PlatformLogo, PlatformSupportBadge } from '../components/social/PlatformBadge';
import { SocialMediaUrlInput } from '../components/social/SocialMediaUrlInput';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import { useToast } from '../hooks/useToast';
import { getToolBySlug, getToolsByCategory, searchTools } from '../registry/toolRegistry';
import { buildBreadcrumbListSchema, resolveSiteOrigin } from '../services/seo/structuredData';
import {
  PLATFORM_ADAPTERS,
  SOURCE_CAPABILITY_OVERVIEW,
  type MediaLinkAnalysis,
} from '../services/social/platformAdapters';
import type { ToolDefinition, ToolStatus } from '../types/tool';

const FEATURED_CREATOR_SLUGS = [
  'video-compressor',
  'youtube-thumbnail-maker',
  'social-media-post-maker',
  'photo-collage-maker',
  'meme-maker',
  'video-to-gif',
  'media-studio',
] as const;

export function SocialMediaCategoryPage() {
  const category = CATEGORY_MAP.social;
  const allSocialTools = getToolsByCategory('social');
  const availableCount = allSocialTools.filter((t) => t.status === 'available').length;
  const comingSoonCount = allSocialTools.filter((t) => t.status === 'coming-soon').length;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ToolStatus | 'all'>('all');
  const [quickUrl, setQuickUrl] = useState('');
  const [quickAnalysis, setQuickAnalysis] = useState<MediaLinkAnalysis | null>(null);
  const [copiedQuickClean, setCopiedQuickClean] = useState(false);

  const { favoriteTools } = useFavoriteTools();
  const { recentTools } = useRecentTools();
  const { showToast } = useToast();

  const filteredTools = useMemo(() => {
    const base = query.trim()
      ? searchTools(query, { category: 'social' })
      : allSocialTools;
    if (statusFilter === 'all') return base;
    return base.filter((tool) => tool.status === statusFilter);
  }, [allSocialTools, query, statusFilter]);

  const featuredCreatorTools = useMemo(
    () =>
      FEATURED_CREATOR_SLUGS.map((slug) => getToolBySlug(slug)).filter(
        (tool): tool is ToolDefinition => Boolean(tool),
      ),
    [],
  );

  const creatorSlugSet = useMemo(
    () => new Set([...allSocialTools.map((t) => t.slug), ...FEATURED_CREATOR_SLUGS]),
    [allSocialTools],
  );

  const savedSocialFavorites = useMemo(
    () => favoriteTools.filter((tool) => creatorSlugSet.has(tool.slug)),
    [favoriteTools, creatorSlugSet],
  );

  const recentSocialTools = useMemo(
    () => recentTools.filter((tool) => creatorSlugSet.has(tool.slug)),
    [recentTools, creatorSlugSet],
  );

  const otherCategories = CATEGORIES.filter((item) => item.id !== 'social').slice(0, 6);

  const handleCopyQuickClean = async () => {
    if (!quickAnalysis?.cleanUrl) return;
    try {
      await navigator.clipboard.writeText(quickAnalysis.cleanUrl);
      setCopiedQuickClean(true);
      showToast({
        title: 'Clean URL copied',
        description: 'Copied tracking-free link to your clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedQuickClean(false), 2000);
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Please copy the clean link manually.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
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

      {/* Hero Introduction + Reusable Link Inspector */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-50/80 via-white to-pink-50/40 p-5 sm:p-8 dark:border-slate-800 dark:from-[#0B1733] dark:via-[#081226] dark:to-[#0D172E]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-6">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${category.accentClass}`}
              >
                <ToolIcon name={category.iconName} className="h-6 w-6" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {availableCount} live tools
                </span>
                {comingSoonCount > 0 && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300">
                    {comingSoonCount} coming soon
                  </span>
                )}
              </div>
            </div>

            <h1 className="font-display mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              {category.name}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              {category.description}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Browser-local processing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Zero social logins or scraping
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Built for creators &amp; everyday sharing
              </span>
            </div>
          </div>

          {/* Interactive Quick Media Link Analyzer */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#0D172E]/95">
              <SocialMediaUrlInput
                value={quickUrl}
                onChange={setQuickUrl}
                onAnalyze={(next) => {
                  setQuickAnalysis(next);
                  setCopiedQuickClean(false);
                }}
                submitLabel="Analyze Link"
                label="Quick Social & Media Link Inspector"
                placeholder="Paste a YouTube, Instagram, X, TikTok, or direct .mp4/.jpg link..."
                helperText="Pure client-side URL inspection — detects platform, strips tracking parameters, and checks capability with zero network calls."
                compact
                idPrefix="social-hub"
              />

              {quickAnalysis && quickAnalysis.valid && (
                <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs dark:border-slate-800 dark:bg-[#070E1D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                      <PlatformLogo platformId={quickAnalysis.platformId} className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      {quickAnalysis.platformName} · {quickAnalysis.contentType}
                    </span>
                    <PlatformSupportBadge status={quickAnalysis.supportStatus} />
                  </div>
                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                    {quickAnalysis.guidance}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {quickAnalysis.cleanUrl && (
                      <button
                        type="button"
                        onClick={() => void handleCopyQuickClean()}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                      >
                        {copiedQuickClean ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Copied Clean Link
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy Clean URL
                          </>
                        )}
                      </button>
                    )}
                    <Link
                      to={`/tools/media-link-preview?url=${encodeURIComponent(quickAnalysis.cleanUrl ?? quickUrl)}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      Open Full Link Preview
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Searchable Social Media Tools Section */}
      <section aria-labelledby="social-tools-heading" className="mt-10">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end dark:border-slate-800">
          <div>
            <h2
              id="social-tools-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Social Media Tools Directory
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {comingSoonCount > 0
                ? `${availableCount} browser-local tools ready now · ${comingSoonCount} upcoming utilities clearly labeled.`
                : `All ${availableCount} Social Media Tools are live and ready now — zero API keys or logins required.`}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Filter social tools by status"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
            >
              {(
                [
                  { id: 'all', label: `All (${allSocialTools.length})` },
                  { id: 'available', label: `Available (${availableCount})` },
                  ...(comingSoonCount > 0
                    ? [{ id: 'coming-soon' as const, label: `Coming Soon (${comingSoonCount})` }]
                    : []),
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setStatusFilter(option.id)}
                  className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === option.id
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search Social Media Tools..."
                aria-label="Search Social Media Tools"
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredTools.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} showCategory={false} />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center dark:border-slate-800 dark:bg-[#0D172E]/50">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No Social Media Tools match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
              }}
              className="mt-3 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Show all {allSocialTools.length} Social Media Tools
            </button>
          </div>
        )}
      </section>

      {/* Featured Creator Utilities (Reused Existing Live Tools — No Duplicates) */}
      <section
        aria-labelledby="featured-creator-utilities-heading"
        className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="featured-creator-utilities-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Featured Creator Utilities
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Existing live TuttoTools studios for compression, thumbnails, posts, collages, memes, and GIFs—linked directly with zero duplication.
            </p>
          </div>
          <Link
            to="/tools"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            Browse full directory
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {featuredCreatorTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      {/* Favorites & Recently Used Creator Tools Integration */}
      {(savedSocialFavorites.length > 0 || recentSocialTools.length > 0) && (
        <section
          aria-labelledby="social-activity-heading"
          className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800"
        >
          <h2
            id="social-activity-heading"
            className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white"
          >
            Your Saved &amp; Recent Creator Tools
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stored privately inside your browser for one-click access on return visits.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {savedSocialFavorites.length > 0 && (
              <div>
                <h3 className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" aria-hidden="true" />
                  Saved Favorites ({savedSocialFavorites.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {savedSocialFavorites.slice(0, 4).map((tool) => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            )}

            {recentSocialTools.length > 0 && (
              <div>
                <h3 className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  Recently Used ({recentSocialTools.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {recentSocialTools.slice(0, 4).map((tool) => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Platform Support & Source Capability Architecture */}
      <section
        aria-labelledby="platform-support-heading"
        className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800"
      >
        <div className="max-w-3xl">
          <h2
            id="platform-support-heading"
            className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
          >
            Platform Support &amp; Honest Capability Model
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            TuttoTools separates local file processing, public direct media URLs, planned official
            platform adapters, and permanently unsupported private or DRM-protected content.
          </p>
        </div>

        {/* 4 Source Capability Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {SOURCE_CAPABILITY_OVERVIEW.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85"
            >
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  item.availableNow
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : item.id === 'official-api'
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-sky-300'
                      : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {item.availableNow && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                {item.statusLabel}
              </span>
              <h3 className="font-display mt-3 text-sm font-bold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* 7 Modular Platform Adapter Cards */}
        <div className="mt-8">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Registered Platform Adapters &amp; Official API Status
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {PLATFORM_ADAPTERS.map((platform) => {
              const availableCaps = platform.capabilities.filter(
                (cap) => cap.availability === 'available',
              ).length;
              return (
                <div
                  key={platform.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/80"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${platform.accentClass}`}
                      >
                        <PlatformLogo platformId={platform.id} className="h-3.5 w-3.5 shrink-0" />
                        {platform.name}
                      </span>
                      <PlatformSupportBadge status={platform.supportStatus} />
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {platform.summary}
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                    <p>
                      {availableCaps} active {availableCaps === 1 ? 'capability' : 'capabilities'} ·{' '}
                      {platform.authorization.required ? 'Official Auth Required' : 'No Login Needed'}
                    </p>
                    {platform.documentationLinks[0] && (
                      <a
                        href={platform.documentationLinks[0].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {platform.documentationLinks[0].label}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Related Categories */}
      <section className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Explore Other Categories
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {otherCategories.map((item) => (
            <Link
              key={item.id}
              to={item.route}
              className="flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-800 dark:bg-[#0D172E]/70 dark:text-slate-300 dark:hover:border-blue-500/60 dark:hover:text-blue-400"
            >
              {item.shortName}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
