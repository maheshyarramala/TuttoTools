import {
  Clock3,
  Coffee,
  Compass,
  Home,
  Info,
  LayoutGrid,
  Menu,
  Monitor,
  Moon,
  Search,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { TuttoToolsLogo } from '../components/brand/TuttoToolsLogo';
import { ToolIcon } from '../components/ui/ToolIcon';
import { BUY_ME_A_COFFEE_URL } from '../constants/links';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useRecentTools } from '../hooks/useRecentTools';
import { useTheme } from '../hooks/useTheme';

interface HeaderProps {
  onOpenSearch: () => void;
}

const NAV_ITEMS = [
  { label: 'Home', to: '/', icon: Home },
  { label: 'All Tools', to: '/tools', icon: LayoutGrid },
  { label: 'Categories', to: '/categories', icon: Compass },
  { label: 'About', to: '/about', icon: Info },
];

export function Header({ onOpenSearch }: HeaderProps) {
  const location = useLocation();
  const routeKey = `${location.pathname}${location.hash}`;
  const [mobileMenuState, setMobileMenuState] = useState<{ open: boolean; routeKey: string }>({
    open: false,
    routeKey,
  });
  const mobileMenuOpen = mobileMenuState.open && mobileMenuState.routeKey === routeKey;
  const mobileMenuRef = useRef<HTMLElement>(null);
  const setMobileMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setMobileMenuState((prev) => {
      const currentOpen = prev.open && prev.routeKey === routeKey;
      const resolved = typeof next === 'function' ? next(currentOpen) : next;
      return { open: resolved, routeKey };
    });
  };
  const closeMobileMenu = useCallback(() => {
    setMobileMenuState({ open: false, routeKey });
  }, [routeKey]);

  useFocusTrap(mobileMenuRef, mobileMenuOpen, closeMobileMenu);

  const { theme, cycleTheme } = useTheme();
  const { favoriteTools } = useFavoriteTools();
  const { recentTools } = useRecentTools();

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel =
    theme === 'dark' ? 'Dark theme' : theme === 'light' ? 'Light theme' : 'System theme';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-slate-800/90 dark:bg-[#070E1D]/95 dark:shadow-none">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-6 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Brand wordmark */}
          <Link
            to="/"
            aria-label="TuttoTools Home"
            className="inline-flex min-h-10 items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-offset-4"
          >
            <span className="hidden sm:inline-flex">
              <TuttoToolsLogo variant="desktop" />
            </span>
            <span className="inline-flex sm:hidden">
              <TuttoToolsLogo variant="mobile" />
            </span>
          </Link>

          {/* Zone 2: Tablet single-line text navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors ${
                    isActive
                      ? 'text-blue-700 underline decoration-blue-600/80 decoration-2 underline-offset-8 dark:text-blue-400 dark:decoration-blue-400/80'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Uniformly sized search, theme, and mobile menu controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search tools"
              className="inline-flex h-10 w-10 items-center justify-center gap-2 rounded-lg border border-slate-200/95 bg-white text-sm text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-slate-900 whitespace-nowrap shrink-0 sm:h-11 sm:w-auto sm:px-3 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:text-white"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Switch theme (current: ${themeLabel})`}
              title={`Theme: ${themeLabel}. Click to switch.`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200/95 bg-white text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-slate-50 hover:text-slate-900 shrink-0 sm:h-11 sm:w-11 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A] dark:hover:text-white"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileMenuOpen ? 'Toggle navigation menu' : 'Open navigation menu'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200/95 bg-white text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-slate-50 hover:text-slate-900 shrink-0 md:hidden dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-[#111E3A]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-height overlay mobile navigation drawer (z-50 sits cleanly above header & bottom nav) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end md:hidden"
          role="presentation"
        >
          {/* Dimmed clickable backdrop */}
          <div
            aria-hidden="true"
            onClick={closeMobileMenu}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />

          {/* Slide-over navigation sheet */}
          <nav
            id="mobile-navigation-drawer"
            ref={mobileMenuRef}
            tabIndex={-1}
            aria-label="Mobile navigation"
            className="relative z-10 flex h-full w-[min(86vw,21rem)] flex-col border-l border-slate-200/95 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#070E1D]"
          >
            {/* Single brand mark + accessible close button inside focus trap */}
            <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 px-4 dark:border-slate-800/90">
              <Link
                to="/"
                onClick={closeMobileMenu}
                aria-label="TuttoTools Home"
                className="inline-flex items-center rounded-lg"
              >
                <TuttoToolsLogo variant="mobile" />
              </Link>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200/95 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-200 dark:hover:bg-[#111E3A]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable drawer content */}
            <div className="tuttotools-sidebar-scroll flex-1 overflow-y-auto overscroll-contain px-3 py-3">
              {/* Primary Navigation */}
              <div className="space-y-1">
                {NAV_ITEMS.map(({ label, to, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={closeMobileMenu}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-950/60 dark:text-blue-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#0C162B]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>

              {/* Saved Favorites */}
              {favoriteTools.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                  <p className="mb-2 flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" aria-hidden="true" />
                    Saved Favorites ({favoriteTools.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {favoriteTools.slice(0, 5).map((tool) => (
                      <Link
                        key={tool.id}
                        to={`/tools/${tool.slug}`}
                        onClick={closeMobileMenu}
                        className="inline-flex min-h-9 items-center rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                      >
                        {tool.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Recently Used */}
              {recentTools.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                  <p className="mb-2 flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <Clock3 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                    Recently Used
                  </p>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {recentTools.slice(0, 4).map((tool) => (
                      <Link
                        key={tool.id}
                        to={`/tools/${tool.slug}`}
                        onClick={closeMobileMenu}
                        className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#0C162B] dark:text-slate-300"
                      >
                        {tool.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Category Shortcuts */}
              <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Categories
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {CATEGORIES.map((category) => (
                    <Link
                      key={category.id}
                      to={category.route}
                      onClick={closeMobileMenu}
                      className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-800/90 dark:bg-[#0C162B] dark:text-slate-300 dark:hover:border-blue-500/50 dark:hover:text-sky-300"
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${category.accentClass}`}
                      >
                        <ToolIcon name={category.iconName} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{category.shortName}</span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Utility & Legal Links */}
              <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                <Link
                  to="/install"
                  onClick={closeMobileMenu}
                  className="flex min-h-10 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#0C162B] dark:hover:text-white"
                >
                  Install TuttoTools
                </Link>
                <Link
                  to="/faq"
                  onClick={closeMobileMenu}
                  className="flex min-h-10 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#0C162B] dark:hover:text-white"
                >
                  FAQ
                </Link>
                <Link
                  to="/contact"
                  onClick={closeMobileMenu}
                  className="flex min-h-10 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#0C162B] dark:hover:text-white"
                >
                  Contact
                </Link>
                <Link
                  to="/privacy"
                  onClick={closeMobileMenu}
                  className="flex min-h-10 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#0C162B] dark:hover:text-white"
                >
                  Privacy Policy
                </Link>
              </div>
            </div>

            {/* Pinned Support Footer */}
            <div className="shrink-0 border-t border-slate-200/90 bg-[#F4F7FC] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800/90 dark:bg-[#0A1326]">
              <a
                href={BUY_ME_A_COFFEE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={closeMobileMenu}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Coffee className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Buy me a coffee</span>
              </a>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
