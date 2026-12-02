// The schema enums must stay in step with the domain types in types/ (T-3).
import { describe, expectTypeOf, it } from 'vitest';
import type { CriterionCategory, DevelopmentType, MatrixIssueType, Severity, VersionRef, VulnerabilityComponentId } from '@/types';
import type {
  ActiveConfig,
  CRITERION_CATEGORIES,
  DatasetPins,
  MATRIX_ISSUE_TYPES,
  Rule,
  SEVERITIES,
  VULNERABILITY_COMPONENTS,
} from '@/lib/config';

describe('config schema enums match types/', () => {
  it('lists every value of each domain union', () => {
    expectTypeOf<(typeof CRITERION_CATEGORIES)[number]>().toEqualTypeOf<CriterionCategory>();
    expectTypeOf<(typeof SEVERITIES)[number]>().toEqualTypeOf<Severity>();
    expectTypeOf<(typeof MATRIX_ISSUE_TYPES)[number]>().toEqualTypeOf<MatrixIssueType>();
    expectTypeOf<(typeof VULNERABILITY_COMPONENTS)[number]>().toEqualTypeOf<VulnerabilityComponentId>();
    expectTypeOf<Rule['developmentTypes'][number]>().toEqualTypeOf<DevelopmentType>();
  });

  it('returns refs ready for Provenance and pins in the T-2 shape', () => {
    expectTypeOf<ActiveConfig['rules']['ref']>().toEqualTypeOf<VersionRef>();
    // T-2: `export type DatasetPins = Readonly<Record<string, string>>` (lib/geo/queries/pins.ts).
    expectTypeOf<DatasetPins>().toEqualTypeOf<Readonly<Record<string, string>>>();
    expectTypeOf<ActiveConfig['datasets']>().toEqualTypeOf<Readonly<Record<string, string>>>();
  });
});
