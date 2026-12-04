// Pinned dataset metadata for /data (T-15). Needs DATABASE_URL for a disposable database
// with migrations applied (npm run db:migrate). Never point this at production.
//   DATABASE_URL=... npm run test:db
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { listPinnedDatasets } from '@/lib/geo/queries/datasets';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const pool = new Pool({ connectionString: url });
const db = drizzle({ client: pool });
const DS = `t${process.pid}-catalogue`;

async function insertVersion(version: string, format: string | null, sealed: boolean) {
  await pool.query(
    `INSERT INTO datasets (id, version, title, custodian, published, coverage, source_crs, scale, licence, limitations,
       is_demo, source_format)
     VALUES ($1, $2, 'Test title', 'Test custodian', '2026-11-01', 'Pilot', 'EPSG:3375', '1:5000', 'Demo', '["Illustrative"]',
       true, $3)`,
    [DS, version, format],
  );
  if (sealed) await pool.query('UPDATE datasets SET sealed_at = now() WHERE id = $1 AND version = $2', [DS, version]);
}

beforeAll(async () => {
  await insertVersion('1', 'geojson', true);
  await insertVersion('2', null, true);
  await insertVersion('3', 'csv', false);
});

afterAll(async () => {
  await pool.end();
});

describe('listPinnedDatasets', () => {
  it('returns the pinned, sealed version with its metadata', async () => {
    expect(await listPinnedDatasets(db, { [DS]: '1' })).toEqual([
      {
        id: DS,
        version: '1',
        title: 'Test title',
        custodian: 'Test custodian',
        format: 'geojson',
        published: '2026-11-01',
        coverage: 'Pilot',
        sourceCrs: 'EPSG:3375',
        scale: '1:5000',
        licence: 'Demo',
        limitations: ['Illustrative'],
        status: 'draft',
        isDemo: true,
        layerId: null,
      },
    ]);
  });

  it('shows a newly pinned version as soon as the pin moves', async () => {
    const [row] = await listPinnedDatasets(db, { [DS]: '2' });
    expect(row).toMatchObject({ version: '2', format: null });
  });

  it('skips unpinned datasets and unsealed versions', async () => {
    expect(await listPinnedDatasets(db, {})).toEqual([]);
    expect(await listPinnedDatasets(db, { [DS]: '3' })).toEqual([]);
  });
});

describe('source_format on a sealed version', () => {
  it('cannot change', async () => {
    await expect(pool.query(`UPDATE datasets SET source_format = 'csv' WHERE id = $1 AND version = '1'`, [DS])).rejects.toThrow(/sealed/);
    await expect(pool.query(`UPDATE datasets SET source_format = 'csv' WHERE id = $1 AND version = '2'`, [DS])).rejects.toThrow(/sealed/);
  });

  it('only accepts the import formats', async () => {
    await expect(
      pool.query(
        `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence, is_demo, source_format)
         VALUES ($1, '9', 't', 't', 't', 'EPSG:4326', 't', 't', true, 'kml')`,
        [DS],
      ),
    ).rejects.toThrow();
  });
});
