// Three-valued evaluation of one rule condition against a SiteContext (ARCHITECTURE.md §8.4; T-12).
// Pure: no database, network, clock or randomness. Every distance and attribute value
// compared here comes from the rule passed in; none is written in code.
//
// Missing stays missing (P3):
// - a trigger on a layer that is unavailable, or absent from the context, is unknown;
// - a `where` comparison on an attribute that is null or missing is unknown;
// - a distance beyond the radius the layer was searched is unknown unless a match was already found;
// - an overlay the context cannot decide (e.g. `within` on a layer overlaid with another op) is unknown.

import type { AssessmentInput, FeatureFinding, LayerFinding, Msg, SiteContext } from '@/types';
import type { Rule } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';

/** `true`, `false`, or `null` for unknown. Never collapse `null` into either. */
export type Tri3 = boolean | null;

export type RuleTrigger = Rule['triggers'][number];
export type LayerTrigger = Extract<RuleTrigger, { kind: 'layer' }>;
export type ActivityTrigger = Extract<RuleTrigger, { kind: 'activity' }>;
export type Comparison = NonNullable<LayerTrigger['where']>;

/** A condition's value and the message explaining it. */
export interface Check {
  value: Tri3;
  evidence: Msg;
}

/** Message keys produced by the compliance engine. Rendered by messages/{en,ms}.json (T-17). */
export const COMPLIANCE_MESSAGE_KEYS = {
  jurisdictionMatch: 'compliance.evidence.jurisdiction.match',
  jurisdictionOutside: 'compliance.evidence.jurisdiction.outside',
  jurisdictionUnknown: 'compliance.evidence.jurisdiction.unknown',
  developmentTypeMatch: 'compliance.evidence.development_type.match',
  developmentTypeOutside: 'compliance.evidence.development_type.outside',
  developmentTypeUnknown: 'compliance.evidence.development_type.unknown',
  activitySelected: 'compliance.evidence.activity.selected',
  activityNotSelected: 'compliance.evidence.activity.not_selected',
  activityUnknown: 'compliance.evidence.activity.unknown',
  layerMatch: 'compliance.evidence.layer.match',
  layerNoMatch: 'compliance.evidence.layer.no_match',
  layerUnavailable: 'compliance.evidence.layer.unavailable',
  layerNotInContext: 'compliance.evidence.layer.not_in_context',
  layerAttributeUnknown: 'compliance.evidence.layer.attribute_unknown',
  layerBeyondSearchRadius: 'compliance.evidence.layer.beyond_search_radius',
  layerOverlayUndecided: 'compliance.evidence.layer.overlay_undecided',
} as const;

const K = COMPLIANCE_MESSAGE_KEYS;

/** Three-valued AND: false if any is false; otherwise unknown if any is unknown; otherwise true. */
export function all(values: readonly Tri3[]): Tri3 {
  if (values.includes(false)) return false;
  return values.includes(null) ? null : true;
}

/** Three-valued OR: true if any is true; otherwise unknown if any is unknown; otherwise false. */
export function any(values: readonly Tri3[]): Tri3 {
  if (values.includes(true)) return true;
  return values.includes(null) ? null : false;
}

/** A blank string is no answer, so it is unknown. */
function given(value: string | undefined): string | null {
  const v = value?.trim();
  return v ? v : null;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Is the site inside the rule's jurisdiction? Compares with the state and district the user gave. */
export function checkJurisdiction(rule: Rule, input: AssessmentInput): Check {
  const j = rule.jurisdiction;
  if (j.level === 'national') return { value: true, evidence: msg(K.jurisdictionMatch, { level: 'national' }) };

  const state = given(input.state);
  if (state === null) return { value: null, evidence: msg(K.jurisdictionUnknown, { level: j.level }) };

  if (j.level === 'state') {
    const ok = j.states.some((s) => same(s, state));
    return { value: ok, evidence: msg(ok ? K.jurisdictionMatch : K.jurisdictionOutside, { level: 'state', state }) };
  }

  if (!same(j.state, state)) return { value: false, evidence: msg(K.jurisdictionOutside, { level: 'district', state }) };
  const district = given(input.district);
  if (district === null) return { value: null, evidence: msg(K.jurisdictionUnknown, { level: 'district', state }) };
  const ok = j.districts.some((d) => same(d, district));
  return { value: ok, evidence: msg(ok ? K.jurisdictionMatch : K.jurisdictionOutside, { level: 'district', state, district }) };
}

/** Does the rule cover the proposed development type? Unknown when none was given. */
export function checkDevelopmentType(rule: Rule, input: AssessmentInput): Check {
  const type = input.developmentType;
  if (type === undefined) return { value: null, evidence: msg(K.developmentTypeUnknown) };
  const ok = rule.developmentTypes.includes(type);
  return { value: ok, evidence: msg(ok ? K.developmentTypeMatch : K.developmentTypeOutside, { developmentType: type }) };
}

/** Was the activity selected? `activities` absent means the user was never asked, so unknown; `[]` means none. */
export function checkActivity(t: ActivityTrigger, input: AssessmentInput): Check {
  if (input.activities === undefined) return { value: null, evidence: msg(K.activityUnknown, { activity: t.activity }) };
  const ok = input.activities.includes(t.activity);
  return { value: ok, evidence: msg(ok ? K.activitySelected : K.activityNotSelected, { activity: t.activity }) };
}

/** One feature attribute against the rule's comparison. Null, missing or wrongly typed values are unknown. */
export function compare(where: Comparison, value: unknown): Tri3 {
  if (value === null || value === undefined) return null;
  switch (where.op) {
    case 'eq':
      return value === where.value;
    case 'ne':
      return value !== where.value;
    case 'in':
      return (where.value as readonly unknown[]).includes(value);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null;
      if (where.op === 'gt') return value > where.value;
      if (where.op === 'gte') return value >= where.value;
      if (where.op === 'lt') return value < where.value;
      return value <= where.value;
    }
  }
}

/** True if any candidate feature satisfies `where` (or exists, when there is no `where`). */
function anyFeature(features: readonly FeatureFinding[], where: Comparison | undefined): Tri3 {
  if (!where) return features.length > 0;
  return any(features.map((f) => compare(where, f.attributes[where.attribute])));
}

function layerParams(t: LayerTrigger): Record<string, string | number> {
  const p: Record<string, string | number> = { layer: t.layer, op: t.op };
  if (t.distanceM !== undefined) p.distanceM = t.distanceM;
  if (t.where) p.attribute = t.where.attribute;
  return p;
}

function result(value: Tri3, t: LayerTrigger, unknownKey: string = K.layerAttributeUnknown): Check {
  const key = value === true ? K.layerMatch : value === false ? K.layerNoMatch : unknownKey;
  return { value, evidence: msg(key, layerParams(t)) };
}

/** `intersects`: a feature touching or overlapping the site. */
function intersects(t: LayerTrigger, features: readonly FeatureFinding[]): Check {
  return result(anyFeature(features.filter((f) => f.intersects), t.where), t);
}

/** `distance`: a feature within `distanceM` of the site. Features beyond the search radius were not looked for. */
function distance(t: LayerTrigger, layer: LayerFinding, features: readonly FeatureFinding[]): Check {
  const limit = t.distanceM!;
  const value = anyFeature(features.filter((f) => f.intersects || f.distanceM <= limit), t.where);
  const searched = layer.detail?.searchRadiusM ?? 0;
  if (value !== true && limit > searched) {
    return { value: null, evidence: msg(K.layerBeyondSearchRadius, { ...layerParams(t), searchRadiusM: searched }) };
  }
  return result(value, t);
}

/**
 * `within` / `contains`: the context only says which features match when the layer itself was
 * overlaid with that op. Either op implies an intersection, so no intersecting candidate
 * means false; anything else that cannot be decided stays unknown.
 */
function containment(t: LayerTrigger, layer: LayerFinding, features: readonly FeatureFinding[]): Check {
  const candidates = features.filter((f) => f.intersects);
  const onCandidates = anyFeature(candidates, t.where);
  if (onCandidates === false) return result(false, t);

  if (layer.overlayOp === t.op) {
    if (layer.status === 'clear') return result(false, t);
    if (!t.where) return result(true, t);
    // detail.attributes belong to the nearest feature that matched the layer's op.
    const nearest = layer.detail?.attributes;
    if (nearest && compare(t.where, nearest[t.where.attribute]) === true) return result(true, t);
    return result(null, t);
  }
  return result(null, t, K.layerOverlayUndecided);
}

/** A layer trigger against the context's finding for that layer. */
export function checkLayer(t: LayerTrigger, context: SiteContext): Check {
  const layer = context.layers.find((l) => l.layerId === t.layer);
  if (!layer) return { value: null, evidence: msg(K.layerNotInContext, layerParams(t)) };
  if (layer.status === 'unavailable') return { value: null, evidence: msg(K.layerUnavailable, layerParams(t)) };
  if (layer.features === undefined) return result(null, t, K.layerOverlayUndecided);

  switch (t.op) {
    case 'intersects':
      return intersects(t, layer.features);
    case 'distance':
      return distance(t, layer, layer.features);
    case 'within':
    case 'contains':
      return containment(t, layer, layer.features);
  }
}

export function checkTrigger(t: RuleTrigger, context: SiteContext): Check {
  return t.kind === 'activity' ? checkActivity(t, context.input) : checkLayer(t, context);
}
