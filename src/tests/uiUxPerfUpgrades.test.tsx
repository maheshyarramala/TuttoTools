import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchModal } from '../components/search/SearchModal';
import { ToolCard } from '../components/ui/ToolCard';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { AppRoutes } from '../routes/AppRouter';
import { getToolBySlug, searchTools } from '../registry/toolRegistry';

function renderRoute(initialEntry: string) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('UI/UX, Search, Store & Mobile Ergonomics Upgrades', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Pre-indexed fuzzy and synonym search', () => {
    it('matches common typos like "compres pdf" and "merg pdf"', () => {
      const compressHits = searchTools('compres pdf');
      expect(compressHits.some((tool) => tool.slug === 'pdf-compressor')).toBe(true);

      const mergeHits = searchTools('merg pdf');
      expect(mergeHits.some((tool) => tool.slug === 'pdf-merger')).toBe(true);
    });

    it('matches task-oriented synonyms like "shrink image", "combine pdf", and "docx"', () => {
      const shrinkHits = searchTools('shrink image');
      expect(shrinkHits.some((tool) => tool.slug === 'image-compressor')).toBe(true);

      const combineHits = searchTools('combine pdf');
      expect(combineHits.some((tool) => tool.slug === 'pdf-merger')).toBe(true);

      const docxHits = searchTools('docx');
      expect(docxHits.some((tool) => tool.slug === 'word-images-to-pdf')).toBe(true);
    });
  });

  describe('SearchModal focus trap and clean single-surface quick access', () => {
    it('autofocuses the search input instead of the Close button and avoids duplicate Quick Access dropdowns', () => {
      render(
        <MemoryRouter>
          <SearchModal isOpen onClose={() => {}} />
        </MemoryRouter>,
      );

      const dialog = screen.getByRole('dialog', { name: /Search TuttoTools/i });
      const searchInput = within(dialog).getByRole('combobox');
      expect(document.activeElement).toBe(searchInput);

      // Should not render SearchBox's floating Quick Access dropdown on top of modal chips
      expect(within(dialog).queryByText('Quick Access')).not.toBeInTheDocument();
      expect(within(dialog).getByText('Browse by category')).toBeInTheDocument();
    });
  });

  describe('Shared singleton external store for favorites', () => {
    it('attaches at most one global storage listener across many mounted ToolCard instances', () => {
      const addSpy = vi.spyOn(window, 'addEventListener');
      const sampleSlugs = [
        'pdf-merger',
        'pdf-compressor',
        'image-compressor',
        'json-formatter',
        'qr-code-generator',
        'word-counter',
      ];
      const tools = sampleSlugs
        .map((slug) => getToolBySlug(slug))
        .filter((tool): tool is NonNullable<typeof tool> => Boolean(tool));

      const { unmount } = render(
        <MemoryRouter>
          <div>
            {tools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </MemoryRouter>,
      );

      const storageCalls = addSpy.mock.calls.filter(([eventName]) => eventName === 'storage');
      expect(storageCalls.length).toBeLessThanOrEqual(1);
      unmount();
    });
  });

  describe('AllToolsPage URL-synced filters and user-friendly sort options', () => {
    it('hydrates filters from URL params and exposes Popular / Recent sort without internal Rollout Phase', async () => {
      const user = userEvent.setup();

      renderRoute('/tools?q=pdf&cat=pdf&sort=popular');

      const searchInput = screen.getByLabelText(/Filter tools/i) as HTMLInputElement;
      expect(searchInput.value).toBe('pdf');

      const sortSelect = screen.getByLabelText(/Sort:/i) as HTMLSelectElement;
      expect(sortSelect.value).toBe('popular');
      expect(within(sortSelect).queryByRole('option', { name: /Rollout Phase/i })).not.toBeInTheDocument();
      expect(within(sortSelect).getByRole('option', { name: /Most Popular/i })).toBeInTheDocument();
      expect(within(sortSelect).getByRole('option', { name: /Recently Used/i })).toBeInTheDocument();

      await user.selectOptions(sortSelect, 'alpha');
      expect(sortSelect.value).toBe('alpha');
    });
  });

  describe('Mobile bottom navigation & slide-over drawer ergonomics', () => {
    it('shows mobile bottom navigation on Home and hides it inside active tool workspaces', () => {
      const homeRender = renderRoute('/');
      expect(screen.getByRole('navigation', { name: 'Quick navigation' })).toBeInTheDocument();
      homeRender.unmount();

      renderRoute('/tools/pdf-merger');
      expect(screen.queryByRole('navigation', { name: 'Quick navigation' })).not.toBeInTheDocument();
    });

    it('opens the mobile drawer as a z-50 overlay with scroll lock, internal close button, and category shortcuts', async () => {
      const user = userEvent.setup();
      renderRoute('/');

      const openBtn = screen.getByRole('button', { name: /Open navigation menu/i });
      await user.click(openBtn);

      const drawer = screen.getByRole('navigation', { name: /Mobile navigation/i });
      expect(drawer.closest('header')).toBeNull();
      expect(document.body.style.overflow).toBe('hidden');
      expect(within(drawer).getByRole('link', { name: /PDF/i })).toHaveAttribute('href', '/tools/pdf');

      const closeBtn = within(drawer).getByRole('button', { name: /Close navigation menu/i });
      await user.click(closeBtn);
      expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
    });
  });
});
