import type { ThemePreference } from '../types/tool';

export const THEME_STORAGE_KEY = 'tuttotools_theme';
export const RECENT_TOOLS_STORAGE_KEY = 'tuttotools_recent_tools';
export const FAVORITE_TOOLS_STORAGE_KEY = 'tuttotools_favorite_tools';

const LEGACY_STORAGE_KEYS: ReadonlyArray<readonly [string, string]> = [
  [THEME_STORAGE_KEY, 'toolora_theme'],
  [RECENT_TOOLS_STORAGE_KEY, 'toolora_recent_tools'],
  [FAVORITE_TOOLS_STORAGE_KEY, 'toolora_favorite_tools'],
];

/** Preserve preferences and quick-access lists created by earlier Toolora builds. */
export function migrateLegacyStorageKeys(): void {
  try {
    for (const [currentKey, legacyKey] of LEGACY_STORAGE_KEYS) {
      const legacyValue = window.localStorage.getItem(legacyKey);
      if (legacyValue === null) continue;

      if (window.localStorage.getItem(currentKey) === null) {
        window.localStorage.setItem(currentKey, legacyValue);
      }
      // Remove the old key only after a current value is confirmed to exist.
      if (window.localStorage.getItem(currentKey) !== null) {
        window.localStorage.removeItem(legacyKey);
      }
    }
  } catch {
    // Storage may be disabled or quota-limited; keep the legacy value for a future retry.
  }
}
export const MAX_RECENT_TOOLS = 8;
export const MAX_FAVORITE_TOOLS = 24;

export function readStoredTheme(): ThemePreference {
  migrateLegacyStorageKeys();
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'light' || value === 'dark' || value === 'system') {
      return value;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
  return 'system';
}

export function writeStoredTheme(theme: ThemePreference): void {
  migrateLegacyStorageKeys();
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage write errors
  }
}

export function readRecentToolIds(): string[] {
  migrateLegacyStorageKeys();
  try {
    const raw = window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT_TOOLS);
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return [];
}

export function recordRecentToolId(toolId: string): string[] {
  migrateLegacyStorageKeys();
  const existing = readRecentToolIds().filter((id) => id !== toolId);
  const updated = [toolId, ...existing].slice(0, MAX_RECENT_TOOLS);
  try {
    window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage write errors
  }
  return updated;
}

export function clearRecentToolIds(): void {
  migrateLegacyStorageKeys();
  try {
    window.localStorage.removeItem(RECENT_TOOLS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function readFavoriteToolIds(): string[] {
  migrateLegacyStorageKeys();
  try {
    const raw = window.localStorage.getItem(FAVORITE_TOOLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(parsed.filter((item): item is string => typeof item === 'string')),
      ).slice(0, MAX_FAVORITE_TOOLS);
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return [];
}

export function toggleFavoriteToolId(toolId: string): { ids: string[]; added: boolean } {
  migrateLegacyStorageKeys();
  const existing = readFavoriteToolIds();
  const alreadySaved = existing.includes(toolId);
  const updated = alreadySaved
    ? existing.filter((id) => id !== toolId)
    : [toolId, ...existing].slice(0, MAX_FAVORITE_TOOLS);
  try {
    window.localStorage.setItem(FAVORITE_TOOLS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage write errors
  }
  return { ids: updated, added: !alreadySaved };
}

export function clearFavoriteToolIds(): void {
  migrateLegacyStorageKeys();
  try {
    window.localStorage.removeItem(FAVORITE_TOOLS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const DESKTOP_SIDEBAR_STORAGE_KEY = 'tuttotools_desktop_sidebar_collapsed';

export function readDesktopSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(DESKTOP_SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeDesktopSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(DESKTOP_SIDEBAR_STORAGE_KEY, collapsed ? 'true' : 'false');
  } catch {
    // Ignore storage write errors
  }
}
