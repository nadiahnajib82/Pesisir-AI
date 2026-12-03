// Import manifest (T-4): everything the pipeline needs to know about one dataset version,
// written by the person importing it and kept next to the source files.
//
// The manifest is deliberately strict. Every `datasets` column must be stated explicitly,
// including `layerId`, `overlayOp`, `usedBy` and `attributeMap` (ARCHITECTURE.md §9.1):
// nothing is filled in with a default, so an import can never go live with metadata nobody
// wrote down. See docs/data-import.md for a worked example.

import { z } from 'zod';

import { DatasetVersionSchema, IsoDateSchema, ItemIdSchema, OVERLAY_OPS, SlugSchema } from '../../lib/config';

const nonBlank = z.string().trim().min(1, 'must not be empty');

/** `EPSG:<code>`, e.g. `EPSG:3375` (GDM2000 / Peninsula RSO) or `EPSG:4326`. */
export const SourceCrsSchema = z
  .string()
  .regex(/^EPSG:\d{4,6}$/, 'must be an EPSG code like EPSG:3375 (GDM2000 / Peninsula RSO)');

export function sridOf(sourceCrs: string): number {
  return Number(sourceCrs.slice('EPSG:'.length));
}

const UsedBySchema = z.strictObject({
  cviParameters: z.array(ItemIdSchema),
  dsiCriteria: z.array(ItemIdSchema),
  ruleTriggers: z.array(ItemIdSchema),
});

const AttributeMappingSchema = z.strictObject({
  attribute: nonBlank,
  meaning: nonBlank,
  unit: nonBlank.optional(),
});

/** One `datasets` row (ARCHITECTURE.md §9.1). `importedAt`/`sealedAt` are set by the pipeline. */
const DatasetRecordSchema = z.strictObject({
  id: SlugSchema,
  version: DatasetVersionSchema,
  title: nonBlank,
  custodian: nonBlank,
  /** Publication date of the source, or `null` if the custodian gives none. */
  published: IsoDateSchema.nullable(),
  coverage: nonBlank,
  sourceCrs: SourceCrsSchema,
  scale: nonBlank,
  licence: nonBlank,
  limitations: z.array(nonBlank),
  status: z.enum(['draft', 'verified']),
  isDemo: z.boolean(),
  layerId: SlugSchema.nullable(),
  overlayOp: z.enum(OVERLAY_OPS).nullable(),
  usedBy: UsedBySchema,
  attributeMap: z.array(AttributeMappingSchema),
});

/** Where the features come from. `path` is relative to the manifest file. */
const SourceSchema = z.discriminatedUnion('format', [
  z.strictObject({
    format: z.literal('shapefile'),
    /** The `.shp` file; the `.dbf` (attributes) and `.prj` next to it are read too. */
    path: nonBlank,
    /** Text encoding of the `.dbf`. Defaults to the `.cpg` file if present, else windows-1252. */
    encoding: nonBlank.optional(),
  }),
  z.strictObject({ format: z.literal('geojson'), path: nonBlank }),
  z.strictObject({
    format: z.literal('csv'),
    path: nonBlank,
    /** Point columns (x = easting/longitude, y = northing/latitude), or a WKT geometry column. */
    geometry: z.union([
      z.strictObject({ x: nonBlank, y: nonBlank }),
      z.strictObject({ wkt: nonBlank }),
    ]),
  }),
]);

/**
 * A target column's value: a source attribute name (`"NAMA_UPZP"`), or a constant
 * (`{ "value": "upzp" }`) when the whole dataset shares it.
 */
const FieldSchema = z.union([nonBlank, z.strictObject({ value: z.union([nonBlank, z.number()]) })]);
export type Field = z.infer<typeof FieldSchema>;

const TargetSchema = z.discriminatedUnion('table', [
  z.strictObject({ table: z.literal('layer_features') }),
  z.strictObject({
    table: z.literal('admin_areas'),
    level: FieldSchema,
    code: FieldSchema,
    name: FieldSchema,
    parentCode: FieldSchema.optional(),
    /** Published NCVI value (UPZP only) and the publication it comes from. */
    ncviValue: FieldSchema.optional(),
    ncviReference: FieldSchema.optional(),
  }),
  z.strictObject({
    table: z.literal('places'),
    name: FieldSchema,
    kind: FieldSchema,
    state: FieldSchema,
    district: FieldSchema,
  }),
  z.strictObject({
    table: z.literal('lots'),
    lotNo: FieldSchema,
    mukim: FieldSchema.optional(),
    state: FieldSchema,
    district: FieldSchema,
  }),
]);

/** Lon/lat box every reprojected feature must fall in; catches a wrong `sourceCrs`. */
const BoundsSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine(([w, s, e, n]) => w < e && s < n && w >= -180 && e <= 180 && s >= -90 && n <= 90, {
    message: 'must be [west, south, east, north] in degrees',
  });

/** Malaysia with a margin: Peninsular, Sabah, Sarawak and their coastal waters. */
export const DEFAULT_BOUNDS: [number, number, number, number] = [98, 0, 120, 8];

export const ManifestSchema = z
  .strictObject({
    dataset: DatasetRecordSchema,
    source: SourceSchema,
    target: TargetSchema,
    /**
     * `fix` (default): repair invalid geometries with ST_MakeValid and list every change in
     * the report. `reject`: refuse the whole import if any geometry is invalid.
     */
    invalidGeometry: z.enum(['fix', 'reject']).optional(),
    bounds: BoundsSchema.optional(),
  })
  .superRefine((m, ctx) => {
    const d = m.dataset;
    if (m.target.table === 'layer_features') {
      // A map layer is what engines read, so it must say how and by whom.
      if (d.layerId === null) ctx.addIssue({ code: 'custom', path: ['dataset', 'layerId'], message: 'is required for a map layer (target layer_features)' });
      if (d.overlayOp === null) ctx.addIssue({ code: 'custom', path: ['dataset', 'overlayOp'], message: 'is required for a map layer (target layer_features)' });
      const users = d.usedBy.cviParameters.length + d.usedBy.dsiCriteria.length + d.usedBy.ruleTriggers.length;
      if (users === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['dataset', 'usedBy'],
          message: 'must name at least one CVI parameter, DSI criterion or rule that reads this layer',
        });
      }
    } else {
      // Admin areas, places and lots are not overlay layers (schema check datasets_layer_has_op).
      if (d.layerId !== null) ctx.addIssue({ code: 'custom', path: ['dataset', 'layerId'], message: `must be null for target ${m.target.table}` });
      if (d.overlayOp !== null) ctx.addIssue({ code: 'custom', path: ['dataset', 'overlayOp'], message: `must be null for target ${m.target.table}` });
    }
    if (m.target.table === 'admin_areas' && (m.target.ncviValue === undefined) !== (m.target.ncviReference === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['target', 'ncviReference'], message: 'ncviValue and ncviReference go together: a published NCVI value always cites its publication' });
    }
    const seen = new Set<string>();
    d.attributeMap.forEach((a, i) => {
      if (seen.has(a.attribute)) ctx.addIssue({ code: 'custom', path: ['dataset', 'attributeMap', i, 'attribute'], message: `duplicate attribute "${a.attribute}"` });
      seen.add(a.attribute);
    });
  });

export type Manifest = z.infer<typeof ManifestSchema>;
export type Target = Manifest['target'];

export class ImportError extends Error {
  override name = 'ImportError';
}

/** True if the last key of `path` is absent from an object that is itself present. */
function isMissing(raw: unknown, path: readonly PropertyKey[]): boolean {
  if (path.length === 0) return false;
  let parent: unknown = raw;
  for (const key of path.slice(0, -1)) {
    if (parent === null || typeof parent !== 'object') return false;
    parent = (parent as Record<PropertyKey, unknown>)[key];
  }
  return parent !== null && typeof parent === 'object' && !Array.isArray(parent) && !(path[path.length - 1] in parent);
}

/** Validate a parsed manifest, or throw one message listing every problem with its path. */
export function parseManifest(raw: unknown, file = 'manifest'): Manifest {
  const result = ManifestSchema.safeParse(raw);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => {
    const where = issue.path.length ? issue.path.join('.') : '(top level)';
    // A key that is absent gets its own plain message, whatever zod calls it.
    const missing = issue.code !== 'custom' && isMissing(raw, issue.path);
    return `  - ${where}: ${missing ? 'is missing (every dataset field must be stated, use null or [] where it does not apply)' : issue.message}`;
  });
  throw new ImportError(`${file} is incomplete or invalid, nothing was imported:\n${lines.join('\n')}`);
}
