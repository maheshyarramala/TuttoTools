import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileUploader } from '../components/engine/FileUploader';
import { PwaStatus } from '../components/pwa/PwaStatus';
import { SearchModal } from '../components/search/SearchModal';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolErrorBoundary } from '../components/ui/ToolErrorBoundary';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { SW_UPDATE_EVENT } from '../pwa/registerServiceWorker';
import { TOOLS_REGISTRY } from '../registry/toolRegistry';
import { AppRoutes } from '../routes/AppRouter';
import type { ValidatedFileItem } from '../types/engine';
import {
  clearFavoriteToolIds,
  clearRecentToolIds,
  FAVORITE_TOOLS_STORAGE_KEY,
  MAX_FAVORITE_TOOLS,
  readFavoriteToolIds,
  recordRecentToolId,
  toggleFavoriteToolId,
} from '../utils/storage';

function renderAppAt(initialRoute = '/') {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

function readPngDimensions(relPath: string): { width: number; height: number; signatureValid: boolean } {
  const buf = readFileSync(path.resolve(process.cwd(), relPath));
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const signatureValid = pngSig.every((byte, idx) => buf[idx] === byte);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, signatureValid };
}

function makeValidatedFile(id: string, name: string, size = 1024): ValidatedFileItem {
  const file = new File(['sample'], name, { type: 'application/pdf' });
  return {
    id,
    file,
    name,
    size,
    formattedSize: '1.0 KB',
    mimeType: 'application/pdf',
    extension: '.pdf',
    detectedFormat: 'PDF',
    addedAt: Date.now(),
  };
}

describe('Stage 26: Mobile Experience, Accessibility & PWA Optimization', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Favorites storage & cross-surface UX', () => {
    it('toggles, deduplicates, caps at MAX_FAVORITE_TOOLS, and clears favorite tool IDs', () => {
      expect(readFavoriteToolIds()).toEqual([]);

      const afterAdd = toggleFavoriteToolId('pdf-merger');
      expect(afterAdd).toEqual({ ids: ['pdf-merger'], added: true });
      expect(window.localStorage.getItem(FAVORITE_TOOLS_STORAGE_KEY)).toBe('["pdf-merger"]');

      const afterSecond = toggleFavoriteToolId('json-formatter');
      expect(afterSecond).toEqual({ ids: ['json-formatter', 'pdf-merger'], added: true });

      const afterRemove = toggleFavoriteToolId('pdf-merger');
      expect(afterRemove).toEqual({ ids: ['json-formatter'], added: false });

      for (let i = 0; i < MAX_FAVORITE_TOOLS + 6; i += 1) {
        toggleFavoriteToolId(`tool-${i}`);
      }
      expect(readFavoriteToolIds()).toHaveLength(MAX_FAVORITE_TOOLS);

      clearFavoriteToolIds();
      expect(readFavoriteToolIds()).toEqual([]);
    });

    it('renders ToolCard favorite toggle as a sibling button outside the anchor element (no nested interactive controls)', async () => {
      const user = userEvent.setup();
      const tool = TOOLS_REGISTRY[0];
      render(
        <MemoryRouter>
          <ToolCard tool={tool} />
        </MemoryRouter>,
      );

      const link = screen.getByRole('link', { name: new RegExp(tool.name, 'i') });
      const favBtn = screen.getByRole('button', {
        name: new RegExp(`Save ${tool.name} to favorites`, 'i'),
      });

      expect(link.contains(favBtn)).toBe(false);
      expect(favBtn).toHaveAttribute('aria-pressed', 'false');

      await user.click(favBtn);
      expect(favBtn).toHaveAttribute('aria-pressed', 'true');
      expect(readFavoriteToolIds()).toContain(tool.id);
    });

    it('surfaces Saved Favorite Tools on HomePage, AllToolsPage Favorites filter, and ToolWorkspace toggle', async () => {
      const user = userEvent.setup();
      toggleFavoriteToolId('pdf-merger');

      const home = renderAppAt('/');
      expect(
        screen.getByRole('heading', { name: /Saved Favorite Tools/i }),
      ).toBeInTheDocument();
      const clearFavoritesBtn = screen.getByRole('button', { name: /Clear favorites/i });
      await user.click(clearFavoritesBtn);
      expect(screen.queryByRole('heading', { name: /Saved Favorite Tools/i })).not.toBeInTheDocument();
      home.unmount();

      toggleFavoriteToolId('pdf-merger');
      const directory = renderAppAt('/tools');
      const favFilterBtn = screen.getByRole('button', { name: /^Favorites/i });
      expect(favFilterBtn).toHaveAttribute('aria-pressed', 'false');
      await user.click(favFilterBtn);
      expect(favFilterBtn).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('link', { name: /PDF Merger/i })).toBeInTheDocument();
      directory.unmount();

      renderAppAt('/tools/json-formatter');
      const workspaceFavBtn = await screen.findByRole('button', {
        name: /^Favorite$/i,
      });
      expect(workspaceFavBtn).toHaveAttribute('aria-pressed', 'false');
      await user.click(workspaceFavBtn);
      expect(workspaceFavBtn).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('Mobile navigation, search, viewports & keyboard accessibility', () => {
    it('opens mobile drawer with Favorites and Recent quick links and closes on Escape', async () => {
      const user = userEvent.setup();
      toggleFavoriteToolId('pdf-merger');
      recordRecentToolId('json-formatter');

      renderAppAt('/');

      const toggleBtn = screen.getByRole('button', { name: /Open navigation menu/i });
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(toggleBtn).toHaveAttribute('aria-controls', 'mobile-navigation-drawer');

      await user.click(toggleBtn);
      const drawer = screen.getByRole('navigation', { name: /Mobile navigation/i });
      expect(drawer).toBeInTheDocument();
      expect(within(drawer).getByText(/Saved Favorites \(1\)/i)).toBeInTheDocument();
      expect(within(drawer).getByText(/Recently Used/i)).toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    });

    it('keeps MobileBottomNav Home and Recent active states mutually exclusive', () => {
      const homeView = renderAppAt('/');
      const bottomNavHome = screen.getByRole('navigation', { name: /Quick navigation/i });
      expect(within(bottomNavHome).getByRole('link', { name: /^Home$/i })).toHaveClass('is-active');
      expect(within(bottomNavHome).getByRole('link', { name: /^Recent$/i })).not.toHaveClass('is-active');
      homeView.unmount();

      renderAppAt('/#recent-tools');
      const bottomNavRecent = screen.getByRole('navigation', { name: /Quick navigation/i });
      expect(within(bottomNavRecent).getByRole('link', { name: /^Recent$/i })).toHaveClass('is-active');
      expect(within(bottomNavRecent).getByRole('link', { name: /^Home$/i })).not.toHaveClass('is-active');
    });

    it('surfaces Favorites and Recent suggestions on SearchBox focus and exposes SearchModal focus-trapped dialog', async () => {
      const user = userEvent.setup();
      toggleFavoriteToolId('pdf-merger');
      recordRecentToolId('json-formatter');

      const home = renderAppAt('/');
      const searchInput = screen.getByRole('combobox', { name: /Search TuttoTools tools/i });
      await user.click(searchInput);

      const listbox = await screen.findByRole('listbox');
      expect(within(listbox).getByText(/PDF Merger/i)).toBeInTheDocument();
      expect(within(listbox).getByText(/JSON Formatter & Validator/i)).toBeInTheDocument();
      home.unmount();

      const onClose = vi.fn();
      render(
        <MemoryRouter>
          <SearchModal isOpen onClose={onClose} />
        </MemoryRouter>,
      );

      const dialog = screen.getByRole('dialog', { name: /Search TuttoTools/i });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(within(dialog).getByText(/Saved Favorites/i)).toBeInTheDocument();
      expect(within(dialog).getByText(/Recently Used/i)).toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders cleanly across target mobile, tablet, and desktop viewport widths (320px–1280px)', () => {
      const widths = [320, 360, 375, 390, 430, 768, 1024, 1280];
      const originalWidth = window.innerWidth;

      try {
        for (const width of widths) {
          Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            writable: true,
            value: width,
          });
          window.dispatchEvent(new Event('resize'));
          const view = renderAppAt('/');
          expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
          expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
          view.unmount();
        }
      } finally {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: originalWidth,
        });
      }
    });

    it('wires accessible aria-controls and aria-expanded on HomePage FAQ accordion and documents tuttotools_favorite_tools in Privacy Policy', async () => {
      const user = userEvent.setup();
      const home = renderAppAt('/');
      const firstFaq = screen.getByRole('button', {
        name: /Are all tools on TuttoTools really free/i,
      });
      const panelId = firstFaq.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      expect(firstFaq).toHaveAttribute('aria-expanded', 'true');
      expect(document.getElementById(panelId!)).toBeInTheDocument();

      await user.click(firstFaq);
      expect(firstFaq).toHaveAttribute('aria-expanded', 'false');
      home.unmount();

      renderAppAt('/privacy');
      expect(screen.getByText(/tuttotools_favorite_tools/i)).toBeInTheDocument();
    });
  });

  describe('Touch-friendly tool controls & error recovery', () => {
    it('reorders queued files in FileUploader and announces changes via polite live region', async () => {
      const user = userEvent.setup();
      const onReorderFiles = vi.fn();
      const onRemoveFile = vi.fn();
      const files = [
        makeValidatedFile('f1', 'first.pdf'),
        makeValidatedFile('f2', 'second.pdf'),
      ];

      render(
        <FileUploader
          files={files}
          onFilesSelected={vi.fn()}
          onRemoveFile={onRemoveFile}
          onClearAll={vi.fn()}
          onReorderFiles={onReorderFiles}
          multiple
        />,
      );

      const moveDownBtn = screen.getByRole('button', { name: /Move first\.pdf down/i });
      await user.click(moveDownBtn);
      expect(onReorderFiles).toHaveBeenCalledWith(0, 1);
      expect(screen.getByText(/Moved first\.pdf down to position 2/i)).toBeInTheDocument();

      const removeBtn = screen.getByRole('button', { name: /Remove second\.pdf/i });
      await user.click(removeBtn);
      expect(onRemoveFile).toHaveBeenCalledWith('f2');
      expect(screen.getByText(/Removed second\.pdf/i)).toBeInTheDocument();
    });

    it('catches chunk-load and runtime errors in ToolErrorBoundary and recovers on Try Again', async () => {
      const user = userEvent.setup();
      vi.spyOn(console, 'error').mockImplementation(() => {});

      let shouldThrow = true;
      function FlakyTool() {
        if (shouldThrow) {
          throw new Error('Failed to fetch dynamically imported module');
        }
        return <div>Recovered Tool Workspace</div>;
      }

      render(
        <MemoryRouter>
          <ToolErrorBoundary toolName="PDF Merger" resetKey="pdf-merger">
            <FlakyTool />
          </ToolErrorBoundary>
        </MemoryRouter>,
      );

      const alert = screen.getByRole('alert');
      expect(within(alert).getByText(/Could not load PDF Merger/i)).toBeInTheDocument();

      shouldThrow = false;
      await user.click(within(alert).getByRole('button', { name: /Try Again/i }));
      expect(screen.getByText('Recovered Tool Workspace')).toBeInTheDocument();
    });
  });

  describe('PWA icons, manifest, service worker privacy & offline/install UX', () => {
    it('ships valid raster PNG icons with exact PWA dimensions and separate manifest purposes', () => {
      const icon192 = readPngDimensions('public/icons/icon-192.png');
      const icon512 = readPngDimensions('public/icons/icon-512.png');
      const maskable512 = readPngDimensions('public/icons/icon-maskable-512.png');
      const appleTouch = readPngDimensions('public/icons/apple-touch-icon.png');

      expect(icon192).toEqual({ width: 192, height: 192, signatureValid: true });
      expect(icon512).toEqual({ width: 512, height: 512, signatureValid: true });
      expect(maskable512).toEqual({ width: 512, height: 512, signatureValid: true });
      expect(appleTouch).toEqual({ width: 180, height: 180, signatureValid: true });

      const manifest = JSON.parse(
        readFileSync(path.resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'),
      ) as {
        icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      };

      expect(manifest.icons.some((i) => i.src === '/icons/icon-192.png' && i.purpose === 'any')).toBe(
        true,
      );
      expect(manifest.icons.some((i) => i.src === '/icons/icon-512.png' && i.purpose === 'any')).toBe(
        true,
      );
      expect(
        manifest.icons.some(
          (i) => i.src === '/icons/icon-maskable-512.png' && i.purpose === 'maskable',
        ),
      ).toBe(true);
      expect(manifest.icons.every((i) => i.purpose !== 'any maskable')).toBe(true);

      const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      expect(indexHtml).toContain('href="/icons/apple-touch-icon.png"');
      expect(indexHtml).toContain('apple-mobile-web-app-status-bar-style');
    });

    it('keeps service worker privacy-safe (no private file/non-GET caching) and supports SKIP_WAITING + offline fallback', () => {
      const sw = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
      expect(sw).toContain('SKIP_WAITING');
      expect(sw).toContain('Promise.allSettled');
      expect(sw).toContain("request.method !== 'GET'");
      expect(sw).toContain('url.origin !== self.location.origin');
      expect(sw).toContain('OFFLINE_FALLBACK_HTML');

      const css = readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
      expect(css).toContain('overflow-x: clip');
      expect(css).toContain('pointer: coarse');
      expect(css).toContain('scroll-margin-top');
    });

    it('shows offline and service-worker update notices but keeps installation guidance out of automatic popups', async () => {
      const user = userEvent.setup();
      render(<PwaStatus />);

      // Offline alert
      fireEvent(window, new Event('offline'));
      expect(screen.getByRole('alert')).toHaveTextContent(/You're offline/i);

      // Back online + SW update prompt
      fireEvent(window, new Event('online'));
      fireEvent(window, new Event(SW_UPDATE_EVENT));
      expect(screen.getByRole('status')).toHaveTextContent(/newer version of TuttoTools is ready/i);
      await user.click(screen.getByRole('button', { name: /Dismiss update notification/i }));

      // Browser install events must not trigger an automatic banner or popup.
      const promptMock = vi.fn().mockResolvedValue(undefined);
      const installEvent = Object.assign(new Event('beforeinstallprompt'), {
        prompt: promptMock,
        userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
      });
      fireEvent(window, installEvent);
      expect(screen.queryByRole('button', { name: /Install TuttoTools/i })).not.toBeInTheDocument();
      expect(promptMock).not.toHaveBeenCalled();

      // Installation instructions are available from a dedicated, user-opened page.
      renderAppAt('/install');
      expect(screen.getByRole('heading', { level: 1, name: /^Install TuttoTools$/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Android/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /iPhone and iPad/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Windows and desktop/i })).toBeInTheDocument();
    });

    it('cleans up recent tools without affecting other storage helpers', () => {
      recordRecentToolId('pdf-merger');
      clearRecentToolIds();
      expect(window.localStorage.getItem('tuttotools_recent_tools')).toBeNull();
    });
  });
});
