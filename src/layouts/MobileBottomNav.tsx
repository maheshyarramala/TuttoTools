import { Clock3, Compass, Home, LayoutGrid, Search } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

interface MobileBottomNavProps {
  onOpenSearch: () => void;
}

const ITEMS = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Tools', to: '/tools', icon: LayoutGrid, end: false },
  { label: 'Categories', to: '/categories', icon: Compass, end: false },
  { label: 'Recent', to: '/#recent-tools', icon: Clock3, end: false },
];

export function MobileBottomNav({ onOpenSearch }: MobileBottomNavProps) {
  const location = useLocation();

  return (
    <nav
      aria-label="Quick navigation"
      className="toolora-mobile-nav md:hidden"
    >
      {ITEMS.map(({ label, to, icon: Icon, end }) => {
        const isRecentLink = to === '/#recent-tools';
        const active = end
          ? location.pathname === '/' && location.hash !== '#recent-tools'
          : isRecentLink
            ? location.pathname === '/' && location.hash === '#recent-tools'
            : location.pathname === to || location.pathname.startsWith(`${to}/`);
        return (
          <Link
            key={label}
            to={to}
            onClick={() => {
              if (isRecentLink && location.pathname === '/') {
                const el = document.getElementById('recent-tools');
                if (el && typeof el.scrollIntoView === 'function') {
                  el.scrollIntoView({ behavior: 'smooth' });
                }
              }
            }}
            aria-current={active ? 'page' : undefined}
            className={`toolora-mobile-nav-item ${active ? 'is-active' : ''}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onOpenSearch}
        className="toolora-mobile-nav-item"
        aria-label="Search tools"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
        <span className="truncate">Search</span>
      </button>
    </nav>
  );
}
