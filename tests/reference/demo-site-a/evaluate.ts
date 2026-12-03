// Reference reading of the draft demo rules for Demo Site A (T-5 tests only).
//
// T-5 has to show that the demo rule set produces the mockup checklist before the
// compliance engine (T-12) and checklist builder (T-13) exist. This is the smallest
// faithful reading of ARCHITECTURE.md §8.4 and §8.6, written as a test oracle, not as an
// engine: those tickets build the real ones and must reach the same results
// (tests/reference/demo-site-a/expected.json).
//
// Three-valued logic, so missing stays missing:
// - a trigger on a layer that is not loaded or not pinned is unknown;
// - a `where` comparison on an attribute that is null is unknown;
// - a rule is not triggered if any trigger is false, unresolved if any is unknown,
//   otherwise triggered.
import type { DevelopmentType, RuleStatus } from '@/types';
import type { Rule } from '@/lib/config';
import type { LayerFacts, SiteFacts } from './facts';
import { FACT_RADIUS_M } from './facts';

type Tri3 = boolean | null;

export interface DemoInput {
  state: string;
  district: string;
  developmentType: DevelopmentType;
  activities: string[];
}

type Trigger = Rule['triggers'][number];
type Comparison = NonNullable<Extract<Trigger, { kind: 'layer' }>['where']>;

function compare(where: Comparison, value: unknown): Tri3 {
  if (value === null || value === undefined) return null;
  switch (where.op) {
    case 'eq': return value === where.value;
    case 'ne': return value !== where.value;
    case 'in': return (where.value as unknown[]).includes(value);
    case 'gt': return Number(value) > where.value;
    case 'gte': return Number(value) >= where.value;
    case 'lt': return Number(value) < where.value;
    case 'lte': return Number(value) <= where.value;
  }
}

/** True if any value is true; otherwise unknown if any is unknown; otherwise false. */
const any = (values: Tri3[]): Tri3 => (values.includes(true) ? true : values.includes(null) ? null : false);

function layerTrigger(t: Extract<Trigger, { kind: 'layer' }>, layer: LayerFacts | undefined): Tri3 {
  if (!layer || layer.status === 'unavailable') return null;
  const features = layer.features ?? [];
  let hits;
  if (t.op === 'intersects') hits = features.filter((f) => f.intersects);
  else if (t.op === 'distance') {
    if (t.distanceM! > FACT_RADIUS_M) throw new Error(`distance ${t.distanceM} m is beyond the facts radius ${FACT_RADIUS_M} m`);
    hits = features.filter((f) => f.distanceM <= t.distanceM!);
  } else throw new Error(`op "${t.op}" is not used by the demo rules`);
  if (!t.where) return hits.length > 0;
  return any(hits.map((f) => compare(t.where!, f.attributes[t.where!.attribute])));
}

export function evaluateRule(rule: Rule, input: DemoInput, facts: SiteFacts): RuleStatus {
  const j = rule.jurisdiction;
  const inJurisdiction =
    j.level === 'national' ||
    (j.level === 'state' && j.states.includes(input.state)) ||
    (j.level === 'district' && j.state === input.state && j.districts.includes(input.district));
  if (!inJurisdiction || !rule.developmentTypes.includes(input.developmentType)) return 'not_triggered';

  const values = rule.triggers.map((t): Tri3 =>
    t.kind === 'activity' ? input.activities.includes(t.activity) : layerTrigger(t, facts.layers[t.layer]),
  );
  if (values.includes(false)) return 'not_triggered';
  return values.includes(null) ? 'unresolved' : 'triggered';
}

export interface ReferenceChecklistItem {
  ruleId: string;
  documentId: string;
  title: string;
  agency: string;
  group: 'required' | 'conditional' | 'to_confirm';
}

/** §8.6: items come only from triggered and unresolved rules; Required only from a verified rule. */
export function checklist(rules: readonly Rule[], statuses: Readonly<Record<string, RuleStatus>>): ReferenceChecklistItem[] {
  return rules.flatMap((rule) => {
    const status = statuses[rule.id];
    if (status !== 'triggered' && status !== 'unresolved') return [];
    const group = status === 'unresolved' ? 'to_confirm' : rule.status === 'verified' ? 'required' : 'conditional';
    return rule.requiredDocuments.map((d) => ({ ruleId: rule.id, documentId: d.id, title: d.title.en, agency: d.agency, group }));
  });
}
