// Every DSI config file in data/ names registered evaluators with valid params (T-11).
// The schema (T-3) checks the file's shape; the evaluators check their own params, so a
// typo in an evaluator id or a threshold fails CI here, not during an assessment.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseConfigFile } from '@/lib/config';
import { resolveEvaluators } from '@/lib/suitability';

const DSI_DIR = join(process.cwd(), 'data', 'dsi');
const files = readdirSync(DSI_DIR).filter((f) => f.endsWith('.json')).sort();

describe('DSI config files', () => {
  it('finds them', () => expect(files).toContain('criteria-0.1.0.json'));

  it.each(files)('dsi/%s resolves every criterion to a registered evaluator', (file) => {
    const path = `dsi/${file}`;
    const { config } = parseConfigFile('dsiConfig', JSON.parse(readFileSync(join(DSI_DIR, file), 'utf8')), path);
    expect(() => resolveEvaluators(config)).not.toThrow();
  });
});
