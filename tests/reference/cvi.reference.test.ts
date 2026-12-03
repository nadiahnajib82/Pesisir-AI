// CVI / NCVI reference scenarios (T-9). Runs every case in tests/reference/cvi/verified/
// (from T-21) plus the examples that prove the harness works. See tests/reference/README.md.
//
// Scenarios run with the real formula registry: a verified case that expects a component
// value fails until the registered formula is itself marked verified (lib/cvi/formulas.ts).
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateCvi } from '@/lib/cvi';
import { configText } from '@/lib/config';
import { publishedNcvi } from '@/lib/ncvi';
import type { VulnerabilityResult } from '@/types';
import { CviReferenceScenarioSchema, engineInputs, loadScenarios, type LoadedScenario } from './cvi/scenario';

const DIR = join(import.meta.dirname, 'cvi');
const examples = loadScenarios(join(DIR, 'examples'));
const verified = loadScenarios(join(DIR, 'verified'));

function close(actual: number | null, expected: number | null, halfStep: number, what: string): void {
  if (expected === null) {
    expect(actual, what).toBeNull();
    return;
  }
  expect(actual, what).not.toBeNull();
  expect(Math.abs(actual! - expected), what).toBeLessThanOrEqual(halfStep);
}

function checkClass(result: VulnerabilityResult, level: number | null, s: LoadedScenario['scenario']): void {
  if (level === null) {
    expect(result.classLabel, 'class').toBeNull();
    return;
  }
  const cls = s.methodology.classification?.classes.find((c) => c.level === level);
  expect(cls, `class level ${level} is configured`).toBeDefined();
  expect(result.classLabel, 'class').toEqual(configText(cls!.label));
}

function run({ scenario: s }: LoadedScenario): void {
  const { method, context } = engineInputs(s);
  const halfStep = 0.5 * 10 ** -(s.expected.decimals ?? 2);

  const pub = s.expected.published;
  if (pub) {
    const r = publishedNcvi(method, context);
    expect(r.source).toBe('published');
    close(r.index, pub.index, halfStep, 'published index');
    checkClass(r, pub.classLevel, s);
  }

  const calc = s.expected.calculated;
  if (calc) {
    const r = calculateCvi(method, context);
    expect(r.source).toBe('calculated');
    expect(r.spatialUnit.scale).toBe('site');
    close(r.index, calc.index, halfStep, 'calculated index');
    checkClass(r, calc.classLevel, s);
    for (const exp of calc.components) {
      const got = r.components.find((c) => c.component === exp.component);
      expect(got, exp.component).toBeDefined();
      close(got!.value, exp.value, halfStep, `${exp.component} value`);
      expect(Object.fromEntries(got!.parameters.map((p) => [p.id, p.score])), `${exp.component} parameters`).toEqual(exp.parameters);
      expect(got!.missing, `${exp.component} missing`).toEqual(exp.missing);
    }
  }
}

describe('CVI / NCVI reference scenarios', () => {
  it('has examples for both paths so the harness is exercised', () => {
    expect(examples.some((l) => l.scenario.expected.published)).toBe(true);
    expect(examples.some((l) => l.scenario.expected.calculated)).toBe(true);
  });

  it('keeps examples and verified cases apart', () => {
    for (const { file, scenario } of examples) expect(scenario.status, file).toBe('example');
    for (const { file, scenario } of verified) expect(scenario.status, file).toBe('verified');
  });

  it('rejects a verified case without a source and reviewer', () => {
    const [first] = examples;
    const bad = { ...first!.scenario, status: 'verified', source: null, reviewer: null, reviewedOn: null };
    expect(CviReferenceScenarioSchema.safeParse(bad).success).toBe(false);
  });

  it('fails when an expected figure is wrong', () => {
    const pub = examples.find((l) => l.scenario.expected.published)!;
    const wrong = structuredClone(pub);
    wrong.scenario.expected.published!.index = 0;
    expect(() => run(wrong)).toThrow();
  });

  describe.each(examples.map((l) => [l.scenario.id, l] as const))('example %s', (_id, loaded) => {
    it('matches its expected result', () => run(loaded));
  });

  // Empty until T-21 delivers verified cases; each file then becomes a test here.
  describe.each(verified.map((l) => [l.scenario.id, l] as const))('verified %s', (_id, loaded) => {
    it('matches its expected result', () => run(loaded));
  });
});
