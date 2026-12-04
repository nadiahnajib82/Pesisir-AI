// Decision matrix engine (T-13). Matrix rows here are test fixtures, not agreed pathways.
import { describe, expect, it } from 'vitest';

import { MatrixSchema, type Matrix } from '@/lib/config';
import { buildMatrix, criterionMatches, ruleMatches } from '@/lib/matrix';
import type { CriterionOutcome, CriterionResult, RestrictionLevel, RuleFinding, RuleStatus } from '@/types';

const text = (en: string) => ({ en, ms: `${en} (BM)` });

function matrix(rows: unknown[]): Matrix {
  return MatrixSchema.parse({ id: 'issue-actions', version: '9.9.9', status: 'draft', title: text('Test'), rows });
}

const setback = {
  issue: 'setback_conflict',
  action: text('Review layout'),
  referral: 'PBT / JPS',
  raisedBy: {
    criteria: [{ id: 'coastal_setback', outcomes: ['does_not_meet', 'conditional'] }],
    rules: [{ id: 'R-01', statuses: ['triggered'] }],
  },
};
const missing = {
  issue: 'missing_information',
  action: text('Obtain evidence'),
  referral: 'Data custodian',
  raisedBy: { criteria: [{ outcomes: ['insufficient_information'] }], rules: [{ statuses: ['unresolved'] }] },
};
const prohibition = {
  issue: 'verified_prohibition',
  action: text('Flag the restriction'),
  referral: 'Approving authority',
  raisedBy: { rules: [{ restrictions: ['verified_prohibition'] }] },
};

function criterion(criterionId: string, outcome: CriterionOutcome): CriterionResult {
  return {
    criterionId,
    name: { key: 'config.text' },
    category: 'pesisirai',
    applicability: outcome === 'not_applicable' ? 'no' : 'yes',
    outcome,
    weight: 10,
    multiplier: null,
    weightedContribution: null,
    evidence: [],
  };
}

function finding(ruleId: string, status: RuleStatus, restriction: RestrictionLevel | null = null): RuleFinding {
  return {
    ruleId,
    title: { key: 'config.text' },
    description: { key: 'config.text' },
    severity: restriction ? 'prohibited' : 'conditional',
    status,
    verification: restriction === 'verified_prohibition' ? 'verified' : 'draft',
    restriction,
    source: { document: 'Test', version: 'test' },
    authority: ['PBT'],
    evidence: [],
  };
}

describe('buildMatrix', () => {
  const m = matrix([setback, missing, prohibition]);

  it('raises a row from config, with its action, referral and the ids that raised it', () => {
    const rows = buildMatrix(m, {
      dsi: { criteria: [criterion('coastal_setback', 'does_not_meet')] },
      compliance: { findings: [finding('R-01', 'triggered')] },
    });
    expect(rows).toEqual([
      {
        issue: 'setback_conflict',
        action: { key: 'config.text', params: { en: 'Review layout', ms: 'Review layout (BM)' } },
        referral: 'PBT / JPS',
        raisedBy: { criterionIds: ['coastal_setback'], ruleIds: ['R-01'] },
      },
    ]);
  });

  it('raises a row from a criterion alone or a rule alone', () => {
    expect(buildMatrix(m, { dsi: { criteria: [criterion('coastal_setback', 'conditional')] } })[0]!.raisedBy).toEqual({
      criterionIds: ['coastal_setback'],
      ruleIds: [],
    });
    expect(buildMatrix(m, { compliance: { findings: [finding('R-01', 'triggered')] } })[0]!.raisedBy).toEqual({
      criterionIds: [],
      ruleIds: ['R-01'],
    });
  });

  it('gives no row when nothing raises it', () => {
    expect(buildMatrix(m, {})).toEqual([]);
    expect(
      buildMatrix(m, {
        dsi: { criteria: [criterion('coastal_setback', 'meets'), criterion('biodiversity', 'not_applicable')] },
        compliance: { findings: [finding('R-01', 'not_triggered'), finding('R-02', 'triggered')] },
      }),
    ).toEqual([]);
  });

  it('raises missing information from any unscored criterion and any unresolved rule', () => {
    const rows = buildMatrix(m, {
      dsi: { criteria: [criterion('hazard_exposure', 'insufficient_information'), criterion('geology', 'insufficient_information')] },
      compliance: { findings: [finding('R-02', 'unresolved'), finding('R-01', 'unresolved')] },
    });
    expect(rows.map((r) => [r.issue, r.raisedBy])).toEqual([
      ['missing_information', { criterionIds: ['hazard_exposure', 'geology'], ruleIds: ['R-02', 'R-01'] }],
    ]);
  });

  it('raises a verified prohibition only from a verified, triggered, prohibited finding', () => {
    expect(buildMatrix(m, { compliance: { findings: [finding('R-03', 'triggered', 'potential_restriction_unverified')] } })).toEqual([]);
    expect(buildMatrix(m, { compliance: { findings: [finding('R-03', 'unresolved', 'potential_restriction_unresolved')] } }).map((r) => r.issue)).toEqual(
      ['missing_information'],
    );
    const rows = buildMatrix(m, { compliance: { findings: [finding('R-03', 'triggered', 'verified_prohibition')] } });
    expect(rows.map((r) => [r.issue, r.raisedBy.ruleIds])).toEqual([['verified_prohibition', ['R-03']]]);
  });

  it('keeps matrix-file order and lists each id once', () => {
    const rows = buildMatrix(matrix([missing, setback]), {
      dsi: { criteria: [criterion('coastal_setback', 'conditional'), criterion('hazard', 'insufficient_information')] },
      compliance: { findings: [finding('R-01', 'triggered')] },
    });
    expect(rows.map((r) => r.issue)).toEqual(['missing_information', 'setback_conflict']);
    const twice = matrix([{ ...setback, raisedBy: { criteria: [{ outcomes: ['conditional'] }, { id: 'coastal_setback', outcomes: ['conditional'] }] } }]);
    expect(buildMatrix(twice, { dsi: { criteria: [criterion('coastal_setback', 'conditional')] } })[0]!.raisedBy.criterionIds).toEqual([
      'coastal_setback',
    ]);
  });

  it('returns no rows for an empty matrix file', () => {
    expect(buildMatrix(matrix([]), { compliance: { findings: [finding('R-01', 'unresolved')] } })).toEqual([]);
  });

  it('traces every row to at least one criterion id or rule id', () => {
    const rows = buildMatrix(m, {
      dsi: { criteria: [criterion('coastal_setback', 'does_not_meet'), criterion('x', 'insufficient_information')] },
      compliance: { findings: [finding('R-01', 'triggered'), finding('R-03', 'triggered', 'verified_prohibition')] },
    });
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row.raisedBy.criterionIds.length + row.raisedBy.ruleIds.length).toBeGreaterThan(0);
  });
});

describe('selectors', () => {
  it('match a criterion by id and outcome, or by outcome alone', () => {
    expect(criterionMatches({ id: 'a', outcomes: ['conditional'] }, { criterionId: 'a', outcome: 'conditional' })).toBe(true);
    expect(criterionMatches({ id: 'a', outcomes: ['conditional'] }, { criterionId: 'b', outcome: 'conditional' })).toBe(false);
    expect(criterionMatches({ outcomes: ['conditional'] }, { criterionId: 'b', outcome: 'meets' })).toBe(false);
  });

  it('never match a rule that was not triggered', () => {
    expect(ruleMatches({ restrictions: ['verified_prohibition'] }, { ruleId: 'R', status: 'not_triggered', restriction: 'verified_prohibition' })).toBe(false);
    expect(ruleMatches({ statuses: ['triggered'] }, { ruleId: 'R', status: 'not_triggered', restriction: null })).toBe(false);
  });

  it('need every given field to match', () => {
    const s = { id: 'R', statuses: ['triggered' as const], restrictions: ['verified_prohibition' as const] };
    expect(ruleMatches(s, { ruleId: 'R', status: 'triggered', restriction: 'verified_prohibition' })).toBe(true);
    expect(ruleMatches(s, { ruleId: 'R', status: 'triggered', restriction: null })).toBe(false);
    expect(ruleMatches(s, { ruleId: 'Q', status: 'triggered', restriction: 'verified_prohibition' })).toBe(false);
  });
});
