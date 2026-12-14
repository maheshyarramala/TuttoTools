export interface JsonStructuralDiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  leftValue?: unknown;
  rightValue?: unknown;
}

export interface JsonStructuralDiffOptions {
  maxDepth?: number;
  maxNodes?: number;
  maxDifferences?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Iterative comparison avoids recursive call-stack growth on deeply nested JSON. */
export function compareJsonStructures(
  left: unknown,
  right: unknown,
  options: JsonStructuralDiffOptions = {},
): JsonStructuralDiffEntry[] {
  const maxDepth = options.maxDepth ?? 100;
  const maxNodes = options.maxNodes ?? 100_000;
  const maxDifferences = options.maxDifferences ?? 5_000;
  const differences: JsonStructuralDiffEntry[] = [];
  const stack: Array<{ left: unknown; right: unknown; path: string; depth: number }> = [
    { left, right, path: '$', depth: 0 },
  ];
  let visited = 0;

  while (stack.length > 0) {
    const current = stack.pop()!;
    visited += 1;
    if (visited > maxNodes) throw new Error('JSON comparison exceeded the 100,000-node safety limit.');
    if (current.depth > maxDepth) throw new Error('JSON nesting exceeds the 100-level comparison limit.');
    if (Object.is(current.left, current.right)) continue;

    const leftObject = isRecord(current.left);
    const rightObject = isRecord(current.right);
    const leftArray = Array.isArray(current.left);
    const rightArray = Array.isArray(current.right);

    if ((!leftObject && !leftArray) || (!rightObject && !rightArray) || leftArray !== rightArray || leftObject !== rightObject) {
      differences.push({ path: current.path, kind: 'changed', leftValue: current.left, rightValue: current.right });
    } else if (leftArray && rightArray) {
      const leftItems = current.left as unknown[];
      const rightItems = current.right as unknown[];
      const maxLength = Math.max(leftItems.length, rightItems.length);
      for (let index = maxLength - 1; index >= 0; index -= 1) {
        const path = current.path + '[' + index + ']';
        if (index >= leftItems.length) differences.push({ path, kind: 'added', rightValue: rightItems[index] });
        else if (index >= rightItems.length) differences.push({ path, kind: 'removed', leftValue: leftItems[index] });
        else stack.push({ left: leftItems[index], right: rightItems[index], path, depth: current.depth + 1 });
        if (differences.length >= maxDifferences) throw new Error('JSON comparison reached the 5,000-difference safety limit.');
      }
    } else if (leftObject && rightObject) {
      const leftRecord = current.left as Record<string, unknown>;
      const rightRecord = current.right as Record<string, unknown>;
      const keys = [...new Set([...Object.keys(leftRecord), ...Object.keys(rightRecord)])].sort();
      for (let index = keys.length - 1; index >= 0; index -= 1) {
        const key = keys[index];
        const path = current.path + '[' + JSON.stringify(key) + ']';
        if (!Object.prototype.hasOwnProperty.call(leftRecord, key)) {
          differences.push({ path, kind: 'added', rightValue: rightRecord[key] });
        } else if (!Object.prototype.hasOwnProperty.call(rightRecord, key)) {
          differences.push({ path, kind: 'removed', leftValue: leftRecord[key] });
        } else {
          stack.push({ left: leftRecord[key], right: rightRecord[key], path, depth: current.depth + 1 });
        }
        if (differences.length >= maxDifferences) throw new Error('JSON comparison reached the 5,000-difference safety limit.');
      }
    }
    if (differences.length >= maxDifferences) throw new Error('JSON comparison reached the 5,000-difference safety limit.');
  }

  return differences.sort((a, b) => a.path.localeCompare(b.path));
}

export function parseAndCompareJson(leftText: string, rightText: string): JsonStructuralDiffEntry[] {
  if (new TextEncoder().encode(leftText).byteLength > 1_048_576 || new TextEncoder().encode(rightText).byteLength > 1_048_576) {
    throw new Error('Each JSON input is limited to 1 MB for responsive browser processing.');
  }
  let left: unknown;
  let right: unknown;
  try {
    left = JSON.parse(leftText);
  } catch (error) {
    throw new Error('Left JSON is invalid: ' + (error instanceof Error ? error.message : 'Unable to parse JSON.'), { cause: error });
  }
  try {
    right = JSON.parse(rightText);
  } catch (error) {
    throw new Error('Right JSON is invalid: ' + (error instanceof Error ? error.message : 'Unable to parse JSON.'), { cause: error });
  }
  return compareJsonStructures(left, right);
}
