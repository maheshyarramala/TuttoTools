import { describe, expect, it } from 'vitest';
import {
  clearRecentToolIds,
  FAVORITE_TOOLS_STORAGE_KEY,
  RECENT_TOOLS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  MAX_RECENT_TOOLS,
  readRecentToolIds,
  readStoredTheme,
  recordRecentToolId,
  writeStoredTheme,
} from '../utils/storage';

describe('Local Storage Utilities', () => {
  it('migrates legacy Toolora theme, recent, and favorite keys without overwriting newer TuttoTools data', () => {
    window.localStorage.setItem('toolora_theme', 'dark');
    window.localStorage.setItem('toolora_recent_tools', '["pdf-merger","json-formatter"]');
    window.localStorage.setItem('toolora_favorite_tools', '["pdf-merger"]');
    window.localStorage.setItem(FAVORITE_TOOLS_STORAGE_KEY, '["json-formatter"]');

    expect(readStoredTheme()).toBe('dark');
    expect(readRecentToolIds()).toEqual(['pdf-merger', 'json-formatter']);
    expect(window.localStorage.getItem(FAVORITE_TOOLS_STORAGE_KEY)).toBe('["json-formatter"]');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY)).toBe('["pdf-merger","json-formatter"]');
    expect(window.localStorage.getItem('toolora_theme')).toBeNull();
    expect(window.localStorage.getItem('toolora_recent_tools')).toBeNull();
    expect(window.localStorage.getItem('toolora_favorite_tools')).toBeNull();
  });

  it('defaults theme preference to system and persists explicit selections', () => {
    expect(readStoredTheme()).toBe('system');

    writeStoredTheme('dark');
    expect(readStoredTheme()).toBe('dark');

    writeStoredTheme('light');
    expect(readStoredTheme()).toBe('light');
  });

  it('records, deduplicates, orders, caps, and clears recently viewed tool IDs', () => {
    expect(readRecentToolIds()).toEqual([]);

    recordRecentToolId('pdf-merger');
    recordRecentToolId('json-formatter');
    recordRecentToolId('pdf-merger');

    expect(readRecentToolIds()).toEqual(['pdf-merger', 'json-formatter']);

    for (let i = 0; i < 15; i += 1) {
      recordRecentToolId(`tool-${i}`);
    }
    expect(readRecentToolIds()).toHaveLength(MAX_RECENT_TOOLS);

    clearRecentToolIds();
    expect(readRecentToolIds()).toEqual([]);
  });
});
