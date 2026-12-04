// Decision matrix: issue → action → indicative referral (ARCHITECTURE.md §8.6; brief §9; T-13).
// Pure: no database, network, clock or randomness. Which criterion outcomes and rule findings
// raise an issue, and the action and referral for it, come only from the pinned matrix file
// (`raisedBy` on each row); no mapping is written here.
//
// Safety net beyond config: the verified prohibition issue is raised only by a finding whose
// restriction is `verified_prohibition` (verified, triggered, prohibited), so a draft rule
// can never produce it, even if a matrix file were to ask for it (brief §17).

import type { ComplianceResult, CriterionResult, DsiResult, MatrixRow, RuleFinding } from '@/types';
import { configText, type Matrix } from '@/lib/config';

type MatrixConfigRow = Matrix['rows'][number];
type CriterionSelector = MatrixConfigRow['raisedBy']['criteria'][number];
type RuleSelector = MatrixConfigRow['raisedBy']['rules'][number];

/** Only the part of the matrix file the engine reads. */
export type MatrixRows = Pick<Matrix, 'rows'>;

/** The engine results the matrix reads. Either may be absent (e.g. no DSI was run). */
export interface MatrixInputs {
  dsi?: Pick<DsiResult, 'criteria'>;
  compliance?: Pick<ComplianceResult, 'findings'>;
}

/** Message key prefix for issue labels: `matrix.issue.<issue>` in messages/{en,ms}.json. */
export const MATRIX_ISSUE_KEY_PREFIX = 'matrix.issue';

export function criterionMatches(selector: CriterionSelector, criterion: Pick<CriterionResult, 'criterionId' | 'outcome'>): boolean {
  if (selector.id !== undefined && selector.id !== criterion.criterionId) return false;
  return selector.outcomes.includes(criterion.outcome);
}

export function ruleMatches(selector: RuleSelector, finding: Pick<RuleFinding, 'ruleId' | 'status' | 'restriction'>): boolean {
  if (finding.status === 'not_triggered') return false;
  if (selector.id !== undefined && selector.id !== finding.ruleId) return false;
  if (selector.statuses !== undefined && !(selector.statuses as readonly string[]).includes(finding.status)) return false;
  if (selector.restrictions !== undefined && (finding.restriction === null || !selector.restrictions.includes(finding.restriction))) {
    return false;
  }
  return true;
}

/** Ids matched by any selector, each once, in result order. */
function matchedIds<T>(items: readonly T[], selectors: readonly ((item: T) => boolean)[], id: (item: T) => string): string[] {
  return [...new Set(items.filter((item) => selectors.some((matches) => matches(item))).map(id))];
}

function rowFor(config: MatrixConfigRow, criteria: readonly CriterionResult[], findings: readonly RuleFinding[]): MatrixRow | null {
  const prohibition = config.issue === 'verified_prohibition';
  const criterionIds = prohibition
    ? []
    : matchedIds(criteria, config.raisedBy.criteria.map((s) => (c: CriterionResult) => criterionMatches(s, c)), (c) => c.criterionId);
  const ruleIds = matchedIds(
    prohibition ? findings.filter((f) => f.restriction === 'verified_prohibition') : findings,
    config.raisedBy.rules.map((s) => (f: RuleFinding) => ruleMatches(s, f)),
    (f) => f.ruleId,
  );
  if (criterionIds.length + ruleIds.length === 0) return null;
  return { issue: config.issue, action: configText(config.action), referral: config.referral, raisedBy: { criterionIds, ruleIds } };
}

/**
 * Build the decision matrix: one row per configured issue that at least one criterion result
 * or rule finding raises, in matrix-file order. Each row names the criterion and rule ids
 * that raised it.
 */
export function buildMatrix(matrix: MatrixRows, inputs: MatrixInputs): MatrixRow[] {
  const criteria = inputs.dsi?.criteria ?? [];
  const findings = inputs.compliance?.findings ?? [];
  return matrix.rows.flatMap((row) => rowFor(row, criteria, findings) ?? []);
}
