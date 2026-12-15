import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../routes/AppRouter';
import { CATEGORIES } from '../categories/categories';
import { BUY_ME_A_COFFEE_URL } from '../constants/links';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug, getToolsByCategory, TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';
import { applySmartEdgeMaskToRgba } from '../services/image/imageBackgroundRemoval';
import PurchaseOrderGeneratorTool from '../tools/business/PurchaseOrderGeneratorTool';
import BackgroundRemovalTool from '../tools/image/BackgroundRemovalTool';
import CreativeStudioTool from '../tools/image/CreativeStudioTool';
import { DESKTOP_SIDEBAR_STORAGE_KEY } from '../utils/storage';

function renderAppAt(route = '/') {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Desktop studio dashboard UI, Buy Me a Coffee integration & code fixes', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the desktop sidebar with all 12 categories, collapse toggle, and Buy Me a Coffee link', () => {
    renderAppAt('/');

    const sidebar = screen.getByRole('complementary', { name: /Desktop workspace sidebar/i });
    expect(sidebar).toBeInTheDocument();

    // Primary nav links
    expect(within(sidebar).getByRole('link', { name: /^Home$/i })).toHaveAttribute('href', '/');
    expect(within(sidebar).getByRole('link', { name: /^All tools$/i })).toHaveAttribute('href', '/tools');
    expect(within(sidebar).getByRole('link', { name: /^About$/i })).toHaveAttribute('href', '/about');

    // All 12 categories with exact counts
    for (const category of CATEGORIES) {
      const count = getToolsByCategory(category.id).length;
      const catLink = within(sidebar).getByRole('link', {
        name: new RegExp(`${category.shortName}.*${count}`, 'i'),
      });
      expect(catLink).toHaveAttribute('href', category.route);
    }

    // Buy me a coffee link
    const coffeeLink = within(sidebar).getByRole('link', { name: /Buy me a coffee/i });
    expect(coffeeLink).toHaveAttribute('href', BUY_ME_A_COFFEE_URL);
    expect(coffeeLink).toHaveAttribute('target', '_blank');
    expect(coffeeLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Collapse & persist sidebar state
    const collapseBtn = within(sidebar).getByRole('button', { name: /Collapse desktop sidebar/i });
    fireEvent.click(collapseBtn);
    expect(window.localStorage.getItem(DESKTOP_SIDEBAR_STORAGE_KEY)).toBe('true');
    expect(
      within(sidebar).getByRole('button', { name: /Expand desktop sidebar/i }),
    ).toBeInTheDocument();
  });

  it('renders the desktop top bar with contextual label, search trigger, and working preferences popover', () => {
    renderAppAt('/');

    const toolbar = screen.getByRole('region', { name: /Desktop workspace toolbar/i });
    expect(within(toolbar).getByText('Dashboard')).toBeInTheDocument();
    expect(within(toolbar).getByRole('link', { name: /Local/i })).toHaveAttribute('href', '/privacy');

    // Open search modal from desktop toolbar
    fireEvent.click(within(toolbar).getByRole('button', { name: /Quick search/i }));
    expect(screen.getByRole('dialog', { name: /Search TuttoTools/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Open workspace preferences popover
    fireEvent.click(within(toolbar).getByRole('button', { name: /Workspace preferences/i }));
    const prefsDialog = screen.getByRole('dialog', { name: /Desktop workspace preferences/i });
    expect(prefsDialog).toBeInTheDocument();
    expect(within(prefsDialog).getByRole('link', { name: /Buy me a coffee/i })).toHaveAttribute(
      'href',
      BUY_ME_A_COFFEE_URL,
    );

    // Switch theme directly from preferences
    fireEvent.click(within(prefsDialog).getByRole('button', { name: /^dark$/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders desktop hero Buy Me a Coffee CTA, Featured Studios links, and preserves mobile navigation untouched', () => {
    renderAppAt('/');

    // Single H1 and single hero SearchBox preserved for a11y & existing mobile UX
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: /Search TuttoTools tools/i })).toBeInTheDocument();

    // Mobile header drawer button & mobile bottom nav remain untouched
    expect(screen.getByRole('button', { name: /Open navigation menu/i })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Quick navigation/i })).toBeInTheDocument();

    // Desktop hero actions & Buy Me a Coffee links
    const coffeeLinks = screen.getAllByRole('link', { name: /Buy me a coffee/i });
    expect(coffeeLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of coffeeLinks) {
      expect(link).toHaveAttribute('href', BUY_ME_A_COFFEE_URL);
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    expect(
      screen.getByRole('link', { name: new RegExp(`^All ${TOTAL_TOOLS_COUNT} tools$`, 'i') }),
    ).toHaveAttribute('href', '/tools');
    expect(screen.getAllByRole('link', { name: /Photo Editor Studio/i })[0]).toHaveAttribute(
      'href',
      '/tools/photo-editor-studio',
    );
    expect(screen.getAllByRole('link', { name: /Advanced PDF Studio/i })[0]).toHaveAttribute(
      'href',
      '/tools/advanced-pdf-studio',
    );
  });

  it('renders CreativeStudioTool inside ToolWorkspace with photographic studio templates, inspector tabs, and controls', () => {
    const tool = getToolBySlug('youtube-thumbnail-maker');
    expect(tool).toBeDefined();
    render(
      <MemoryRouter initialEntries={['/tools/youtube-thumbnail-maker']}>
        <ThemeProvider>
          <ToastProvider>
            <CreativeStudioTool tool={tool!} />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /YouTube Thumbnail Maker/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Thumbnail \(1280×720\)/i })).toBeInTheDocument();

    // Photographic templates & inspector tabs
    expect(screen.getByRole('button', { name: /AI Future Lab/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sacred Temple Diyas/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Background$/i }));
    expect(screen.getByText(/Photo Adjustments & Framing/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Subject$/i }));
    expect(screen.getByText(/Upload Photo & Auto-Remove Background/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Text & Shapes$/i }));
    expect(screen.getByText(/Text Content \(press Enter for new line\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Layers$/i }));
    expect(screen.getByRole('list', { name: /Thumbnail layers/i })).toBeInTheDocument();
  });

  it('removes connected outer backdrop while protecting interior white pixels in smart-edge mode', () => {
    // 5x5 RGBA image: white border, solid dark 3x3 ring, white center pixel (2,2)
    const width = 5;
    const height = 5;
    const makeImage = () => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          const isRing = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
          data[idx] = isRing ? 20 : 255;
          data[idx + 1] = isRing ? 30 : 255;
          data[idx + 2] = isRing ? 40 : 255;
          data[idx + 3] = 255;
        }
      }
      return data;
    };

    const edgeOnly = makeImage();
    const res1 = applySmartEdgeMaskToRgba(edgeOnly, width, height, {
      tolerance: 15,
      feather: 0,
      removeInterior: false,
    });
    expect(res1.removedPixels).toBe(16); // Only the 16 border pixels removed
    expect(edgeOnly[3]).toBe(0); // Top-left border pixel removed
    expect(edgeOnly[(1 * width + 1) * 4 + 3]).toBe(255); // Dark ring preserved
    expect(edgeOnly[(2 * width + 2) * 4 + 3]).toBe(255); // Enclosed white center preserved!

    const withInterior = makeImage();
    const res2 = applySmartEdgeMaskToRgba(withInterior, width, height, {
      tolerance: 15,
      feather: 0,
      removeInterior: true,
    });
    expect(res2.removedPixels).toBe(17); // 16 border + 1 interior white pixel
    expect(withInterior[(2 * width + 2) * 4 + 3]).toBe(0);
  });

  it('lets users switch between AI Neural and Instant Offline engines in BackgroundRemovalTool', () => {
    const tool = getToolBySlug('background-removal');
    expect(tool).toBeDefined();
    render(
      <MemoryRouter initialEntries={['/tools/background-removal']}>
        <ThemeProvider>
          <ToastProvider>
            <BackgroundRemovalTool tool={tool!} />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /AI Neural \(Photos\)/i })).toBeInTheDocument();
    const offlineBtn = screen.getByRole('button', { name: /Instant Offline/i });
    fireEvent.click(offlineBtn);
    expect(screen.getByText(/Smart Edge Backdrop Removal/i)).toBeInTheDocument();
    expect(screen.getByText(/Color Tolerance/i)).toBeInTheDocument();
  });

  it('renders Purchase Order Export PDF and Print buttons at the bottom of the document', () => {
    const tool = getToolBySlug('purchase-order-generator');
    expect(tool).toBeDefined();
    render(
      <MemoryRouter initialEntries={['/tools/purchase-order-generator']}>
        <ThemeProvider>
          <ToastProvider>
            <PurchaseOrderGeneratorTool tool={tool!} />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    const exportButtons = screen.getAllByRole('button', { name: /Export PDF/i });
    expect(exportButtons).toHaveLength(1);

    const bottomBar = screen.getByTestId('document-bottom-export-bar');
    expect(within(bottomBar).getByRole('button', { name: /Export PDF/i })).toBeInTheDocument();
    expect(within(bottomBar).getByRole('button', { name: /Print/i })).toBeInTheDocument();

    // Verify bottom export bar appears strictly AFTER the document preview Grand Total in DOM order
    const grandTotal = screen.getByTestId('commercial-grand-total');
    expect(grandTotal.compareDocumentPosition(bottomBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
