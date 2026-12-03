// Reads layer features for the pinned dataset version (T-2). T-6 builds the site context on
// top of this; it is here now to prove the pinning contract end to end.

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import { pinList, type DatasetPins } from './pins';

/**
 * Anything that can run a drizzle `sql` query and return rows: the app's Neon connection
 * (`getDb()`), or a node-postgres connection in scripts and integration tests.
 */
export interface SqlExecutor {
  execute(query: SQL): PromiseLike<{ rows: Record<string, unknown>[] }>;
}

export interface PinnedFeature {
  id: number;
  datasetId: string;
  datasetVersion: string;
  /** GeoJSON geometry (EPSG:4326). */
  geometry: unknown;
  attributes: Record<string, unknown>;
}

/**
 * SQL condition restricting rows of `table` to the pinned, sealed dataset versions.
 * Every query on layer_features, admin_areas, places and lots must use it.
 * No pins → matches nothing (missing stays missing, P3).
 */
export function pinnedRowsFilter(alias: string, pins: DatasetPins): SQL {
  const list = pinList(pins);
  if (list.length === 0) return sql`false`;
  const values = sql.join(
    list.map((p) => sql`(${p.datasetId}, ${p.version})`),
    sql`, `,
  );
  const t = sql.identifier(alias);
  return sql`(${t}.dataset_id, ${t}.dataset_version) IN (
    SELECT d.id, d.version FROM datasets d
    JOIN (VALUES ${values}) AS pin(id, version)
      ON d.id = pin.id AND d.version = pin.version
    WHERE d.sealed_at IS NOT NULL
  )`;
}

/**
 * SQL condition restricting rows of the `datasets` table (aliased `alias`) to the pinned,
 * sealed versions. No pins → matches nothing.
 */
export function pinnedDatasetsFilter(alias: string, pins: DatasetPins): SQL {
  const list = pinList(pins);
  if (list.length === 0) return sql`false`;
  const values = sql.join(
    list.map((p) => sql`(${p.datasetId}, ${p.version})`),
    sql`, `,
  );
  const t = sql.identifier(alias);
  return sql`((${t}.id, ${t}.version) IN (VALUES ${values}) AND ${t}.sealed_at IS NOT NULL)`;
}

/** Query for every feature of `layerId` in its pinned version. Exposed for tests (`.toSQL()`). */
export function pinnedLayerFeaturesQuery(layerId: string, pins: DatasetPins): SQL {
  return sql`SELECT f.id, f.dataset_id, f.dataset_version,
      ST_AsGeoJSON(f.geom)::json AS geometry, f.attributes
    FROM layer_features f
    JOIN datasets d ON d.id = f.dataset_id AND d.version = f.dataset_version
    WHERE d.layer_id = ${layerId} AND ${pinnedRowsFilter('f', pins)}
    ORDER BY f.id`;
}

export async function listPinnedLayerFeatures(db: SqlExecutor, layerId: string, pins: DatasetPins): Promise<PinnedFeature[]> {
  const { rows } = await db.execute(pinnedLayerFeaturesQuery(layerId, pins));
  return rows.map((r) => ({
    id: Number(r.id),
    datasetId: String(r.dataset_id),
    datasetVersion: String(r.dataset_version),
    geometry: r.geometry,
    attributes: (r.attributes ?? {}) as Record<string, unknown>,
  }));
}
