import {
  ChevronRight,
  Coffee,
  Laptop,
  Monitor,
  Moon,
  PanelLeft,
  Settings,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CATEGORY_MAP, getCategoryBySlug } from '../categories/categories';
import { BUY_ME_A_COFFEE_URL } from '../constants/links';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import type { ThemePreference } from '../types/tool';
import { getShortcutModifierLabel } from '../utils/platform';

interface DesktopTopBarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSearch: () => void;
}

const STATIC_ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/tools': 'All Tools',
  '/categories': 'Categories',
  '/about': 'About',
  '/faq': 'FAQ',
  '/contact': 'Contact',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
};

export function DesktopTopBar({
  collapsed,
  onToggleCollapse,
  onOpenSearch,
}: DesktopTopBarProps) {
  const location = useLocation();
  const { theme, setTheme, cycleTheme } = useTheme();
  const { recentTools, clearRecentTools } = useRecentTools();
  const { favoriteTools, clearFavorites } = useFavoriteTools();
  const { showToast } = useToast();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!prefsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(event.target as Node)) {
        setPrefsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPrefsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [prefsOpen]);

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel =
    theme === 'dark' ? 'Dark theme' : theme === 'light' ? 'Light theme' : 'System theme';

  let pageLabel = STATIC_ROUTE_TITLES[location.pathname] ?? 'TuttoTools';
  let parentCategory: { name: string; route: string } | null = null;

  if (location.pathname.startsWith('/tools/')) {
    const slug = location.pathname.slice('/tools/'.length);
    const category = getCategoryBySlug(slug);
    if (category) {
      pageLabel = category.name;
    } else {
      const tool = getToolBySlug(slug);
      if (tool) {
        const cat = CATEGORY_MAP[tool.category];
        parentCategory = { name: cat.shortName, route: cat.route };
        pageLabel = tool.name;
      }
    }
  }

  const handleSelectTheme = (next: ThemePreference) => {
    setTheme(next);
  };

  return (
    <div
      role="region"
      aria-label="Desktop workspace toolbar"
      className="sticky top-0 z-30 hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/85 px-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-md lg:flex dark:border-slate-800/90 dark:bg-[#070E1D]/95 dark:shadow-none"
    >
      {/* Left: Contextual breadcrumbs + quiet quick-search trigger */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          {parentCategory && (
            <>
              <Link
                to={parentCategory.route}
                className="shrink-0 text-slate-500 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
              >
                {parentCategory.name}
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-600" aria-hidden="true" />
            </>
          )}
          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{pageLabel}</span>
        </div>

        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-slate-200 dark:bg-slate-800" />

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Quick search (Ctrl+K)"
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:bg-[#0C162B] dark:hover:text-slate-100"
        >
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-300">
            {getShortcutModifierLabel()}
          </kbd>
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-300">
            K
          </kbd>
          <span className="ml-0.5 font-medium">Search</span>
        </button>
      </div>

      {/* Right: Quiet privacy indicator, theme toggle, and workspace preferences */}
      <div className="flex shrink-0 items-center gap-2">
        <Link
          to="/privacy"
          title="Files are processed locally inside your browser"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-blue-700 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-[#0C162B] dark:hover:text-sky-300"
        >
          <Laptop className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <span>Local</span>
        </Link>

        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`Color appearance: ${themeLabel}`}
          title={`Appearance: ${themeLabel}. Click to cycle.`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-blue-300 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A] dark:hover:text-white"
        >
          <ThemeIcon className="h-4 w-4" aria-hidden="true" />
        </button>

        <div ref={prefsRef} className="relative">
          <button
            type="button"
            onClick={() => setPrefsOpen((open) => !open)}
            aria-expanded={prefsOpen}
            aria-haspopup="dialog"
            aria-label="Workspace preferences"
            title="Workspace preferences"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              prefsOpen
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-950/60 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A] dark:hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>

          {prefsOpen && (
            <div
              role="dialog"
              aria-label="Desktop workspace preferences"
              className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-[#0D172E]"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Workspace Preferences
              </p>

              {/* Theme picker */}
              <div className="mt-3">
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Appearance
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['light', 'dark', 'system'] as ThemePreference[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleSelectTheme(option)}
                      className={`h-8 rounded-lg border text-xs font-medium capitalize transition-colors ${
                        theme === option
                          ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-600 dark:text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sidebar layout toggle */}
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <PanelLeft className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  Sidebar width
                </span>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {collapsed ? 'Compact' : 'Expanded'}
                </button>
              </div>

              {/* Local data controls */}
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={recentTools.length === 0}
                  onClick={() => {
                    clearRecentTools();
                    showToast({
                      title: 'History cleared',
                      description: 'Your local recently viewed tools list has been reset.',
                      variant: 'info',
                    });
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear recent tools
                  </span>
                  <span className="font-mono text-[11px] tabular-nums opacity-70">
                    {recentTools.length}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={favoriteTools.length === 0}
                  onClick={() => {
                    clearFavorites();
                    showToast({
                      title: 'Favorites cleared',
                      description: 'Your saved favorite tools list has been cleared locally.',
                      variant: 'info',
                    });
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear favorites
                  </span>
                  <span className="font-mono text-[11px] tabular-nums opacity-70">
                    {favoriteTools.length}
                  </span>
                </button>
              </div>

              {/* Support link */}
              <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <a
                  href={BUY_ME_A_COFFEE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                  Buy me a coffee
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
