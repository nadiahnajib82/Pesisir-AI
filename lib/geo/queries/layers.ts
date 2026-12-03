// Map layers for the layer toggles and the overview map (T-6). Server only.
//
// GeoJSON from the pinned, sealed dataset versions, simplified for display. Results and the
// report use lib/geo/queries/site.ts on full-resolution geometry, never these shapes.

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import type { DatasetRef, OverlayOp, VerificationStatus } from '@/types';
import type { CviMethodology } from '@/lib/config';
import { overviewCollection, type OverviewCollection } from '../overview';
import { pinnedDatasetsFilter, pinnedRowsFilter, type SqlExecutor } from './features';
import type { DatasetPins } from './pins';

/** Display simplification tolerance in degrees (about 1 m at the equator). Display only. */
export const DISPLAY_SIMPLIFY_DEG = 0.00001;
/** Coordinate decimals in display GeoJSON (6 ≈ 0.1 m). */
export const DISPLAY_DECIMALS = 6;
/** Most features one layer response returns, so a response stays small (T-20 hardens limits further). */
export const MAX_LAYER_FEATURES = 5000;

/** [west, south, east, north] in WGS84 degrees. */
export type Bbox = [number, number, number, number];

export interface LayerSummary {
  layerId: string;
  title: string;
  overlayOp: OverlayOp;
  dataset: DatasetRef;
  /** What the dataset's attributes mean, for map popups. */
  attributeMap: { attribute: string; meaning: string; unit?: string }[];
}

export interface LayerCollection {
  type: 'FeatureCollection';
  layer: LayerSummary;
  features: { type: 'Feature'; id: number; geometry: unknown; properties: Record<string, unknown> }[];
  /** True if more than MAX_LAYER_FEATURES matched; narrow the bbox to see the rest. */
  truncated: boolean;
  isDemo: boolean;
}

function datasetRef(r: Record<string, unknown>): DatasetRef {
  return {
    id: String(r.dataset_id),
    version: String(r.dataset_version),
    status: r.status as VerificationStatus,
    isDemo: Boolean(r.is_demo),
  };
}

/** Every overlay layer with a pinned, sealed version: what the map can toggle. Exposed for tests. */
export function pinnedLayersQuery(pins: DatasetPins, layerId?: string): SQL {
  return sql`SELECT d.layer_id, d.title, d.overlay_op, d.attribute_map,
      d.id AS dataset_id, d.version AS dataset_version, d.status, d.is_demo
    FROM datasets d
    WHERE d.layer_id IS NOT NULL AND ${pinnedDatasetsFilter('d', pins)}
      ${layerId === undefined ? sql`` : sql`AND d.layer_id = ${layerId}`}
    ORDER BY d.layer_id`;
}

export async function listPinnedLayers(db: SqlExecutor, pins: DatasetPins, layerId?: string): Promise<LayerSummary[]> {
  const { rows } = await db.execute(pinnedLayersQuery(pins, layerId));
  return rows.map((r) => ({
    layerId: String(r.layer_id),
    title: String(r.title),
    overlayOp: r.overlay_op as OverlayOp,
    dataset: datasetRef(r),
    attributeMap: (r.attribute_map ?? []) as LayerSummary['attributeMap'],
  }));
}

/** True if any dataset version, pinned or not, carries this layer id. Tells "not loaded" from "not pinned". */
export async function isLayerLoaded(db: SqlExecutor, layerId: string): Promise<boolean> {
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM datasets WHERE layer_id = ${layerId}) AS loaded`);
  return rows[0]?.loaded === true;
}

const envelope = (bbox: Bbox) => sql`ST_MakeEnvelope(${bbox[0]}, ${bbox[1]}, ${bbox[2]}, ${bbox[3]}, 4326)`;

/** Display features of one layer's pinned version, optionally inside a bbox. Exposed for tests. */
export function layerDisplayQuery(layerId: string, pins: DatasetPins, bbox?: Bbox): SQL {
  return sql`SELECT f.id, f.attributes,
      ST_AsGeoJSON(ST_SimplifyPreserveTopology(f.geom, ${DISPLAY_SIMPLIFY_DEG}::float8), ${DISPLAY_DECIMALS}::int)::json AS geometry
    FROM layer_features f
    JOIN datasets d ON d.id = f.dataset_id AND d.version = f.dataset_version
    WHERE d.layer_id = ${layerId} AND ${pinnedRowsFilter('f', pins)}
      ${bbox ? sql`AND f.geom && ${envelope(bbox)}` : sql``}
    ORDER BY f.id
    LIMIT ${MAX_LAYER_FEATURES + 1}`;
}

/** One layer as display GeoJSON, or null when the layer has no pinned version (map shows it as unavailable). */
export async function layerCollection(db: SqlExecutor, layerId: string, pins: DatasetPins, bbox?: Bbox): Promise<LayerCollection | null> {
  const [layer] = await listPinnedLayers(db, pins, layerId);
  if (!layer) return null;
  const { rows } = await db.execute(layerDisplayQuery(layerId, pins, bbox));
  return {
    type: 'FeatureCollection',
    layer,
    features: rows.slice(0, MAX_LAYER_FEATURES).map((r) => ({
      type: 'Feature',
      id: Number(r.id),
      geometry: r.geometry,
      properties: (r.attributes ?? {}) as Record<string, unknown>,
    })),
    truncated: rows.length > MAX_LAYER_FEATURES,
    isDemo: layer.dataset.isDemo,
  };
}

/** UPZP polygons of the pinned versions with their published NCVI. Exposed for tests. */
export function overviewQuery(pins: DatasetPins): SQL {
  return sql`SELECT a.code, a.name, a.parent_code, a.ncvi_value, a.ncvi_reference,
      d.id AS dataset_id, d.version AS dataset_version, d.status, d.is_demo,
      ST_AsGeoJSON(ST_SimplifyPreserveTopology(a.geom, ${DISPLAY_SIMPLIFY_DEG}::float8), ${DISPLAY_DECIMALS}::int)::json AS geometry
    FROM admin_areas a
    JOIN datasets d ON d.id = a.dataset_id AND d.version = a.dataset_version
    WHERE a.level = 'upzp' AND ${pinnedRowsFilter('a', pins)}
    ORDER BY a.code`;
}

/** The national/state overview layer (brief §6): every pinned UPZP with its published NCVI and class. */
export async function upzpOverview(
  db: SqlExecutor,
  pins: DatasetPins,
  classification: CviMethodology['classification'],
): Promise<OverviewCollection> {
  const { rows } = await db.execute(overviewQuery(pins));
  const datasets = new Map<string, DatasetRef>();
  for (const r of rows) datasets.set(`${r.dataset_id}@${r.dataset_version}`, datasetRef(r));
  return overviewCollection(
    rows.map((r) => ({
      code: String(r.code),
      name: String(r.name),
      parentCode: r.parent_code === null ? null : String(r.parent_code),
      ncviValue: r.ncvi_value === null ? null : Number(r.ncvi_value),
      ncviReference: r.ncvi_reference === null ? null : String(r.ncvi_reference),
      geometry: r.geometry,
    })),
    [...datasets.values()],
    classification,
  );
}
