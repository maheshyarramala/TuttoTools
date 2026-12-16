import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InAppDownloadAssistant } from '../components/ui/InAppDownloadAssistant';
import { downloadBlob } from '../services/fileService';
import {
  buildExternalBrowserHref,
  detectInAppBrowser,
} from '../services/inAppBrowserService';

const ORIGINAL_UA = navigator.userAgent;

function mockUserAgent(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', {
    value: ua,
    configurable: true,
  });
}

describe('Facebook & In-App Browser Download Fallback', () => {
  afterEach(() => {
    mockUserAgent(ORIGINAL_UA);
    vi.restoreAllMocks();
  });

  it('detects Facebook, Instagram, Messenger, and WebView UAs while ignoring standard Chrome/Safari', () => {
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/445.0.0.34.118;]',
      ),
    ).toEqual({ isInApp: true, appName: 'Facebook', platform: 'android' });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 [FBAN/FBIOS;FBAV/445.0.0.0;]',
      ),
    ).toEqual({ isInApp: true, appName: 'Facebook', platform: 'ios' });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Instagram 310.0.0',
      ),
    ).toEqual({ isInApp: true, appName: 'Instagram', platform: 'ios' });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.143 Mobile Safari/537.36',
      ),
    ).toEqual({ isInApp: false, appName: null, platform: 'android' });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
      ),
    ).toEqual({ isInApp: false, appName: null, platform: 'ios' });
  });

  it('builds Android Intent external browser links only on Android HTTP/HTTPS URLs', () => {
    const intentHref = buildExternalBrowserHref(
      'https://tuttotools.pages.dev/tools/loan-emi-calculator?tab=home',
      'android',
    );
    expect(intentHref).toContain('intent://tuttotools.pages.dev/tools/loan-emi-calculator?tab=home');
    expect(intentHref).toContain('scheme=https');
    expect(buildExternalBrowserHref('https://tuttotools.pages.dev/', 'ios')).toBeNull();
  });

  it('routes Facebook browser PDF downloads into InAppDownloadAssistant instead of silent broken blob links', async () => {
    mockUserAgent(
      'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 [FB_IAB/FB4A;FBAV/445.0.0.34.118;]',
    );

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fb-pdf-preview');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const canShareSpy = vi.fn().mockReturnValue(true);

    Object.defineProperty(window.navigator, 'share', {
      value: shareSpy,
      configurable: true,
    });
    Object.defineProperty(window.navigator, 'canShare', {
      value: canShareSpy,
      configurable: true,
    });

    render(<InAppDownloadAssistant />);

    expect(screen.getByText(/Viewing in Facebook Browser:/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open in Chrome/i })).toBeInTheDocument();

    const pdfBlob = new Blob(['%PDF-1.7 test'], { type: 'application/pdf' });
    let outName = '';
    act(() => {
      outName = downloadBlob(pdfBlob, 'emi-schedule.pdf');
    });

    expect(outName).toBe('emi-schedule.pdf');
    expect(clickSpy).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/Facebook Browser Blocked Direct Save/i)).toBeInTheDocument();
    expect(screen.getByText(/emi-schedule\.pdf/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open PDF in Viewer/i })).toHaveAttribute(
      'href',
      'blob:fb-pdf-preview',
    );

    fireEvent.click(screen.getByRole('button', { name: /Save or Share File/i }));
    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Close download assistant/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:fb-pdf-preview');
    expect(createUrlSpy).toHaveBeenCalled();
  });
});
