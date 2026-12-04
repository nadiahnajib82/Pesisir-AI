// Database schema for PesisirAI (T-2). Neon Postgres + PostGIS.
//
// Rules this schema enforces (ARCHITECTURE.md §8.1, §9; docs/tickets/T-02):
// - Every geometry is stored in EPSG:4326 and has a GiST index.
// - A dataset is identified by (id, version). Once a version is sealed (`sealed_at` set
//   by the import pipeline, T-4) its features can no longer be added, changed or removed
//   (database triggers in drizzle/0002_dataset_immutability.sql).
// - Every spatial row points at the dataset version it came from, so queries can filter
//   by the version pinned in data/active.json (see ./pins.ts).
// - Saved assessments never store free-text notes and always expire.
//
// This file only describes tables; it has no database connection, so it is safe to import
// from tests and from drizzle-kit. The connection lives in ./db.ts (server only).

import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

/** Every geometry column uses WGS84 longitude/latitude (ARCHITECTURE.md §9.1). */
export const SRID = 4326;

type GeometryKind = 'Geometry' | 'Point' | 'MultiPolygon';

/**
 * PostGIS geometry column. Values travel as EWKT/EWKB text: write with
 * `ST_GeomFromGeoJSON(...)` and read with `ST_AsGeoJSON(...)` in queries, so the column
 * type here is only used for migrations.
 */
const geometry = (name: string, kind: GeometryKind) =>
  customType<{ data: string; driverData: string }>({
    dataType: () => `geometry(${kind}, ${SRID})`,
  })(name);

export const verificationStatus = pgEnum('verification_status', ['draft', 'verified']);

/** Overlay operation declared per layer (ARCHITECTURE.md §8.1). */
export const overlayOp = pgEnum('overlay_op', ['intersects', 'within', 'distance', 'contains']);

/** File format the dataset version was imported from (T-4 manifest `source.format`; T-15). */
export const sourceFormat = pgEnum('source_format', ['shapefile', 'geojson', 'csv']);

export const adminLevel = pgEnum('admin_level', ['state', 'district', 'upzp', 'pilot_mask']);

/** Which engines read a layer. Ids refer to entries in the versioned config in data/. */
export interface DatasetUsedBy {
  cviParameters: string[];
  dsiCriteria: string[];
  ruleTriggers: string[];
}

/** One feature attribute an engine reads, and what it means. */
export interface AttributeMapping {
  /** Attribute name in `layer_features.attributes`. */
  attribute: string;
  /** What the value means, e.g. `erosion class (1 = low … 5 = high)`. */
  meaning: string;
  unit?: string;
}

export const datasets = pgTable(
  'datasets',
  {
    id: text('id').notNull(),
    version: text('version').notNull(),
    title: text('title').notNull(),
    custodian: text('custodian').notNull(),
    published: date('published'),
    coverage: text('coverage').notNull(),
    /** CRS of the source data before reprojection to EPSG:4326. */
    sourceCrs: text('source_crs').notNull(),
    /** Null for versions imported before T-15 recorded it: shown as not recorded, never guessed. */
    sourceFormat: sourceFormat('source_format'),
    scale: text('scale').notNull(),
    licence: text('licence').notNull(),
    limitations: jsonb('limitations').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    status: verificationStatus('status').notNull().default('draft'),
    isDemo: boolean('is_demo').notNull(),
    /**
     * Stable id engines refer to, e.g. `setback-zone`. Null for non-overlay datasets (admin
     * areas, places, lots). A layer id belongs to one dataset id across all its versions
     * (trigger in drizzle/0003), so a pinned layer never mixes features from two datasets.
     */
    layerId: text('layer_id'),
    overlayOp: overlayOp('overlay_op'),
    usedBy: jsonb('used_by')
      .$type<DatasetUsedBy>()
      .notNull()
      .default(sql`'{"cviParameters":[],"dsiCriteria":[],"ruleTriggers":[]}'::jsonb`),
    attributeMap: jsonb('attribute_map').$type<AttributeMapping[]>().notNull().default(sql`'[]'::jsonb`),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set once the import of this version is complete. After that the version is immutable. */
    sealedAt: timestamp('sealed_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: 'datasets_pk', columns: [t.id, t.version] }),
    // An overlay layer always declares its operation.
    check('datasets_layer_has_op', sql`(${t.layerId} IS NULL) = (${t.overlayOp} IS NULL)`),
    index('datasets_layer_id_idx').on(t.layerId),
  ],
);

const datasetColumns = () => ({
  datasetId: text('dataset_id').notNull(),
  datasetVersion: text('dataset_version').notNull(),
});

export const layerFeatures = pgTable(
  'layer_features',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    ...datasetColumns(),
    geom: geometry('geom', 'Geometry').notNull(),
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [
    foreignKey({ name: 'layer_features_dataset_fk', columns: [t.datasetId, t.datasetVersion], foreignColumns: [datasets.id, datasets.version] }),
    index('layer_features_dataset_idx').on(t.datasetId, t.datasetVersion),
    index('layer_features_geom_gist').using('gist', t.geom),
  ],
);

export const adminAreas = pgTable(
  'admin_areas',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    ...datasetColumns(),
    level: adminLevel('level').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    /** Code of the containing area (district → state, UPZP → district). */
    parentCode: text('parent_code'),
    /** Published NCVI value (UPZP only; never a site-level calculation, ARCHITECTURE.md §8.2). */
    ncviValue: numeric('ncvi_value'),
    /** Publication the NCVI value comes from. */
    ncviReference: text('ncvi_reference'),
    geom: geometry('geom', 'MultiPolygon').notNull(),
  },
  (t) => [
    foreignKey({ name: 'admin_areas_dataset_fk', columns: [t.datasetId, t.datasetVersion], foreignColumns: [datasets.id, datasets.version] }),
    unique('admin_areas_code_uq').on(t.datasetId, t.datasetVersion, t.level, t.code),
    check('admin_areas_ncvi_upzp_only', sql`${t.level} = 'upzp' OR (${t.ncviValue} IS NULL AND ${t.ncviReference} IS NULL)`),
    check('admin_areas_ncvi_has_reference', sql`${t.ncviValue} IS NULL OR ${t.ncviReference} IS NOT NULL`),
    index('admin_areas_dataset_idx').on(t.datasetId, t.datasetVersion, t.level),
    index('admin_areas_geom_gist').using('gist', t.geom),
  ],
);

export const places = pgTable(
  'places',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    ...datasetColumns(),
    name: text('name').notNull(),
    /** e.g. `town`, `village`, `beach`. */
    kind: text('kind').notNull(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    geom: geometry('geom', 'Geometry').notNull(),
  },
  (t) => [
    foreignKey({ name: 'places_dataset_fk', columns: [t.datasetId, t.datasetVersion], foreignColumns: [datasets.id, datasets.version] }),
    index('places_dataset_idx').on(t.datasetId, t.datasetVersion),
    index('places_name_trgm').using('gin', sql`${t.name} gin_trgm_ops`),
    index('places_geom_gist').using('gist', t.geom),
  ],
);

export const lots = pgTable(
  'lots',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    ...datasetColumns(),
    lotNo: text('lot_no').notNull(),
    mukim: text('mukim'),
    state: text('state').notNull(),
    district: text('district').notNull(),
    geom: geometry('geom', 'MultiPolygon').notNull(),
  },
  (t) => [
    foreignKey({ name: 'lots_dataset_fk', columns: [t.datasetId, t.datasetVersion], foreignColumns: [datasets.id, datasets.version] }),
    index('lots_dataset_idx').on(t.datasetId, t.datasetVersion),
    index('lots_lot_no_trgm').using('gin', sql`${t.lotNo} gin_trgm_ops`),
    index('lots_geom_gist').using('gist', t.geom),
  ],
);

export const assessments = pgTable(
  'assessments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** AssessmentInput without `notes` (free text is never stored, T-14). */
    inputs: jsonb('inputs').$type<Record<string, unknown>>().notNull(),
    /** Methodology, DSI, rules and matrix versions used. */
    configVersions: jsonb('config_versions').$type<Record<string, unknown>>().notNull(),
    /** Dataset versions read (the pins in force at the time). */
    datasetVersions: jsonb('dataset_versions').$type<Record<string, unknown>>().notNull(),
    result: jsonb('result').$type<Record<string, unknown>>().notNull(),
    isDemo: boolean('is_demo').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Retention: 100 days by default (agreed in T-19); the app may set a shorter value. */
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '100 days'`),
  },
  (t) => [
    // No `notes` key anywhere in the inputs, however deeply nested.
    check('assessments_no_notes', sql`NOT jsonb_path_exists(${t.inputs}, 'strict $.**.notes')`),
    check('assessments_expiry_after_creation', sql`${t.expiresAt} > ${t.createdAt}`),
    index('assessments_expires_at_idx').on(t.expiresAt),
  ],
);

/**
 * AI explanation usage per day (T-20): one `global` row counting every AI call that day, and
 * one `ip:<hash>` row per caller. The IP is stored only as a salted SHA-256 hash, and rows older
 * than yesterday are deleted as new ones are written, so no raw addresses are ever kept.
 * Counters are reserved atomically before the provider is called (./ai-usage.ts), so the daily
 * cap cannot be passed however many requests arrive at once.
 */
export const aiUsage = pgTable(
  'ai_usage',
  {
    /** Calendar day in Malaysia time (UTC+8), set by the database, not the app clock. */
    day: date('day').notNull(),
    /** `global`, or `ip:` followed by 64 hex characters. */
    scope: text('scope').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'ai_usage_pk', columns: [t.day, t.scope] }),
    check('ai_usage_count_non_negative', sql`${t.count} >= 0`),
    check('ai_usage_scope_format', sql`${t.scope} ~ '^(global|ip:[0-9a-f]{64})$'`),
  ],
);
