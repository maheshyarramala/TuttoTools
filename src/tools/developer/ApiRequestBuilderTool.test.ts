import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('API Request Builder safety contract', () => {
  it('documents direct browser requests and CORS limitations without proxy claims', () => {
    const source = readFileSync(path.resolve(process.cwd(), 'src/tools/developer/ApiRequestBuilderTool.tsx'), 'utf8');
    expect(source).toContain('Browser CORS rules still apply');
    expect(source).toContain('credentials:');
    expect(source).toContain('MAX_RESPONSE_BYTES');
    expect(source).toContain('AbortController');
    expect(source).toContain('30_000');
  });
});
