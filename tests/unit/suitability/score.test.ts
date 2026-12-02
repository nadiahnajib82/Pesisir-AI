// DSI scoring core (T-10; ARCHITECTURE.md §8.3; brief §8). Weights here are test fixtures.
import { describe, expect, it } from 'vitest';
import { configText } from '@/lib/config';
import { DSI_MESSAGE_KEYS, DsiInputError, OUTCOME_MULTIPLIERS, classify, scoreDsi } from '@/lib/suitability';
import type { DsiScoringConfig } from '@/lib/suitability';
import { config, criterion, evaluation, mockupConfig, mockupEvaluations } from './fixtures';

type Bands = NonNullable<DsiScoringConfig['bands']>;
const verifiedBands = (minimumCoveragePct: number | null, status: Bands['status'] = 'verified'): Bands => ({
  status,
  minimumCoveragePct,
  bands: [
    { min: null, max: 40, outcome: 'significant_constraints' },
    { min: 40, max: 70, outcome: 'conditionally_suitable' },
    { min: 70, max: null, outcome: 'potentially_suitable' },
  ],
});

describe('mockup scenario (Demo Site A figures)', () => {
  const r = scoreDsi(mockupConfig(), mockupEvaluations());

  it('gives DSI 42.5 ÷ 75 = 56.7 % and coverage 75 ÷ 95 = 78.9 %, preliminary', () => {
    expect(r.value.kind).toBe('score');
    if (r.value.kind !== 'score') return;
    expect(r.value.dsiPct).toBeCloseTo((100 * 42.5) / 75, 10);
    expect(r.value.dsiPct.toFixed(1)).toBe('56.7');
    expect(r.value.coveragePct).toBeCloseTo((100 * 75) / 95, 10);
    expect(r.value.coveragePct.toFixed(1)).toBe('78.9');
    expect(r.value.preliminary).toBe(true);
  });

  it('sums the weighted contributions to 42.5 over 75 scored weight', () => {
    const scored = r.criteria.filter((c) => c.multiplier !== null);
    expect(scored.reduce((s, c) => s + c.weight, 0)).toBe(75);
    expect(scored.reduce((s, c) => s + (c.weightedContribution ?? 0), 0)).toBe(42.5);
  });

  it('counts 6 assessed, 2 insufficient, 1 not applicable, 0 unknown applicability', () => {
    expect(r.counts).toEqual({ assessed: 6, unknown: 2, notApplicable: 1, unknownApplicability: 0 });
  });

  it('lists the two criteria with missing information', () => {
    expect(r.missingInformation.map((m) => m.params?.criterionId)).toEqual(['hazard-exposure', 'geological-stability']);
    expect(r.missingInformation.every((m) => m.key === DSI_MESSAGE_KEYS.missingOutcome)).toBe(true);
  });

  it('keeps config order and carries name, agency and action from config as Msg', () => {
    expect(r.criteria.map((c) => c.criterionId)[0]).toBe('coastal-vulnerability');
    expect(r.criteria[0]!.name).toEqual(configText({ en: 'coastal-vulnerability', ms: 'coastal-vulnerability (BM)' }));
    expect(r.criteria[0]!.reviewingAgency).toBe('Test agency');
    expect(r.criteria[0]!.recommendedAction).toEqual(configText({ en: 'Act', ms: 'Act (BM)' }));
  });

  it('has no class label without validated bands', () => {
    expect(r.classLabel).toBeNull();
  });
});

describe('multipliers (brief §8)', () => {
  it('meets 1, conditional 0.5, does not meet 0', () => {
    expect(OUTCOME_MULTIPLIERS).toEqual({ meets: 1, conditional: 0.5, does_not_meet: 0 });
    const r = scoreDsi(config([criterion('a', 10), criterion('b', 10), criterion('c', 10)]), [
      evaluation('a', 'meets'),
      evaluation('b', 'conditional'),
      evaluation('c', 'does_not_meet'),
    ]);
    expect(r.criteria.map((c) => c.multiplier)).toEqual([1, 0.5, 0]);
    expect(r.criteria.map((c) => c.weightedContribution)).toEqual([10, 5, 0]);
    expect(r.value).toEqual({ kind: 'score', dsiPct: 50, coveragePct: 100, preliminary: false });
  });

  it('uses the weights from config, not equal weights', () => {
    const r = scoreDsi(config([criterion('a', 30), criterion('b', 10)]), [evaluation('a', 'meets'), evaluation('b', 'does_not_meet')]);
    expect(r.value).toMatchObject({ kind: 'score', dsiPct: 75 });
  });
});

describe('insufficient information', () => {
  it('never gets multiplier 0 and is left out of the DSI', () => {
    const r = scoreDsi(config([criterion('a', 10), criterion('b', 10)]), [evaluation('a', 'meets'), evaluation('b', 'insufficient_information')]);
    expect(r.criteria[1]!.multiplier).toBeNull();
    expect(r.criteria[1]!.weightedContribution).toBeNull();
    // Scored as 0 it would give 50 %; left out it gives 100 %.
    expect(r.value).toMatchObject({ kind: 'score', dsiPct: 100 });
  });

  it('stays in the coverage denominator and makes the score preliminary', () => {
    const r = scoreDsi(config([criterion('a', 30), criterion('b', 10)]), [evaluation('a', 'meets'), evaluation('b', 'insufficient_information')]);
    expect(r.value).toEqual({ kind: 'score', dsiPct: 100, coveragePct: 75, preliminary: true });
  });
});

describe('not applicable', () => {
  it('is excluded from both DSI and coverage', () => {
    const r = scoreDsi(config([criterion('a', 10), criterion('b', 10), criterion('c', 50)]), [
      evaluation('a', 'meets'),
      evaluation('b', 'does_not_meet'),
      evaluation('c', 'not_applicable'),
    ]);
    expect(r.value).toEqual({ kind: 'score', dsiPct: 50, coveragePct: 100, preliminary: false });
    expect(r.criteria[2]!.multiplier).toBeNull();
    expect(r.counts.notApplicable).toBe(1);
  });
});

describe('unknown applicability', () => {
  const cfg = config([criterion('a', 30), criterion('b', 10)]);

  it('is counted and flagged separately, never as not applicable', () => {
    const r = scoreDsi(cfg, [evaluation('a', 'meets'), evaluation('b', 'insufficient_information', 'unknown')]);
    expect(r.counts).toEqual({ assessed: 1, unknown: 0, notApplicable: 0, unknownApplicability: 1 });
    expect(r.missingInformation).toEqual([
      { key: DSI_MESSAGE_KEYS.missingApplicability, params: { criterionId: 'b', en: 'b', ms: 'b (BM)' } },
    ]);
  });

  it('is not scored but stays in the coverage denominator', () => {
    const r = scoreDsi(cfg, [evaluation('a', 'meets'), evaluation('b', 'insufficient_information', 'unknown')]);
    expect(r.value).toEqual({ kind: 'score', dsiPct: 100, coveragePct: 75, preliminary: true });
  });

  it('when every criterion is unknown gives insufficient information, not "no applicable criteria"', () => {
    const r = scoreDsi(cfg, [evaluation('a', 'insufficient_information', 'unknown'), evaluation('b', 'insufficient_information', 'unknown')]);
    expect(r.value).toEqual({ kind: 'insufficient_information' });
  });

  it('is assumed for a configured criterion with no evaluation', () => {
    const r = scoreDsi(cfg, [evaluation('a', 'meets')]);
    expect(r.criteria[1]).toMatchObject({ applicability: 'unknown', outcome: 'insufficient_information', multiplier: null });
    expect(r.criteria[1]!.evidence).toEqual([{ key: DSI_MESSAGE_KEYS.notEvaluated }]);
    expect(r.counts.unknownApplicability).toBe(1);
    expect(r.value).toMatchObject({ kind: 'score', preliminary: true, coveragePct: 75 });
  });
});

describe('zero denominators', () => {
  it('scored weight 0 (DSI denominator) → insufficient information, never 0 %', () => {
    const r = scoreDsi(config([criterion('a', 10), criterion('b', 10)]), [
      evaluation('a', 'insufficient_information'),
      evaluation('b', 'insufficient_information'),
    ]);
    expect(r.value).toEqual({ kind: 'insufficient_information' });
    expect(r.counts.unknown).toBe(2);
  });

  it('scored criteria that all weigh 0 → insufficient information, not NaN', () => {
    const r = scoreDsi(config([criterion('a', 0), criterion('b', 10)]), [evaluation('a', 'meets'), evaluation('b', 'insufficient_information')]);
    expect(r.value).toEqual({ kind: 'insufficient_information' });
  });

  it('applicable weight 0 (coverage denominator) → insufficient information, not NaN', () => {
    const r = scoreDsi(config([criterion('a', 0), criterion('b', 0)]), [evaluation('a', 'meets'), evaluation('b', 'does_not_meet')]);
    expect(r.value).toEqual({ kind: 'insufficient_information' });
  });

  it('no applicable criteria → no DSI and no coverage', () => {
    const r = scoreDsi(config([criterion('a', 10), criterion('b', 10)]), [evaluation('a', 'not_applicable'), evaluation('b', 'not_applicable')]);
    expect(r.value).toEqual({ kind: 'no_applicable_criteria' });
    expect(r.missingInformation).toEqual([]);
  });

  it('empty config (the current draft placeholder) → no applicable criteria', () => {
    const r = scoreDsi(config([]), []);
    expect(r.value).toEqual({ kind: 'no_applicable_criteria' });
    expect(r.criteria).toEqual([]);
  });
});

describe('preliminary', () => {
  it('is false only at full coverage', () => {
    const full = scoreDsi(config([criterion('a', 0.1), criterion('b', 0.2)]), [evaluation('a', 'meets'), evaluation('b', 'meets')]);
    expect(full.value).toMatchObject({ kind: 'score', preliminary: false });
  });

  it('is true even when the gap is too small to show after rounding', () => {
    const r = scoreDsi(config([criterion('a', 1000), criterion('b', 1e-9)]), [evaluation('a', 'meets'), evaluation('b', 'insufficient_information')]);
    expect(r.value).toMatchObject({ kind: 'score', preliminary: true });
  });
});

describe('class label', () => {
  const score = (dsiPct: number, coveragePct: number) => ({ kind: 'score' as const, dsiPct, coveragePct, preliminary: coveragePct < 100 });

  it('stays null when bands are null, draft, or have no minimum coverage', () => {
    expect(classify(null, score(80, 100))).toBeNull();
    expect(classify(verifiedBands(50, 'draft'), score(80, 100))).toBeNull();
    expect(classify(verifiedBands(null), score(80, 100))).toBeNull();
  });

  it('stays null below the minimum coverage', () => {
    expect(classify(verifiedBands(80), score(80, 79.9))).toBeNull();
  });

  it('stays null without a score', () => {
    expect(classify(verifiedBands(0), { kind: 'insufficient_information' })).toBeNull();
    expect(classify(verifiedBands(0), { kind: 'no_applicable_criteria' })).toBeNull();
  });

  it('uses the configured band [min, max) once verified and coverage is met', () => {
    expect(classify(verifiedBands(80), score(39.9, 80))).toEqual({ key: 'screening.outcome.significant_constraints' });
    expect(classify(verifiedBands(80), score(40, 80))).toEqual({ key: 'screening.outcome.conditionally_suitable' });
    expect(classify(verifiedBands(80), score(100, 100))).toEqual({ key: 'screening.outcome.potentially_suitable' });
  });

  it('stays null when the score falls outside every configured band', () => {
    const gap: Bands = { status: 'verified', minimumCoveragePct: 0, bands: [{ min: 50, max: 60, outcome: 'conditionally_suitable' }] };
    expect(classify(gap, score(70, 100))).toBeNull();
  });

  it('is applied by scoreDsi', () => {
    expect(scoreDsi(mockupConfig(verifiedBands(75)), mockupEvaluations()).classLabel).toEqual({ key: 'screening.outcome.conditionally_suitable' });
    expect(scoreDsi(mockupConfig(verifiedBands(80)), mockupEvaluations()).classLabel).toBeNull();
  });
});

describe('input errors', () => {
  const cfg = config([criterion('a', 10)]);

  it('rejects a criterion not in the config', () => {
    expect(() => scoreDsi(cfg, [evaluation('zzz', 'meets')])).toThrow(DsiInputError);
  });

  it('rejects a criterion evaluated twice', () => {
    expect(() => scoreDsi(cfg, [evaluation('a', 'meets'), evaluation('a', 'meets')])).toThrow(/more than once/);
  });

  it.each([
    ['no', 'meets'],
    ['yes', 'not_applicable'],
    ['unknown', 'not_applicable'],
    ['unknown', 'meets'],
    ['unknown', 'does_not_meet'],
  ] as const)('rejects applicability "%s" with outcome "%s"', (a, o) => {
    expect(() => scoreDsi(cfg, [evaluation('a', o, a)])).toThrow(DsiInputError);
  });
});
