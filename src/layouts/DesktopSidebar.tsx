import {
  ChevronRight,
  Clock3,
  Coffee,
  Home,
  Info,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Star,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { TuttoToolsLogo } from '../components/brand/TuttoToolsLogo';
import { ToolIcon } from '../components/ui/ToolIcon';
import { BUY_ME_A_COFFEE_URL } from '../constants/links';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import { getToolBySlug, getToolsByCategory } from '../registry/toolRegistry';
import { getShortcutModifierLabel } from '../utils/platform';

interface DesktopSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSearch: () => void;
}

export function DesktopSidebar({
  collapsed,
  onToggleCollapse,
  onOpenSearch,
}: DesktopSidebarProps) {
  const location = useLocation();
  const { recentTools } = useRecentTools();
  const { favoriteTools } = useFavoriteTools();

  const activeToolSlug = location.pathname.startsWith('/tools/')
    ? location.pathname.slice('/tools/'.length)
    : '';
  const activeTool = activeToolSlug ? getToolBySlug(activeToolSlug) : undefined;

  const isHomeActive = location.pathname === '/' && !location.hash;
  const isAllToolsActive = location.pathname === '/tools';
  const isAboutActive = location.pathname === '/about';
  const isRecentActive = location.pathname === '/' && location.hash === '#recent-tools';
  const isFavoritesActive = location.pathname === '/' && location.hash === '#favorite-tools';

  const navItemClass = (active: boolean) =>
    `group flex items-center ${
      collapsed ? 'justify-center px-0' : 'justify-between px-3'
    } h-10 rounded-lg text-sm font-medium transition-colors ${
      active
        ? 'bg-blue-600 text-white font-semibold shadow-xs dark:bg-blue-600 dark:text-white'
        : 'text-zinc-700 hover:bg-zinc-200/65 hover:text-zinc-950 dark:text-slate-300 dark:hover:bg-[#0D172E] dark:hover:text-white'
    }`;

  return (
    <aside
      aria-label="Desktop workspace sidebar"
      className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-zinc-200 bg-[#F3F2EE] transition-[width] duration-200 lg:flex dark:border-slate-800/90 dark:bg-[#070E1D] ${
        collapsed ? 'w-[72px]' : 'w-64'
      }`}
    >
      {/* Top Brand & Collapse Row */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-zinc-200/90 dark:border-slate-800/90 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        {!collapsed && (
          <Link
            to="/"
            aria-label="TuttoTools Home"
            className="inline-flex min-h-10 items-center rounded-lg focus-visible:outline-offset-2"
          >
            <TuttoToolsLogo variant="desktop" size="sm" />
          </Link>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand desktop sidebar' : 'Collapse desktop sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-white hover:text-slate-950 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-[#0D172E] dark:hover:text-white"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsed Brand Mark */}
      {collapsed && (
        <div className="flex justify-center pt-3">
          <Link
            to="/"
            aria-label="TuttoTools Home"
            title="TuttoTools Home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg"
          >
            <TuttoToolsLogo variant="icon" size="sm" />
          </Link>
        </div>
      )}

      {/* Search Everything Button */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search everything (Ctrl+K)"
          title="Search everything (Ctrl+K)"
          className={`flex w-full items-center rounded-lg border border-zinc-200/95 bg-white text-sm text-zinc-600 shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors hover:border-zinc-300 hover:bg-white hover:text-zinc-950 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A] dark:hover:text-white ${
            collapsed ? 'h-10 justify-center px-0' : 'min-h-11 justify-between gap-2 px-3 py-2'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Search className="h-4 w-4 shrink-0 text-zinc-400 dark:text-slate-400" aria-hidden="true" />
            {!collapsed && (
              <span className="truncate text-left text-[13px] font-medium leading-tight">
                Search everything
              </span>
            )}
          </span>
          {!collapsed && (
            <span className="flex shrink-0 items-center gap-1">
              <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-400">
                {getShortcutModifierLabel()}
              </kbd>
              <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-400">
                K
              </kbd>
            </span>
          )}
        </button>
      </div>

      {/* Scrollable Navigation + Categories */}
      <nav
        aria-label="Desktop workspace navigation"
        className="tuttotools-sidebar-scroll flex-1 overflow-y-auto overscroll-contain px-3 py-1"
      >
        <div className="space-y-1">
          <Link to="/" className={navItemClass(isHomeActive)} title={collapsed ? 'Home' : undefined}>
            <span className="flex min-w-0 items-center gap-2.5">
              <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">Home</span>}
            </span>
          </Link>

          <Link
            to="/tools"
            className={navItemClass(isAllToolsActive)}
            title={collapsed ? 'All tools' : undefined}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">All tools</span>}
            </span>
          </Link>

          <Link
            to="/about"
            className={navItemClass(isAboutActive)}
            title={collapsed ? 'About' : undefined}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">About</span>}
            </span>
          </Link>

          <Link
            to="/#recent-tools"
            className={navItemClass(isRecentActive)}
            title={collapsed ? 'Recent' : undefined}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">Recent</span>}
            </span>
            {!collapsed && recentTools.length > 0 && (
              <span className="font-mono text-[11px] opacity-75 tabular-nums">
                {recentTools.length}
              </span>
            )}
          </Link>

          <Link
            to="/#favorite-tools"
            className={navItemClass(isFavoritesActive)}
            title={collapsed ? 'Favorites' : undefined}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">Favorites</span>}
            </span>
            {!collapsed && favoriteTools.length > 0 && (
              <span className="font-mono text-[11px] opacity-75 tabular-nums">
                {favoriteTools.length}
              </span>
            )}
          </Link>
        </div>

        {/* Tools Categories Section */}
        <div className="mt-5 border-t border-zinc-200/90 pt-4 dark:border-slate-800/80">
          {!collapsed && (
            <p className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
              Tools
            </p>
          )}

          <div className="space-y-1">
            {CATEGORIES.map((category) => {
              const count = getToolsByCategory(category.id).length;
              const isCategoryActive =
                location.pathname === category.route || activeTool?.category === category.id;

              return (
                <Link
                  key={category.id}
                  to={category.route}
                  title={collapsed ? `${category.name} (${count})` : undefined}
                  className={`group flex items-center rounded-lg text-sm font-medium transition-colors ${
                    collapsed ? 'h-10 justify-center px-0' : 'h-10 justify-between px-2.5'
                  } ${
                    isCategoryActive
                      ? 'bg-white text-blue-700 font-semibold shadow-[0_1px_2px_rgba(24,24,27,0.05)] ring-1 ring-zinc-200/90 dark:bg-blue-950/60 dark:text-sky-300 dark:shadow-none dark:ring-0'
                      : 'text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-950 dark:text-slate-300 dark:hover:bg-[#0D172E] dark:hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                        isCategoryActive
                          ? category.accentClass
                          : 'bg-zinc-200/75 text-zinc-600 group-hover:bg-white group-hover:text-zinc-950 dark:bg-slate-800/80 dark:text-slate-400 dark:group-hover:bg-slate-800 dark:group-hover:text-white'
                      }`}
                    >
                      <ToolIcon name={category.iconName} className="h-3.5 w-3.5" />
                    </span>
                    {!collapsed && <span className="truncate">{category.shortName}</span>}
                  </span>

                  {!collapsed && (
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500 tabular-nums dark:text-slate-400">
                      <span>{count}</span>
                      <ChevronRight
                        className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Pinned Bottom Support CTA + Compact Links */}
      <div className="shrink-0 border-t border-zinc-200/90 p-3 dark:border-slate-800/90">
        <a
          href={BUY_ME_A_COFFEE_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Buy me a coffee"
          title="Support TuttoTools on Buy Me a Coffee"
          className={`flex h-10 w-full items-center rounded-lg bg-blue-600 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 ${
            collapsed ? 'justify-center px-0' : 'justify-start gap-2.5 px-3'
          }`}
        >
          <Coffee className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Buy me a coffee</span>}
        </a>

        {!collapsed && (
          <div className="mt-3 flex items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/faq" className="transition-colors hover:text-blue-700 dark:hover:text-blue-400">
              FAQ
            </Link>
            <Link
              to="/contact"
              className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
            >
              Contact
            </Link>
            <Link
              to="/privacy"
              className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
            >
              Privacy
            </Link>
            <Link
              to="/terms"
              className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
            >
              Terms
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
