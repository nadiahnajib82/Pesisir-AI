// Module 2: Development Suitability Index (ARCHITECTURE.md §7, §8.3; brief §8; T-10, T-11).

import type { Msg, Tri } from './shared';

/**
 * - `meets` / `conditional` / `does_not_meet` are scored with multipliers 1 / 0.5 / 0.
 * - `insufficient_information` is NOT scored but stays in the coverage denominator.
 * - `not_applicable` is excluded from both.
 */
export type CriterionOutcome =
  | 'meets'
  | 'conditional'
  | 'does_not_meet'
  | 'insufficient_information'
  | 'not_applicable';

export type CriterionCategory =
  | 'statutory'
  | 'policy'
  | 'guideline'
  | 'professional'
  | 'pesisirai';

export type Multiplier = 1 | 0.5 | 0;

export interface CriterionResult {
  criterionId: string;
  name: Msg;
  category: CriterionCategory;
  /** `unknown` is flagged separately and never treated as not applicable. */
  applicability: Tri;
  outcome: CriterionOutcome;
  /** From config; never hardcoded. */
  weight: number;
  /** `null` unless the outcome is scored. */
  multiplier: Multiplier | null;
  weightedContribution: number | null;
  evidence: Msg[];
  reviewingAgency?: string;
  recommendedAction?: Msg;
}

export type DsiValue =
  | { kind: 'score'; dsiPct: number; coveragePct: number; preliminary: boolean }
  /** Applicable criteria exist but none could be scored. Never 0%. */
  | { kind: 'insufficient_information' }
  /** Nothing applies: no DSI and no coverage. */
  | { kind: 'no_applicable_criteria' };

export interface DsiCounts {
  assessed: number;
  unknown: number;
  notApplicable: number;
  unknownApplicability: number;
}

export interface DsiResult {
  value: DsiValue;
  counts: DsiCounts;
  criteria: CriterionResult[];
  missingInformation: Msg[];
  /** `null` until validated bands exist in config. */
  classLabel: Msg | null;
}
