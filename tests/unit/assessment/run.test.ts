// The orchestrator (T-14; ARCHITECTURE.md §8.5): reproducible results and ids, outcome
// precedence, Module 1 source choice and provenance. Runs on Demo Site A without a database.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { assessmentId, assessVulnerability, bandedOutcome, deriveOutcome, runAssessment, type AssessmentConfig } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import type { AssessmentInput, ComplianceResult, DatasetRef, DsiResult, RuleFinding, SiteContext } from '@/types';
import { factsToContext } from '../../reference/demo-site-a/context';
import type { SiteFacts } from '../../reference/demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const config: AssessmentConfig = loadActiveConfig();
const facts = readJson(join(process.cwd(), 'tests/reference/demo-site-a/facts.json')) as SiteFacts;
const rawInput = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput & { $comment?: string };
delete rawInput.$comment;
const input: AssessmentInput = rawInput;
const upzp = facts.site.upzp!;
/** Demo Site A with its UPZP, so Module 1 uses the published NCVI as the other engine tests do. */
const context: SiteContext = {
  ...factsToContext(input, facts),
  upzp: {
    code: upzp.code,
    name: upzp.code,
    ncvi: { value: upzp.ncvi, reference: upzp.reference },
    dataset: { id: config.methodology.config.publishedNcvi!.layerId, version: config.datasets.upzp!, status: 'draft', isDemo: true },
  },
};
const AT = '2026-12-04T03:00:00.000Z';

type Bands = NonNullable<AssessmentConfig['dsiConfig']['config']['bands']>;
const bands = (status: Bands['status']): Bands => ({
  status,
  minimumCoveragePct: 0,
  bands: [
    { min: null, max: 40, outcome: 'significant_constraints' },
    { min: 40, max: 70, outcome: 'conditionally_suitable' },
    { min: 70, max: null, outcome: 'potentially_suitable' },
  ],
});
const withBands = (b: Bands | null): AssessmentConfig => ({
  ...config,
  dsiConfig: { ...config.dsiConfig, config: { ...config.dsiConfig.config, bands: b } },
});

describe('same inputs + same pinned versions → identical result and id', () => {
  it('returns deep-equal results and the same id on repeated runs', () => {
    const a = runAssessment({ context, config, assessedAt: AT });
    const b = runAssessment({ context: structuredClone(context), config, assessedAt: AT });
    expect(b).toEqual(a);
    expect(a.id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('keeps the id when only notes, assessedAt, activity order or coordinate noise change', () => {
    const base = assessmentId(input, config);
    expect(assessmentId({ ...input, notes: 'private remarks' }, config)).toBe(base);
    expect(runAssessment({ context, config, assessedAt: '2030-01-01T00:00:00.000Z' }).id).toBe(base);
    expect(assessmentId({ ...input, activities: [...(input.activities ?? [])].reverse() }, config)).toBe(base);
    const noisy = { ...input, site: { type: 'Polygon' as const, coordinates: input.site!.coordinates.map((r) => r.map(([x, y]) => [x + 1e-9, y] as [number, number])) } };
    expect(assessmentId(noisy, config)).toBe(base);
  });

  it('changes the id when an input or any pinned version changes', () => {
    const base = assessmentId(input, config);
    expect(assessmentId({ ...input, developmentType: 'industrial' }, config)).not.toBe(base);
    expect(assessmentId(input, { ...config, datasets: { ...config.datasets, erosion: '9.9.9-demo' } })).not.toBe(base);
    expect(assessmentId(input, { ...config, rules: { ...config.rules, ref: { ...config.rules.ref, version: '9.9.9' } } })).not.toBe(base);
  });
});

describe('Demo Site A end to end', () => {
  const r = runAssessment({ context, config, assessedAt: AT });

  it('runs both modules and reuses the T-10 / T-12 / T-13 figures', () => {
    expect(r.vulnerability).toMatchObject({ source: 'published', index: 2.84 });
    expect(r.dsi?.value).toMatchObject({ kind: 'score' });
    if (r.dsi?.value.kind !== 'score') return;
    expect(r.dsi.value.dsiPct.toFixed(1)).toBe('56.7');
    expect(r.dsi.value.coveragePct.toFixed(1)).toBe('78.9');
    expect(r.compliance?.findings.length).toBeGreaterThan(0);
    expect(r.checklist.length).toBeGreaterThan(0);
    expect(r.matrix.length).toBeGreaterThan(0);
  });

  it('gives no suitability class without a validated mapping: numeric DSI only', () => {
    expect(config.dsiConfig.config.bands).toBeNull();
    expect(r.dsi?.classLabel).toBeNull();
    expect(r.outcome).toEqual({ value: null, reason: { key: 'assessment.outcome.no_validated_mapping' } });
  });

  it('gives no class from draft bands, and a class from verified bands', () => {
    expect(runAssessment({ context, config: withBands(bands('draft')), assessedAt: AT }).outcome?.value).toBeNull();
    expect(runAssessment({ context, config: withBands(bands('verified')), assessedAt: AT }).outcome?.value).toBe('conditionally_suitable');
  });

  it('records every version and marks the result as demo', () => {
    expect(r.provenance).toMatchObject({
      methodology: config.methodology.ref,
      dsiConfig: config.dsiConfig.ref,
      rules: config.rules.ref,
      matrix: config.matrix.ref,
      assessedAt: AT,
      isDemo: true,
    });
  });

  it('runs Module 1 only for a point without a polygon or development type', () => {
    const point = runAssessment({ context: { ...context, input: { state: input.state, district: input.district, point: input.point! } }, config, assessedAt: AT });
    expect(point.dsi).toBeUndefined();
    expect(point.compliance).toBeUndefined();
    expect(point.outcome).toBeUndefined();
    expect(point.checklist).toEqual([]);
    expect(point.provenance.dsiConfig).toBeUndefined();
    expect(point.vulnerability).toBeDefined();
  });
});

describe('provenance isDemo', () => {
  const verified: DatasetRef = { id: 'erosion', version: '1.0.0', status: 'verified', isDemo: false };
  const allVerified = (c: AssessmentConfig): AssessmentConfig => ({
    ...c,
    isDraft: false,
    methodology: { ...c.methodology, ref: { ...c.methodology.ref, status: 'verified' } },
    dsiConfig: { ...c.dsiConfig, ref: { ...c.dsiConfig.ref, status: 'verified' } },
    rules: { ...c.rules, ref: { ...c.rules.ref, status: 'verified' } },
    matrix: { ...c.matrix, ref: { ...c.matrix.ref, status: 'verified' } },
  });

  it('is false only when every config file and dataset is verified and not demo', () => {
    const ctx: SiteContext = { ...context, datasets: [verified] };
    expect(runAssessment({ context: ctx, config: allVerified(config), assessedAt: AT }).provenance.isDemo).toBe(false);
  });

  it('is true when one dataset is demo, even with verified config', () => {
    const ctx: SiteContext = { ...context, datasets: [verified, { ...verified, id: 'upzp', isDemo: true }] };
    const p = runAssessment({ context: ctx, config: allVerified(config), assessedAt: AT }).provenance;
    expect(p.isDemo).toBe(true);
    expect(p.datasets.map((d) => d.id)).toEqual(['erosion', 'upzp']);
  });
});

describe('outcome precedence (ARCHITECTURE.md §8.5)', () => {
  const score = (dsiPct: number, coveragePct = 100): Pick<DsiResult, 'value' | 'classLabel'> => ({
    value: { kind: 'score', dsiPct, coveragePct, preliminary: false },
    classLabel: { key: 'screening.outcome.potentially_suitable' },
  });
  const rule = { ruleId: 'R-99' } as RuleFinding;
  const none: Pick<ComplianceResult, 'verifiedProhibition' | 'unresolvedMandatory'> = { verifiedProhibition: null, unresolvedMandatory: [] };

  it('a verified prohibition defeats an 85% DSI', () => {
    expect(deriveOutcome(score(85), { ...none, verifiedProhibition: rule }, { inSupportedArea: 'yes' })).toEqual({
      value: 'prohibited_under_applicable_criteria',
      reason: { key: 'assessment.outcome.verified_prohibition', params: { rule: 'R-99' } },
      overriddenBy: 'R-99',
    });
  });

  it('a verified prohibition wins even outside coverage or with no DSI', () => {
    const insufficient = { value: { kind: 'insufficient_information' as const }, classLabel: null };
    expect(deriveOutcome(insufficient, { ...none, verifiedProhibition: rule }, { inSupportedArea: 'no' }).value).toBe('prohibited_under_applicable_criteria');
  });

  it('outside or unknown coverage gives insufficient information', () => {
    expect(deriveOutcome(score(85), none, { inSupportedArea: 'no' }).value).toBe('insufficient_information');
    expect(deriveOutcome(score(85), none, { inSupportedArea: 'unknown' }).reason.key).toBe('assessment.outcome.coverage_unknown');
  });

  it('an unscorable DSI gives insufficient information, never a class or 0%', () => {
    const o = deriveOutcome({ value: { kind: 'insufficient_information' }, classLabel: null }, none, { inSupportedArea: 'yes' });
    expect(o).toEqual({ value: 'insufficient_information', reason: { key: 'assessment.outcome.dsi_insufficient' } });
  });

  it('no applicable criteria gives no outcome class', () => {
    expect(deriveOutcome({ value: { kind: 'no_applicable_criteria' }, classLabel: null }, none, { inSupportedArea: 'yes' }).value).toBeNull();
  });

  it('unknown mandatory checks prevent a definitive suitability outcome', () => {
    const o = deriveOutcome(score(85), { ...none, unresolvedMandatory: [rule, rule] }, { inSupportedArea: 'yes' });
    expect(o).toEqual({ value: 'insufficient_information', reason: { key: 'assessment.outcome.unresolved_mandatory', params: { count: 2 } } });
  });

  it('uses the class from verified bands, otherwise none', () => {
    expect(deriveOutcome(score(85), none, { inSupportedArea: 'yes' }).value).toBe('potentially_suitable');
    expect(deriveOutcome({ ...score(85), classLabel: null }, none, { inSupportedArea: 'yes' }).value).toBeNull();
  });

  it('reads only banded classes back from a class label', () => {
    expect(bandedOutcome({ classLabel: { key: 'screening.outcome.prohibited_under_applicable_criteria' } })).toBeNull();
    expect(bandedOutcome({ classLabel: { key: 'something.else' } })).toBeNull();
  });
});

describe('Module 1 source', () => {
  const method = config.methodology.config;
  const upzpContext = (ncvi: number | null): SiteContext => ({
    ...context,
    upzp: {
      code: 'DEMO-UPZP-04',
      name: 'Demo UPZP',
      ncvi: ncvi === null ? null : { value: ncvi, reference: 'DEMO' },
      dataset: { id: method.publishedNcvi!.layerId, version: '0.1.0-demo', status: 'draft', isDemo: true },
    },
  });

  it('uses the published NCVI when the calculated CVI has no index, labelled at UPZP scale', () => {
    const v = assessVulnerability(method, upzpContext(2.84));
    expect(v.source).toBe('published');
    expect(v.index).toBe(2.84);
    expect(v.spatialUnit).toEqual({ scale: 'upzp', id: 'DEMO-UPZP-04' });
  });

  it('falls back to the calculated result, index unknown, when nothing is published', () => {
    const v = assessVulnerability(method, upzpContext(null));
    expect(v.source).toBe('calculated');
    expect(v.index).toBeNull();
  });
});
