// Place and lot search (T-8): the query. Server only.
//
// Fuzzy matching with pg_trgm (no paid geocoding service, principle P8) on the pinned, sealed
// versions of `places` and `lots` only. Both match conditions can use the trigram GIN
// indexes (places_name_trgm, lots_lot_no_trgm). Each row says whether it lies in the pinned
// pilot area; results inside it come first. Turning rows into results is pure code in
// lib/geo/search.ts.

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import { containsPattern, SEARCH_LIMIT, toSearchResponse, type RawSearchRow, type SearchResponse } from '../search';
import { pinnedRowsFilter, type SqlExecutor } from './features';
import type { DatasetPins } from './pins';

/**
 * Ranked places and lots matching `q`. `q` must already be parsed by `parseSearchQuery`.
 *
 * - A row matches when `q` is a substring of the name / lot number (case-insensitive), or
 *   when pg_trgm's word similarity reaches Postgres's `pg_trgm.word_similarity_threshold`
 *   (default 0.6), so small typos still match ("kampong" → "Kampung…").
 * - Order: inside the pilot area first (unknown next, outside last), then names starting with
 *   `q`, then substring matches, then word similarity, then the text itself, so ties are stable.
 * - `in_pilot` is NULL when no pilot mask is pinned: coverage unknown, never assumed.
 * - Lots return their polygon only when they have exactly one part (`parts`), so it can be
 *   used directly as the site polygon.
 *
 * Exposed for tests.
 */
export function searchQuery(q: string, pins: DatasetPins, limit = SEARCH_LIMIT): SQL {
  const contains = containsPattern(q);
  const prefix = contains.slice(1); // `q%`
  return sql`WITH pilot AS (
      SELECT ST_Union(a.geom) AS g FROM admin_areas a
      WHERE a.level = 'pilot_mask' AND ${pinnedRowsFilter('a', pins)}
    ),
    hits AS (
      SELECT 'place' AS kind, p.id, p.name AS label, p.kind AS sub_kind, NULL::text AS mukim, p.state, p.district,
        p.dataset_id, p.dataset_version,
        ST_AsGeoJSON(ST_PointOnSurface(p.geom))::json AS geometry, 1 AS parts,
        (SELECT CASE WHEN pilot.g IS NULL THEN NULL ELSE ST_Intersects(p.geom, pilot.g) END FROM pilot) AS in_pilot,
        p.name ILIKE ${prefix} AS starts, p.name ILIKE ${contains} AS has, word_similarity(${q}, p.name) AS ws
      FROM places p
      WHERE ${pinnedRowsFilter('p', pins)} AND (p.name ILIKE ${contains} OR ${q} <% p.name)
      UNION ALL
      SELECT 'lot', l.id, l.lot_no, NULL, l.mukim, l.state, l.district,
        l.dataset_id, l.dataset_version,
        CASE WHEN ST_NumGeometries(l.geom) = 1 THEN ST_AsGeoJSON(ST_GeometryN(l.geom, 1))::json END,
        ST_NumGeometries(l.geom),
        (SELECT CASE WHEN pilot.g IS NULL THEN NULL ELSE ST_CoveredBy(l.geom, pilot.g) END FROM pilot),
        l.lot_no ILIKE ${prefix}, l.lot_no ILIKE ${contains}, word_similarity(${q}, l.lot_no)
      FROM lots l
      WHERE ${pinnedRowsFilter('l', pins)} AND (l.lot_no ILIKE ${contains} OR ${q} <% l.lot_no)
    )
    SELECT h.kind, h.id, h.label, h.sub_kind, h.mukim, h.state, h.district, h.geometry, h.parts, h.in_pilot,
      CASE WHEN h.has THEN 1 ELSE h.ws END AS score,
      d.id AS dataset_id, d.version AS dataset_version, d.status, d.is_demo
    FROM hits h
    JOIN datasets d ON d.id = h.dataset_id AND d.version = h.dataset_version
    ORDER BY CASE h.in_pilot WHEN true THEN 0 WHEN false THEN 2 ELSE 1 END,
      h.starts DESC, h.has DESC, h.ws DESC, h.label, h.kind, h.id
    LIMIT ${limit}`;
}

export async function searchPlacesAndLots(db: SqlExecutor, q: string, pins: DatasetPins, limit = SEARCH_LIMIT): Promise<SearchResponse> {
  const { rows } = await db.execute(searchQuery(q, pins, limit));
  return toSearchResponse(q, rows as unknown as RawSearchRow[]);
}
