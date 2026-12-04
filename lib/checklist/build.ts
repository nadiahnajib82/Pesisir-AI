// Technical studies and submission checklist (ARCHITECTURE.md §8.6; brief §10; T-13).
// Pure: no database, network, clock or randomness. Items come only from the requiredDocuments
// of the pinned rules whose compliance finding is triggered or unresolved; no document,
// agency or group is written here.
//
// Groups:
// - `required`: the rule is verified, was triggered for this site (so its jurisdiction and
//   development type matched) and is not advisory. A draft rule is never Required (brief §17).
// - `conditional`: triggered, but by a draft or advisory rule.
// - `to_confirm`: the rule is unresolved for lack of data. Never shown as "not required".
// A rule that was not triggered gives no item.

import type { ChecklistGroup, ChecklistItem, ComplianceResult, RuleFinding } from '@/types';
import { configText, type Rule, type RuleSet } from '@/lib/config';

/** Only the part of the rule set the checklist reads. */
export type ChecklistRules = Pick<RuleSet, 'rules'>;

/** Only the part of the compliance result the checklist reads. */
export type ChecklistFindings = Pick<ComplianceResult, 'findings'>;

/** Display order of the groups (mockup: Required · Conditional · To confirm). */
export const CHECKLIST_GROUPS = ['required', 'conditional', 'to_confirm'] as const satisfies readonly ChecklistGroup[];

/** Message key prefix for group labels: `checklist.group.<group>` in messages/{en,ms}.json. */
export const CHECKLIST_GROUP_KEY_PREFIX = 'checklist.group';

/** A finding that names no rule in the rule set it is checked against: the inputs do not belong together. */
export class ChecklistInputError extends Error {
  constructor(public readonly ruleId: string) {
    super(`Compliance finding for rule "${ruleId}" has no rule in the rule set`);
    this.name = 'ChecklistInputError';
  }
}

/**
 * The group a triggered or unresolved finding puts its documents in, or `null` when the rule
 * was not triggered. Required needs both the finding and the rule to say verified.
 */
export function groupOf(rule: Pick<Rule, 'status' | 'severity'>, finding: Pick<RuleFinding, 'status' | 'verification'>): ChecklistGroup | null {
  if (finding.status === 'not_triggered') return null;
  if (finding.status === 'unresolved') return 'to_confirm';
  const verified = rule.status === 'verified' && finding.verification === 'verified';
  return verified && rule.severity !== 'advisory' ? 'required' : 'conditional';
}

function itemsFor(rule: Rule, finding: RuleFinding): ChecklistItem[] {
  const group = groupOf(rule, finding);
  if (group === null) return [];
  const { document, section, url } = rule.source;
  return rule.requiredDocuments.map((doc) => ({
    id: `${rule.id}:${doc.id}`,
    title: configText(doc.title),
    group,
    trigger: configText(rule.triggerLabel),
    applicability: finding.status === 'triggered' ? 'yes' : 'unknown',
    agency: doc.agency,
    source: { document, ...(section ? { section } : {}), ...(url ? { url } : {}) },
    verification: rule.status,
    ruleId: rule.id,
  }));
}

/**
 * Build the checklist from the compliance findings and the rule set they were screened with.
 * Items keep compliance-finding order, then the rule's document order.
 *
 * @throws ChecklistInputError if a finding names a rule the rule set does not hold.
 */
export function buildChecklist(ruleSet: ChecklistRules, compliance: ChecklistFindings): ChecklistItem[] {
  const rules = new Map(ruleSet.rules.map((r) => [r.id, r]));
  return compliance.findings.flatMap((finding) => {
    const rule = rules.get(finding.ruleId);
    if (!rule) throw new ChecklistInputError(finding.ruleId);
    return itemsFor(rule, finding);
  });
}

/** Item count per group, every group present (a 0 count is shown, not hidden). */
export function checklistCounts(items: readonly ChecklistItem[]): Record<ChecklistGroup, number> {
  const counts = { required: 0, conditional: 0, to_confirm: 0 } satisfies Record<ChecklistGroup, number>;
  for (const item of items) counts[item.group] += 1;
  return counts;
}
