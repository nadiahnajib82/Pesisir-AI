// Demo Site A (T-11): the DSI evaluators, run on the pinned draft DSI config, the Module 1
// published result and what the seeded demo data says about the site, give the mockup
// scorecard's nine rows and, through T-10's scoring core, DSI 56.7% and coverage 78.9%
// (tests/reference/demo-site-a/expected.json). No database: facts.json is re-measured in
// PostGIS by tests/db/demo-seed.test.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { publishedNcvi } from '@/lib/ncvi';
import { assessSuitability, evaluateCriteria, DSI_EVALUATOR_MESSAGE_KEYS as K } from '@/lib/suitability';
import type { AssessmentInput, CriterionOutcome, SiteContext, Tri } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { factsToContext } from './demo-site-a/context';
import type { SiteFacts } from './demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(join(path), 'utf8'));

const config = loadActiveConfig();
const dsi = config.dsiConfig.config;
const facts = readJson(join(import.meta.dirname, 'demo-site-a/facts.json')) as SiteFacts;
const input = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput;
const expected = readJson(join(import.meta.dirname, 'demo-site-a/expected.json')) as {
  dsi: {
    evaluations: { criterionId: string; applicability: Tri; outcome: CriterionOutcome }[];
    dsiPct: number;
    coveragePct: number;
    counts: Record<string, number>;
  };
};

// The UPZP the site lies in, as lib/geo reports it, so Module 1 runs its published path.
const upzp = facts.site.upzp!;
const context: SiteContext = {
  ...factsToContext(input, facts),
  upzp: {
    code: upzp.code,
    name: upzp.code,
    ncvi: { value: upzp.ncvi, reference: upzp.reference },
    dataset: { id: 'upzp', version: config.datasets.upzp!, status: 'draft', isDemo: true },
  },
};
const vulnerability = publishedNcvi(config.methodology.config, context);
const evaluations = evaluateCriteria(dsi, { context, vulnerability });
const result = assessSuitability(dsi, { context, vulnerability });

describe('Demo Site A: DSI criterion evaluators', () => {
  it('reuses the Module 1 published NCVI (2.84, UPZP scale)', () => {
    expect(vulnerability).toMatchObject({ source: 'published', index: 2.84, spatialUnit: { scale: 'upzp', id: 'DEMO-UPZP-04' } });
  });

  it('gives the nine rows of the mockup scorecard', () => {
    expect(evaluations.map(({ criterionId, applicability, outcome }) => ({ criterionId, applicability, outcome }))).toEqual(
      expected.dsi.evaluations,
    );
  });

  it('gives DSI 56.7% and coverage 78.9% through the T-10 scoring core, preliminary, with no class', () => {
    expect(result.value.kind).toBe('score');
    if (result.value.kind !== 'score') return;
    expect(result.value.dsiPct.toFixed(1)).toBe(expected.dsi.dsiPct.toFixed(1));
    expect(result.value.coveragePct.toFixed(1)).toBe(expected.dsi.coveragePct.toFixed(1));
    expect(result.value.preliminary).toBe(true);
    expect(result.counts).toEqual(expected.dsi.counts);
    expect(result.classLabel).toBeNull();
  });

  it('explains each row with evidence from the demo data', () => {
    const evidence = Object.fromEntries(evaluations.map((e) => [e.criterionId, e.evidence]));
    expect(evidence.coastal_vulnerability![0]).toEqual({ key: K.vulnerabilityIndex, params: { index: 2.84, source: 'published', outcome: 'conditional' } });
    // 0.40 ha of the 4.62 ha site lies in the setback zone.
    expect(evidence.coastal_setback).toEqual([{ key: K.setbackShare, params: { layer: 'setback-zone', min: 8.66, max: 8.66 } }]);
    expect(evidence.environmental_sensitivity).toEqual([{ key: K.environmentNearest, params: { layer: 'sensitive-ecosystems', min: 180, max: 180 } }]);
    expect(evidence.hazard_exposure![0]).toEqual({ key: K.layerUnavailable, params: { layer: 'sea-level-rise' } });
    expect(evidence.geological_stability![0]).toEqual({ key: K.layerUnavailable, params: { layer: 'geology' } });
    expect(evidence.aquaculture_zone_fit).toEqual([{ key: K.developmentTypeNotCovered, params: { developmentType: 'tourism', appliesTo: 'aquaculture' } }]);
  });

  it('keeps hazard exposure and geological stability unknown, never scored, while their layers are missing', () => {
    const insufficient = result.criteria.filter((c) => c.outcome === 'insufficient_information');
    expect(insufficient.map((c) => c.criterionId)).toEqual(['hazard_exposure', 'geological_stability']);
    for (const c of insufficient) expect(c.multiplier).toBeNull();
  });
});
