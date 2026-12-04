// Database half of the import pipeline (T-4). Runs in one transaction:
//
//   1. check the CRS is known to PostGIS and agrees with the shapefile's .prj;
//   2. refuse a dataset version that already exists (versions are immutable);
//   3. insert the `datasets` row (unsealed);
//   4. stage the features in a temporary table, in the source CRS;
//   5. find invalid geometries and fix them (ST_MakeValid) or reject the import;
//   6. reproject to EPSG:4326 and check every feature lands inside the expected bounds;
//   7. copy the rows into the target table and seal the version.
//
// Nothing becomes live here: queries only read the version pinned in data/active.json, so
// a reviewed pull request still has to move the pin (ARCHITECTURE.md §9.1a, ADR-09).

import { DEFAULT_BOUNDS, ImportError, sridOf, type Manifest } from './manifest';
import { prjKind, type MappedFeature } from './map';
import { bulletList as list } from './text';

/** What the pipeline needs from a connection: node-postgres `Client`/`PoolClient` fit. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
}

export interface FixedGeometry {
  /** 1-based feature position in the source. */
  index: number;
  /** Why PostGIS found it invalid (ST_IsValidReason). */
  reason: string;
  /** Area change caused by the fix, for polygons, in percent of the original area. */
  areaChangePct?: number;
}

export interface ImportReport {
  dataset: { id: string; version: string };
  table: Manifest['target']['table'];
  sourceCrs: string;
  featureCount: number;
  fixed: FixedGeometry[];
  warnings: string[];
  /** Extent of the stored features, [west, south, east, north] in EPSG:4326. */
  bbox: [number, number, number, number] | null;
  dryRun: boolean;
  /** True when the version was committed and sealed (false for a dry run). */
  sealed: boolean;
}

export interface LoadOptions {
  dryRun?: boolean;
  /** Warnings gathered before loading (source checks, usedBy), carried into the report. */
  warnings?: string[];
  /** Shapefile .prj contents, cross-checked against sourceCrs. */
  prj?: string;
}

const CHUNK = 500;

function stageJson(f: MappedFeature) {
  return {
    i: f.index,
    ...('wkt' in f.geometry ? { w: f.geometry.wkt } : { g: JSON.stringify(f.geometry) }),
    a: f.attributes,
    c: f.columns,
  };
}

const STAGE_INSERT = `
  INSERT INTO pesisir_import_stage (idx, g, attrs, cols)
  SELECT (e->>'i')::int,
         ST_SetSRID(CASE WHEN e ? 'w' THEN ST_GeomFromText(e->>'w') ELSE ST_GeomFromGeoJSON(e->>'g') END, $2),
         e->'a', e->'c'
  FROM jsonb_array_elements($1::jsonb) e`;

async function stage(db: Queryable, features: MappedFeature[], srid: number) {
  for (let start = 0; start < features.length; start += CHUNK) {
    const chunk = features.slice(start, start + CHUNK);
    await db.query('SAVEPOINT stage_chunk');
    try {
      await db.query(STAGE_INSERT, [JSON.stringify(chunk.map(stageJson)), srid]);
      await db.query('RELEASE SAVEPOINT stage_chunk');
    } catch {
      // Find which features PostGIS could not read, so the message can name them.
      await db.query('ROLLBACK TO SAVEPOINT stage_chunk');
      const bad: string[] = [];
      for (const f of chunk) {
        await db.query('SAVEPOINT stage_one');
        try {
          await db.query(STAGE_INSERT, [JSON.stringify([stageJson(f)]), srid]);
          await db.query('ROLLBACK TO SAVEPOINT stage_one');
        } catch (err) {
          await db.query('ROLLBACK TO SAVEPOINT stage_one');
          bad.push(`feature ${f.index}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      throw new ImportError(`PostGIS could not read some geometries, nothing was imported:\n${list(bad)}`);
    }
  }
}

async function checkCrs(db: Queryable, manifest: Manifest, prj: string | undefined): Promise<void> {
  const srid = sridOf(manifest.dataset.sourceCrs);
  const { rows } = await db.query('SELECT proj4text FROM spatial_ref_sys WHERE srid = $1', [srid]);
  if (rows.length === 0) {
    throw new ImportError(`${manifest.dataset.sourceCrs} is not a CRS PostGIS knows (no row in spatial_ref_sys).`);
  }
  if (!prj) return;
  const geographic = /\+proj=longlat\b/.test(String(rows[0].proj4text ?? ''));
  const kind = prjKind(prj);
  if (kind && (kind === 'geographic') !== geographic) {
    throw new ImportError(
      `The shapefile's .prj describes a ${kind} CRS, but sourceCrs ${manifest.dataset.sourceCrs} is ${geographic ? 'geographic' : 'projected'}. ` +
        'Check which CRS the custodian used (e.g. GDM2000 / Peninsula RSO is EPSG:3375).',
    );
  }
}

async function insertDataset(db: Queryable, m: Manifest) {
  const d = m.dataset;
  const existing = await db.query('SELECT sealed_at FROM datasets WHERE id = $1 AND version = $2', [d.id, d.version]);
  if (existing.rows.length) {
    throw new ImportError(
      `${d.id}@${d.version} already exists. Dataset versions are immutable: import the corrected data as a new version.`,
    );
  }
  if (d.layerId !== null) {
    // Same rule as the trigger in drizzle/0003 (which still guards concurrent imports),
    // checked first so the message can name the dataset that owns the layer id.
    const owner = await db.query('SELECT DISTINCT id FROM datasets WHERE layer_id = $1 AND id <> $2', [d.layerId, d.id]);
    if (owner.rows.length) {
      throw new ImportError(
        `Layer id "${d.layerId}" already belongs to dataset "${owner.rows[0].id}". A layer id stays with one dataset id: ` +
          `import this as a new version of "${owner.rows[0].id}", or choose another layer id.`,
      );
    }
  }
  await db.query(
    `INSERT INTO datasets (id, version, title, custodian, published, coverage, source_crs, scale, licence,
       limitations, status, is_demo, layer_id, overlay_op, used_by, attribute_map, source_format)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15::jsonb,$16::jsonb,$17)`,
    [
      d.id, d.version, d.title, d.custodian, d.published, d.coverage, d.sourceCrs, d.scale, d.licence,
      JSON.stringify(d.limitations), d.status, d.isDemo, d.layerId, d.overlayOp,
      JSON.stringify(d.usedBy), JSON.stringify(d.attributeMap), m.source.format,
    ],
  );
}

/** Dimension-preserving repair: a polygon stays polygonal, a line stays a line. */
const FIX = `ST_CollectionExtract(ST_MakeValid(g), CASE ST_Dimension(g) WHEN 0 THEN 1 WHEN 1 THEN 2 ELSE 3 END)`;

async function fixGeometries(db: Queryable, mode: 'fix' | 'reject', srid: number): Promise<FixedGeometry[]> {
  const invalid = await db.query(
    `SELECT idx, ST_IsValidReason(g) AS reason FROM pesisir_import_stage WHERE NOT ST_IsValid(g) ORDER BY idx`,
  );
  if (invalid.rows.length && mode === 'reject') {
    throw new ImportError(
      `Invalid geometries and invalidGeometry is "reject", nothing was imported:\n${list(invalid.rows.map((r) => `feature ${r.idx}: ${r.reason}`))}`,
    );
  }

  const fixed = new Map<number, FixedGeometry>();
  const repair = async (stageLabel: string) => {
    const { rows } = await db.query(
      `UPDATE pesisir_import_stage s
         SET g = fixed.g
       FROM (SELECT idx, ${FIX} AS g, ST_IsValidReason(g) AS reason,
                    CASE WHEN ST_Dimension(g) = 2 THEN ST_Area(g) END AS area_before
             FROM pesisir_import_stage WHERE NOT ST_IsValid(g)) fixed
       WHERE s.idx = fixed.idx
       RETURNING s.idx, fixed.reason, fixed.area_before, ST_IsEmpty(s.g) AS empty,
                 CASE WHEN ST_Dimension(s.g) = 2 THEN ST_Area(s.g) END AS area_after`,
    );
    const unfixable: string[] = [];
    for (const r of rows) {
      const index = Number(r.idx);
      if (r.empty) {
        unfixable.push(`feature ${index}: ${r.reason} (nothing usable left after repair)`);
        continue;
      }
      const before = r.area_before === null ? undefined : Number(r.area_before);
      const after = r.area_after === null ? undefined : Number(r.area_after);
      const areaChangePct = before && after !== undefined ? Math.round(((after - before) / before) * 10000) / 100 : undefined;
      const prev = fixed.get(index);
      const reason = stageLabel ? `${stageLabel}: ${r.reason}` : String(r.reason);
      fixed.set(index, { index, reason: prev ? `${prev.reason}; ${reason}` : reason, ...(areaChangePct !== undefined ? { areaChangePct } : {}) });
    }
    if (unfixable.length) {
      throw new ImportError(`Some geometries cannot be repaired, nothing was imported:\n${list(unfixable)}`);
    }
  };

  if (invalid.rows.length) await repair('');
  if (srid !== 4326) {
    await db.query('UPDATE pesisir_import_stage SET g = ST_Transform(g, 4326)');
    // Reprojection can, rarely, turn a valid ring invalid; repair those too and say so.
    if (mode === 'reject') {
      const after = await db.query(`SELECT idx, ST_IsValidReason(g) AS reason FROM pesisir_import_stage WHERE NOT ST_IsValid(g) ORDER BY idx`);
      if (after.rows.length) {
        throw new ImportError(
          `Geometries became invalid after reprojection and invalidGeometry is "reject":\n${list(after.rows.map((r) => `feature ${r.idx}: ${r.reason}`))}`,
        );
      }
    } else {
      await repair('after reprojection');
    }
  }
  return [...fixed.values()].sort((a, b) => a.index - b.index);
}

async function checkBounds(db: Queryable, m: Manifest) {
  const [w, s, e, n] = m.bounds ?? DEFAULT_BOUNDS;
  const { rows } = await db.query(
    `SELECT idx, ST_X(ST_PointOnSurface(g)) AS x, ST_Y(ST_PointOnSurface(g)) AS y
     FROM pesisir_import_stage WHERE NOT ST_CoveredBy(g, ST_MakeEnvelope($1, $2, $3, $4, 4326)) ORDER BY idx`,
    [w, s, e, n],
  );
  if (rows.length) {
    const where = rows.map((r) => `feature ${r.idx}: near lon ${Number(r.x).toFixed(4)}, lat ${Number(r.y).toFixed(4)}`);
    throw new ImportError(
      `After reprojection from ${m.dataset.sourceCrs}, some features fall outside [${w}, ${s}, ${e}, ${n}]. ` +
        `The sourceCrs is probably wrong, nothing was imported:\n${list(where)}`,
    );
  }
}

async function checkPolygonal(db: Queryable, table: string) {
  const { rows } = await db.query(
    `SELECT idx, GeometryType(g) AS type FROM pesisir_import_stage WHERE ST_Dimension(g) <> 2 ORDER BY idx`,
  );
  if (rows.length) {
    throw new ImportError(`${table} holds areas only; these features are not polygons:\n${list(rows.map((r) => `feature ${r.idx}: ${r.type}`))}`);
  }
}

const INSERTS: Record<Manifest['target']['table'], string> = {
  layer_features: `INSERT INTO layer_features (dataset_id, dataset_version, geom, attributes)
    SELECT $1, $2, g, attrs FROM pesisir_import_stage ORDER BY idx`,
  admin_areas: `INSERT INTO admin_areas (dataset_id, dataset_version, level, code, name, parent_code, ncvi_value, ncvi_reference, geom)
    SELECT $1, $2, (cols->>'level')::admin_level, cols->>'code', cols->>'name', cols->>'parent_code',
           (cols->>'ncvi_value')::numeric, cols->>'ncvi_reference', ST_Multi(g)
    FROM pesisir_import_stage ORDER BY idx`,
  places: `INSERT INTO places (dataset_id, dataset_version, name, kind, state, district, geom)
    SELECT $1, $2, cols->>'name', cols->>'kind', cols->>'state', cols->>'district', g
    FROM pesisir_import_stage ORDER BY idx`,
  lots: `INSERT INTO lots (dataset_id, dataset_version, lot_no, mukim, state, district, geom)
    SELECT $1, $2, cols->>'lot_no', cols->>'mukim', cols->>'state', cols->>'district', ST_Multi(g)
    FROM pesisir_import_stage ORDER BY idx`,
};

/**
 * Loads one dataset version. Runs its own transaction on `db`: on any error nothing is
 * written, and with `dryRun` everything is checked and then rolled back.
 */
export async function loadDataset(db: Queryable, manifest: Manifest, features: MappedFeature[], options: LoadOptions = {}): Promise<ImportReport> {
  const srid = sridOf(manifest.dataset.sourceCrs);
  const table = manifest.target.table;
  const { id, version } = manifest.dataset;

  await db.query('BEGIN');
  try {
    await checkCrs(db, manifest, options.prj);
    await insertDataset(db, manifest);
    await db.query(
      `CREATE TEMP TABLE pesisir_import_stage (idx int PRIMARY KEY, g geometry NOT NULL, attrs jsonb, cols jsonb) ON COMMIT DROP`,
    );
    await stage(db, features, srid);
    const fixed = await fixGeometries(db, manifest.invalidGeometry ?? 'fix', srid);
    await checkBounds(db, manifest);
    if (table === 'admin_areas' || table === 'lots') await checkPolygonal(db, table);

    const inserted = await db.query(INSERTS[table], [id, version]);
    if (inserted.rowCount !== features.length) {
      throw new ImportError(`Expected to store ${features.length} features but stored ${inserted.rowCount}.`);
    }
    const ext = await db.query(
      `SELECT ST_XMin(e) AS w, ST_YMin(e) AS s, ST_XMax(e) AS e, ST_YMax(e) AS n
       FROM (SELECT ST_Extent(g)::box2d AS e FROM pesisir_import_stage) x`,
    );
    const r = ext.rows[0];
    const bbox = r && r.w !== null ? ([Number(r.w), Number(r.s), Number(r.e), Number(r.n)] as [number, number, number, number]) : null;

    await db.query('UPDATE datasets SET sealed_at = now() WHERE id = $1 AND version = $2', [id, version]);
    await db.query(options.dryRun ? 'ROLLBACK' : 'COMMIT');
    return {
      dataset: { id, version },
      table,
      sourceCrs: manifest.dataset.sourceCrs,
      featureCount: features.length,
      fixed,
      warnings: options.warnings ?? [],
      bbox,
      dryRun: Boolean(options.dryRun),
      sealed: !options.dryRun,
    };
  } catch (err) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw err;
  }
}
