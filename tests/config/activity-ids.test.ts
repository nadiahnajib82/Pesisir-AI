// The site form's activity checkboxes (T-17) must offer every activity id the active DSI config and
// rules read, with wording in both languages, so the form cannot drift from data/dsi and data/rules.
import { describe, expect, it } from 'vitest';

import { ACTIVITY_IDS } from '@/components/assessment/SuitabilityWorkspace';
import { loadActiveConfig } from '@/lib/config';
import { getCatalogue } from '@/lib/i18n/catalogues';

function idsInConfig(): string[] {
  const config = loadActiveConfig();
  const ids = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if (o.kind === 'activity' && typeof o.activity === 'string') ids.add(o.activity);
    if (o.activities && typeof o.activities === 'object' && !Array.isArray(o.activities)) Object.keys(o.activities).forEach((k) => ids.add(k));
    Object.values(o).forEach(walk);
  };
  walk(config.rules.config);
  walk(config.dsiConfig.config);
  return [...ids].sort();
}

describe('activity ids', () => {
  it('the form offers every activity the config reads', () => {
    const config = idsInConfig();
    expect(config.length).toBeGreaterThan(0);
    for (const id of config) expect(ACTIVITY_IDS, id).toContain(id);
  });

  it.each(['en', 'ms'] as const)('every offered activity has %s wording', (locale) => {
    const cat = getCatalogue(locale);
    for (const id of ACTIVITY_IDS) expect(cat[`activity.${id}`], id).toBeTruthy();
  });
});
