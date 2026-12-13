import { describe, expect, it } from 'vitest';
import { reorderBatchQueueItems, type BatchQueueItem } from './useBatchProcessor';

function item(id: string): BatchQueueItem {
  return { id, fileItem: { id, file: new File(['x'], id + '.txt', { type: 'text/plain' }), name: id + '.txt', size: 1, formattedSize: '1 B', mimeType: 'text/plain', extension: '.txt', detectedFormat: 'txt', addedAt: 1 }, status: 'queued', progressPercent: 0 };
}

describe('reorderBatchQueueItems', () => {
  it('moves an item while preserving the other queue entries', () => {
    const items = [item('a'), item('b'), item('c')];
    expect(reorderBatchQueueItems(items, 'c', -1).map((entry) => entry.id)).toEqual(['a', 'c', 'b']);
    expect(reorderBatchQueueItems(items, 'a', 1).map((entry) => entry.id)).toEqual(['b', 'a', 'c']);
  });
  it('returns the original queue for missing items and invalid boundaries', () => {
    const items = [item('a'), item('b')];
    expect(reorderBatchQueueItems(items, 'missing', 1)).toBe(items);
    expect(reorderBatchQueueItems(items, 'a', -1)).toBe(items);
    expect(reorderBatchQueueItems(items, 'b', 1)).toBe(items);
  });
});
