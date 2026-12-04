// Place and lot search, the pure half (T-8): query parsing, row → result, selectability.
// The query itself runs against PostGIS in tests/db/search.test.ts.
import { describe, expect, it } from 'vitest';

import {
  containsPattern,
  isSelectable,
  parseSearchQuery,
  SEARCH_MAX_CHARS,
  SEARCH_MIN_CHARS,
  toSearchResponse,
  toSearchResult,
  type RawSearchRow,
} from '@/lib/geo/search';

const square = { type: 'Polygon', coordinates: [[[105, 6.5], [105.001, 6.5], [105.001, 6.501], [105, 6.501], [105, 6.5]]] };

const row = (over: Partial<RawSearchRow>): RawSearchRow => ({
  kind: 'place',
  id: 3,
  label: 'Pekan Demo',
  sub_kind: 'town',
  mukim: null,
  state: 'Negeri Demo',
  district: 'Daerah Demo Barat',
  score: 1,
  in_pilot: true,
  geometry: { type: 'Point', coordinates: [104.98, 6.48] },
  parts: 1,
  dataset_id: 'place-names',
  dataset_version: '0.1.0-demo',
  status: 'draft',
  is_demo: true,
  ...over,
});

const lotRow = (over: Partial<RawSearchRow> = {}) =>
  row({ kind: 'lot', id: 1, label: 'Lot 1001', sub_kind: null, mukim: 'Mukim Demo', geometry: square, dataset_id: 'cadastral-lots', ...over });

describe('parseSearchQuery', () => {
  it('trims, collapses spaces and normalises Unicode', () => {
    expect(parseSearchQuery('  Kampung   Demo \t')).toEqual({ ok: true, q: 'Kampung Demo' });
    expect(parseSearchQuery('Café')).toEqual({ ok: true, q: 'Café' });
  });

  it('rejects text that is missing, too short or too long, with a message key', () => {
    const short = { ok: false, error: { key: 'search.query.too_short', params: { min: SEARCH_MIN_CHARS } } };
    expect(parseSearchQuery(null)).toEqual(short);
    expect(parseSearchQuery(' a ')).toEqual(short);
    expect(parseSearchQuery('ab')).toEqual({ ok: true, q: 'ab' });
    expect(parseSearchQuery('x'.repeat(SEARCH_MAX_CHARS)).ok).toBe(true);
    expect(parseSearchQuery('x'.repeat(SEARCH_MAX_CHARS + 1))).toEqual({
      ok: false,
      error: { key: 'search.query.too_long', params: { max: SEARCH_MAX_CHARS } },
    });
  });

  it('counts characters, not UTF-16 units', () => {
    expect(parseSearchQuery('\u{1F30A}').ok).toBe(false); // one character
    expect(parseSearchQuery('\u{1F30A}'.repeat(SEARCH_MAX_CHARS)).ok).toBe(true);
  });

  it('rejects control characters', () => {
    expect(parseSearchQuery('ab\u0000cd')).toEqual({ ok: false, error: { key: 'search.query.invalid' } });
  });
});

describe('containsPattern', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(containsPattern('Lot 1001')).toBe('%Lot 1001%');
    expect(containsPattern('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });
});

describe('toSearchResult', () => {
  it('maps a place row to a point result', () => {
    expect(toSearchResult(row({}))).toEqual({
      kind: 'place',
      id: 'place:3',
      name: 'Pekan Demo',
      placeKind: 'town',
      point: [104.98, 6.48],
      state: 'Negeri Demo',
      district: 'Daerah Demo Barat',
      score: 1,
      inPilotArea: 'yes',
      dataset: { id: 'place-names', version: '0.1.0-demo', status: 'draft', isDemo: true },
    });
  });

  it('reads geometry given as JSON text', () => {
    expect(toSearchResult(row({ geometry: JSON.stringify({ type: 'Point', coordinates: [105, 6.5] }) }))).toMatchObject({ point: [105, 6.5] });
  });

  it('drops a place whose point is not a valid coordinate', () => {
    expect(toSearchResult(row({ geometry: { type: 'Point', coordinates: [200, 6.5] } }))).toBeNull();
    expect(toSearchResult(row({ geometry: null }))).toBeNull();
    expect(toSearchResult(row({ geometry: '{not json' }))).toBeNull();
  });

  it('keeps coverage three-valued: true → yes, false → no, null → unknown', () => {
    expect(toSearchResult(row({ in_pilot: false }))!.inPilotArea).toBe('no');
    expect(toSearchResult(row({ in_pilot: null }))!.inPilotArea).toBe('unknown');
  });

  it('clamps the score to 0–1', () => {
    expect(toSearchResult(row({ score: '0.75' }))!.score).toBe(0.75);
    expect(toSearchResult(row({ score: null }))!.score).toBe(0);
    expect(toSearchResult(row({ score: 7 }))!.score).toBe(1);
  });

  it('maps a one-part lot to a result whose boundary is the site polygon', () => {
    const lot = toSearchResult(lotRow());
    expect(lot).toMatchObject({ kind: 'lot', id: 'lot:1', lotNo: 'Lot 1001', mukim: 'Mukim Demo', site: square, siteErrors: [] });
    expect(isSelectable(lot!)).toBe(true);
  });

  it('gives a multi-part lot no site polygon, with the reason', () => {
    const lot = toSearchResult(lotRow({ geometry: null, parts: 2 }));
    expect(lot).toMatchObject({ site: null, siteErrors: [{ key: 'geo.polygon.not_single_polygon' }] });
    expect(isSelectable(lot!)).toBe(false);
  });

  it('gives a lot with an invalid boundary no site polygon, with the validation errors', () => {
    const bowtie = { type: 'Polygon', coordinates: [[[105, 6.5], [105.001, 6.501], [105.001, 6.5], [105, 6.501], [105, 6.5]]] };
    const lot = toSearchResult(lotRow({ geometry: bowtie }));
    expect(lot).toMatchObject({ site: null, siteErrors: [{ key: 'geo.polygon.self_intersection', params: { ring: 0 } }] });
  });

  it('keeps a missing mukim as null', () => {
    expect(toSearchResult(lotRow({ mukim: null }))).toMatchObject({ mukim: null });
  });
});

describe('isSelectable', () => {
  it('refuses results outside the pilot area but allows unknown coverage', () => {
    expect(isSelectable(toSearchResult(row({ in_pilot: false }))!)).toBe(false);
    expect(isSelectable(toSearchResult(lotRow({ in_pilot: false }))!)).toBe(false);
    expect(isSelectable(toSearchResult(row({ in_pilot: null }))!)).toBe(true);
  });
});

describe('toSearchResponse', () => {
  it('keeps the query order, drops unusable places and flags demo data', () => {
    const res = toSearchResponse('demo', [lotRow(), row({ geometry: null }), row({ id: 4, is_demo: false })]);
    expect(res.query).toBe('demo');
    expect(res.results.map((r) => r.id)).toEqual(['lot:1', 'place:4']);
    expect(res.isDemo).toBe(true);
  });

  it('is not demo when no result is', () => {
    expect(toSearchResponse('x', []).isDemo).toBe(false);
    expect(toSearchResponse('x', [row({ is_demo: false })]).isDemo).toBe(false);
  });
});
