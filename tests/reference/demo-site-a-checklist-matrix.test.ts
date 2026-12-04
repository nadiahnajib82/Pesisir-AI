// Demo Site A (T-13): the checklist and decision matrix, built from the T-12 compliance
// findings and the T-11 DSI criterion results on the pinned draft config, give the mockup's
// Required 0 · Conditional 4 · To confirm 3 (tests/reference/demo-site-a/expected.json) and
// matrix rows that each trace back to the criteria and rules that raised them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildChecklist, checklistCounts } from '@/lib/checklist';
import { screenCompliance } from '@/lib/compliance';
import { configText, loadActiveConfig } from '@/lib/config';
import { buildMatrix } from '@/lib/matrix';
import { publishedNcvi } from '@/lib/ncvi';
import { assessSuitability } from '@/lib/suitability';
import type { AssessmentInput, ChecklistGroup, SiteContext } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { factsToContext } from './demo-site-a/context';
import type { SiteFacts } from './demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const config = loadActiveConfig();
const ruleSet = config.rules.config;
const facts = readJson(join(import.meta.dirname, 'demo-site-a/facts.json')) as SiteFacts;
const input = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput;
const expected = readJson(join(import.meta.dirname, 'demo-site-a/expected.json')) as {
  checklist: Record<ChecklistGroup, { ruleId: string; title: string; agency: string }[]>;
};

// As in demo-site-a-dsi.test.ts: the UPZP lib/geo reports, so Module 1 runs its published path.
const upzp = facts.site.upzp!;
const context: SiteContext = {
  ...factsToContext(input, facts),
  upzp: {
    code: upzp.code,
    name: upzp.code,
    ncvi: { value: upzp.ncvi, reference: upzp.reference },
    dataset: { id: 'upzp', version: config.datasets.upzp!, status: 'draft', isDemo: true },
  },
};
const vulnerability = publishedNcvi(config.methodology.config, context);
const dsi = assessSuitability(config.dsiConfig.config, { context, vulnerability });
const compliance = screenCompliance(ruleSet, context);
const checklist = buildChecklist(ruleSet, compliance);
const matrix = buildMatrix(config.matrix.config, { dsi, compliance });

const englishTitle = (m: { params?: Record<string, string | number> }) => m.params?.en;

describe('Demo Site A: submission checklist', () => {
  it('gives the mockup counts: Required 0 · Conditional 4 · To confirm 3', () => {
    expect(checklistCounts(checklist)).toEqual({ required: 0, conditional: 4, to_confirm: 3 });
  });

  it('gives the mockup items in each group, matching the T-5 reference reading', () => {
    for (const group of ['required', 'conditional', 'to_confirm'] as const) {
      const items = checklist.filter((i) => i.group === group).map((i) => ({ ruleId: i.ruleId, title: englishTitle(i.title), agency: i.agency }));
      expect(items, group).toEqual(expected.checklist[group]);
    }
  });

  it('traces every item to a triggered or unresolved rule and to one of its required documents', () => {
    for (const item of checklist) {
      const rule = ruleSet.rules.find((r) => r.id === item.ruleId)!;
      const finding = compliance.findings.find((f) => f.ruleId === item.ruleId)!;
      expect(rule, item.id).toBeDefined();
      expect(finding.status).not.toBe('not_triggered');
      const doc = rule.requiredDocuments.find((d) => item.id === `${rule.id}:${d.id}`)!;
      expect(item.title).toEqual(configText(doc.title));
      expect(item.trigger).toEqual(configText(rule.triggerLabel));
      expect(item.source.document).toBe(rule.source.document);
      expect(item.verification).toBe('draft');
      expect(item.applicability).toBe(finding.status === 'triggered' ? 'yes' : 'unknown');
    }
  });

  it('gives nothing for the rules that were not triggered (R-03, R-05) or that list no document (R-01)', () => {
    const ruleIds = new Set(checklist.map((i) => i.ruleId));
    for (const id of ['R-01', 'R-03', 'R-05']) expect(ruleIds.has(id), id).toBe(false);
  });
});

describe('Demo Site A: decision matrix', () => {
  it('raises setback conflict, erosion exposure, ecosystem overlap and missing information', () => {
    expect(matrix.map((r) => [r.issue, r.raisedBy, r.referral])).toEqual([
      ['setback_conflict', { criterionIds: ['coastal_setback'], ruleIds: ['R-01'] }, 'PBT / JPS'],
      ['erosion_exposure', { criterionIds: ['coastal_vulnerability'], ruleIds: [] }, 'JPS'],
      ['ecosystem_overlap', { criterionIds: ['environmental_sensitivity'], ruleIds: ['R-07'] }, 'Relevant environmental agency'],
      [
        'missing_information',
        { criterionIds: ['hazard_exposure', 'geological_stability'], ruleIds: ['R-02', 'R-09', 'R-10'] },
        'Relevant data custodian',
      ],
    ]);
  });

  it('raises no verified prohibition from the draft rules', () => {
    expect(matrix.some((r) => r.issue === 'verified_prohibition')).toBe(false);
  });

  it('traces every row to criterion ids and rule ids that exist and raised it', () => {
    const criterionIds = new Set(dsi.criteria.map((c) => c.criterionId));
    const ruleIds = new Set(compliance.findings.filter((f) => f.status !== 'not_triggered').map((f) => f.ruleId));
    for (const row of matrix) {
      expect(row.raisedBy.criterionIds.length + row.raisedBy.ruleIds.length, row.issue).toBeGreaterThan(0);
      for (const id of row.raisedBy.criterionIds) expect(criterionIds.has(id), id).toBe(true);
      for (const id of row.raisedBy.ruleIds) expect(ruleIds.has(id), id).toBe(true);
      const configured = config.matrix.config.rows.find((r) => r.issue === row.issue)!;
      expect(row.action).toEqual(configText(configured.action));
    }
  });
});
