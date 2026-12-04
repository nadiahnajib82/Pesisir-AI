// Engine output for Demo Site A renders completely in English and Bahasa Melayu (T-17):
// no raw key and no unfilled placeholder in any Msg the engines return.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildChecklist } from '@/lib/checklist';
import { screenCompliance } from '@/lib/compliance';
import { loadActiveConfig } from '@/lib/config';
import { calculateCvi } from '@/lib/cvi';
import { getTranslator } from '@/lib/i18n/catalogues';
import { LOCALES } from '@/lib/i18n/locales';
import { buildMatrix } from '@/lib/matrix';
import { publishedNcvi } from '@/lib/ncvi';
import { assessSuitability } from '@/lib/suitability';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import type { AssessmentInput, Msg } from '@/types';
import { factsToContext } from '../../reference/demo-site-a/context';
import type { DemoInput } from '../../reference/demo-site-a/evaluate';
import type { SiteFacts } from '../../reference/demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const config = loadActiveConfig();
const facts = readJson(join(process.cwd(), 'tests/reference/demo-site-a/facts.json')) as SiteFacts;
const input = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput & DemoInput;
const context = factsToContext(input, facts);

function collectMsgs(value: unknown, out: Msg[] = []): Msg[] {
  if (Array.isArray(value)) value.forEach((v) => collectMsgs(v, out));
  else if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if (typeof o.key === 'string' && Object.keys(o).every((k) => k === 'key' || k === 'params')) out.push(o as unknown as Msg);
    else Object.values(o).forEach((v) => collectMsgs(v, out));
  }
  return out;
}

const compliance = screenCompliance(config.rules.config, context);
const ncvi = publishedNcvi(config.methodology.config, context);
const dsi = assessSuitability(config.dsiConfig.config, { context, vulnerability: ncvi });

const results = {
  compliance,
  cvi: calculateCvi(config.methodology.config, context),
  ncvi,
  checklist: buildChecklist(config.rules.config, compliance),
  matrix: buildMatrix(config.matrix.config, { dsi, compliance }),
};

describe.each(LOCALES)('Demo Site A engine output in %s', (locale) => {
  const t = getTranslator(locale);
  for (const [name, result] of Object.entries(results)) {
    it(`renders every ${name} message`, () => {
      const msgs = collectMsgs(result);
      expect(msgs.length).toBeGreaterThan(0);
      for (const m of msgs) {
        const text = t.msg(m);
        expect(text, m.key).not.toBe(m.key);
        expect(text, `${m.key} → ${text}`).not.toMatch(/\{[A-Za-z0-9_|.]+\}/);
      }
    });
  }
});
