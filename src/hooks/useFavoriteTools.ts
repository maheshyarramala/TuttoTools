import { useCallback, useEffect, useMemo, useState } from 'react';
import { getToolById } from '../registry/toolRegistry';
import type { ToolDefinition } from '../types/tool';
import {
  clearFavoriteToolIds,
  FAVORITE_TOOLS_STORAGE_KEY,
  readFavoriteToolIds,
  toggleFavoriteToolId,
} from '../utils/storage';

const FAVORITE_TOOLS_EVENT = 'toolora:favorite-tools-updated';

export function useFavoriteTools() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavoriteToolIds());

  useEffect(() => {
    const sync = () => {
      setFavoriteIds(readFavoriteToolIds());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === FAVORITE_TOOLS_STORAGE_KEY) {
        sync();
      }
    };
    window.addEventListener(FAVORITE_TOOLS_EVENT, sync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(FAVORITE_TOOLS_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleFavorite = useCallback((toolId: string): boolean => {
    const { ids, added } = toggleFavoriteToolId(toolId);
    setFavoriteIds(ids);
    window.dispatchEvent(new Event(FAVORITE_TOOLS_EVENT));
    return added;
  }, []);

  const clearFavorites = useCallback(() => {
    clearFavoriteToolIds();
    setFavoriteIds([]);
    window.dispatchEvent(new Event(FAVORITE_TOOLS_EVENT));
  }, []);

  const isFavorite = useCallback(
    (toolId: string) => favoriteIds.includes(toolId),
    [favoriteIds],
  );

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
