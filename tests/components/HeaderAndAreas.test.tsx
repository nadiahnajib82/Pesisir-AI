// @vitest-environment jsdom
// Header links follow the result being worked on; the state/district list recovers from a failed
// load, which happens while a sleeping database wakes up (T-17).
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/data', useRouter: () => ({ push: vi.fn() }) }));

import { Header } from '@/components/Header';
import { AdminAreaSelect, resetAdminAreas } from '@/components/location/AdminAreaSelect';
import { readRetry } from '@/lib/api/retry';
import { rememberCurrent } from '@/lib/client/assessment-store';
import { renderIn } from './render';

const fetchMock = vi.fn();
const ADMIN = { states: [{ code: 'S', name: 'Negeri Demo', districts: [{ code: 'D', name: 'Daerah Demo Timur' }] }], datasets: [] };
const down = () => Promise.resolve(new Response(JSON.stringify({ error: { key: 'geo.admin.unavailable' } }), { status: 503 }));
const up = () => Promise.resolve(new Response(JSON.stringify(ADMIN), { status: 200 }));

const saved = { ...readRetry };
beforeEach(() => {
  readRetry.delayMs = 1;
  sessionStorage.clear();
  resetAdminAreas();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  Object.assign(readRetry, saved);
  cleanup();
  vi.unstubAllGlobals();
});

describe('Header', () => {
  const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

  it('links Results, Report and Vulnerability to the result being worked on', () => {
    renderIn('en', <Header />);
    expect(href('Results')).toBe('/en/results');
    act(() => rememberCurrent({ a: 'abc' }));
    expect(href('Results')).toBe('/en/results?a=abc');
    expect(href('Report')).toBe('/en/report?a=abc');
    expect(href('Vulnerability')).toBe('/en/vulnerability?a=abc');
    expect(href('Development suitability')).toBe('/en/suitability');
    expect(href('Data & methods')).toBe('/en/data');
    act(() => rememberCurrent({ saved: 'id-1' }));
    expect(href('Results')).toBe('/en/results?saved=id-1');
  });
});

describe('AdminAreaSelect', () => {
  it('retries by itself while the database wakes up, then fills in the only state', async () => {
    fetchMock.mockImplementationOnce(down).mockImplementationOnce(down).mockImplementation(up);
    const onChange = vi.fn();
    renderIn('en', <AdminAreaSelect state="" district="" onChange={onChange} />);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('Negeri Demo', 'Daerah Demo Timur'));
    expect(fetchMock).toHaveBeenCalledTimes(readRetry.retries + 1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('after the automatic retries, says so and offers Try again', async () => {
    fetchMock.mockImplementation(down);
    const onChange = vi.fn();
    renderIn('en', <AdminAreaSelect state="" district="" onChange={onChange} />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('unavailable right now'));
    fetchMock.mockImplementation(up);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('Negeri Demo', 'Daerah Demo Timur'));
  });
});
