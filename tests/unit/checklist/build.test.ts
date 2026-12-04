// Submission checklist engine (T-13). Rule values here are test fixtures, not agreed rules.
import { describe, expect, it } from 'vitest';

import { RuleSchema, type Rule } from '@/lib/config';
import { buildChecklist, ChecklistInputError, checklistCounts, groupOf, CHECKLIST_GROUPS } from '@/lib/checklist';
import { SEVERITIES } from '@/lib/config';
import type { RuleFinding, RuleStatus, VerificationStatus } from '@/types';

const text = (en: string) => ({ en, ms: `${en} (BM)` });

function rule(over: Partial<Rule> = {}): Rule {
  return RuleSchema.parse({
    id: 'T-1',
    title: text('Test rule'),
    jurisdiction: { level: 'state', states: ['Negeri Demo'] },
    developmentTypes: ['tourism'],
    triggers: [{ kind: 'activity', activity: 'dredging' }],
    triggerLabel: text('dredging proposed'),
    requiredDocuments: [
      { id: 'doc_a', title: text('Study A'), agency: 'JPS' },
      { id: 'doc_b', title: text('Study B'), agency: 'JAS' },
    ],
    agencies: ['JPS', 'JAS'],
    severity: 'conditional',
    source: { document: 'Test Act', section: 's. 1', url: 'https://example.org/act', version: '2026' },
    version: '0.1.0',
    status: 'verified',
    ...over,
  });
}

/** A finding as T-12 would return it for this rule; only the fields the checklist reads matter. */
function finding(r: Rule, status: RuleStatus, verification: VerificationStatus = r.status): RuleFinding {
  return {
    ruleId: r.id,
    title: { key: 'config.text' },
    description: { key: 'config.text' },
    severity: r.severity,
    status,
    verification,
    restriction: null,
    source: { ...r.source },
    authority: [...r.agencies],
    evidence: [],
  };
}

const run = (r: Rule, status: RuleStatus) => buildChecklist({ rules: [r] }, { findings: [finding(r, status)] });

describe('buildChecklist', () => {
  it('makes one item per required document of a triggered rule, carrying every field §8.6 lists', () => {
    const r = rule();
    const items = run(r, 'triggered');
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      id: 'T-1:doc_a',
      title: { key: 'config.text', params: { en: 'Study A', ms: 'Study A (BM)' } },
      group: 'required',
      trigger: { key: 'config.text', params: { en: 'dredging proposed', ms: 'dredging proposed (BM)' } },
      applicability: 'yes',
      agency: 'JPS',
      source: { document: 'Test Act', section: 's. 1', url: 'https://example.org/act' },
      verification: 'verified',
      ruleId: 'T-1',
    });
    expect(items[1]).toMatchObject({ id: 'T-1:doc_b', agency: 'JAS', ruleId: 'T-1' });
  });

  it('marks Required only a verified, triggered, non-advisory rule', () => {
    expect(run(rule(), 'triggered').map((i) => i.group)).toEqual(['required', 'required']);
    expect(run(rule({ severity: 'prohibited' }), 'triggered')[0]!.group).toBe('required');
    expect(run(rule({ severity: 'advisory' }), 'triggered')[0]!.group).toBe('conditional');
  });

  it('never marks a draft rule Required: it is Conditional when triggered', () => {
    for (const severity of SEVERITIES) {
      expect(run(rule({ status: 'draft', severity }), 'triggered')[0]!.group, severity).toBe('conditional');
    }
  });

  it('needs the finding and the rule both verified before an item is Required', () => {
    const r = rule();
    const items = buildChecklist({ rules: [r] }, { findings: [finding(r, 'triggered', 'draft')] });
    expect(items[0]!.group).toBe('conditional');
  });

  it('puts an unresolved rule under To confirm with unknown applicability, never "not required"', () => {
    for (const status of ['verified', 'draft'] as const) {
      const items = run(rule({ status }), 'unresolved');
      expect(items.map((i) => [i.group, i.applicability])).toEqual([
        ['to_confirm', 'unknown'],
        ['to_confirm', 'unknown'],
      ]);
    }
  });

  it('gives no item for a rule that was not triggered', () => {
    expect(run(rule(), 'not_triggered')).toEqual([]);
  });

  it('gives no item for a triggered rule without required documents', () => {
    expect(run(rule({ requiredDocuments: [] }), 'triggered')).toEqual([]);
  });

  it('leaves out source fields the rule does not cite', () => {
    const r = rule({ source: { document: 'Source to be confirmed', version: 'TBC' } });
    expect(run(r, 'triggered')[0]!.source).toEqual({ document: 'Source to be confirmed' });
  });

  it('keeps finding order, then document order', () => {
    const a = rule({ id: 'A' });
    const b = rule({ id: 'B', requiredDocuments: [{ id: 'only', title: text('Only'), agency: 'PBT' }] });
    const items = buildChecklist({ rules: [a, b] }, { findings: [finding(b, 'unresolved'), finding(a, 'triggered')] });
    expect(items.map((i) => i.id)).toEqual(['B:only', 'A:doc_a', 'A:doc_b']);
  });

  it('rejects a finding whose rule is not in the rule set', () => {
    const r = rule();
    expect(() => buildChecklist({ rules: [] }, { findings: [finding(r, 'triggered')] })).toThrow(ChecklistInputError);
  });

  it('returns no items for no findings', () => {
    expect(buildChecklist({ rules: [rule()] }, { findings: [] })).toEqual([]);
  });

  it('never gives a Required item without a verified rule, over every combination', () => {
    for (const status of ['draft', 'verified'] as const)
      for (const severity of SEVERITIES)
        for (const findingStatus of ['triggered', 'not_triggered', 'unresolved'] as const)
          for (const verification of ['draft', 'verified'] as const) {
            const r = rule({ status, severity });
            const items = buildChecklist({ rules: [r] }, { findings: [finding(r, findingStatus, verification)] });
            for (const item of items) {
              expect(item.ruleId).toBe(r.id);
              if (item.group === 'required') {
                expect(item.verification).toBe('verified');
                expect(findingStatus).toBe('triggered');
                expect(verification).toBe('verified');
              }
            }
          }
  });
});

describe('groupOf and checklistCounts', () => {
  it('returns null for a rule that was not triggered', () => {
    expect(groupOf(rule(), { status: 'not_triggered', verification: 'verified' })).toBeNull();
  });

  it('counts every group, zeros included', () => {
    expect(checklistCounts([])).toEqual({ required: 0, conditional: 0, to_confirm: 0 });
    const items = [...run(rule(), 'triggered'), ...run(rule({ id: 'U' }), 'unresolved')];
    expect(checklistCounts(items)).toEqual({ required: 2, conditional: 0, to_confirm: 2 });
    expect(Object.keys(checklistCounts(items))).toEqual([...CHECKLIST_GROUPS]);
  });
});
