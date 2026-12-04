// Place and lot search (T-8): the pure half. Parses the typed text and turns the rows of
// lib/geo/queries/search.ts into results. No database, no React, so the browser may import
// the types and the query rules (`parseSearchQuery`) from here too.

import type { DatasetRef, LonLat, Msg, SitePolygon, Tri, VerificationStatus } from '@/types';
import { msg } from '@/lib/i18n/msg';
import { validatePoint, validateSitePolygon } from './validate';

/** Fewer characters match almost everything; the box waits until this many are typed. */
export const SEARCH_MIN_CHARS = 2;
/** Longer than any place name or lot number; also keeps the query cheap. */
export const SEARCH_MAX_CHARS = 64;
/** Results per request. Lots are licensed data: returned a few per query, never in bulk. */
export const SEARCH_LIMIT = 8;

export type SearchQuery = { ok: true; q: string } | { ok: false; error: Msg };

/**
 * The text to search for: Unicode-normalised, trimmed, inner spaces collapsed.
 * Too short, too long or containing control characters → a message key instead.
 */
export function parseSearchQuery(raw: string | null | undefined): SearchQuery {
  const q = (raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (/[\u0000-\u001f\u007f]/.test(q)) return { ok: false, error: msg('search.query.invalid') };
  if ([...q].length < SEARCH_MIN_CHARS) return { ok: false, error: msg('search.query.too_short', { min: SEARCH_MIN_CHARS }) };
  if ([...q].length > SEARCH_MAX_CHARS) return { ok: false, error: msg('search.query.too_long', { max: SEARCH_MAX_CHARS }) };
  return { ok: true, q };
}

/** `%q%` for ILIKE, with LIKE's own wildcards and escape character taken literally. */
export function containsPattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

interface ResultBase {
  /** Stable within one pinned dataset version, e.g. `place:3` or `lot:1`. */
  id: string;
  state: string;
  district: string;
  /** How closely the text matched, 0–1 (pg_trgm word similarity; 1 for a substring match). */
  score: number;
  /**
   * Whether the result lies in the pilot coverage area. `no` → the interface shows the coverage
   * limitation instead of using it; `unknown` → no pilot mask is pinned, so coverage is not known.
   */
  inPilotArea: Tri;
  dataset: DatasetRef;
}

export interface PlaceResult extends ResultBase {
  kind: 'place';
  name: string;
  /** The dataset's own category (town, village, beach…): data, shown as given. */
  placeKind: string;
  /** The place as a point (its point on surface when the source geometry is not a point). */
  point: LonLat;
}

export interface LotResult extends ResultBase {
  kind: 'lot';
  lotNo: string;
  mukim: string | null;
  /**
   * The lot boundary, ready to use as the site polygon (`AssessmentInput.site`), or null when
   * it cannot be one (see `siteErrors`, e.g. a lot made of several separate parts).
   */
  site: SitePolygon | null;
  siteErrors: Msg[];
}

export type SearchResult = PlaceResult | LotResult;

/** GET /api/search?q= → this, or `{ error: Msg }`. */
export interface SearchResponse {
  query: string;
  results: SearchResult[];
  /** True when any result comes from demo data: the interface labels it. */
  isDemo: boolean;
}

/** One row of `searchQuery` (lib/geo/queries/search.ts). */
export interface RawSearchRow {
  kind: unknown;
  id: unknown;
  label: unknown;
  sub_kind: unknown;
  mukim: unknown;
  state: unknown;
  district: unknown;
  score: unknown;
  in_pilot: unknown;
  /** Place: its point. Lot: its single polygon, or null when the lot has several parts. */
  geometry: unknown;
  parts: unknown;
  dataset_id: unknown;
  dataset_version: unknown;
  status: unknown;
  is_demo: unknown;
}

const tri = (v: unknown): Tri => (v === true ? 'yes' : v === false ? 'no' : 'unknown');
const text = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
/** Geometry from the row; malformed JSON text → null, so that one row is dropped, not the search. */
function geo(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/** A database row → a result. Returns null for a place whose point is not a valid coordinate. */
export function toSearchResult(row: RawSearchRow): SearchResult | null {
  const base = {
    state: text(row.state),
    district: text(row.district),
    score: Math.max(0, Math.min(1, Number(row.score) || 0)),
    inPilotArea: tri(row.in_pilot),
    dataset: {
      id: text(row.dataset_id),
      version: text(row.dataset_version),
      status: row.status as VerificationStatus,
      isDemo: row.is_demo === true,
    },
  };
  const geometry = geo(row.geometry) as { type?: string; coordinates?: unknown } | null;

  if (row.kind === 'place') {
    const point = geometry?.type === 'Point' ? geometry.coordinates : null;
    if (!validatePoint(point).ok) return null;
    return { ...base, kind: 'place', id: `place:${text(row.id)}`, name: text(row.label), placeKind: text(row.sub_kind), point: point as LonLat };
  }

  let site: SitePolygon | null = null;
  let siteErrors: Msg[] = [];
  if (Number(row.parts) !== 1 || geometry?.type !== 'Polygon') {
    siteErrors = [msg('geo.polygon.not_single_polygon')];
  } else {
    const candidate = { type: 'Polygon', coordinates: geometry.coordinates } as SitePolygon;
    const check = validateSitePolygon(candidate);
    if (check.ok) site = candidate;
    else siteErrors = check.errors;
  }
  const mukim = row.mukim === null || row.mukim === undefined ? null : String(row.mukim);
  return { ...base, kind: 'lot', id: `lot:${text(row.id)}`, lotNo: text(row.label), mukim, site, siteErrors };
}

/** Rows (already ranked by the query) → the response body. */
export function toSearchResponse(query: string, rows: readonly RawSearchRow[]): SearchResponse {
  const results = rows.map(toSearchResult).filter((r): r is SearchResult => r !== null);
  return { query, results, isDemo: results.some((r) => r.dataset.isDemo) };
}

/** Only results inside the pilot area (or with unknown coverage) may be used as the site. */
export const isSelectable = (r: SearchResult): boolean => r.inPilotArea !== 'no' && (r.kind === 'place' || r.site !== null);

/** The search route, as the browser calls it. */
export const searchUrl = (q: string): string => `/api/search?q=${encodeURIComponent(q)}`;
