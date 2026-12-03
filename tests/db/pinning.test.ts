// Database integration tests (T-2). Need DATABASE_URL for a disposable database with
// migrations applied (npm run db:migrate): a throwaway Neon branch, or the PostGIS
// container CI starts. Never point this at production.
//   DATABASE_URL=... npm run test:db
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { listPinnedLayerFeatures } from '@/lib/geo/queries/features';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const pool = new Pool({ connectionString: url });
const db = drizzle({ client: pool });
const RUN = `t${process.pid}`;
const DS = `${RUN}-coast`;
const LAYER = `${RUN}-coast-layer`;

const square = (x: number) =>
  JSON.stringify({ type: 'Polygon', coordinates: [[[x, 5], [x + 0.01, 5], [x + 0.01, 5.01], [x, 5.01], [x, 5]]] });

async function importVersion(version: string, xs: number[]) {
  await pool.query(
    `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence, is_demo, layer_id, overlay_op)
     VALUES ($1, $2, 'test', 'test', 'test', 'EPSG:4326', 'test', 'test', true, $3, 'intersects')`,
    [DS, version, LAYER],
  );
  for (const x of xs) {
    await pool.query(
      `INSERT INTO layer_features (dataset_id, dataset_version, geom, attributes)
       VALUES ($1, $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $4::jsonb)`,
      [DS, version, square(x), JSON.stringify({ x })],
    );
  }
  await pool.query('UPDATE datasets SET sealed_at = now() WHERE id = $1 AND version = $2', [DS, version]);
}

beforeAll(async () => {
  await importVersion('1', [103.1, 103.2]);
});

afterAll(async () => {
  // Test rows live only on the disposable branch; the branch is deleted afterwards.
  await pool.end();
});

describe('active dataset pins', () => {
  it('reads only the pinned version', async () => {
    const v1 = await listPinnedLayerFeatures(db, LAYER, { [DS]: '1' });
    expect(v1.map((f) => f.attributes.x)).toEqual([103.1, 103.2]);
    expect(v1.every((f) => f.datasetVersion === '1')).toBe(true);
    expect(v1[0].geometry).toMatchObject({ type: 'Polygon' });
  });

  it('importing a new version changes nothing until the pin moves', async () => {
    await importVersion('2', [104.0]);
    const stillV1 = await listPinnedLayerFeatures(db, LAYER, { [DS]: '1' });
    expect(stillV1.map((f) => f.attributes.x)).toEqual([103.1, 103.2]);

    const v2 = await listPinnedLayerFeatures(db, LAYER, { [DS]: '2' });
    expect(v2.map((f) => f.attributes.x)).toEqual([104.0]);
  });

  it('returns nothing for an unpinned dataset or an unsealed version', async () => {
    expect(await listPinnedLayerFeatures(db, LAYER, {})).toEqual([]);
    await pool.query(
      `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence, is_demo, layer_id, overlay_op)
       VALUES ($1, '3', 'test', 'test', 'test', 'EPSG:4326', 'test', 'test', true, $2, 'intersects')`,
      [DS, LAYER],
    );
    expect(await listPinnedLayerFeatures(db, LAYER, { [DS]: '3' })).toEqual([]);
  });
});

describe('sealed versions are immutable', () => {
  it('rejects adding, changing or removing features', async () => {
    await expect(
      pool.query(
        `INSERT INTO layer_features (dataset_id, dataset_version, geom) VALUES ($1, '1', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))`,
        [DS, square(105)],
      ),
    ).rejects.toThrow(/sealed/);
    await expect(pool.query(`UPDATE layer_features SET attributes = '{}' WHERE dataset_id = $1 AND dataset_version = '1'`, [DS])).rejects.toThrow(/sealed/);
    await expect(pool.query(`DELETE FROM layer_features WHERE dataset_id = $1 AND dataset_version = '1'`, [DS])).rejects.toThrow(/sealed/);
  });

  it('rejects changing or unsealing the dataset, but allows verification', async () => {
    await expect(pool.query(`UPDATE datasets SET title = 'x' WHERE id = $1 AND version = '1'`, [DS])).rejects.toThrow(/sealed/);
    await expect(pool.query(`UPDATE datasets SET sealed_at = NULL WHERE id = $1 AND version = '1'`, [DS])).rejects.toThrow(/sealed/);
    await expect(pool.query(`DELETE FROM datasets WHERE id = $1 AND version = '1'`, [DS])).rejects.toThrow(/sealed/);
    const ok = await pool.query(`UPDATE datasets SET status = 'verified' WHERE id = $1 AND version = '1'`, [DS]);
    expect(ok.rowCount).toBe(1);
  });
});

describe('schema rules', () => {
  it('keeps each layer id to one dataset', async () => {
    await expect(
      pool.query(
        `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence, is_demo, layer_id, overlay_op)
         VALUES ($1, '1', 'test', 'test', 'test', 'EPSG:4326', 'test', 'test', true, $2, 'intersects')`,
        [`${DS}-other`, LAYER],
      ),
    ).rejects.toThrow(/already belongs to another dataset/);
  });

  it('rejects geometries in another SRID', async () => {
    await expect(
      pool.query(
        `INSERT INTO layer_features (dataset_id, dataset_version, geom) VALUES ($1, '3', ST_SetSRID(ST_GeomFromGeoJSON($2), 3857))`,
        [DS, square(1)],
      ),
    ).rejects.toThrow(/SRID/i);
  });

  it('never stores notes and always sets an expiry', async () => {
    await expect(
      pool.query(
        `INSERT INTO assessments (inputs, config_versions, dataset_versions, result, is_demo)
         VALUES ('{"state":"x","notes":"free text"}', '{}', '{}', '{}', true)`,
      ),
    ).rejects.toThrow(/assessments_no_notes/);
    await expect(
      pool.query(
        `INSERT INTO assessments (inputs, config_versions, dataset_versions, result, is_demo)
         VALUES ('{"state":"x","site":{"type":"Polygon","notes":"nested"}}', '{}', '{}', '{}', true)`,
      ),
    ).rejects.toThrow(/assessments_no_notes/);
    const { rows } = await pool.query(
      `INSERT INTO assessments (inputs, config_versions, dataset_versions, result, is_demo)
       VALUES ('{"state":"x"}', '{}', '{}', '{}', true)
       RETURNING (expires_at - created_at) = interval '100 days' AS retention_ok`,
    );
    expect(rows[0].retention_ok).toBe(true);
  });

  it('keeps NCVI values to UPZPs, with a publication reference', async () => {
    const mp = JSON.stringify({ type: 'MultiPolygon', coordinates: [[[[103, 5], [103.1, 5], [103.1, 5.1], [103, 5]]]] });
    await expect(
      pool.query(
        `INSERT INTO admin_areas (dataset_id, dataset_version, level, code, name, ncvi_value, ncvi_reference, geom)
         VALUES ($1, '3', 'district', 'd1', 'D1', 0.5, 'ref', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))`,
        [DS, mp],
      ),
    ).rejects.toThrow(/admin_areas_ncvi_upzp_only/);
    await expect(
      pool.query(
        `INSERT INTO admin_areas (dataset_id, dataset_version, level, code, name, ncvi_value, geom)
         VALUES ($1, '3', 'upzp', 'u1', 'U1', 0.5, ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))`,
        [DS, mp],
      ),
    ).rejects.toThrow(/admin_areas_ncvi_has_reference/);
  });
});
