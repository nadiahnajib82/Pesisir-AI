// Formula registry for the calculated CVI path (ARCHITECTURE.md §8.2; brief §6; T-9).
//
// A component's formula is looked up here by the id its methodology file gives. It runs
// only when BOTH the methodology marks the component's formula `verified` AND the entry
// below is `verified`: flipping the config alone cannot switch on code that nobody has
// checked against the source, and checked code stays off until the methodology agrees.
//
// Only the recorded physical formula is registered. No CVIb, CVIs or combined NCVI formula
// is inferred from it (brief §6): those ids stay `null` in config until the methodology
// defines them, and a new entry is added here in a reviewed pull request.

import type { VerificationStatus, VulnerabilityComponentId } from '@/types';

export interface FormulaEvaluation {
  /** `null` when the formula has no defined result for these scores (e.g. no parameters). */
  value: number | null;
  /** The expression as evaluated, for the breakdown, e.g. `√((5 × 3 × 1) ÷ 3)`. */
  expression: string;
}

export interface CviFormula {
  id: string;
  component: VulnerabilityComponentId;
  /** Whether this implementation has been checked against the source document. */
  status: VerificationStatus;
  /** Symbolic form shown in the breakdown when the formula does not run. */
  symbolic: string;
  /**
   * Evaluates the formula on the scores of every configured parameter, in config order.
   * Called only with a complete set of scores: partial inputs are never passed in, because
   * no verified method defines a rule for them yet.
   */
  evaluate(scores: readonly number[]): FormulaEvaluation;
}

export type FormulaRegistry = Readonly<Record<string, CviFormula>>;

const fmt = (n: number): string => String(n);

/**
 * `CVIp = sqrt(product(fi) / n)`, as recorded in brief §6. Held as **draft** until it is
 * checked against RFZPPN-2 (T-21); while draft it never produces a result.
 */
export const PHYSICAL_RFZPPN2: CviFormula = {
  id: 'cvi.physical.rfzppn2',
  component: 'CVIp',
  status: 'draft',
  symbolic: '√((f1 × … × fn) ÷ n)',
  evaluate(scores) {
    const n = scores.length;
    const expression = `√((${scores.map(fmt).join(' × ')}) ÷ ${n})`;
    if (n === 0) return { value: null, expression };
    const product = scores.reduce((p, s) => p * s, 1);
    const value = Math.sqrt(product / n);
    return { value: Number.isFinite(value) ? value : null, expression };
  },
};

/** Every formula the engine knows, by id. */
export const FORMULA_REGISTRY: FormulaRegistry = Object.freeze({
  [PHYSICAL_RFZPPN2.id]: PHYSICAL_RFZPPN2,
});
