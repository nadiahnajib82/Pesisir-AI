// @vitest-environment jsdom
// Home and site forms (T-17): state and district from the admin list, the location from search,
// coordinates or the map, the site drawn or uploaded, and the assessment run with the real input.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let search = '';
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => '/en/suitability',
  useRouter: () => ({ push, replace: vi.fn() }),
}));
// The map needs WebGL: keep the props it was given, and let tests act as the map.
const mapProps: { current: Record<string, unknown> } = { current: {} };
vi.mock('@/components/map/SiteMap', () => ({
  SiteMap: (props: Record<string, unknown>) => {
    mapProps.current = props;
    return null;
  },
}));
vi.mock('@/components/location/PlaceLotSearch', () => ({ PlaceLotSearch: () => null }));

import { SuitabilityWorkspace } from '@/components/assessment/SuitabilityWorkspace';
import { resetAdminAreas } from '@/components/location/AdminAreaSelect';
import { HomeWorkspace } from '@/components/location/HomeWorkspace';
import { canonicalInput, encodeShareParam } from '@/lib/assessment/input';
import { clearResultMemory } from '@/lib/client/assessment-store';
import type { AssessmentInput, SitePolygon } from '@/types';
import { demoSiteAResult } from '../support/demo-result';
import { renderIn } from './render';

const result = demoSiteAResult();
const fetchMock = vi.fn();
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const ADMIN = { states: [{ code: 'S', name: 'Negeri Demo', districts: [{ code: 'D1', name: 'Daerah Demo Barat' }, { code: 'D2', name: 'Daerah Demo Timur' }] }], datasets: [] };
const SITE: SitePolygon = result.context.input.site!;

function route(url: string, init?: RequestInit) {
  if (url === '/api/admin-areas') return ok(ADMIN);
  if (url === '/api/assess' && init?.method === 'POST') return ok(result);
  if (url === '/api/upload') return ok({ site: SITE, format: 'kml', sourceCrs: 'EPSG:4326' });
  return ok({ error: { key: 'assessment.unavailable' } }, 500);
}

beforeEach(() => {
  resetAdminAreas();
  clearResultMemory();
  sessionStorage.clear();
  push.mockReset();
  fetchMock.mockReset().mockImplementation(route);
  vi.stubGlobal('fetch', fetchMock);
  mapProps.current = {};
  search = '';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const posted = () => {
  const call = fetchMock.mock.calls.find((c) => c[0] === '/api/assess');
  return call ? (JSON.parse(call[1].body) as AssessmentInput) : null;
};

describe('home', () => {
  it('chooses the only state, needs a district and a location, then runs Module 1 for the point', async () => {
    renderIn('en', <HomeWorkspace />);
    const state = (await screen.findByLabelText('State')) as HTMLSelectElement;
    await waitFor(() => expect(state.value).toBe('Negeri Demo'));
    const run = screen.getByText('Coastal vulnerability').closest('button')!;
    expect(run.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('District'), { target: { value: 'Daerah Demo Timur' } });
    expect(run.disabled).toBe(true);
    expect(screen.getByText('Choose a location: search, type coordinates or click the map.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Latitude'), { target: { value: '6.49864' } });
    fireEvent.change(screen.getByLabelText('Longitude'), { target: { value: '105.00452' } });
    expect(run.disabled).toBe(false);
    fireEvent.click(run);
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(posted()).toEqual({ state: 'Negeri Demo', district: 'Daerah Demo Timur', point: [105.00452, 6.49864] });
    expect(push.mock.calls[0]![0]).toMatch(/^\/en\/vulnerability\?a=/);
  });

  it('a map click sets the point', async () => {
    renderIn('ms', <HomeWorkspace />);
    await screen.findByLabelText('Negeri');
    (mapProps.current.onPointChange as (p: [number, number]) => void)([105.1, 6.2]);
    await waitFor(() => expect((screen.getByLabelText('Latitud') as HTMLInputElement).value).toBe('6.20000'));
  });

  it('opens the site form with the location filled in', async () => {
    renderIn('en', <HomeWorkspace />);
    await waitFor(() => expect((screen.getByLabelText('State') as HTMLSelectElement).value).toBe('Negeri Demo'));
    fireEvent.click(screen.getByText('Development suitability').closest('button')!);
    const draft = encodeShareParam({ state: 'Negeri Demo', district: '' });
    expect(push).toHaveBeenCalledWith(`/en/suitability?a=${draft.ok ? draft.param : ''}`);
  });
});

describe('site form', () => {
  it('starts from the inputs in the link and runs with them, notes and activities included', async () => {
    const draft = encodeShareParam(result.context.input);
    search = `a=${draft.ok ? draft.param : ''}`;
    renderIn('en', <SuitabilityWorkspace />);
    expect((screen.getByLabelText('Tourism') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Coastal engineering works (revetment, jetty)') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Dredging') as HTMLInputElement).checked).toBe(false);
    const canonical = canonicalInput(result.context.input);
    expect(mapProps.current.loadSite).toEqual(canonical.site);
    fireEvent.change(screen.getByLabelText(/Additional information/), { target: { value: '12 chalets' } });
    fireEvent.click(screen.getByText('Run assessment'));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(posted()).toEqual({ ...canonical, notes: '12 chalets' });
    expect(push.mock.calls[0]![0]).toMatch(/^\/en\/results\?a=/);
    expect(push.mock.calls[0]![0]).not.toContain(btoa('12 chalets').slice(0, 8));
  });

  it('says what is missing instead of running', async () => {
    renderIn('en', <SuitabilityWorkspace />);
    fireEvent.click(screen.getByText('Run assessment'));
    expect(screen.getByText('Draw or upload the site boundary.')).toBeTruthy();
    expect(screen.getByText('Choose the development type.')).toBeTruthy();
    expect(posted()).toBeNull();
  });

  it('sends an empty activity list when none is ticked: “none”, not “unknown”', async () => {
    const draft = encodeShareParam({ state: 'Negeri Demo', district: 'Daerah Demo Timur', site: SITE, developmentType: 'residential' });
    search = `a=${draft.ok ? draft.param : ''}`;
    renderIn('en', <SuitabilityWorkspace />);
    fireEvent.click(screen.getByText('Run assessment'));
    await waitFor(() => expect(posted()).not.toBeNull());
    expect(posted()!.activities).toEqual([]);
  });

  it('a drawn polygon is the site', async () => {
    const draft = encodeShareParam({ state: 'Negeri Demo', district: 'Daerah Demo Timur', developmentType: 'tourism' });
    search = `a=${draft.ok ? draft.param : ''}`;
    renderIn('en', <SuitabilityWorkspace />);
    (mapProps.current.onSiteChange as (s: SitePolygon) => void)(SITE);
    await waitFor(() => expect(screen.queryByText('Draw the site on the map')).toBeNull());
    fireEvent.click(screen.getByText('Run assessment'));
    await waitFor(() => expect(posted()?.site).toEqual(SITE));
  });

  it('uploads a boundary and hands it to the map to edit', async () => {
    const { container } = renderIn('en', <SuitabilityWorkspace />);
    const file = new File(['<kml/>'], 'site.kml', { type: 'application/vnd.google-earth.kml+xml' });
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText(/Boundary loaded from kml/)).toBeTruthy());
    const call = fetchMock.mock.calls.find((c) => c[0] === '/api/upload')!;
    expect((call[1].body as FormData).get('file')).toBeInstanceOf(File);
    expect(mapProps.current.loadSite).toEqual(SITE);
  });

  it('shows the upload’s message keys in the reader’s language', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === '/api/upload' ? ok({ errors: [{ key: 'upload.no_polygon' }] }, 400) : route(url, init),
    );
    const { container } = renderIn('ms', <SuitabilityWorkspace />);
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.geojson')] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toMatch(/upload\./));
  });
});
