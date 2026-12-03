// DSI criterion evaluators (T-11): every evaluator gives each of the five outcomes, and
// missing data stays missing. Thresholds are test values, not agreed methodology.
import { describe, expect, it } from 'vitest';

import { DSI_EVALUATOR_MESSAGE_KEYS as K, type DsiCriterion, type EvaluatorInput } from '@/lib/suitability';
import type { CriterionOutcome, Msg } from '@/types';
import { SITE_M2, bands, criterion, feature, input, layer, run, unavailable, vulnerability } from './evaluator-fixtures';

const keys = (ms: Msg[]) => ms.map((m) => m.key);
const notApplicable = { appliesTo: ['aquaculture' as const] };

const distanceBands = bands([0, 'does_not_meet'], [500, 'conditional'], [null, 'meets']);
const shareBands = bands([0, 'meets'], [5, 'conditional'], [null, 'does_not_meet']);

interface Case {
  evaluator: string;
  layer?: string;
  params: Record<string, unknown>;
  /** One input per outcome; `not_applicable` comes from `appliesTo` in the table loop. */
  inputs: Record<Exclude<CriterionOutcome, 'not_applicable'>, EvaluatorInput>;
  /** Input that the not-applicable criterion would otherwise evaluate. */
  developmentType?: 'aquaculture';
}

const zones = (...zs: [permitted: string | null, overlapM2: number][]) =>
  zs.map(([permitted, overlapM2], i) => feature({ featureId: i + 1, overlapM2, attributes: { permitted } }));

const CASES: Case[] = [
  {
    evaluator: 'dsi.coastal_vulnerability',
    params: { indexBands: bands([2, 'meets'], [3.5, 'conditional'], [null, 'does_not_meet']) },
    inputs: {
      meets: input([], { vulnerability: vulnerability(1.5) }),
      conditional: input([], { vulnerability: vulnerability(2.84) }),
      does_not_meet: input([], { vulnerability: vulnerability(4.1) }),
      insufficient_information: input([], { vulnerability: vulnerability(null) }),
    },
  },
  {
    evaluator: 'dsi.coastal_setback',
    layer: 'setback-zone',
    params: { overlapPctBands: shareBands },
    inputs: {
      meets: input([layer('setback-zone', [])]),
      conditional: input([layer('setback-zone', [feature({ overlapM2: 300 })])]),
      does_not_meet: input([layer('setback-zone', [feature({ overlapM2: 866 })])]),
      insufficient_information: input([unavailable('setback-zone')]),
    },
  },
  {
    evaluator: 'dsi.land_use_compatibility',
    layer: 'land-use-zoning',
    params: { permittedAttribute: 'permitted', separator: ';', nonPermittedPctBands: bands([0, 'meets'], [25, 'conditional'], [null, 'does_not_meet']) },
    inputs: {
      meets: input([layer('land-use-zoning', zones(['tourism;commercial', SITE_M2]))]),
      conditional: input([layer('land-use-zoning', zones(['Tourism ; commercial', 9000], ['residential', 1000]))]),
      does_not_meet: input([layer('land-use-zoning', zones(['residential', SITE_M2]))]),
      insufficient_information: input([unavailable('land-use-zoning')]),
    },
  },
  {
    evaluator: 'dsi.environmental_sensitivity',
    layer: 'sensitive-ecosystems',
    params: { distanceBands },
    inputs: {
      meets: input([layer('sensitive-ecosystems', [], { overlayOp: 'distance', detail: { searchRadiusM: 1000 } })]),
      conditional: input([layer('sensitive-ecosystems', [feature({ intersects: false, distanceM: 180 })], { detail: { searchRadiusM: 1000 } })]),
      does_not_meet: input([layer('sensitive-ecosystems', [feature()], { detail: { searchRadiusM: 1000 } })]),
      insufficient_information: input([unavailable('sensitive-ecosystems')]),
    },
  },
  {
    evaluator: 'dsi.hazard_exposure',
    layer: 'sea-level-rise',
    params: { overlapPctBands: bands([0, 'meets'], [25, 'conditional'], [null, 'does_not_meet']) },
    inputs: {
      meets: input([layer('sea-level-rise', [])]),
      conditional: input([layer('sea-level-rise', [feature({ overlapM2: 1000 })])]),
      does_not_meet: input([layer('sea-level-rise', [feature({ overlapM2: 5000 })])]),
      insufficient_information: input([unavailable('sea-level-rise')]),
    },
  },
  {
    evaluator: 'dsi.biodiversity',
    layer: 'sensitive-ecosystems',
    params: { habitat: { attribute: 'protected', op: 'eq', value: true }, distanceBands },
    inputs: {
      meets: input([
        layer('sensitive-ecosystems', [feature({ intersects: false, distanceM: 100, attributes: { protected: false } })], { detail: { searchRadiusM: 1000 } }),
      ]),
      conditional: input([
        layer('sensitive-ecosystems', [feature({ intersects: false, distanceM: 300, attributes: { protected: true } })], { detail: { searchRadiusM: 1000 } }),
      ]),
      does_not_meet: input([layer('sensitive-ecosystems', [feature({ attributes: { protected: true } })], { detail: { searchRadiusM: 1000 } })]),
      insufficient_information: input([unavailable('sensitive-ecosystems')]),
    },
  },
  {
    evaluator: 'dsi.development_activities',
    params: { activities: { a_listed: 'meets', b_listed: 'conditional', c_listed: 'does_not_meet' } },
    inputs: {
      meets: input([], { input: { activities: ['a_listed'] } }),
      conditional: input([], { input: { activities: ['a_listed', 'b_listed'] } }),
      does_not_meet: input([], { input: { activities: ['b_listed', 'c_listed'] } }),
      insufficient_information: input([], { input: { activities: undefined } }),
    },
  },
  {
    evaluator: 'dsi.geological_stability',
    layer: 'geology',
    params: { classAttribute: 'stability', classes: { stable: 'meets', moderate: 'conditional', unstable: 'does_not_meet' } },
    inputs: {
      meets: input([layer('geology', [feature({ attributes: { stability: 'stable' } })])]),
      conditional: input([layer('geology', [feature({ attributes: { stability: 'stable' } }), feature({ featureId: 2, attributes: { stability: 'moderate' } })])]),
      does_not_meet: input([layer('geology', [feature({ attributes: { stability: 'unstable' } })])]),
      insufficient_information: input([unavailable('geology')]),
    },
  },
  {
    evaluator: 'dsi.aquaculture_zone_fit',
    layer: 'land-use-zoning',
    developmentType: 'aquaculture',
    params: { permittedAttribute: 'permitted', separator: ';', use: 'aquaculture', zonePctBands: bands([50, 'does_not_meet'], [99, 'conditional'], [null, 'meets']) },
    inputs: {
      meets: input([layer('land-use-zoning', zones(['aquaculture', SITE_M2]))], { input: { developmentType: 'aquaculture' } }),
      conditional: input([layer('land-use-zoning', zones(['agriculture;aquaculture', 7000], ['tourism', 3000]))], { input: { developmentType: 'aquaculture' } }),
      does_not_meet: input([layer('land-use-zoning', zones(['tourism', SITE_M2]))], { input: { developmentType: 'aquaculture' } }),
      insufficient_information: input([unavailable('land-use-zoning')], { input: { developmentType: 'aquaculture' } }),
    },
  },
];

describe.each(CASES)('$evaluator', (c) => {
  const crit = (over: Partial<DsiCriterion> = {}) => criterion(c.evaluator, c.params, { layers: c.layer ? [c.layer] : [], ...over });

  it.each(['meets', 'conditional', 'does_not_meet'] as const)('gives %s, applicability yes, with evidence', (outcome) => {
    const r = run(crit(), c.inputs[outcome]);
    expect(r).toMatchObject({ applicability: 'yes', outcome });
    expect(r.evidence.length).toBeGreaterThan(0);
  });

  it('gives insufficient information when its input is missing, never meets or does not meet', () => {
    const r = run(crit(), c.inputs.insufficient_information);
    expect(r.outcome).toBe('insufficient_information');
    expect(r.applicability).toBe('yes');
    expect(r.evidence.length).toBeGreaterThan(0);
  });

  it('is not applicable to a development type outside appliesTo', () => {
    const other = c.developmentType === 'aquaculture' ? { appliesTo: ['tourism' as const] } : notApplicable;
    const r = run(crit(other), c.inputs.meets);
    expect(r).toMatchObject({ applicability: 'no', outcome: 'not_applicable' });
    expect(keys(r.evidence)).toEqual([K.developmentTypeNotCovered]);
  });

  it('has unknown applicability when appliesTo is set and no development type is given', () => {
    const i = structuredClone(c.inputs.meets);
    delete i.context.input.developmentType;
    const r = run(crit(notApplicable), i);
    expect(r).toMatchObject({ applicability: 'unknown', outcome: 'insufficient_information' });
  });

  if (c.layer) {
    const layerId = c.layer;
    it('gives insufficient information, citing the layer and lib/geo’s reason, when the layer is unavailable', () => {
      const r = run(crit(), c.inputs.insufficient_information);
      expect(r.evidence).toEqual([{ key: K.layerUnavailable, params: { layer: layerId } }, { key: 'geo.layer.not_loaded' }]);
    });

    it('gives insufficient information when the layer is absent from the SiteContext', () => {
      const i = structuredClone(c.inputs.meets);
      i.context.layers = [];
      expect(run(crit(), i)).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.layerNotInContext, params: { layer: layerId } }] });
    });

    it('gives insufficient information when the layer has no feature list', () => {
      const i = structuredClone(c.inputs.meets);
      i.context.layers = i.context.layers.map((l) => ({ ...l, features: undefined }));
      expect(run(crit(), i).outcome).toBe('insufficient_information');
    });
  }
});

describe('coastal vulnerability', () => {
  const c = criterion('dsi.coastal_vulnerability', { indexBands: bands([2, 'meets'], [3.5, 'conditional'], [null, 'does_not_meet']) });

  it('reads the Module 1 index as given and says it is UPZP scale', () => {
    const r = run(c, input([], { vulnerability: vulnerability(2.84) }));
    expect(r.evidence).toEqual([
      { key: K.vulnerabilityIndex, params: { index: 2.84, source: 'published', outcome: 'conditional' } },
      { key: K.vulnerabilityUpzpScale, params: { upzp: 'TEST-UPZP-1' } },
    ]);
  });

  it('puts a value on a band edge in the lower band (upTo is inclusive)', () => {
    expect(run(c, input([], { vulnerability: vulnerability(2) })).outcome).toBe('meets');
    expect(run(c, input([], { vulnerability: vulnerability(3.5) })).outcome).toBe('conditional');
  });

  it('passes on Module 1’s limitations when there is no index', () => {
    const v = vulnerability(null, { source: 'calculated', spatialUnit: { scale: 'site' }, limitations: [{ key: 'cvi.limitation.no_combined_formula' }] });
    expect(keys(run(c, input([], { vulnerability: v })).evidence)).toEqual([K.vulnerabilityNoIndex, 'cvi.limitation.no_combined_formula']);
  });
});

describe('coastal setback', () => {
  const c = criterion('dsi.coastal_setback', { overlapPctBands: shareBands }, { layers: ['setback-zone'] });

  it('reports the share of the site inside the zone', () => {
    const r = run(c, input([layer('setback-zone', [feature({ overlapM2: 866 })])]));
    expect(r.evidence).toEqual([{ key: K.setbackShare, params: { layer: 'setback-zone', min: 8.66, max: 8.66 } }]);
  });

  it('needs a site polygon: a point has no area to share', () => {
    const r = run(c, input([layer('setback-zone', [feature({ overlapM2: 866 })])], { context: { areaM2: undefined } }));
    expect(r).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.siteAreaUnknown }] });
  });

  it('does not count a feature that is near but not on the site', () => {
    expect(run(c, input([layer('setback-zone', [feature({ intersects: false, distanceM: 20, overlapM2: 0 })])])).outcome).toBe('meets');
  });

  it('cannot decide when an overlapping feature has no measured overlap', () => {
    const f = feature();
    delete f.overlapM2;
    // It could cover anything from none to all of the site.
    expect(run(c, input([layer('setback-zone', [f])])).outcome).toBe('insufficient_information');
    const anyShare = criterion('dsi.coastal_setback', { overlapPctBands: bands([null, 'conditional']) }, { layers: ['setback-zone'] });
    expect(run(anyShare, input([layer('setback-zone', [f])])).outcome).toBe('conditional');
  });
});

describe('land-use compatibility', () => {
  const c = criterion(
    'dsi.land_use_compatibility',
    { permittedAttribute: 'permitted', separator: ';', nonPermittedPctBands: bands([0, 'meets'], [25, 'conditional'], [null, 'does_not_meet']) },
    { layers: ['land-use-zoning'] },
  );

  it('needs a development type', () => {
    const r = run(c, input([layer('land-use-zoning', zones(['tourism', SITE_M2]))], { input: { developmentType: undefined } }));
    expect(r).toMatchObject({ applicability: 'yes', outcome: 'insufficient_information', evidence: [{ key: K.landUseNoDevelopmentType }] });
  });

  it('gives insufficient information, not meets, when no zone covers the site', () => {
    const r = run(c, input([layer('land-use-zoning', [feature({ intersects: false, distanceM: 200, attributes: { permitted: 'tourism' } })])]));
    expect(r).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.landUseNoZone }] });
  });

  it('cannot decide when a zone that could change the outcome has no permitted uses assigned', () => {
    const r = run(c, input([layer('land-use-zoning', zones(['tourism', 9000], [null, 1000]))]));
    expect(r.outcome).toBe('insufficient_information');
    expect(r.evidence).toContainEqual({ key: K.attributeUnknown, params: { layer: 'land-use-zoning', attribute: 'permitted', count: 1 } });
  });

  it('still decides when the unassigned zone cannot change the outcome', () => {
    expect(run(c, input([layer('land-use-zoning', zones(['residential', 9000], [null, 1000]))])).outcome).toBe('does_not_meet');
  });
});

describe('environmental sensitivity', () => {
  const c = criterion('dsi.environmental_sensitivity', { distanceBands }, { layers: ['sensitive-ecosystems'] });

  it('reports the nearest distance', () => {
    const r = run(c, input([layer('sensitive-ecosystems', [feature({ intersects: false, distanceM: 180 })], { detail: { searchRadiusM: 1000 } })]));
    expect(r.evidence).toEqual([{ key: K.environmentNearest, params: { layer: 'sensitive-ecosystems', min: 180, max: 180 } }]);
  });

  it('cannot say "nothing nearby" beyond the distance lib/geo searched', () => {
    const r = run(c, input([layer('sensitive-ecosystems', [], { detail: { searchRadiusM: 200 } })]));
    expect(r).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.environmentNoneWithin, params: { radiusM: 200 } }] });
  });

  it('counts only matching features when a filter is configured', () => {
    const filtered = criterion('dsi.environmental_sensitivity', { distanceBands, where: { attribute: 'ecosystem', op: 'eq', value: 'mangrove' } }, { layers: ['sensitive-ecosystems'] });
    const near = feature({ intersects: false, distanceM: 50, attributes: { ecosystem: 'seagrass' } });
    expect(run(filtered, input([layer('sensitive-ecosystems', [near], { detail: { searchRadiusM: 1000 } })])).outcome).toBe('meets');
  });

  it('asks lib/geo to search as far as its largest threshold', async () => {
    const { resolveCriterion } = await import('@/lib/suitability');
    expect(resolveCriterion(c).layers).toEqual([{ layerId: 'sensitive-ecosystems', searchRadiusM: 500 }]);
  });
});

describe('biodiversity', () => {
  const c = criterion('dsi.biodiversity', { habitat: { attribute: 'protected', op: 'eq', value: true }, distanceBands }, { layers: ['sensitive-ecosystems'] });
  const near = (distanceM: number, prot: unknown, id = 1) => feature({ featureId: id, intersects: distanceM === 0, distanceM, attributes: { protected: prot } });
  const at = (...fs: ReturnType<typeof feature>[]) => input([layer('sensitive-ecosystems', fs, { detail: { searchRadiusM: 1000 } })]);

  it('cannot decide when a nearer habitat is not yet marked protected or not', () => {
    const r = run(c, at(near(100, null), near(800, true, 2)));
    expect(r.outcome).toBe('insufficient_information');
    expect(r.evidence).toContainEqual({ key: K.attributeUnknown, params: { layer: 'sensitive-ecosystems', attribute: 'protected', count: 1 } });
  });

  it('ignores an unmarked habitat that lies farther away than a known protected one', () => {
    expect(run(c, at(near(300, true), near(900, null, 2))).outcome).toBe('conditional');
  });

  it('meets when nothing protected lies within the searched distance', () => {
    const r = run(c, at(near(100, false)));
    expect(r).toMatchObject({ outcome: 'meets', evidence: [{ key: K.biodiversityNoneWithin, params: { radiusM: 1000, attribute: 'protected' } }] });
  });
});

describe('development activities', () => {
  const c = criterion('dsi.development_activities', { activities: { a_listed: 'meets', c_listed: 'does_not_meet' } });

  it('meets when no activities were selected, but is unknown when the form was not filled in', () => {
    expect(run(c, input([], { input: { activities: [] } }))).toMatchObject({ outcome: 'meets', evidence: [{ key: K.activitiesNone }] });
    expect(run(c, input([], { input: { activities: undefined } }))).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.activitiesUnknown }] });
  });

  it('cannot decide on an activity the config does not list, unless another already fails', () => {
    const unlisted = run(c, input([], { input: { activities: ['a_listed', 'mystery'] } }));
    expect(unlisted.outcome).toBe('insufficient_information');
    expect(unlisted.evidence).toContainEqual({ key: K.activityUnlisted, params: { activity: 'mystery' } });
    expect(run(c, input([], { input: { activities: ['c_listed', 'mystery'] } })).outcome).toBe('does_not_meet');
  });

  it('does not read inherited object keys as listed activities', () => {
    expect(run(c, input([], { input: { activities: ['constructor'] } })).outcome).toBe('insufficient_information');
  });
});

describe('geological stability', () => {
  const c = criterion('dsi.geological_stability', { classAttribute: 'stability', classes: { stable: 'meets', unstable: 'does_not_meet' } }, { layers: ['geology'] });

  it('gives insufficient information when no geology unit covers the site', () => {
    const r = run(c, input([layer('geology', [feature({ intersects: false, distanceM: 50, attributes: { stability: 'stable' } })])]));
    expect(r).toMatchObject({ outcome: 'insufficient_information', evidence: [{ key: K.geologyNotMapped }] });
  });

  it('cannot decide on an unlisted or missing class, unless another unit already fails', () => {
    const mixed = (other: unknown) => input([layer('geology', [feature({ attributes: { stability: other } }), feature({ featureId: 2, attributes: { stability: null } })])]);
    expect(run(c, mixed('stable')).outcome).toBe('insufficient_information');
    expect(run(c, mixed('unstable')).outcome).toBe('does_not_meet');
    expect(keys(run(c, mixed('stable')).evidence)).toEqual([K.geologyClass, K.geologyClassUnlisted]);
  });
});

describe('aquaculture zone fit', () => {
  it('reports the share of the site in zones that permit aquaculture', () => {
    const c = criterion(
      'dsi.aquaculture_zone_fit',
      { permittedAttribute: 'permitted', separator: ';', use: 'aquaculture', zonePctBands: bands([50, 'does_not_meet'], [99, 'conditional'], [null, 'meets']) },
      { layers: ['land-use-zoning'] },
    );
    const r = run(c, input([layer('land-use-zoning', zones(['aquaculture', 7000], [null, 3000]))]));
    expect(r.outcome).toBe('insufficient_information');
    expect(r.evidence[0]).toEqual({ key: K.aquacultureZoneShare, params: { layer: 'land-use-zoning', use: 'aquaculture', min: 70, max: 100 } });
  });
});

describe('evidence', () => {
  it('is message keys only, never English text', () => {
    const all = CASES.flatMap((c) =>
      Object.values(c.inputs).flatMap((i) => run(criterion(c.evaluator, c.params, { layers: c.layer ? [c.layer] : [] }), i).evidence),
    );
    const known = new Set<string>([...Object.values(K), 'geo.layer.not_loaded']);
    for (const m of all) expect(known.has(m.key), m.key).toBe(true);
  });
});
