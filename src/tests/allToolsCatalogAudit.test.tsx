import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug, TOOLS_REGISTRY } from '../registry/toolRegistry';
import { AppRoutes } from '../routes/AppRouter';

// Ensure ResizeObserver is available for studio canvas tools in jsdom
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
}

function renderToolRoute(slug: string) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/tools/${slug}`]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe(`All ${TOOLS_REGISTRY.length} Tools — Exhaustive Route, Mount, A11y & Runtime Audit`, () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.localStorage.clear();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it.each(TOOLS_REGISTRY.map((tool) => [tool.slug, tool.category, tool.name] as const))(
    '[%s] (%s) mounts cleanly without ErrorBoundary crash, Coming Soon fallback, or console errors',
    async (slug, _category, name) => {
      const view = renderToolRoute(slug);

      // Wait for lazy-loaded tool chunk to resolve past Suspense skeleton
      const heading = await waitFor(
        () => {
          const h1 = screen.getByRole('heading', { level: 1 });
          expect(h1).toBeInTheDocument();
          return h1;
        },
        { timeout: 10000 },
      );

      // 1. Heading must match the registered tool name (not 404 or wrong tool)
      expect(heading.textContent?.trim()).toContain(name);

      // 2. Must not hit ToolErrorBoundary or Coming Soon fallback
      expect(screen.queryByText(/encountered an unexpected error/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Coming Soon — Scheduled for Phase/i)).not.toBeInTheDocument();

      // 3. Must render real interactive controls inside main workspace
      const main = screen.getByRole('main');
      const interactiveControls = main.querySelectorAll(
        'button, input, textarea, select, canvas, [role="tab"], [role="slider"]',
      );
      expect(interactiveControls.length).toBeGreaterThan(0);

      // 4. Must not emit React runtime or uncaught console errors during mount
      const errorMessages = consoleErrorSpy.mock.calls.map((args: unknown[]) =>
        args.map((a: unknown) => (a instanceof Error ? a.message : String(a))).join(' '),
      );
      expect(errorMessages, `Console errors in ${slug}: ${errorMessages.join(' | ')}`).toEqual([]);

      view.unmount();
    },
    15000,
  );

  it('renders dedicated interactive controls for PDF Redaction Studio (previously untested slug)', async () => {
    const tool = getToolBySlug('pdf-redaction-studio');
    expect(tool).toBeDefined();

    renderToolRoute('pdf-redaction-studio');

    const heading = await waitFor(
      () => screen.getByRole('heading', { level: 1, name: /PDF Redaction/i }),
      { timeout: 10000 },
    );
    expect(heading).toBeInTheDocument();

    const main = screen.getByRole('main');
    const fileInput = main.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
  });
});
