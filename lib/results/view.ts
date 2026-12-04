// What the results screens and the report show, worked out from one AssessmentResult (T-17).
// Pure and browser-safe. Nothing here scores, classifies or decides: it only arranges values the
// engines already produced, so the screens and the A4 report always agree.

import type { Translator } from '@/lib/i18n/format';
import { formatHectares, formatLatLon } from '@/lib/i18n/numbers';
import type { AssessmentResult, CriterionResult, DsiResult, Msg, RuleFinding } from '@/types';

/** The heading and the one-line description of the assessed site. */
export function siteSummary(result: AssessmentResult, t: Translator): { title: string; line: string } {
  const { context } = result;
  const input = context.input;
  const district = context.district?.name ?? input.district;
  const state = context.state?.name ?? input.state;
  const title = input.developmentType ? t('ui.site.title_type', { type: t(`development_type.${input.developmentType}`), district }) : t('ui.site.title_place', { district });
  const parts = [`${district}, ${state}`];
  if (input.point) parts.push(formatLatLon(input.point));
  if (context.areaM2 !== undefined) parts.push(t('ui.site.area', { ha: formatHectares(context.areaM2, t.locale) }));
  if (context.upzp) parts.push(t('ui.site.upzp', { code: context.upzp.code }));
  return { title, line: parts.join(' · ') };
}

/** Weights behind the DSI: what was scored, what applies, and the weighted total. */
export interface DsiTotals {
  /** Sum of weights of criteria with a scored outcome (meets / conditional / does not meet). */
  assessedWeight: number;
  /** Sum of weights of every applicable criterion (all but not applicable). */
  applicableWeight: number;
  /** Sum of weighted contributions. */
  contribution: number;
}

export function dsiTotals(dsi: DsiResult): DsiTotals {
  let assessedWeight = 0;
  let applicableWeight = 0;
  let contribution = 0;
  for (const c of dsi.criteria) {
    if (c.outcome !== 'not_applicable') applicableWeight += c.weight;
    if (c.multiplier !== null) assessedWeight += c.weight;
    contribution += c.weightedContribution ?? 0;
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { assessedWeight: round(assessedWeight), applicableWeight: round(applicableWeight), contribution: round(contribution) };
}

/** Criterion and rule names by id, for "raised by" columns. */
export function nameIndex(result: AssessmentResult): { criteria: Map<string, Msg>; rules: Map<string, Msg> } {
  return {
    criteria: new Map((result.dsi?.criteria ?? []).map((c: CriterionResult) => [c.criterionId, c.name])),
    rules: new Map((result.compliance?.findings ?? []).map((f: RuleFinding) => [f.ruleId, f.title])),
  };
}

/** Rules that were checked but could not be decided for lack of data. */
export const unresolvedRules = (result: AssessmentResult): RuleFinding[] => (result.compliance?.findings ?? []).filter((f) => f.status === 'unresolved');

/** Whether Module 2 (suitability, compliance, checklist) ran for this result. */
export const hasModule2 = (result: AssessmentResult): boolean => result.dsi !== undefined && result.compliance !== undefined;

/** How strongly an issue row should be flagged, from the outcomes that raised it. Never a pass. */
export type IssueStatus = 'prohibited' | 'does_not_meet' | 'conditional' | 'unknown';

export function issueStatus(row: AssessmentResult['matrix'][number], result: AssessmentResult): IssueStatus {
  if (row.issue === 'verified_prohibition') return 'prohibited';
  if (row.issue === 'missing_information') return 'unknown';
  const outcomes = new Set((result.dsi?.criteria ?? []).filter((c) => row.raisedBy.criterionIds.includes(c.criterionId)).map((c) => c.outcome));
  if (outcomes.has('does_not_meet')) return 'does_not_meet';
  const rules = (result.compliance?.findings ?? []).filter((f) => row.raisedBy.ruleIds.includes(f.ruleId));
  if (outcomes.has('conditional') || rules.some((f) => f.status === 'triggered')) return 'conditional';
  return 'unknown';
}
