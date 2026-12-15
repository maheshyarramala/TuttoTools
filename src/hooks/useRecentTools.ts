import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { getToolById } from '../registry/toolRegistry';
import type { ToolDefinition } from '../types/tool';
import {
  clearRecentToolIds,
  readRecentToolIds,
  RECENT_TOOLS_STORAGE_KEY,
  recordRecentToolId,
} from '../utils/storage';

const RECENT_TOOLS_EVENT = 'tuttotools:recent-tools-updated';
const EMPTY_IDS: string[] = [];

const subscribers = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedIds: string[] = EMPTY_IDS;
let windowListenersAttached = false;

function readRawStorage(): string | null {
  try {
    return typeof window !== 'undefined'
      ? window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY)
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
  const parsed = readRecentToolIds();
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
  if (event.key === null || event.key === RECENT_TOOLS_STORAGE_KEY) {
    notifySubscribers();
  }
}

function subscribe(listener: () => void): () => void {
  subscribers.add(listener);
  if (typeof window !== 'undefined' && !windowListenersAttached) {
    window.addEventListener(RECENT_TOOLS_EVENT, notifySubscribers);
    window.addEventListener('storage', handleStorageEvent);
    windowListenersAttached = true;
  }
  return () => {
    subscribers.delete(listener);
    if (typeof window !== 'undefined' && subscribers.size === 0 && windowListenersAttached) {
      window.removeEventListener(RECENT_TOOLS_EVENT, notifySubscribers);
      window.removeEventListener('storage', handleStorageEvent);
      windowListenersAttached = false;
    }
  };
}

export function useRecentTools() {
  const recentIds = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const addRecentTool = useCallback((toolId: string) => {
    recordRecentToolId(toolId);
    notifySubscribers();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(RECENT_TOOLS_EVENT));
    }
  }, []);

  const clearRecentTools = useCallback(() => {
    clearRecentToolIds();
    notifySubscribers();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(RECENT_TOOLS_EVENT));
    }
  }, []);

  const recentTools: ToolDefinition[] = useMemo(
    () =>
      recentIds
        .map((id) => getToolById(id))
        .filter((tool): tool is ToolDefinition => Boolean(tool && tool.status === 'available')),
    [recentIds],
  );

  return {
    recentIds,
    recentTools,
    addRecentTool,
    clearRecentTools,
  };
}
