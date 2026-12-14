import { Clock3, Menu, Monitor, Moon, Search, Star, Sun, X } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { TuttoToolsLogo } from '../components/brand/TuttoToolsLogo';
import { useFavoriteTools } from '../hooks/useFavoriteTools';
import { useRecentTools } from '../hooks/useRecentTools';
import { useTheme } from '../hooks/useTheme';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface HeaderProps {
  onOpenSearch: () => void;
}

const NAV_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'All Tools', to: '/tools' },
  { label: 'Categories', to: '/categories' },
  { label: 'About', to: '/about' },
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
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-slate-800/90 dark:bg-[#070E1D]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          aria-label="TuttoTools Home"
          className="inline-flex min-h-11 items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-offset-4"
        >
          <span className="hidden sm:inline-flex">
            <TuttoToolsLogo variant="desktop" />
          </span>
          <span className="inline-flex sm:hidden">
            <TuttoToolsLogo variant="mobile" />
          </span>
        </Link>

        {/* Zone 2: Primary single-line text navigation */}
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

        {/* Zone 3: Search trigger, theme toggle, and mobile drawer trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search tools (Ctrl+K)"
            className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 sm:px-3 text-sm text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-slate-800 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:text-white"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden lg:inline font-mono text-xs text-slate-500 dark:text-slate-400">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Switch theme (current: ${themeLabel})`}
            title={`Theme: ${themeLabel}. Click to switch.`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-blue-300 hover:bg-slate-100 hover:text-slate-900 shrink-0 dark:border-slate-800 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ThemeIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 md:hidden dark:border-slate-800 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-navigation-drawer"
          ref={mobileMenuRef}
          aria-label="Mobile navigation"
          className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden dark:border-slate-800 dark:bg-[#070E1D]"
        >
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800/80">
            <div>
              <TuttoToolsLogo variant="mobile" />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                All Tools. One Destination.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  `flex min-h-11 items-center rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {favoriteTools.length > 0 && (
              <div className="mt-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <p className="mb-1.5 flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" aria-hidden="true" />
                  Saved Favorites ({favoriteTools.length})
                </p>
                <div className="flex flex-wrap gap-1.5 px-3">
                  {favoriteTools.slice(0, 5).map((tool) => (
                    <Link
                      key={tool.id}
                      to={`/tools/${tool.slug}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="inline-flex min-h-11 items-center rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      {tool.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {recentTools.length > 0 && (
              <div className="mt-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <p className="mb-1.5 flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Clock3 className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                  Recently Used
                </p>
                <div className="flex flex-wrap gap-1.5 px-3">
                  {recentTools.slice(0, 4).map((tool) => (
                    <Link
                      key={tool.id}
                      to={`/tools/${tool.slug}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-300"
                    >
                      {tool.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
              <Link
                to="/install"
                onClick={closeMobileMenu}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
              >
                Install TuttoTools
              </Link>
              <Link
                to="/faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
              >
                FAQ
              </Link>
              <Link
                to="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
              >
                Contact
              </Link>
              <Link
                to="/privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
              >
                Privacy Policy
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
