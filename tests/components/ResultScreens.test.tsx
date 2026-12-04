// @vitest-environment jsdom
// Results screens (T-17): every figure comes from the AssessmentResult in the URL, in English and
// Bahasa Melayu with no raw keys; tabs keep the result; switching language reuses the loaded result
// instead of running the assessment again.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let search = '';
let pathname = '/en/results';
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('@/components/map/SiteMap', () => ({ SiteMap: () => null }));

import { ResultProvider } from '@/components/assessment/ResultProvider';
import { I18nProvider } from '@/components/i18n/I18nProvider';
import { ChecklistView } from '@/components/results/ChecklistView';
import { ComplianceView } from '@/components/results/ComplianceView';
import { ResultsHeader } from '@/components/results/ResultsHeader';
import { ResultTabs } from '@/components/results/ResultTabs';
import { ScorecardView } from '@/components/results/ScorecardView';
import { SummaryView } from '@/components/results/SummaryView';
import { VulnerabilityView } from '@/components/results/VulnerabilityView';
import { clearResultMemory, peekResult, primeResult } from '@/lib/client/assessment-store';
import { getCatalogue } from '@/lib/i18n/catalogues';
import type { Locale } from '@/lib/i18n/locales';
import type { AssessmentResult } from '@/types';
import { demoSiteAResult } from '../support/demo-result';
import { renderIn } from './render';

const result = demoSiteAResult();
const fetchMock = vi.fn();
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function inProvider(ui: React.ReactElement) {
  return <ResultProvider>{ui}</ResultProvider>;
}

/** Text that shows a gap: a raw key or an unfilled placeholder. */
function expectNoGaps(container: HTMLElement) {
  const text = container.textContent ?? '';
  expect(text).not.toMatch(/\bui\.[a-z_]+\.[a-z_.]+/);
  expect(text).not.toMatch(/\b(dsi|compliance|cvi|ncvi|matrix|checklist|screening|assessment)\.[a-z_]+\.[a-z_.]+/);
  expect(text).not.toMatch(/\{[a-zA-Z_]+(\|[a-z_.]+)?\}/);
}

beforeEach(() => {
  clearResultMemory();
  sessionStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  search = 'a=share-1';
  pathname = '/en/results';
  primeResult({ a: 'share-1' }, { result });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each<Locale>(['en', 'ms'])('screens in %s', (locale) => {
  const screens: [string, React.ReactElement][] = [
    ['summary', <SummaryView key="s" aiEnabled={false} />],
    ['scorecard', <ScorecardView key="c" />],
    ['compliance', <ComplianceView key="p" />],
    ['checklist', <ChecklistView key="k" />],
    ['vulnerability', <VulnerabilityView key="v" />],
    ['header', <ResultsHeader key="h" />],
  ];
  it.each(screens)('%s renders the result with no raw keys or placeholders', (_, ui) => {
    const { container } = renderIn(locale, inProvider(ui));
    expectNoGaps(container);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('figures come from the result', () => {
  it('summary shows the DSI, coverage and NCVI of this result, formatted per language', () => {
    const v = result.dsi!.value;
    if (v.kind !== 'score') throw new Error('Demo Site A has a score');
    renderIn('en', inProvider(<SummaryView aiEnabled={false} />));
    expect(screen.getAllByText(`${v.dsiPct.toFixed(1)}%`).length).toBeGreaterThan(0);
    expect(screen.getAllByText(`${v.coveragePct.toFixed(1)}%`).length).toBeGreaterThan(0);
    expect(screen.getByText(result.vulnerability.index!.toFixed(2))).toBeTruthy();
    cleanup();
    renderIn('ms', inProvider(<SummaryView aiEnabled={false} />));
    const ms = v.dsiPct.toLocaleString('ms-MY', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    expect(screen.getAllByText(`${ms}%`).length).toBeGreaterThan(0);
  });

  it('follows a different result: no figure is fixed in the component', () => {
    const changed: AssessmentResult = structuredClone(result);
    changed.id = 'changed';
    changed.dsi!.value = { kind: 'score', dsiPct: 12.3, coveragePct: 45.6, preliminary: true };
    changed.vulnerability.index = 4.01;
    primeResult({ a: 'share-2' }, { result: changed });
    search = 'a=share-2';
    renderIn('en', inProvider(<SummaryView aiEnabled={false} />));
    expect(screen.getByText('12.3%')).toBeTruthy();
    expect(screen.getByText('45.6%')).toBeTruthy();
    expect(screen.getByText('4.01')).toBeTruthy();
  });

  it('scorecard lists every criterion, filters by outcome, and totals the weights', () => {
    renderIn('en', inProvider(<ScorecardView />));
    const rows = () => document.querySelectorAll('tbody tr');
    expect(rows()).toHaveLength(result.dsi!.criteria.length);
    const insufficient = result.dsi!.criteria.filter((c) => c.outcome === 'insufficient_information').length;
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Insufficient information \\(${insufficient}\\)`) }));
    expect(rows()).toHaveLength(insufficient);
  });

  it('compliance shows each rule with its source, and the matrix', () => {
    renderIn('en', inProvider(<ComplianceView />));
    for (const f of result.compliance!.findings) expect(screen.getAllByText(new RegExp(`^${f.ruleId} · `)).length).toBeGreaterThan(0);
    expect(screen.getByText('Setback conflict')).toBeTruthy();
  });

  it('checklist groups items, and never marks a to-confirm item as not required', () => {
    renderIn('ms', inProvider(<ChecklistView />));
    expect(screen.getByText('Kajian kejuruteraan pantai / hidraulik')).toBeTruthy();
    const toConfirm = result.checklist.filter((i) => i.group === 'to_confirm').length;
    expect(screen.getByText(new RegExp(`^${toConfirm} item`))).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/tidak diperlukan|not required/i);
  });

  it('a point-only result says Module 2 was not run instead of showing empty scores', () => {
    const m1: AssessmentResult = { ...structuredClone(result), id: 'm1' };
    delete m1.dsi;
    delete m1.compliance;
    delete m1.outcome;
    primeResult({ a: 'm1' }, { result: m1 });
    search = 'a=m1';
    renderIn('en', inProvider(<ScorecardView />));
    expect(screen.getByText(/Only the coastal vulnerability module was run/)).toBeTruthy();
  });
});

describe('keeping the assessment', () => {
  it('loads a result not yet in memory once, and shows no sample figures while loading', async () => {
    clearResultMemory();
    sessionStorage.clear();
    search = 'a=fresh';
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    renderIn('en', inProvider(<SummaryView aiEnabled={false} />));
    expect(screen.getByRole('status').textContent).toBe('Loading the assessment…');
    expect(document.body.textContent).not.toMatch(/\d+\.\d%/);
    await act(async () => resolve(new Response(JSON.stringify(result))));
    await waitFor(() => expect(screen.getByText(/Overall screening outcome/)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/assess?a=fresh');
  });

  it('switching EN → BM remounts the screens but does not run the assessment again', async () => {
    clearResultMemory();
    sessionStorage.clear();
    fetchMock.mockImplementation(() => ok(result));
    const view = renderIn('en', inProvider(<ScorecardView />));
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(0));
    pathname = '/ms/results/scorecard';
    // A new [locale] layout: a fresh provider tree in the other language.
    view.unmount();
    renderIn('ms', inProvider(<ScorecardView />));
    expect(document.querySelectorAll('tbody tr').length).toBe(result.dsi!.criteria.length);
    expect(screen.getAllByText('Kriteria').length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the route’s message and a way back when the link cannot be loaded', async () => {
    clearResultMemory();
    sessionStorage.clear();
    search = 'saved=missing';
    fetchMock.mockReturnValue(ok({ error: { key: 'assessment.saved.not_found' } }, 404));
    renderIn('en', inProvider(<SummaryView aiEnabled={false} />));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('does not exist or has expired'));
    expect(screen.getByText('Start a new assessment')).toBeTruthy();
  });

  it('opened with no result (e.g. from the header first), says none is open, without an error', () => {
    search = '';
    renderIn('ms', inProvider(<SummaryView aiEnabled={false} />));
    expect(screen.getByText(/Belum ada penilaian dibuka/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Mulakan penilaian baharu').closest('a')?.getAttribute('href')).toBe('/ms');
  });

  it('remembers the result on screen for the header links', async () => {
    renderIn('en', inProvider(<SummaryView aiEnabled={false} />));
    await waitFor(() => expect(sessionStorage.getItem('pesisir-current')).toBe('a=share-1'));
  });

  it('every tab keeps the result reference', () => {
    search = 'a=share-1';
    pathname = '/ms/results/compliance';
    render(<I18nProvider locale="ms" catalogue={getCatalogue('ms')}><ResultTabs /></I18nProvider>);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/ms/results?a=share-1', '/ms/results/scorecard?a=share-1', '/ms/results/compliance?a=share-1', '/ms/results/checklist?a=share-1']);
    expect(screen.getAllByRole('link')[2]!.getAttribute('aria-current')).toBe('page');
  });
});

describe('sharing', () => {
  it('copies a link with the same reference, and edit/print keep the result', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderIn('en', inProvider(<ResultsHeader />));
    fireEvent.click(screen.getByText('Copy link'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/en/results?a=share-1`));
    expect(screen.getByText('Print / save PDF').closest('a')?.getAttribute('href')).toBe('/en/report?a=share-1');
    expect(screen.getByText('Edit inputs').closest('a')?.getAttribute('href')).toMatch(/^\/en\/suitability\?a=/);
  });

  it('saves on request and switches the URL to the saved link', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    fetchMock
      .mockReturnValueOnce(ok({ id, resultId: result.id, createdAt: 'c', expiresAt: '2027-03-14T00:00:00.000Z' }, 201))
      .mockReturnValueOnce(ok({ id, result, createdAt: 'c', expiresAt: '2027-03-14T00:00:00.000Z' }));
    renderIn('en', inProvider(<ResultsHeader />));
    fireEvent.click(screen.getByText('Save for sharing'));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/en/results?saved=${id}`, { scroll: false }));
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(body).toEqual(result.context.input);
    // The saved copy is already loaded, so the new link opens without a loading state.
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/assessments', `/api/assessments/${id}`]);
    expect(peekResult({ saved: id })?.saved?.expiresAt).toBe('2027-03-14T00:00:00.000Z');
  });
});

