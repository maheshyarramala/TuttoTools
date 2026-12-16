export interface InAppBrowserInfo {
  isInApp: boolean;
  appName: string | null;
  platform: 'android' | 'ios' | 'other';
}

export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');

  const platform: InAppBrowserInfo['platform'] = /Android/i.test(ua)
    ? 'android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'ios'
      : 'other';

  if (!ua) {
    return { isInApp: false, appName: null, platform };
  }

  let appName: string | null = null;
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)) {
    appName = 'Facebook';
  } else if (/Messenger|FBMD/i.test(ua)) {
    appName = 'Messenger';
  } else if (/Instagram/i.test(ua)) {
    appName = 'Instagram';
  } else if (/LinkedInApp/i.test(ua)) {
    appName = 'LinkedIn';
  } else if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) {
    appName = 'TikTok';
  } else if (/Line\//i.test(ua)) {
    appName = 'LINE';
  } else if (/MicroMessenger/i.test(ua)) {
    appName = 'WeChat';
  } else if (/Snapchat/i.test(ua)) {
    appName = 'Snapchat';
  } else if (/Twitter/i.test(ua)) {
    appName = 'X / Twitter';
  } else if (/; wv\)/i.test(ua)) {
    appName = 'In-App Browser';
  }

  return {
    isInApp: appName !== null,
    appName,
    platform,
  };
}

/**
 * Builds an Android Intent URL that opens the current HTTPS/HTTP page
 * in Chrome or the user's default external browser when tapped inside an in-app WebView.
 */
export function buildExternalBrowserHref(
  currentUrl: string,
  platform: InAppBrowserInfo['platform'],
): string | null {
  if (platform !== 'android') return null;
  try {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const scheme = parsed.protocol.replace(':', '');
    const target = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    const fallback = encodeURIComponent(currentUrl);
    return `intent://${target}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${fallback};end`;
  } catch {
    return null;
  }
}

export function canNativeShareFile(blob: Blob, fileName: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof File === 'undefined') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const file = new File([blob], fileName, {
      type: blob.type || 'application/octet-stream',
    });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFileNatively(blob: Blob, fileName: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    throw new Error('File sharing is not supported in this browser.');
  }
  const file = new File([blob], fileName, {
    type: blob.type || 'application/octet-stream',
  });
  try {
    await navigator.share({
      files: [file],
      title: fileName,
    });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return false;
    }
    throw err;
  }
}
