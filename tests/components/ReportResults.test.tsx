// @vitest-environment jsdom
// ARCHITECTURE.md §12, T-17 acceptance criterion: for one AssessmentResult, the A4 report and the
// results screens show the same inputs, results, coverage and limitations. Both mark those facts
// with `data-fact`; this test reads them from each and compares, then snapshots the report's.
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let search = 'a=share-1';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => '/en/report',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/components/map/SiteMap', () => ({ SiteMap: () => null }));

import { ResultProvider } from '@/components/assessment/ResultProvider';
import { ReportView } from '@/components/report/ReportView';
import { ChecklistView } from '@/components/results/ChecklistView';
import { ComplianceView } from '@/components/results/ComplianceView';
import { ResultsHeader } from '@/components/results/ResultsHeader';
import { ScorecardView } from '@/components/results/ScorecardView';
import { SummaryView } from '@/components/results/SummaryView';
import { clearResultMemory, primeResult } from '@/lib/client/assessment-store';
import type { Locale } from '@/lib/i18n/locales';
import type { AssessmentResult } from '@/types';
import { demoSiteAResult } from '../support/demo-result';
import { renderIn } from './render';

const result = demoSiteAResult();

/** fact name → shown value (`data-value` when set, else the text). */
function facts(root: ParentNode): Map<string, string> {
  const out = new Map<string, string>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-fact]')) {
    const key = el.dataset.fact!;
    const value = (el.dataset.value ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (out.has(key) && out.get(key) !== value) throw new Error(`${key} shown twice with different values`);
    out.set(key, value);
  }
  return out;
}

function screensFacts(locale: Locale, r: AssessmentResult) {
  primeResult({ a: 'share-1' }, { result: r });
  const { container } = renderIn(
    locale,
    <ResultProvider>
      <ResultsHeader />
      <SummaryView aiEnabled={false} />
      <ScorecardView />
      <ComplianceView />
      <ChecklistView />
    </ResultProvider>,
  );
  const f = facts(container);
  cleanup();
  return f;
}

function reportFacts(locale: Locale, r: AssessmentResult) {
  primeResult({ a: 'share-1' }, { result: r });
  const { container } = renderIn(locale, <ResultProvider><ReportView /></ResultProvider>);
  const f = facts(container);
  return { f, container };
}

/** Inputs, results, coverage and limitations (§12): the report must show every one. */
function required(r: AssessmentResult): string[] {
  return [
    'site-line', 'assessed',
    'vuln-index', 'vuln-class',
    'dsi-value', 'dsi-coverage', 'coverage-counts', 'missing', 'limitations',
    'outcome', 'outcome-reason', 'prohibition',
    ...r.dsi!.criteria.map((c) => `criterion:${c.criterionId}`),
    ...r.compliance!.findings.map((f) => `rule:${f.ruleId}`),
    ...r.checklist.map((i) => `item:${i.id}`),
    ...r.matrix.map((m) => `issue:${m.issue}`),
  ];
}

beforeEach(() => {
  clearResultMemory();
  sessionStorage.clear();
  search = 'a=share-1';
});
afterEach(cleanup);

describe.each<Locale>(['en', 'ms'])('report and results agree (%s)', (locale) => {
  it('show the same inputs, results, coverage and limitations', () => {
    const onScreens = screensFacts(locale, result);
    const { f: inReport } = reportFacts(locale, result);
    for (const key of required(result)) {
      expect(inReport.has(key), `report shows ${key}`).toBe(true);
      expect(onScreens.has(key), `screens show ${key}`).toBe(true);
      expect(inReport.get(key), key).toBe(onScreens.get(key));
    }
    expect(Object.fromEntries([...inReport].sort())).toMatchSnapshot();
  });

  it('is in the chosen language, with the demo banner in the repeating page header and the statement', () => {
    const { container } = reportFacts(locale, result);
    const article = container.querySelector('article')!;
    expect(article.getAttribute('lang')).toBe(locale);
    expect(container.querySelector('.report-frame > thead [role=note]')?.textContent).toMatch(/DEMO/);
    expect(container.querySelector('.report-frame > tfoot')?.textContent).toMatch(locale === 'en' ? /Not planning approval/ : /Bukan kelulusan perancangan/);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/\bui\.[a-z_]+\.[a-z_.]+/);
    expect(text).not.toMatch(/\{[a-zA-Z_]+(\|[a-z_.]+)?\}/);
  });
});

describe('report follows the result', () => {
  it('a different result changes the report, not just the screens', () => {
    const changed: AssessmentResult = structuredClone(result);
    changed.id = 'changed';
    changed.dsi!.value = { kind: 'score', dsiPct: 12.3, coveragePct: 45.6, preliminary: true };
    const onScreens = screensFacts('en', changed);
    const { f: inReport } = reportFacts('en', changed);
    expect(inReport.get('dsi-value')).toBe('12.3%');
    expect(inReport.get('dsi-coverage')).toBe(onScreens.get('dsi-coverage'));
  });

  it('has no demo banner when nothing is demo or draft, but keeps the statement', () => {
    const verified: AssessmentResult = structuredClone(result);
    verified.provenance.isDemo = false;
    const { container } = reportFacts('en', verified);
    expect(container.querySelector('.report-frame > thead [role=note]')).toBeNull();
    expect(screen.getByText(/does not grant planning approval/)).toBeTruthy();
  });

  it('prints a note instead of a blank box when the map image is not ready', () => {
    reportFacts('en', result);
    expect(screen.getByText(/map could not be drawn/)).toBeTruthy();
  });
});
