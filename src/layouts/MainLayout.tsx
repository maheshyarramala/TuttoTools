import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { getCategoryBySlug } from '../categories/categories';
import { PwaStatus } from '../components/pwa/PwaStatus';
import { SearchModal } from '../components/search/SearchModal';
import { ToastContainer } from '../components/ui/ToastContainer';
import { readDesktopSidebarCollapsed, writeDesktopSidebarCollapsed } from '../utils/storage';
import { DesktopSidebar } from './DesktopSidebar';
import { DesktopTopBar } from './DesktopTopBar';
import { Footer } from './Footer';
import { Header } from './Header';
import { MobileBottomNav } from './MobileBottomNav';

export function MainLayout() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readDesktopSidebarCollapsed(),
  );
  const location = useLocation();

  // Hide mobile bottom nav inside individual tool workspaces to maximize usable screen height
  const toolSlugCandidate = location.pathname.startsWith('/tools/')
    ? location.pathname.slice('/tools/'.length)
    : '';
  const isIndividualToolRoute =
    Boolean(toolSlugCandidate) && !getCategoryBySlug(toolSlugCandidate);

  useEffect(() => {
    document.body.classList.toggle('tuttotools-tool-route', isIndividualToolRoute);
    return () => {
      document.body.classList.remove('tuttotools-tool-route');
    };
  }, [isIndividualToolRoute]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeDesktopSidebarCollapsed(next);
      return next;
    });
  };

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace(/^#/, '');
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        if (typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({ behavior: 'auto' });
        }
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (document.title) {
        setRouteAnnouncement(`Navigated to ${document.title}`);
      }
    }, 50);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#F2F5FA] text-slate-900 lg:flex-row dark:bg-[#070E1D] dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {routeAnnouncement}
      </div>

      {/* Desktop-only left sidebar (lg+) */}
      <DesktopSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        onOpenSearch={() => setSearchOpen(true)}
      />

      {/* Main viewport column */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Mobile & Tablet Header (< lg) */}
        <div className="lg:hidden">
          <Header onOpenSearch={() => setSearchOpen(true)} />
        </div>

        {/* Desktop-only top bar (lg+) */}
        <DesktopTopBar
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapsed}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <PwaStatus />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          <Outlet />
        </main>

        {!isIndividualToolRoute && (
          <MobileBottomNav onOpenSearch={() => setSearchOpen(true)} />
        )}
        <Footer />
      </div>

      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
      <ToastContainer />
    </div>
  );
}
