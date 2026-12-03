// Calculated CVI path (T-9).
import { describe, expect, it } from 'vitest';
import { calcCVIb, calcCVIp, calcCVIs, calculateCvi, CVI_MESSAGE_KEYS as K, PHYSICAL_RFZPPN2 } from '@/lib/cvi';
import { loadActiveConfig } from '@/lib/config';
import type { Msg } from '@/types';
import {
  classification,
  component,
  context,
  FULL_LAYERS,
  hit,
  method,
  PHYSICAL_PARAMS,
  unavailable,
  VERIFIED_REGISTRY,
} from './fixtures';

const keys = (ms: Msg[]) => ms.map((m) => m.key);
const KNOWN_KEYS = new Set<string>(Object.values(K));

describe('calcCVIp', () => {
  it('scores every parameter but does not run the formula while the registry holds it as draft', () => {
    const r = calcCVIp(method(), context());
    expect(r.component.value).toBeNull();
    expect(r.component.parameters).toEqual([
      { id: 'erosion', score: 5, sourceLayer: 'erosion' },
      { id: 'geology', score: 4, sourceLayer: 'geology' },
      { id: 'sea_level_rise', score: 3, sourceLayer: 'sea-level-rise' },
    ]);
    expect(r.component.missing).toEqual([]);
    expect(keys(r.limitations)).toEqual([K.formulaNotVerifiedInCode]);
    const formulaStep = r.breakdown.at(-1)!;
    expect(formulaStep).toEqual({
      label: { key: K.stepFormula, params: { component: 'CVIp', formulaId: PHYSICAL_RFZPPN2.id } },
      expression: PHYSICAL_RFZPPN2.symbolic,
      value: null,
    });
  });

  it('does not run when the methodology marks the formula draft, even if the code is verified', () => {
    const m = method({ components: [component('CVIp', PHYSICAL_PARAMS, PHYSICAL_RFZPPN2.id, 'draft')] });
    const r = calcCVIp(m, context(), { formulas: VERIFIED_REGISTRY });
    expect(r.component.value).toBeNull();
    expect(keys(r.limitations)).toEqual([K.formulaDraftInConfig]);
  });

  it('runs when both the methodology and the registry mark it verified', () => {
    const r = calcCVIp(method(), context(), { formulas: VERIFIED_REGISTRY });
    expect(r.component.value).toBeCloseTo(Math.sqrt((5 * 4 * 3) / 3), 12);
    expect(r.limitations).toEqual([]);
    expect(r.breakdown.at(-1)).toMatchObject({ expression: '√((5 × 4 × 3) ÷ 3)', value: r.component.value });
  });

  it('keeps a missing parameter null, lists it, and leaves the component null (never 0)', () => {
    const layers = [hit('erosion', { erosion_class: 'critical' }), unavailable('geology'), hit('sea-level-rise', { rise_m: null })];
    const r = calcCVIp(method(), context({ layers }), { formulas: VERIFIED_REGISTRY });
    expect(r.component.parameters.map((p) => p.score)).toEqual([5, null, null]);
    expect(r.component.missing).toEqual(['geology', 'sea_level_rise']);
    expect(r.component.value).toBeNull();
    expect(r.component.parameters.some((p) => p.score === 0)).toBe(false);
    expect(keys(r.limitations)).toEqual([K.parameterMissing, K.parameterMissing, K.componentIncomplete]);
    expect(r.limitations[0]!.params).toMatchObject({ component: 'CVIp', parameterId: 'geology', reason: 'layer_unavailable' });
    expect(r.limitations[2]!.params).toEqual({ component: 'CVIp', missing: 2 });
    expect(r.breakdown.filter((s) => s.value === null)).toHaveLength(3);
    expect(r.contributingFactors).toHaveLength(1);
    expect(r.contributingFactors[0]).toMatchObject({ key: K.factorParameter, params: { parameterId: 'erosion', score: 5, valueEn: 'critical' } });
  });

  it('reports a formula id that is not registered', () => {
    const m = method({ components: [component('CVIp', PHYSICAL_PARAMS, 'cvi.physical.unknown', 'verified')] });
    const r = calcCVIp(m, context(), { formulas: VERIFIED_REGISTRY });
    expect(r.component.value).toBeNull();
    expect(keys(r.limitations)).toEqual([K.formulaUnknown]);
    expect(r.breakdown.at(-1)).toMatchObject({ expression: '—', value: null });
  });

  it('refuses a formula registered for another component', () => {
    const m = method({ components: [component('CVIb', PHYSICAL_PARAMS, PHYSICAL_RFZPPN2.id, 'verified')] });
    const r = calcCVIb(m, context(), { formulas: VERIFIED_REGISTRY });
    expect(r.component.value).toBeNull();
    expect(keys(r.limitations)).toEqual([K.formulaWrongComponent]);
  });

  it('reports a component missing from the methodology', () => {
    const r = calcCVIp(method({ components: [] }), context());
    expect(r.component).toEqual({ component: 'CVIp', value: null, parameters: [], missing: [] });
    expect(keys(r.limitations)).toEqual([K.componentNotConfigured]);
  });
});

describe('calcCVIb and calcCVIs', () => {
  it('never compute a value without a formula defined in the methodology', () => {
    const b = calcCVIb(method(), context(), { formulas: VERIFIED_REGISTRY });
    expect(b.component).toEqual({
      component: 'CVIb',
      value: null,
      parameters: [{ id: 'mangrove', score: 4, sourceLayer: 'sensitive-ecosystems' }],
      missing: [],
    });
    expect(keys(b.limitations)).toEqual([K.formulaNotDefined]);

    const s = calcCVIs(method(), context(), { formulas: VERIFIED_REGISTRY });
    expect(s.component.value).toBeNull();
    expect(keys(s.limitations)).toEqual([K.componentNoParameters, K.formulaNotDefined]);
  });
});

describe('calculateCvi', () => {
  const verifiedClasses = method({ classification: classification('verified'), status: 'verified' });

  it('is a site-scale calculated result, distinct from a UPZP published value', () => {
    const r = calculateCvi(method(), context());
    expect(r.source).toBe('calculated');
    expect(r.spatialUnit).toEqual({ scale: 'site' });
    expect(r).not.toHaveProperty('publicationRef');
    expect(r.components.map((c) => c.component)).toEqual(['CVIp', 'CVIb', 'CVIs']);
    expect(keys(r.limitations)).toContain(K.siteScale);
  });

  it('infers no combined index, so the index and class stay null even with verified boundaries', () => {
    const r = calculateCvi(verifiedClasses, context(), { formulas: VERIFIED_REGISTRY });
    expect(r.components[0]!.value).not.toBeNull();
    expect(r.index).toBeNull();
    expect(r.classLabel).toBeNull();
    expect(keys(r.limitations)).toContain(K.noCombinedFormula);
    expect(keys(r.limitations)).toContain(K.unclassified);
    expect(keys(r.limitations)).not.toContain(K.draftMethod);
  });

  it('flags a draft methodology', () => {
    const r = calculateCvi(method(), context());
    expect(r.limitations).toContainEqual({ key: K.draftMethod, params: { version: '9.9.9' } });
  });

  it('returns only Msg values with known keys, never English strings', () => {
    const layers = [unavailable('erosion'), ...FULL_LAYERS.slice(1)];
    const r = calculateCvi(method(), context({ layers }));
    for (const m of [...r.limitations, ...r.contributingFactors, ...r.breakdown.map((s) => s.label)]) {
      expect(typeof m).toBe('object');
      expect(KNOWN_KEYS.has(m.key), m.key).toBe(true);
    }
  });

  it('has a full breakdown: every parameter, every formula, the index and the class', () => {
    const r = calculateCvi(method(), context());
    const labels = r.breakdown.map((s) => s.label.key);
    expect(labels.filter((k) => k === K.stepParameter)).toHaveLength(4);
    expect(labels.filter((k) => k === K.stepFormula)).toHaveLength(3);
    expect(labels.slice(-2)).toEqual([K.stepIndex, K.stepClass]);
    expect(r.breakdown.at(-1)!.value).toBeNull();
  });

  it('is deterministic', () => {
    expect(calculateCvi(method(), context())).toEqual(calculateCvi(method(), context()));
  });
});

describe('with the active methodology (draft demo 0.1.0)', () => {
  const m = loadActiveConfig().methodology.config;

  it('leaves the unloaded geology and sea-level-rise parameters missing, and every value null', () => {
    const layers = [hit('erosion', { erosion_class: 'critical' }), unavailable('geology'), unavailable('sea-level-rise')];
    const r = calculateCvi(m, { layers });
    const cvip = r.components.find((c) => c.component === 'CVIp')!;
    expect(cvip.parameters.map((p) => [p.id, p.score])).toEqual([
      ['erosion', 5],
      ['geology', null],
      ['sea_level_rise', null],
    ]);
    expect(cvip.missing).toEqual(['geology', 'sea_level_rise']);
    expect(r.components.map((c) => c.value)).toEqual([null, null, null]);
    expect(r.index).toBeNull();
    expect(r.classLabel).toBeNull();
  });
});
