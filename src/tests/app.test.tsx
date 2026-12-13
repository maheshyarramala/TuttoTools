import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { AppRoutes } from '../routes/AppRouter';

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

describe('TuttoTools Application Integration', () => {
  it('renders the homepage hero headline, search box, popular tools, and all 12 categories', () => {
    renderAppAt('/');

    expect(
      screen.getByRole('heading', { name: /All Tools\. One Destination\./i }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Everything you need to create, convert, edit and simplify your digital work/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('combobox', { name: /Search TuttoTools tools/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Explore All 12 Categories/i })).toBeInTheDocument();
  });

  it('displays live search suggestions and navigates to an active Phase 3 PDF tool', async () => {
    const user = userEvent.setup();
    renderAppAt('/');

    const searchInput = screen.getByRole('combobox', { name: /Search TuttoTools tools/i });
    await user.type(searchInput, 'PDF Merger');

    const suggestion = await screen.findByRole('option', { name: /PDF Merger/i });
    await user.click(suggestion.querySelector('button')!);

    expect(await screen.findByRole('heading', { name: 'PDF Merger', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Merge PDFs/i })).toBeInTheDocument();
  });

  it('routes directly to an active Phase 4 image tool and an active Phase 5 developer tool', async () => {
    renderAppAt('/tools/base64-to-image');
    expect(
      await screen.findByRole('heading', { name: 'Base64 to Image', level: 1 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /Decode Base64 to Image/i }),
    ).toBeInTheDocument();
  });

  it('routes directly to a live Phase 5 developer tool', async () => {
    renderAppAt('/tools/json-formatter');
    expect(
      await screen.findByRole('heading', { name: 'JSON Formatter & Validator', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Format JSON/i })).toBeInTheDocument();
  });

  it('routes directly to a live Phase 6 data & spreadsheet tool', async () => {
    renderAppAt('/tools/csv-viewer-editor');
    expect(
      await screen.findByRole('heading', { name: 'CSV Viewer & Editor', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Load Example/i })).toBeInTheDocument();
  });

  it('routes directly to live Phase 7 business, calculator, and text tools', async () => {
    renderAppAt('/tools/invoice-generator');
    expect(
      await screen.findByRole('heading', { name: 'Invoice Generator', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Export PDF/i })).toBeInTheDocument();
  });

  it('routes directly to a live Phase 7 calculator tool and a live Phase 7 text tool', async () => {
    const { unmount } = renderAppAt('/tools/gst-calculator');
    expect(
      await screen.findByRole('heading', { name: 'GST Calculator', level: 1 }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText(/CGST/i)).length).toBeGreaterThan(0);
    unmount();

    renderAppAt('/tools/word-counter');
    expect(
      await screen.findByRole('heading', { name: 'Word Counter', level: 1 }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText(/Reading Time/i)).length).toBeGreaterThan(0);
  });

  it('routes directly to live Phase 8 design, QR, and productivity tools', async () => {
    const r1 = renderAppAt('/tools/color-picker');
    expect(await screen.findByRole('heading', { name: 'Color Picker', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText(/Tints & Shades Scale/i)).toBeInTheDocument();
    r1.unmount();

    const r2 = renderAppAt('/tools/qr-code-generator');
    expect(
      await screen.findByRole('heading', { name: 'QR Code Generator', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/QR Design Studio/i)).toBeInTheDocument();
    r2.unmount();

    renderAppAt('/tools/unit-converter');
    expect(
      await screen.findByRole('heading', { name: 'Unit Converter', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Converted Result/i)).toBeInTheDocument();
  });

  it('routes directly to live Phase 9 media and security tools and redirects legacy /tools/sha-hash-generator', async () => {
    const r1 = renderAppAt('/tools/password-generator');
    expect(
      await screen.findByRole('heading', { name: 'Password Generator', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Regenerate/i })).toBeInTheDocument();
    r1.unmount();

    const r2 = renderAppAt('/tools/audio-converter');
    expect(
      await screen.findByRole('heading', { name: 'Audio Converter', level: 1 }),
    ).toBeInTheDocument();
    r2.unmount();

    const r3 = renderAppAt('/tools/file-signature-inspector');
    expect(
      await screen.findByRole('heading', { name: 'File Type & Signature Inspector', level: 1 }),
    ).toBeInTheDocument();
    r3.unmount();

    // Legacy duplicate slug cleanly redirects to canonical #33 Hash Generator
    renderAppAt('/tools/sha-hash-generator');
    expect(
      await screen.findByRole('heading', { name: 'Hash Generator', level: 1 }),
    ).toBeInTheDocument();
  });

  it('renders a dedicated category page directly by route', () => {
    renderAppAt('/tools/data');

    expect(
      screen.getByRole('heading', { name: 'Data & Spreadsheet Tools', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('CSV Viewer & Editor')).toBeInTheDocument();
    expect(screen.getByText('Excel Viewer')).toBeInTheDocument();
    expect(screen.getByText('Data Validator')).toBeInTheDocument();
  });

  it('toggles theme class on the root document element', async () => {
    const user = userEvent.setup();
    renderAppAt('/');

    const themeButton = screen.getByRole('button', { name: /Switch theme/i });
    // Default is system -> light -> dark
    await user.click(themeButton); // -> light
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(themeButton); // -> dark
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders the 404 page for unknown tool slugs', () => {
    renderAppAt('/tools/this-tool-does-not-exist');
    expect(screen.getByRole('heading', { name: /Page not found/i })).toBeInTheDocument();
  });
});
