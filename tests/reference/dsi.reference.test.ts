// DSI reference scenarios (T-10). Runs every case in tests/reference/dsi/verified/ (from
// T-21) plus the examples that prove the harness works. See tests/reference/README.md.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scoreDsi } from '@/lib/suitability';
import { DsiReferenceScenarioSchema, loadScenarios, type LoadedScenario } from './dsi/scenario';

const DIR = join(import.meta.dirname, 'dsi');
const examples = loadScenarios(join(DIR, 'examples'));
const verified = loadScenarios(join(DIR, 'verified'));

function run({ scenario: s }: LoadedScenario): void {
  const result = scoreDsi(
    { criteria: s.criteria, bands: s.bands },
    s.evaluations.map((e) => ({ ...e, evidence: [] })),
  );
  const exp = s.expected;
  const decimals = exp.decimals ?? 1;
  const halfStep = 0.5 * 10 ** -decimals;

  expect(result.value.kind).toBe(exp.value.kind);
  if (result.value.kind === 'score' && exp.value.kind === 'score') {
    expect(Math.abs(result.value.dsiPct - exp.value.dsiPct)).toBeLessThanOrEqual(halfStep);
    expect(Math.abs(result.value.coveragePct - exp.value.coveragePct)).toBeLessThanOrEqual(halfStep);
    expect(result.value.preliminary).toBe(exp.value.preliminary);
  }
  if (exp.counts) expect(result.counts).toEqual(exp.counts);
  if (exp.classOutcome !== undefined) {
    expect(result.classLabel).toEqual(exp.classOutcome === null ? null : { key: `screening.outcome.${exp.classOutcome}` });
  }
}

describe('DSI reference scenarios', () => {
  it('has at least one example so the harness is exercised', () => {
    expect(examples.length).toBeGreaterThan(0);
  });

  it('keeps examples and verified cases apart', () => {
    for (const { file, scenario } of examples) expect(scenario.status, file).toBe('example');
    for (const { file, scenario } of verified) expect(scenario.status, file).toBe('verified');
  });

  it('rejects a verified case without a source and reviewer', () => {
    const [first] = examples;
    const bad = { ...first!.scenario, status: 'verified', source: null, reviewer: null, reviewedOn: null };
    expect(DsiReferenceScenarioSchema.safeParse(bad).success).toBe(false);
  });

  describe.each(examples.map((l) => [l.scenario.id, l] as const))('example %s', (_id, loaded) => {
    it('matches its expected result', () => run(loaded));
  });

  // Empty until T-21 delivers verified cases; each file then becomes a test here.
  describe.each(verified.map((l) => [l.scenario.id, l] as const))('verified %s', (_id, loaded) => {
    it('matches its expected result', () => run(loaded));
  });
});
