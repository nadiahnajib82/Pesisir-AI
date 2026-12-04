// T-17 acceptance criterion: no hardcoded demo values remain in the screens. The results,
// vulnerability, home, suitability, data and report screens render the AssessmentResult or API data, so
// their source must not carry the mockup's figures, placeholders or sample-row arrays.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOTS = ['components', 'app/[locale]'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((e) => {
    const p = join(dir, e);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') || p.endsWith('.ts') ? [p] : [];
  });
}

/** Figures and placeholders from the mockup. */
const DEMO = [/\b56\.7\b/, /\b78\.9\b/, /\b2\.84\b/, /\b42\.5\b/, /\[(?:TBC|ID|Pilot [a-z]+|Source TBC)\]/, /Demo Site A/, /Sample rows/i, /until T-1[3-6] (?:serves|provides|wires)/];

describe('screens carry no demo values', () => {
  const sources = ROOTS.flatMap(files);
  it.each(sources)('%s', (file) => {
    const text = readFileSync(file, 'utf8');
    for (const pattern of DEMO) expect(text, `${file} matches ${pattern}`).not.toMatch(pattern);
  });
});

describe('catalogues carry no mockup placeholders', () => {
  it.each(['messages/en.json', 'messages/ms.json'])('%s', (file) => {
    const text = readFileSync(file, 'utf8');
    expect(text).not.toMatch(/\[(?:TBC|ID|Pilot [a-z]+|pilot area to be confirmed)\]/i);
    expect(text).not.toMatch(/Demo Site A/);
  });
});
