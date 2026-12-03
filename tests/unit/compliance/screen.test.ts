// Compliance engine (T-12). Rule values here are test fixtures, not agreed rules.
import { describe, expect, it } from 'vitest';

import { RuleSchema, type Rule } from '@/lib/config';
import { compare, screenCompliance, screenRule, restrictionOf } from '@/lib/compliance';
import type { AssessmentInput, FeatureFinding, LayerFinding, SiteContext } from '@/types';

const text = (en: string) => ({ en, ms: `${en} (BM)` });

function rule(over: Partial<Rule> = {}): Rule {
  return RuleSchema.parse({
    id: 'T-1',
    title: text('Test rule'),
    jurisdiction: { level: 'national' },
    developmentTypes: ['tourism'],
    triggers: [{ kind: 'layer', layer: 'setback-zone', op: 'intersects' }],
    triggerLabel: text('inside the setback zone'),
    requiredDocuments: [],
    agencies: ['PBT'],
    severity: 'prohibited',
    source: { document: 'Test Act', section: 's. 1', version: '2026' },
    version: '0.1.0',
    status: 'verified',
    ...over,
  });
}

const feature = (over: Partial<FeatureFinding> = {}): FeatureFinding => ({
  featureId: 1,
  intersects: true,
  distanceM: 0,
  attributes: {},
  ...over,
});

const layer = (layerId: string, features: FeatureFinding[], over: Partial<LayerFinding> = {}): LayerFinding => ({
  layerId,
  status: features.some((f) => f.intersects) ? 'intersects' : 'clear',
  overlayOp: 'intersects',
  detail: { searchRadiusM: 1000 },
  features,
  ...over,
});

const unavailable = (layerId: string): LayerFinding => ({ layerId, status: 'unavailable', reason: { key: 'geo.layer.not_loaded' } });

const baseInput: AssessmentInput = { state: 'Negeri Demo', district: 'Daerah Demo', developmentType: 'tourism', activities: [] };

function context(layers: LayerFinding[], input: Partial<AssessmentInput> = {}, over: Partial<SiteContext> = {}): SiteContext {
  return {
    input: { ...baseInput, ...input },
    inSupportedArea: 'yes',
    spatialUnit: { scale: 'site' },
    layers,
    datasets: [],
    ...over,
  };
}

const setbackHit = context([layer('setback-zone', [feature()])]);

describe('prohibitions', () => {
  it('detects a verified prohibition when a verified prohibited rule triggers', () => {
    const r = screenCompliance({ rules: [rule()] }, setbackHit);
    expect(r.findings[0]!.status).toBe('triggered');
    expect(r.verifiedProhibition?.ruleId).toBe('T-1');
    expect(r.verifiedProhibition?.restriction).toBe('verified_prohibition');
    expect(r.potentialRestrictions).toEqual([]);
  });

  it('never makes a draft prohibition definitive: it is a potential restriction, unverified', () => {
    const r = screenCompliance({ rules: [rule({ status: 'draft' })] }, setbackHit);
    expect(r.findings[0]!.status).toBe('triggered');
    expect(r.verifiedProhibition).toBeNull();
    expect(r.findings[0]!.restriction).toBe('potential_restriction_unverified');
    expect(r.potentialRestrictions.map((f) => f.ruleId)).toEqual(['T-1']);
  });

  it('keeps an unresolved draft prohibition as a potential restriction, never definitive', () => {
    const r = screenCompliance({ rules: [rule({ status: 'draft' })] }, context([unavailable('setback-zone')]));
    expect(r.findings[0]!.status).toBe('unresolved');
    expect(r.verifiedProhibition).toBeNull();
    expect(r.findings[0]!.restriction).toBe('potential_restriction_unverified');
  });

  it('does not make a verified prohibition definitive while it is unresolved', () => {
    const r = screenCompliance({ rules: [rule()] }, context([unavailable('setback-zone')]));
    expect(r.verifiedProhibition).toBeNull();
    expect(r.findings[0]!.restriction).toBe('potential_restriction_unresolved');
    expect(r.unresolvedMandatory.map((f) => f.ruleId)).toEqual(['T-1']);
  });

  it('gives no restriction to rules that are not prohibited, or not triggered', () => {
    expect(restrictionOf({ severity: 'conditional', status: 'verified' }, 'triggered')).toBeNull();
    expect(restrictionOf({ severity: 'prohibited', status: 'verified' }, 'not_triggered')).toBeNull();
    expect(restrictionOf({ severity: 'prohibited', status: 'draft' }, 'not_triggered')).toBeNull();
  });

  it('reports the first verified prohibition in rule-set order', () => {
    const r = screenCompliance({ rules: [rule({ id: 'A', status: 'draft' }), rule({ id: 'B' }), rule({ id: 'C' })] }, setbackHit);
    expect(r.verifiedProhibition?.ruleId).toBe('B');
  });

  it('never creates a prohibition from high vulnerability alone (the engine does not read it)', () => {
    const vulnerable = context([layer('setback-zone', [])], {}, {
      spatialUnit: { scale: 'upzp', id: 'U-1' },
      upzp: { code: 'U-1', name: 'U-1', ncvi: { value: 5, reference: 'test' }, dataset: { id: 'd', version: '1', status: 'verified', isDemo: false } },
    });
    const r = screenCompliance({ rules: [rule()] }, vulnerable);
    expect(r.findings[0]!.status).toBe('not_triggered');
    expect(r.verifiedProhibition).toBeNull();
    expect(screenCompliance.length).toBe(2);
  });
});

describe('missing data stays unresolved', () => {
  it('a trigger on an unavailable layer gives unresolved, not not_triggered', () => {
    const f = screenRule(rule({ severity: 'conditional' }), context([unavailable('setback-zone')]));
    expect(f.status).toBe('unresolved');
    expect(f.evidence.map((e) => e.key)).toContain('compliance.evidence.layer.unavailable');
  });

  it('a layer the context never looked at is unresolved', () => {
    expect(screenRule(rule(), context([])).status).toBe('unresolved');
  });

  it('a false trigger beats an unknown one: not triggered', () => {
    const r = rule({ triggers: [{ kind: 'activity', activity: 'land_reclamation' }, { kind: 'layer', layer: 'geology', op: 'intersects' }] });
    expect(screenRule(r, context([unavailable('geology')])).status).toBe('not_triggered');
    expect(screenRule(r, context([unavailable('geology')], { activities: ['land_reclamation'] })).status).toBe('unresolved');
  });

  it('a where comparison on a null or missing attribute is unknown', () => {
    const r = rule({ triggers: [{ kind: 'layer', layer: 'eco', op: 'intersects', where: { attribute: 'esa_rank', op: 'in', value: [1, 2] } }] });
    expect(screenRule(r, context([layer('eco', [feature({ attributes: { esa_rank: null } })])])).status).toBe('unresolved');
    expect(screenRule(r, context([layer('eco', [feature({ attributes: {} })])])).status).toBe('unresolved');
    expect(screenRule(r, context([layer('eco', [feature({ attributes: { esa_rank: 3 } })])])).status).toBe('not_triggered');
    expect(screenRule(r, context([layer('eco', [feature({ attributes: { esa_rank: 3 } }), feature({ attributes: { esa_rank: 1 } })])])).status).toBe('triggered');
  });

  it('a site outside the supported area (all layers unavailable) is unresolved', () => {
    const outside = context([unavailable('setback-zone')], {}, { inSupportedArea: 'no' });
    expect(screenRule(rule(), outside).status).toBe('unresolved');
  });

  it('missing development type, state or activities are unknown, never a match or a miss', () => {
    expect(screenRule(rule(), context(setbackHit.layers, { developmentType: undefined })).status).toBe('unresolved');
    const act = rule({ triggers: [{ kind: 'activity', activity: 'drainage_outfall' }] });
    expect(screenRule(act, context([], { activities: undefined })).status).toBe('unresolved');
    expect(screenRule(act, context([], { activities: [] })).status).toBe('not_triggered');
    const stateRule = rule({ jurisdiction: { level: 'state', states: ['Negeri Demo'] } });
    expect(screenRule(stateRule, context(setbackHit.layers, { state: '  ' })).status).toBe('unresolved');
  });
});

describe('matching', () => {
  it('needs jurisdiction, development type and every trigger to match', () => {
    expect(screenRule(rule({ developmentTypes: ['industrial'] }), setbackHit).status).toBe('not_triggered');
    expect(screenRule(rule({ jurisdiction: { level: 'state', states: ['Other'] } }), setbackHit).status).toBe('not_triggered');
    expect(screenRule(rule({ jurisdiction: { level: 'state', states: ['negeri demo'] } }), setbackHit).status).toBe('triggered');
    const district = (districts: string[]) => rule({ jurisdiction: { level: 'district', state: 'Negeri Demo', districts } });
    expect(screenRule(district(['Daerah Demo']), setbackHit).status).toBe('triggered');
    expect(screenRule(district(['Elsewhere']), setbackHit).status).toBe('not_triggered');
    expect(screenRule(district(['Daerah Demo']), context(setbackHit.layers, { district: '' })).status).toBe('unresolved');
    expect(screenRule(rule({ triggers: [...rule().triggers, { kind: 'activity', activity: 'x' }] }), setbackHit).status).toBe('not_triggered');
  });

  it('reads distance triggers from feature distances, unknown beyond the search radius', () => {
    const r = rule({ triggers: [{ kind: 'layer', layer: 'eco', op: 'distance', distanceM: 500, where: { attribute: 'ecosystem', op: 'eq', value: 'mangrove' } }] });
    const near = feature({ intersects: false, distanceM: 180, attributes: { ecosystem: 'mangrove' } });
    const far = feature({ intersects: false, distanceM: 700, attributes: { ecosystem: 'mangrove' } });
    expect(screenRule(r, context([layer('eco', [near])])).status).toBe('triggered');
    expect(screenRule(r, context([layer('eco', [far])])).status).toBe('not_triggered');
    const narrow = { detail: { searchRadiusM: 100 } };
    expect(screenRule(r, context([layer('eco', [], narrow)])).status).toBe('unresolved');
    expect(screenRule(r, context([layer('eco', [feature({ attributes: { ecosystem: 'mangrove' } })], narrow)])).status).toBe('triggered');
    expect(screenRule(r, context([layer('eco', [], { detail: undefined })])).evidence.at(-1)!.key).toBe('compliance.evidence.layer.beyond_search_radius');
  });

  it('decides within/contains only when the context can', () => {
    const within = rule({ triggers: [{ kind: 'layer', layer: 'zone', op: 'within' }] });
    expect(screenRule(within, context([layer('zone', [feature()], { overlayOp: 'within', status: 'intersects' })])).status).toBe('triggered');
    expect(screenRule(within, context([layer('zone', [feature()], { overlayOp: 'within', status: 'clear' })])).status).toBe('not_triggered');
    expect(screenRule(within, context([layer('zone', [feature({ intersects: false, distanceM: 50 })])])).status).toBe('not_triggered');
    const undecided = screenRule(within, context([layer('zone', [feature()], { overlayOp: 'intersects' })]));
    expect(undecided.status).toBe('unresolved');
    expect(undecided.evidence.at(-1)!.key).toBe('compliance.evidence.layer.overlay_undecided');

    const where = rule({ triggers: [{ kind: 'layer', layer: 'zone', op: 'contains', where: { attribute: 'kind', op: 'eq', value: 'A' } }] });
    const hit = layer('zone', [feature({ attributes: { kind: 'A' } }), feature({ attributes: { kind: 'B' } })], {
      overlayOp: 'contains',
      detail: { searchRadiusM: 0, attributes: { kind: 'A' } },
    });
    expect(screenRule(where, context([hit])).status).toBe('triggered');
    expect(screenRule(where, context([{ ...hit, detail: { searchRadiusM: 0, attributes: { kind: 'B' } } }])).status).toBe('unresolved');
    expect(screenRule(where, context([layer('zone', [feature({ attributes: { kind: 'B' } })], { overlayOp: 'contains' })])).status).toBe('not_triggered');
  });

  it('compares attributes three-valued, numbers only for ordering', () => {
    expect(compare({ attribute: 'a', op: 'gt', value: 5 }, 6)).toBe(true);
    expect(compare({ attribute: 'a', op: 'gte', value: 5 }, 5)).toBe(true);
    expect(compare({ attribute: 'a', op: 'lt', value: 5 }, 6)).toBe(false);
    expect(compare({ attribute: 'a', op: 'lte', value: 5 }, 5)).toBe(true);
    expect(compare({ attribute: 'a', op: 'gt', value: 5 }, '6')).toBeNull();
    expect(compare({ attribute: 'a', op: 'ne', value: 'x' }, 'y')).toBe(true);
    expect(compare({ attribute: 'a', op: 'ne', value: 'x' }, null)).toBeNull();
    expect(compare({ attribute: 'a', op: 'eq', value: true }, true)).toBe(true);
  });
});

describe('findings', () => {
  it('trace to the rule id and source, with Msg text only', () => {
    const f = screenRule(rule({ source: { document: 'Test Act', section: 's. 1', url: 'https://example.org/act', version: '2026' } }), setbackHit);
    expect(f).toMatchObject({
      ruleId: 'T-1',
      title: { key: 'config.text', params: { en: 'Test rule', ms: 'Test rule (BM)' } },
      description: { key: 'config.text', params: { en: 'inside the setback zone' } },
      severity: 'prohibited',
      verification: 'verified',
      source: { document: 'Test Act', section: 's. 1', url: 'https://example.org/act', version: '2026' },
      authority: ['PBT'],
    });
    expect(f.evidence).toHaveLength(3);
    for (const e of f.evidence) expect(e.key).toMatch(/^compliance\.evidence\./);
  });

  it('leave out source fields the rule does not give', () => {
    const f = screenRule(rule({ source: { document: 'Test Act', version: 'TBC' } }), setbackHit);
    expect(f.source).toEqual({ document: 'Test Act', version: 'TBC' });
  });

  it('do not let advisory or draft unresolved rules count as unresolved mandatory', () => {
    const ctx = context([unavailable('setback-zone')]);
    const r = screenCompliance({ rules: [rule({ id: 'A', severity: 'advisory' }), rule({ id: 'D', status: 'draft', severity: 'conditional' }), rule({ id: 'M', severity: 'conditional' })] }, ctx);
    expect(r.unresolvedMandatory.map((f) => f.ruleId)).toEqual(['M']);
  });
});
