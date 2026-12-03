// Spatial queries behind the site context (ARCHITECTURE.md §8.1; T-6). Server only.
//
// Every query reads only the pinned, sealed dataset versions (pinnedRowsFilter /
// pinnedDatasetsFilter) and returns plain rows. Turning them into a SiteContext is pure
// code in lib/geo/context.ts, so engines never touch the database (P1).

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import type { AssessmentInput, Msg, OverlayOp, SiteContext, VerificationStatus } from '@/types';
import { msg } from '@/lib/i18n/msg';
import {
  buildSiteContext,
  type LayerRequest,
  type RawAdminArea,
  type RawDataset,
  type RawFeature,
  type RawLayer,
  type RawUpzp,
  type SiteQueryResult,
} from '../context';
import { siteGeometry, type SiteGeometry } from '../validate';
import { pinnedDatasetsFilter, pinnedRowsFilter, type SqlExecutor } from './features';
import type { DatasetPins } from './pins';

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** The site as a PostGIS geometry in EPSG:4326. */
const siteSql = (site: SiteGeometry): SQL => sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(site.geometry)}), 4326)`;

function rawDataset(r: Record<string, unknown>): RawDataset {
  return {
    id: String(r.dataset_id),
    version: String(r.dataset_version),
    status: r.status as VerificationStatus,
    isDemo: Boolean(r.is_demo),
    layerId: r.layer_id === null || r.layer_id === undefined ? null : String(r.layer_id),
    overlayOp: (r.overlay_op ?? null) as OverlayOp | null,
  };
}

const DATASET_COLUMNS = sql`d.id AS dataset_id, d.version AS dataset_version, d.status, d.is_demo, d.layer_id, d.overlay_op`;

/** PostGIS validity check and geodesic area of the site. Exposed for tests. */
export function siteMeasureQuery(site: SiteGeometry): SQL {
  return sql`SELECT ST_IsValid(s.g) AS valid, ST_IsValidReason(s.g) AS reason,
      CASE WHEN ST_Dimension(s.g) = 2 THEN ST_Area(s.g::geography) END AS area_m2
    FROM (SELECT ${siteSql(site)} AS g) s`;
}

/** The pinned pilot-area mask versions, and whether their union covers the whole site. One row. */
export function pilotQuery(site: SiteGeometry, pins: DatasetPins): SQL {
  return sql`SELECT jsonb_agg(DISTINCT jsonb_build_object(
        'dataset_id', d.id, 'dataset_version', d.version, 'status', d.status, 'is_demo', d.is_demo,
        'layer_id', d.layer_id, 'overlay_op', d.overlay_op)) AS datasets,
      ST_CoveredBy(${siteSql(site)}, ST_Union(a.geom)) AS covered
    FROM admin_areas a
    JOIN datasets d ON d.id = a.dataset_id AND d.version = a.dataset_version
    WHERE a.level = 'pilot_mask' AND ${pinnedRowsFilter('a', pins)}`;
}

/** Admin areas (state, district, UPZP) the site touches; largest overlap first. */
export function adminAreasQuery(site: SiteGeometry, pins: DatasetPins): SQL {
  return sql`SELECT ${DATASET_COLUMNS}, a.level, a.code, a.name, a.ncvi_value, a.ncvi_reference,
      CASE WHEN ST_Dimension(s.g) = 2 THEN ST_Area(ST_Intersection(s.g, a.geom)::geography) ELSE 0 END AS overlap_m2
    FROM admin_areas a
    JOIN datasets d ON d.id = a.dataset_id AND d.version = a.dataset_version
    CROSS JOIN (SELECT ${siteSql(site)} AS g) s
    WHERE a.level IN ('state', 'district', 'upzp') AND ${pinnedRowsFilter('a', pins)} AND ST_Intersects(a.geom, s.g)
    ORDER BY a.level, overlap_m2 DESC, a.code`;
}

/** Every dataset version that carries one of the requested layer ids, and whether it is pinned. */
export function layerDatasetsQuery(layerIds: readonly string[], pins: DatasetPins): SQL {
  if (layerIds.length === 0) return sql`SELECT NULL WHERE false`;
  return sql`SELECT ${DATASET_COLUMNS}, ${pinnedDatasetsFilter('d', pins)} AS pinned,
      (SELECT count(*) FROM layer_features f
        WHERE f.dataset_id = d.id AND f.dataset_version = d.version AND ${pinnedRowsFilter('f', pins)}) AS feature_count
    FROM datasets d
    WHERE d.layer_id IN (${sql.join(layerIds.map((id) => sql`${id}`), sql`, `)})
    ORDER BY d.layer_id, d.id, d.version`;
}

const requestValues = (requests: readonly LayerRequest[]): SQL =>
  sql.join(
    requests.map((r) => sql`(${r.layerId}::text, ${r.searchRadiusM}::float8)`),
    sql`, `,
  );

/**
 * Features of the requested layers that intersect the site or lie within each layer's search
 * radius (geodesic), with every predicate the overlay operations need. Nearest first.
 */
export function layerFeaturesNearSiteQuery(site: SiteGeometry, requests: readonly LayerRequest[], pins: DatasetPins): SQL {
  if (requests.length === 0) return sql`SELECT NULL WHERE false`;
  return sql`SELECT d.layer_id, f.id, f.attributes,
      ST_Intersects(f.geom, s.g) AS intersects,
      ST_CoveredBy(s.g, f.geom) AS site_within,
      ST_Covers(s.g, f.geom) AS site_contains,
      ST_Distance(f.geom::geography, s.g::geography) AS distance_m,
      CASE WHEN ST_Dimension(f.geom) = 2 AND ST_Dimension(s.g) = 2
        THEN ST_Area(ST_Intersection(f.geom, s.g)::geography) END AS overlap_m2
    FROM layer_features f
    JOIN datasets d ON d.id = f.dataset_id AND d.version = f.dataset_version
    JOIN (VALUES ${requestValues(requests)}) AS req(layer_id, radius_m) ON req.layer_id = d.layer_id
    CROSS JOIN (SELECT ${siteSql(site)} AS g) s
    WHERE ${pinnedRowsFilter('f', pins)}
      AND (ST_Intersects(f.geom, s.g) OR ST_DWithin(f.geom::geography, s.g::geography, req.radius_m))
    ORDER BY d.layer_id, distance_m, f.id`;
}

/** Geodesic area of the site covered by each requested polygon layer, overlapping features counted once. */
export function layerOverlapQuery(site: SiteGeometry, requests: readonly LayerRequest[], pins: DatasetPins): SQL {
  if (requests.length === 0 || site.kind !== 'polygon') return sql`SELECT NULL WHERE false`;
  return sql`SELECT x.layer_id, ST_Area(ST_Intersection(x.u, (SELECT ${siteSql(site)}))::geography) AS overlap_m2
    FROM (
      SELECT d.layer_id, ST_Union(f.geom) AS u
      FROM layer_features f
      JOIN datasets d ON d.id = f.dataset_id AND d.version = f.dataset_version
      WHERE d.layer_id IN (${sql.join(requests.map((r) => sql`${r.layerId}`), sql`, `)})
        AND ${pinnedRowsFilter('f', pins)}
        AND ST_Dimension(f.geom) = 2
        AND ST_Intersects(f.geom, ${siteSql(site)})
      GROUP BY d.layer_id
    ) x`;
}

export class SiteGeometryError extends Error {
  override name = 'SiteGeometryError';
  readonly errors: Msg[];
  constructor(errors: Msg[]) {
    super(`Invalid site geometry: ${errors.map((e) => e.key).join(', ')}`);
    this.errors = errors;
  }
}

/** Runs every query for one validated site. Throws SiteGeometryError if PostGIS finds the polygon invalid. */
export async function querySite(
  db: SqlExecutor,
  site: SiteGeometry,
  pins: DatasetPins,
  requests: readonly LayerRequest[],
): Promise<SiteQueryResult> {
  const measured = (await db.execute(siteMeasureQuery(site))).rows[0]!;
  if (measured.valid !== true) {
    throw new SiteGeometryError([msg('geo.polygon.invalid', { detail: String(measured.reason ?? '') })]);
  }

  const layerIds = requests.map((r) => r.layerId);
  // One after another: a single node-postgres client (scripts, tests) cannot run queries in parallel.
  const pilot = await db.execute(pilotQuery(site, pins));
  const admin = await db.execute(adminAreasQuery(site, pins));
  const datasets = await db.execute(layerDatasetsQuery(layerIds, pins));
  const features = await db.execute(layerFeaturesNearSiteQuery(site, requests, pins));
  const overlaps = await db.execute(layerOverlapQuery(site, requests, pins));

  const pilotRow = pilot.rows[0];
  const pilotDatasets = ((pilotRow?.datasets ?? []) as Record<string, unknown>[]).map(rawDataset);

  const firstAt = (level: string) => admin.rows.find((r) => r.level === level);
  const area = (r: Record<string, unknown> | undefined): RawAdminArea | null =>
    r ? { code: String(r.code), name: String(r.name), dataset: rawDataset(r) } : null;
  const upzpRow = firstAt('upzp');
  const upzp: RawUpzp | null = upzpRow
    ? {
        ...area(upzpRow)!,
        ncviValue: num(upzpRow.ncvi_value),
        ncviReference: upzpRow.ncvi_reference === null ? null : String(upzpRow.ncvi_reference),
      }
    : null;

  const overlapBy = new Map(overlaps.rows.map((r) => [String(r.layer_id), num(r.overlap_m2)]));
  const featuresBy = new Map<string, RawFeature[]>();
  for (const r of features.rows) {
    const list = featuresBy.get(String(r.layer_id)) ?? [];
    list.push({
      featureId: Number(r.id),
      intersects: r.intersects === true,
      siteWithin: r.site_within === true,
      siteContains: r.site_contains === true,
      distanceM: Number(r.distance_m),
      overlapM2: num(r.overlap_m2),
      attributes: (r.attributes ?? {}) as Record<string, unknown>,
    });
    featuresBy.set(String(r.layer_id), list);
  }

  const layers: Record<string, RawLayer> = {};
  const loaded = new Set<string>();
  for (const r of datasets.rows) {
    const layerId = String(r.layer_id);
    loaded.add(layerId);
    if (r.pinned !== true) continue;
    // One dataset id per layer id (drizzle/0003), and one pinned version per dataset id.
    layers[layerId] = {
      dataset: rawDataset(r),
      featureCount: Number(r.feature_count),
      overlapM2: overlapBy.get(layerId) ?? null,
      features: featuresBy.get(layerId) ?? [],
    };
  }

  return {
    areaM2: num(measured.area_m2),
    pilot: pilotDatasets.length === 0 ? null : { datasets: pilotDatasets, covered: pilotRow!.covered === true },
    state: area(firstAt('state')),
    district: area(firstAt('district')),
    upzp,
    layers,
    loadedLayerIds: [...loaded].sort(),
  };
}

export type SiteContextResult = { ok: true; context: SiteContext } | { ok: false; errors: Msg[] };

/**
 * Point or polygon → SiteContext, read from the pinned dataset versions.
 * An invalid geometry returns explicit errors and no context (no assessment).
 */
export async function loadSiteContext(
  db: SqlExecutor,
  input: AssessmentInput,
  pins: DatasetPins,
  requests: readonly LayerRequest[],
): Promise<SiteContextResult> {
  const geometry = siteGeometry(input);
  if (!geometry.ok) return geometry;
  try {
    const raw = await querySite(db, geometry.site, pins, requests);
    return { ok: true, context: buildSiteContext(input, geometry.site, raw, requests) };
  } catch (e) {
    if (e instanceof SiteGeometryError) return { ok: false, errors: e.errors };
    throw e;
  }
}
