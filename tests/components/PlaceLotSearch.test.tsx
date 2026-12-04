// @vitest-environment jsdom
// Place and lot search box (T-8): debounced search, ranked results, a lot gives the site
// polygon, a place gives the point, results outside the pilot area cannot be chosen.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlaceLotSearch } from '@/components/location/PlaceLotSearch';
import type { LotResult, PlaceResult, SearchResponse } from '@/lib/geo/search';
import { renderIn } from './render';

const dataset = { id: 'place-names', version: '0.1.0-demo', status: 'draft' as const, isDemo: true };
const square = { type: 'Polygon' as const, coordinates: [[[105, 6.5], [105.001, 6.5], [105.001, 6.501], [105, 6.501], [105, 6.5]]] as [number, number][][] };

const lot: LotResult = {
  kind: 'lot', id: 'lot:1', lotNo: 'Lot 1001', mukim: 'Mukim Demo', state: 'Negeri Demo', district: 'Daerah Demo Timur',
  score: 1, inPilotArea: 'yes', dataset: { ...dataset, id: 'cadastral-lots' }, site: square, siteErrors: [],
};
const place: PlaceResult = {
  kind: 'place', id: 'place:4', name: 'Kampung Demo Pantai', placeKind: 'village', state: 'Negeri Demo', district: 'Daerah Demo Timur',
  score: 1, inPilotArea: 'yes', dataset, point: [105.0063, 6.4980],
};
const outside: PlaceResult = { ...place, id: 'place:9', name: 'Kampung Luar', inPilotArea: 'no' };

let fetchMock: ReturnType<typeof vi.fn>;
const respond = (body: unknown, status = 200) => fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const input = () => screen.getByRole('combobox');

describe('PlaceLotSearch', () => {
  it('waits for two characters, then searches once after typing stops', async () => {
    respond({ query: 'ka', results: [], isDemo: false } satisfies SearchResponse);
    renderIn('en', <PlaceLotSearch onSelect={vi.fn()} />);
    fireEvent.change(input(), { target: { value: 'k' } });
    expect(screen.getByText(/at least two/)).toBeTruthy();
    fireEvent.change(input(), { target: { value: 'ka' } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/search?q=ka');
    await screen.findByText(/No matching place or lot/);
  });

  it('lists ranked results; choosing a lot gives its boundary as the site polygon', async () => {
    respond({ query: '1001', results: [lot, place], isDemo: true } satisfies SearchResponse);
    const onSelect = vi.fn();
    renderIn('en', <PlaceLotSearch onSelect={onSelect} />);
    fireEvent.focus(input());
    fireEvent.change(input(), { target: { value: '1001' } });
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining('Lot 1001'), expect.stringContaining('Kampung Demo Pantai')]);
    expect(options[0]!.textContent).toContain('Mukim Demo');
    expect(options[0]!.textContent).toContain('Demo');
    fireEvent.click(options[0]!);
    expect(onSelect).toHaveBeenCalledWith(lot);
    expect(onSelect.mock.calls[0]![0].site).toEqual(square);
    expect((input() as HTMLInputElement).value).toBe('Lot 1001');
    // The filled-in label is not searched again.
    await new Promise((r) => setTimeout(r, 400));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('chooses a place with the keyboard', async () => {
    respond({ query: 'kampung', results: [place], isDemo: true } satisfies SearchResponse);
    const onSelect = vi.fn();
    renderIn('ms', <PlaceLotSearch onSelect={onSelect} />);
    fireEvent.change(input(), { target: { value: 'kampung' } });
    await screen.findByRole('option');
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(place);
  });

  it('shows the coverage limitation for a result outside the pilot area and does not choose it', async () => {
    respond({ query: 'kampung', results: [place, outside], isDemo: true } satisfies SearchResponse);
    const onSelect = vi.fn();
    renderIn('en', <PlaceLotSearch onSelect={onSelect} />);
    fireEvent.change(input(), { target: { value: 'kampung' } });
    const options = await screen.findAllByRole('option');
    expect(options[1]!.getAttribute('aria-disabled')).toBe('true');
    expect(options[1]!.textContent).toContain('outside the pilot coverage area');
    fireEvent.click(options[1]!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows the server message when search fails', async () => {
    respond({ error: { key: 'search.unavailable' } }, 503);
    renderIn('ms', <PlaceLotSearch onSelect={vi.fn()} />);
    fireEvent.change(input(), { target: { value: 'pekan' } });
    await screen.findByText(/Carian tidak tersedia/);
  });
});
