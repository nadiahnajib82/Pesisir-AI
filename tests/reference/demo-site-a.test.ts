// Demo Site A (T-5): the draft demo config, run on what the seeded demo data says about
// the site, reproduces the mockup's figures. No database: the site facts in
// demo-site-a/facts.json are re-measured in PostGIS by tests/db/demo-seed.test.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { scoreDsi } from '@/lib/suitability';
import type { CriterionOutcome, RuleStatus, Tri } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { checklist, evaluateRule, type DemoInput } from './demo-site-a/evaluate';
import { configLayerIds, type SiteFacts } from './demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const config = loadActiveConfig();
const rules = config.rules.config.rules;
const facts = readJson(join(import.meta.dirname, 'demo-site-a/facts.json')) as SiteFacts;
const input = readJson(join(DEMO_DIR, 'demo-site-a.json')) as DemoInput;
const expected = readJson(join(import.meta.dirname, 'demo-site-a/expected.json')) as {
  dsi: {
    evaluations: { criterionId: string; applicability: Tri; outcome: CriterionOutcome }[];
    dsiPct: number;
    coveragePct: number;
    counts: Record<string, number>;
  };
  rules: Record<string, RuleStatus>;
  checklist: Record<'required' | 'conditional' | 'to_confirm', { ruleId: string; title: string; agency: string }[]>;
};

describe('Demo Site A: DSI', () => {
  const result = scoreDsi(
    config.dsiConfig.config,
    expected.dsi.evaluations.map((e) => ({ ...e, evidence: [] })),
  );

  it('gives DSI 56.7% and coverage 78.9%, preliminary, with no class', () => {
    expect(result.value.kind).toBe('score');
    if (result.value.kind !== 'score') return;
    expect(result.value.dsiPct.toFixed(1)).toBe(expected.dsi.dsiPct.toFixed(1));
    expect(result.value.coveragePct.toFixed(1)).toBe(expected.dsi.coveragePct.toFixed(1));
    expect(result.value.preliminary).toBe(true);
    expect(result.counts).toEqual(expected.dsi.counts);
    expect(result.classLabel).toBeNull();
  });

  it('has one expected outcome for each of the nine configured criteria', () => {
    expect(expected.dsi.evaluations.map((e) => e.criterionId).sort()).toEqual(config.dsiConfig.config.criteria.map((c) => c.id).sort());
  });

  it('marks exactly the criteria whose layers are missing as insufficient information, never 0', () => {
    for (const c of config.dsiConfig.config.criteria) {
      const missing = (c.layers ?? []).some((l) => facts.layers[l]?.status !== 'available');
      const outcome = expected.dsi.evaluations.find((e) => e.criterionId === c.id)!.outcome;
      expect(outcome === 'insufficient_information', c.id).toBe(missing);
    }
    const insufficient = result.criteria.filter((c) => c.outcome === 'insufficient_information');
    expect(insufficient.map((c) => c.criterionId).sort()).toEqual(['geological_stability', 'hazard_exposure']);
    for (const c of insufficient) expect(c.multiplier).toBeNull();
  });
});

describe('Demo Site A: rules and checklist', () => {
  const statuses = Object.fromEntries(rules.map((r) => [r.id, evaluateRule(r, input, facts)]));
  const items = checklist(rules, statuses);
  const group = (g: 'required' | 'conditional' | 'to_confirm') =>
    items.filter((i) => i.group === g).map(({ ruleId, title, agency }) => ({ ruleId, title, agency }));

  it('runs on the facts the config needs, with geology and sea-level rise unavailable', () => {
    expect(Object.keys(facts.layers).sort()).toEqual(configLayerIds(config));
    expect(facts.layers.geology!.status).toBe('unavailable');
    expect(facts.layers['sea-level-rise']!.status).toBe('unavailable');
  });

  it('gives each of R-01 to R-10 its expected result', () => {
    expect(statuses).toEqual(expected.rules);
  });

  it('gives the mockup checklist: Required 0 · Conditional 4 · To confirm 3', () => {
    expect(group('required')).toEqual([]);
    expect(group('conditional')).toEqual(expected.checklist.conditional);
    expect(group('to_confirm')).toEqual(expected.checklist.to_confirm);
    expect([group('required').length, group('conditional').length, group('to_confirm').length]).toEqual([0, 4, 3]);
  });

  it('traces every checklist item to a rule id in the pinned rule set', () => {
    const ids = new Set(rules.map((r) => r.id));
    expect(items.length).toBe(7);
    for (const item of items) {
      expect(ids.has(item.ruleId), item.title).toBe(true);
      const rule = rules.find((r) => r.id === item.ruleId)!;
      expect(rule.requiredDocuments.map((d) => d.id)).toContain(item.documentId);
    }
  });

  it('never produces a Required item or a definitive prohibition from a draft rule', () => {
    for (const r of rules) expect(r.status, r.id).toBe('draft');
    const prohibitions = rules.filter((r) => r.severity === 'prohibited');
    expect(prohibitions.map((r) => r.id)).toEqual(['R-03']);
    expect(statuses['R-03']).toBe('not_triggered');
  });
});

describe('the reference reading of triggers keeps unknown as unknown', () => {
  const rule = rules.find((r) => r.id === 'R-09')!;

  it('is unresolved when the nearby feature has no class, and triggered once it has one', () => {
    expect(evaluateRule(rule, input, facts)).toBe('unresolved');
    const classified = structuredClone(facts);
    classified.layers.erosion!.features![0]!.attributes.erosion_class = 'critical';
    expect(evaluateRule(rule, input, classified)).toBe('triggered');
    classified.layers.erosion!.features![0]!.attributes.erosion_class = 'acceptable';
    expect(evaluateRule(rule, input, classified)).toBe('not_triggered');
  });

  it('is unresolved, not clear, when the layer is unavailable', () => {
    const noErosion = structuredClone(facts);
    noErosion.layers.erosion = { status: 'unavailable' };
    expect(evaluateRule(rule, input, noErosion)).toBe('unresolved');
  });

  it('does not trigger a rule whose activity was not selected, even if a layer is unknown', () => {
    const r02 = rules.find((r) => r.id === 'R-02')!;
    expect(evaluateRule(r02, { ...input, activities: [] }, facts)).toBe('not_triggered');
  });
});
