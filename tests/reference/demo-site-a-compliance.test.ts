// Demo Site A (T-12): the compliance engine, run on the pinned draft rules and what the
// seeded demo data says about the site, reproduces the mockup's R-01 to R-05 results and
// the extra T-5 demo rules R-06 to R-10 (tests/reference/demo-site-a/expected.json).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { screenCompliance } from '@/lib/compliance';
import type { AssessmentInput, RuleStatus } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { evaluateRule, type DemoInput } from './demo-site-a/evaluate';
import { factsToContext } from './demo-site-a/context';
import type { SiteFacts } from './demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const config = loadActiveConfig();
const ruleSet = config.rules.config;
const facts = readJson(join(import.meta.dirname, 'demo-site-a/facts.json')) as SiteFacts;
const input = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput & DemoInput;
const expected = readJson(join(import.meta.dirname, 'demo-site-a/expected.json')) as { rules: Record<string, RuleStatus> };

const context = factsToContext(input, facts);
const result = screenCompliance(ruleSet, context);
const statuses = Object.fromEntries(result.findings.map((f) => [f.ruleId, f.status]));

describe('Demo Site A: compliance screening', () => {
  it('reproduces the mockup results for R-01 to R-05', () => {
    const mockup = ['R-01', 'R-02', 'R-03', 'R-04', 'R-05'];
    expect(Object.fromEntries(mockup.map((id) => [id, statuses[id]]))).toEqual({
      'R-01': 'triggered',
      'R-02': 'unresolved',
      'R-03': 'not_triggered',
      'R-04': 'triggered',
      'R-05': 'not_triggered',
    });
  });

  it('gives every rule, R-06 to R-10 included, its expected result', () => {
    expect(statuses).toEqual(expected.rules);
  });

  it('agrees with the T-5 reference reading of the rules', () => {
    for (const rule of ruleSet.rules) expect(statuses[rule.id], rule.id).toBe(evaluateRule(rule, input, facts));
  });

  it('shows no verified prohibition: the one draft prohibition (R-03) is checked and not triggered', () => {
    expect(result.verifiedProhibition).toBeNull();
    expect(result.potentialRestrictions).toEqual([]);
    const prohibited = result.findings.filter((f) => f.severity === 'prohibited');
    expect(prohibited.map((f) => [f.ruleId, f.status, f.verification, f.restriction])).toEqual([
      ['R-03', 'not_triggered', 'draft', null],
    ]);
  });

  it('has three rules unresolved for missing data and no unresolved mandatory rule, since all are draft', () => {
    expect(result.findings.filter((f) => f.status === 'unresolved').map((f) => f.ruleId)).toEqual(['R-02', 'R-09', 'R-10']);
    expect(result.unresolvedMandatory).toEqual([]);
  });

  it('explains R-10 by the missing geology layer and R-02 / R-09 by attributes not yet assigned', () => {
    const keys = (id: string) => result.findings.find((f) => f.ruleId === id)!.evidence.map((e) => e.key);
    expect(keys('R-10')).toContain('compliance.evidence.layer.unavailable');
    expect(keys('R-02')).toContain('compliance.evidence.layer.attribute_unknown');
    expect(keys('R-09')).toContain('compliance.evidence.layer.attribute_unknown');
  });

  it('traces every finding to its rule id and source document in the pinned rule set', () => {
    expect(result.findings.map((f) => f.ruleId)).toEqual(ruleSet.rules.map((r) => r.id));
    for (const f of result.findings) {
      const rule = ruleSet.rules.find((r) => r.id === f.ruleId)!;
      expect(f.source.document).toBe(rule.source.document);
      expect(f.source.version).toBe(rule.source.version);
      expect(f.authority).toEqual(rule.agencies);
      expect(f.verification).toBe('draft');
    }
  });
});
