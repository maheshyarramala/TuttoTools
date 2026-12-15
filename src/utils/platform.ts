/**
 * Lightweight client platform detection for rendering native keyboard
 * shortcut labels (⌘ on Apple devices, Ctrl on Windows/Linux).
 */
export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    navigator.userAgent ??
    '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

export function getShortcutModifierLabel(): string {
  return isApplePlatform() ? '⌘' : 'Ctrl';
}
