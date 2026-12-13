export interface SafePrintResult {
  invoked: boolean;
  inIframe: boolean;
  notice?: string;
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Triggers browser printing safely and detects embedded iframe / restricted WebView
 * contexts where window.print() may be silently suppressed by sandbox restrictions.
 */
export function triggerSafePrint(fallbackLabel = 'Download / Export'): SafePrintResult {
  const inIframe = isEmbeddedIframe();
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    return {
      invoked: false,
      inIframe,
      notice: `Printing is unavailable in this environment. Use ${fallbackLabel} instead.`,
    };
  }

  try {
    window.print();
    if (inIframe) {
      return {
        invoked: true,
        inIframe: true,
        notice: `Embedded preview detected. If the print dialog did not open, use ${fallbackLabel} or open TuttoTools in a full browser tab.`,
      };
    }
    return { invoked: true, inIframe: false };
  } catch {
    return {
      invoked: false,
      inIframe,
      notice: `Direct printing was blocked by this browser or view. Use ${fallbackLabel} or press Ctrl/Cmd + P.`,
    };
  }
}
