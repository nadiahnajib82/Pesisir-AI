// Test fixtures only. The weights below reproduce the illustrative mockup scorecard
// (app/results/scorecard/page.tsx); they are not agreed methodology values and nothing in
// lib/ or data/ uses them.

import type { CriterionOutcome, Tri } from '@/types';
import type { CriterionEvaluation, DsiScoringConfig } from '@/lib/suitability';

type Criterion = DsiScoringConfig['criteria'][number];

export const text = (en: string) => ({ en, ms: `${en} (BM)` });

export function criterion(id: string, weight: number, extra: Partial<Criterion> = {}): Criterion {
  return { id, name: text(id), category: 'pesisirai', evaluator: 'test.evaluator', weight, ...extra };
}

export function evaluation(criterionId: string, outcome: CriterionOutcome, applicability?: Tri): CriterionEvaluation {
  const a: Tri = applicability ?? (outcome === 'not_applicable' ? 'no' : 'yes');
  return { criterionId, applicability: a, outcome, evidence: [{ key: 'test.evidence', params: { criterionId } }] };
}

export function config(criteria: Criterion[], bands: DsiScoringConfig['bands'] = null): DsiScoringConfig {
  return { criteria, bands };
}

/** The nine rows of the mockup scorecard: 42.5 ÷ 75 → DSI 56.7 %, 75 ÷ 95 → coverage 78.9 %. */
export const MOCKUP_ROWS: [id: string, weight: number, outcome: CriterionOutcome][] = [
  ['coastal-vulnerability', 20, 'conditional'],
  ['coastal-setback', 15, 'does_not_meet'],
  ['land-use-compatibility', 15, 'meets'],
  ['environmental-sensitivity', 10, 'conditional'],
  ['hazard-exposure', 10, 'insufficient_information'],
  ['biodiversity', 10, 'meets'],
  ['development-activities', 5, 'conditional'],
  ['geological-stability', 10, 'insufficient_information'],
  ['aquaculture-zone-fit', 5, 'not_applicable'],
];

export const mockupConfig = (bands: DsiScoringConfig['bands'] = null) =>
  config(
    MOCKUP_ROWS.map(([id, w]) => criterion(id, w, { reviewingAgency: 'Test agency', recommendedAction: text('Act') })),
    bands,
  );
export const mockupEvaluations = () => MOCKUP_ROWS.map(([id, , o]) => evaluation(id, o));
