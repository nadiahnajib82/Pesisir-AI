// DSI evaluator registry and threshold bands (T-11).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import {
  BandsSchema,
  DsiConfigError,
  EVALUATORS,
  assessSuitability,
  bandOutcome,
  dsiSearchRadii,
  evaluateCriteria,
  exactly,
  resolveCriterion,
  resolveEvaluators,
  worstOutcome,
} from '@/lib/suitability';
import { layerRequestsFromConfig } from '@/lib/geo/requests';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { bands, criterion, input, vulnerability } from './evaluator-fixtures';

const config = loadActiveConfig();
const dsi = config.dsiConfig.config;

describe('resolveEvaluators', () => {
  it('binds every criterion of the pinned DSI config to a registered evaluator', () => {
    expect(resolveEvaluators(dsi).map((c) => c.criterionId)).toEqual(dsi.criteria.map((c) => c.id));
    for (const c of dsi.criteria) expect(Object.hasOwn(EVALUATORS, c.evaluator), c.evaluator).toBe(true);
  });

  it('registers one evaluator for each of the nine mockup criteria', () => {
    expect(Object.keys(EVALUATORS).sort()).toEqual(dsi.criteria.map((c) => c.evaluator).sort());
  });

  it('rejects an unknown evaluator id as a config error', () => {
    const bad = { ...dsi, criteria: [...dsi.criteria, criterion('dsi.no_such_evaluator', {})] };
    expect(() => resolveEvaluators(bad)).toThrow(DsiConfigError);
    expect(() => resolveEvaluators(bad)).toThrow(/no_such_evaluator.*no evaluator is registered/);
    expect(() => evaluateCriteria(bad, input([]))).toThrow(DsiConfigError);
  });

  it('does not take inherited object keys for evaluator ids', () => {
    expect(() => resolveCriterion(criterion('constructor', {}))).toThrow(DsiConfigError);
  });

  it('rejects missing, unknown or malformed params as a config error', () => {
    const cv = (params: Record<string, unknown>) => () => resolveCriterion(criterion('dsi.coastal_vulnerability', params));
    expect(cv({})).toThrow(/params\.indexBands/);
    expect(cv({ indexBands: bands([null, 'meets']), extra: 1 })).toThrow(DsiConfigError);
    expect(cv({ indexBands: bands([2, 'meets']) })).toThrow(/last band must have upTo null/);
    expect(cv({ indexBands: [{ upTo: null, outcome: 'insufficient_information' }] })).toThrow(DsiConfigError);
  });

  it('checks the layers each evaluator reads', () => {
    const setback = { overlapPctBands: bands([null, 'meets']) };
    expect(() => resolveCriterion(criterion('dsi.coastal_setback', setback))).toThrow(/exactly one layer/);
    expect(() => resolveCriterion(criterion('dsi.coastal_setback', setback, { layers: ['a', 'b'] }))).toThrow(/exactly one layer/);
    expect(() =>
      resolveCriterion(criterion('dsi.coastal_vulnerability', { indexBands: bands([null, 'meets']) }, { layers: ['setback-zone'] })),
    ).toThrow(/reads no layer/);
  });
});

describe('dsiSearchRadii', () => {
  it('asks for the largest distance threshold per layer, and lib/geo searches at least that far', () => {
    expect(Object.fromEntries(dsiSearchRadii(dsi))).toEqual({
      'setback-zone': 0,
      'land-use-zoning': 0,
      'sensitive-ecosystems': 500,
      'sea-level-rise': 0,
      geology: 0,
    });
    const radius = Object.fromEntries(layerRequestsFromConfig(config).map((r) => [r.layerId, r.searchRadiusM]));
    for (const [layerId, r] of dsiSearchRadii(dsi)) expect(radius[layerId], layerId).toBeGreaterThanOrEqual(r);
  });
});

describe('assessSuitability', () => {
  it('evaluates and scores in one step, leaving unscored criteria out of the DSI', () => {
    const r = assessSuitability(
      { criteria: [criterion('dsi.coastal_vulnerability', { indexBands: bands([2, 'meets'], [null, 'does_not_meet']) })], bands: null },
      input([], { vulnerability: vulnerability(1) }),
    );
    expect(r.value).toEqual({ kind: 'score', dsiPct: 100, coveragePct: 100, preliminary: false });
    const none = assessSuitability(
      { criteria: [criterion('dsi.coastal_vulnerability', { indexBands: bands([null, 'meets']) })], bands: null },
      input([], { vulnerability: vulnerability(null) }),
    );
    expect(none.value).toEqual({ kind: 'insufficient_information' });
  });
});

describe('attribute names in the DSI params', () => {
  // The dataset manifests carry each layer's attributeMap (ARCHITECTURE.md §9.1).
  const attributeMap = (layerId: string): string[] | null => {
    try {
      const m = JSON.parse(readFileSync(join(DEMO_DIR, `${layerId}.manifest.json`), 'utf8')) as {
        dataset: { attributeMap: { attribute: string }[] };
      };
      return m.dataset.attributeMap.map((a) => a.attribute);
    } catch {
      return null;
    }
  };

  it('are attributes the demo dataset documents, for every layer that has a demo dataset', () => {
    const named = (p: Record<string, unknown>): string[] =>
      [p.permittedAttribute, p.classAttribute, (p.where as { attribute?: string })?.attribute, (p.habitat as { attribute?: string })?.attribute].filter(
        (a): a is string => typeof a === 'string',
      );
    let checked = 0;
    for (const c of dsi.criteria) {
      const layerId = c.layers?.[0];
      const attrs = layerId ? attributeMap(layerId) : null;
      if (!attrs) continue;
      for (const a of named(c.params ?? {})) {
        expect(attrs, `${c.id}: ${a}`).toContain(a);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(3);
  });
});

describe('bands', () => {
  const b = BandsSchema.parse(bands([0, 'meets'], [5, 'conditional'], [null, 'does_not_meet']));

  it('rejects bands out of order or without an open last band', () => {
    expect(BandsSchema.safeParse(bands([5, 'meets'], [5, 'conditional'], [null, 'meets'])).success).toBe(false);
    expect(BandsSchema.safeParse(bands([null, 'meets'], [5, 'conditional'])).success).toBe(false);
    expect(BandsSchema.safeParse([]).success).toBe(false);
  });

  it('puts edges in the lower band and decides a range only when it stays in one outcome', () => {
    expect(bandOutcome(b, exactly(0))).toBe('meets');
    expect(bandOutcome(b, exactly(-1))).toBe('meets');
    expect(bandOutcome(b, exactly(5))).toBe('conditional');
    expect(bandOutcome(b, exactly(5.01))).toBe('does_not_meet');
    expect(bandOutcome(b, { lo: 0, loOpen: true, hi: 5 })).toBe('conditional');
    expect(bandOutcome(b, { lo: 0, loOpen: false, hi: 5 })).toBeNull();
    expect(bandOutcome(b, { lo: 5, loOpen: true, hi: Infinity })).toBe('does_not_meet');
    expect(bandOutcome(b, { lo: 4, loOpen: false, hi: Infinity })).toBeNull();
  });

  it('does not decide a range that leaves an outcome and comes back to it', () => {
    const wavy = BandsSchema.parse(bands([1, 'meets'], [2, 'conditional'], [null, 'meets']));
    expect(bandOutcome(wavy, { lo: 0.5, loOpen: false, hi: 3 })).toBeNull();
  });

  it('takes the worst outcome, and only decides around unknown items when one already fails', () => {
    expect(worstOutcome([], 0)).toBe('meets');
    expect(worstOutcome(['meets', 'conditional'], 0)).toBe('conditional');
    expect(worstOutcome(['conditional'], 1)).toBeNull();
    expect(worstOutcome(['does_not_meet'], 2)).toBe('does_not_meet');
  });
});
