import { describe, expect, it } from 'vitest';
import { compareJsonStructures, parseAndCompareJson } from './jsonDiffService';

describe('JSON structural diff', () => {
  it('detects added, removed and changed object properties independent of key order', () => {
    const result = compareJsonStructures(
      { keep: true, removed: 1, nested: { value: 'old' } },
      { nested: { value: 'new' }, keep: true, added: 2 },
    );
    expect(result).toEqual([
      { path: '$["added"]', kind: 'added', rightValue: 2 },
      { path: '$["nested"]["value"]', kind: 'changed', leftValue: 'old', rightValue: 'new' },
      { path: '$["removed"]', kind: 'removed', leftValue: 1 },
    ]);
  });

  it('compares array positions and reports appended items', () => {
    expect(compareJsonStructures([1, 2], [1, 2, 3])).toEqual([
      { path: '$[2]', kind: 'added', rightValue: 3 },
    ]);
  });

  it('validates each JSON input and enforces size/depth safety limits', () => {
    expect(() => parseAndCompareJson('{', '{}')).toThrow(/Left JSON is invalid/);
    expect(() => compareJsonStructures({ a: { b: 1 } }, { a: { b: 2 } }, { maxDepth: 0 })).toThrow(/nesting/);
  });

  it('returns no differences for equivalent JSON objects with reordered keys', () => {
    expect(parseAndCompareJson('{"a":1,"b":2}', '{"b":2,"a":1}')).toEqual([]);
  });
});
