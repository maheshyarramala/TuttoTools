import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { getToolById } from '../registry/toolRegistry';
import type { ToolDefinition } from '../types/tool';
import {
  clearFavoriteToolIds,
  FAVORITE_TOOLS_STORAGE_KEY,
  readFavoriteToolIds,
  toggleFavoriteToolId,
} from '../utils/storage';

const FAVORITE_TOOLS_EVENT = 'tuttotools:favorite-tools-updated';
const EMPTY_IDS: string[] = [];

const subscribers = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedIds: string[] = EMPTY_IDS;
let windowListenersAttached = false;

function readRawStorage(): string | null {
  try {
    return typeof window !== 'undefined'
      ? window.localStorage.getItem(FAVORITE_TOOLS_STORAGE_KEY)
      : null;
  } catch {
    return null;
  }
}

function getSnapshot(): string[] {
  const raw = readRawStorage();
  if (raw === cachedRaw) {
    return cachedIds;
  }
  cachedRaw = raw;
  const parsed = readFavoriteToolIds();
  cachedIds = parsed.length === 0 ? EMPTY_IDS : parsed;
  return cachedIds;
}

function getServerSnapshot(): string[] {
  return EMPTY_IDS;
}

function notifySubscribers() {
  cachedRaw = undefined;
  for (const listener of subscribers) {
    listener();
  }
}

function handleStorageEvent(event: StorageEvent) {
  if (event.key === null || event.key === FAVORITE_TOOLS_STORAGE_KEY) {
    notifySubscribers();
  }
}

function subscribe(listener: () => void): () => void {
  subscribers.add(listener);
  if (typeof window !== 'undefined' && !windowListenersAttached) {
    window.addEventListener(FAVORITE_TOOLS_EVENT, notifySubscribers);
    window.addEventListener('storage', handleStorageEvent);
    windowListenersAttached = true;
  }
  return () => {
    subscribers.delete(listener);
    if (typeof window !== 'undefined' && subscribers.size === 0 && windowListenersAttached) {
      window.removeEventListener(FAVORITE_TOOLS_EVENT, notifySubscribers);
      window.removeEventListener('storage', handleStorageEvent);
      windowListenersAttached = false;
    }
  };
}

export function useFavoriteTools() {
  const favoriteIds = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggleFavorite = useCallback((toolId: string): boolean => {
    const { added } = toggleFavoriteToolId(toolId);
    notifySubscribers();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(FAVORITE_TOOLS_EVENT));
    }
    return added;
  }, []);

  const clearFavorites = useCallback(() => {
    clearFavoriteToolIds();
    notifySubscribers();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(FAVORITE_TOOLS_EVENT));
    }
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback((toolId: string) => favoriteSet.has(toolId), [favoriteSet]);

  const favoriteTools: ToolDefinition[] = useMemo(
    () =>
      favoriteIds
        .map((id) => getToolById(id))
        .filter((tool): tool is ToolDefinition => Boolean(tool && tool.status === 'available')),
    [favoriteIds],
  );

  return {
    favoriteIds,
    favoriteTools,
    isFavorite,
    toggleFavorite,
    clearFavorites,
  };
}
