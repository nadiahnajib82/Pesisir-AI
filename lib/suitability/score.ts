// DSI and coverage (ARCHITECTURE.md §8.3; brief §8; T-10). Pure: no database, network,
// clock or React. Weights and bands come only from the DSI config passed in.

import type {
  CriterionCategory,
  CriterionOutcome,
  CriterionResult,
  DsiCounts,
  DsiResult,
  DsiValue,
  Msg,
  Multiplier,
  Tri,
} from '@/types';
import { configText, type DsiConfig } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';

/**
 * Outcome multipliers fixed by brief §8 ("Meets 1.0 · Conditional 0.5 · Does not meet 0.0").
 * They define what each outcome means, not a tunable weight, so they live here rather than
 * in config. `insufficient_information` and `not_applicable` are deliberately absent: they
 * are never scored, so they can never receive a 0 multiplier.
 */
export const OUTCOME_MULTIPLIERS = {
  meets: 1,
  conditional: 0.5,
  does_not_meet: 0,
} as const satisfies Partial<Record<CriterionOutcome, Multiplier>>;

type ScoredOutcome = keyof typeof OUTCOME_MULTIPLIERS;

function isScored(outcome: CriterionOutcome): outcome is ScoredOutcome {
  return Object.hasOwn(OUTCOME_MULTIPLIERS, outcome);
}

/** What an evaluator (T-11) reports for one criterion. Weight, name and category come from config. */
export interface CriterionEvaluation {
  criterionId: string;
  applicability: Tri;
  outcome: CriterionOutcome;
  evidence: Msg[];
}

/** Only the parts of the DSI config the scoring core reads. */
export type DsiScoringConfig = Pick<DsiConfig, 'criteria' | 'bands'>;

/** The evaluations do not fit the config, or contradict themselves. A programming error in T-11/T-14. */
export class DsiInputError extends Error {
  readonly criterionId: string;

  constructor(criterionId: string, problem: string) {
    super(`DSI criterion "${criterionId}": ${problem}`);
    this.name = 'DsiInputError';
    this.criterionId = criterionId;
  }
}

/** Message keys produced here. Rendered by messages/{en,ms}.json (T-17). */
export const DSI_MESSAGE_KEYS = {
  notEvaluated: 'dsi.evidence.not_evaluated',
  missingOutcome: 'dsi.missing.insufficient_information',
  missingApplicability: 'dsi.missing.unknown_applicability',
} as const;

/**
 * Allowed applicability/outcome pairs:
 * - `yes` with a scored outcome or `insufficient_information`
 * - `no` only with `not_applicable`
 * - `unknown` only with `insufficient_information`: we cannot score what may not apply,
 *   and we must not treat it as not applicable either.
 */
function checkConsistent(e: CriterionEvaluation): void {
  const { applicability: a, outcome: o } = e;
  if (a === 'no' && o !== 'not_applicable') {
    throw new DsiInputError(e.criterionId, `applicability "no" requires outcome "not_applicable", got "${o}"`);
  }
  if (o === 'not_applicable' && a !== 'no') {
    throw new DsiInputError(e.criterionId, `outcome "not_applicable" requires applicability "no", got "${a}"`);
  }
  if (a === 'unknown' && o !== 'insufficient_information') {
    throw new DsiInputError(e.criterionId, `applicability "unknown" requires outcome "insufficient_information", got "${o}"`);
  }
}

function nameParams(c: DsiScoringConfig['criteria'][number]): Msg['params'] {
  return { criterionId: c.id, en: c.name.en, ms: c.name.ms };
}

/**
 * Score the DSI from evaluator outcomes.
 *
 * - DSI (%)      = 100 × Σ(Wi × Ri) / Σ(Wi)               over scored criteria
 * - Coverage (%) = 100 × Σ(Wi | scored) / Σ(Wi | applicable)
 *
 * "Scored" means applicability `yes` and outcome meets / conditional / does not meet.
 * "Applicable" means everything except `not_applicable`: scored criteria, criteria with
 * insufficient information, and criteria whose applicability is unknown (counted and
 * flagged separately, never treated as not applicable).
 *
 * A configured criterion with no evaluation is reported as unknown applicability with
 * insufficient information, so a missing evaluator can never raise the score.
 */
export function scoreDsi(config: DsiScoringConfig, evaluations: readonly CriterionEvaluation[]): DsiResult {
  const byId = new Map<string, CriterionEvaluation>();
  const configured = new Set(config.criteria.map((c) => c.id));
  for (const e of evaluations) {
    if (!configured.has(e.criterionId)) throw new DsiInputError(e.criterionId, 'not in the DSI config');
    if (byId.has(e.criterionId)) throw new DsiInputError(e.criterionId, 'evaluated more than once');
    checkConsistent(e);
    byId.set(e.criterionId, e);
  }

  const counts: DsiCounts = { assessed: 0, unknown: 0, notApplicable: 0, unknownApplicability: 0 };
  const missingInformation: Msg[] = [];
  let scoredWeight = 0;
  let weightedSum = 0;
  let applicableWeight = 0;
  let applicableCount = 0;

  const criteria: CriterionResult[] = config.criteria.map((c) => {
    const e: CriterionEvaluation = byId.get(c.id) ?? {
      criterionId: c.id,
      applicability: 'unknown',
      outcome: 'insufficient_information',
      evidence: [msg(DSI_MESSAGE_KEYS.notEvaluated)],
    };

    let multiplier: Multiplier | null = null;
    let weightedContribution: number | null = null;

    if (e.outcome === 'not_applicable') {
      counts.notApplicable += 1;
    } else {
      applicableCount += 1;
      applicableWeight += c.weight;
      if (isScored(e.outcome)) {
        counts.assessed += 1;
        multiplier = OUTCOME_MULTIPLIERS[e.outcome];
        weightedContribution = c.weight * multiplier;
        scoredWeight += c.weight;
        weightedSum += weightedContribution;
      } else if (e.applicability === 'unknown') {
        counts.unknownApplicability += 1;
        missingInformation.push(msg(DSI_MESSAGE_KEYS.missingApplicability, nameParams(c)));
      } else {
        counts.unknown += 1;
        missingInformation.push(msg(DSI_MESSAGE_KEYS.missingOutcome, nameParams(c)));
      }
    }

    const result: CriterionResult = {
      criterionId: c.id,
      name: configText(c.name),
      category: c.category satisfies CriterionCategory,
      applicability: e.applicability,
      outcome: e.outcome,
      weight: c.weight,
      multiplier,
      weightedContribution,
      evidence: e.evidence,
    };
    if (c.reviewingAgency !== undefined) result.reviewingAgency = c.reviewingAgency;
    if (c.recommendedAction !== undefined) result.recommendedAction = configText(c.recommendedAction);
    return result;
  });

  let value: DsiValue;
  if (applicableCount === 0) {
    // Nothing applies (all not applicable, or no criteria configured): no DSI, no coverage.
    value = { kind: 'no_applicable_criteria' };
  } else if (scoredWeight === 0) {
    // Zero scored weight: nothing could be scored, or every scored criterion weighs 0.
    // Covers both zero denominators: DSI's Σ(Wi | scored) and, when every applicable weight
    // is zero, coverage's Σ(Wi | applicable). Never reported as 0%.
    value = { kind: 'insufficient_information' };
  } else {
    value = {
      kind: 'score',
      dsiPct: (100 * weightedSum) / scoredWeight,
      coveragePct: (100 * scoredWeight) / applicableWeight,
      // Compared on weights, not on the rounded percentage, so float error cannot hide a gap.
      preliminary: scoredWeight < applicableWeight,
    };
  }

  return { value, counts, criteria, missingInformation, classLabel: classify(config.bands, value) };
}

/** Message key for a screening class label, e.g. `screening.outcome.conditionally_suitable`. */
export const SCREENING_OUTCOME_KEY_PREFIX = 'screening.outcome';

/**
 * A class label only when the bands are verified, a minimum coverage is configured and met,
 * and the score falls in a band [min, max). Otherwise `null`: no band is ever invented.
 */
export function classify(bands: DsiScoringConfig['bands'], value: DsiValue): Msg | null {
  if (bands === null || bands.status !== 'verified' || bands.minimumCoveragePct === null) return null;
  if (value.kind !== 'score' || value.coveragePct < bands.minimumCoveragePct) return null;
  const { dsiPct } = value;
  const band = bands.bands.find((b) => (b.min === null || dsiPct >= b.min) && (b.max === null || dsiPct < b.max));
  return band ? msg(`${SCREENING_OUTCOME_KEY_PREFIX}.${band.outcome}`) : null;
}
