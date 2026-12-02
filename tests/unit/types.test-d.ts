// Type-level checks for the domain types (run by `vitest` typecheck).
import { describe, expectTypeOf, it } from 'vitest';
import {
  DEVELOPMENT_TYPES,
  type AssessmentResult,
  type ChecklistItem,
  type CriterionResult,
  type DevelopmentType,
  type DsiValue,
  type LayerStatus,
  type MatrixRow,
  type Msg,
  type Tri,
  type VulnerabilityParameter,
} from '@/types';

describe('domain types', () => {
  it('keeps unknown as its own value', () => {
    expectTypeOf<Tri>().toEqualTypeOf<'yes' | 'no' | 'unknown'>();
    expectTypeOf<LayerStatus>().toEqualTypeOf<'intersects' | 'clear' | 'unavailable'>();
  });

  it('never forces missing data to a number', () => {
    expectTypeOf<VulnerabilityParameter['score']>().toEqualTypeOf<number | null>();
    expectTypeOf<CriterionResult['multiplier']>().toEqualTypeOf<1 | 0.5 | 0 | null>();
  });

  it('has a DSI value with non-numeric outcomes', () => {
    expectTypeOf<Extract<DsiValue, { kind: 'insufficient_information' }>>().not.toHaveProperty('dsiPct');
    expectTypeOf<Extract<DsiValue, { kind: 'no_applicable_criteria' }>>().not.toHaveProperty('coveragePct');
  });

  it('uses Msg, not strings, for engine text', () => {
    expectTypeOf<CriterionResult['evidence']>().toEqualTypeOf<Msg[]>();
    expectTypeOf<ChecklistItem['title']>().toEqualTypeOf<Msg>();
    expectTypeOf<MatrixRow['action']>().toEqualTypeOf<Msg>();
  });

  it('traces checklist items and matrix rows to their source', () => {
    expectTypeOf<ChecklistItem['ruleId']>().toBeString();
    expectTypeOf<MatrixRow['raisedBy']>().toEqualTypeOf<{ criterionIds: string[]; ruleIds: string[] }>();
  });

  it('records dataset versions in provenance', () => {
    expectTypeOf<AssessmentResult['provenance']['datasets'][number]>().toHaveProperty('version');
    expectTypeOf<AssessmentResult['provenance']['datasets'][number]>().toHaveProperty('isDemo');
  });

  it('lists the seven development types', () => {
    expectTypeOf<(typeof DEVELOPMENT_TYPES)[number]>().toEqualTypeOf<DevelopmentType>();
    expectTypeOf<DevelopmentType>().toEqualTypeOf<
      'residential' | 'commercial' | 'industrial' | 'tourism' | 'infrastructure' | 'aquaculture' | 'reclamation'
    >();
  });
});
