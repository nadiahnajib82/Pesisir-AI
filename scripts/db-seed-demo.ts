// Seeds a minimal, clearly labelled demo dataset (T-2) so every preview branch has data to
// read. The real demo data set comes with T-5 through the import pipeline (T-4).
//
// - Never runs on production: skipped when VERCEL_ENV=production or when DATABASE_URL is
//   the PRODUCTION_DATABASE_HOST endpoint (e.g. a local run pointed at production).
// - Idempotent: does nothing if the demo dataset version already exists.
// - The dataset is sealed after loading, like any import.
//   npm run db:seed
import { Pool } from '@neondatabase/serverless';

import { DEMO_DATASETS } from './seed/demo';
import { pointsAtProduction } from '../lib/geo/queries/target';
import { requireOrSkip } from './db-env';

async function main() {
  if (process.env.VERCEL_ENV === 'production') {
    console.log('db:seed: production — demo seed skipped.');
    return;
  }
  const url = requireOrSkip('db:seed');
  if (!url) return;
  if (pointsAtProduction(url, { PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST })) {
    console.log('db:seed: DATABASE_URL is the production database — demo seed skipped.');
    return;
  }

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    for (const ds of DEMO_DATASETS) {
      const existing = await client.query('SELECT 1 FROM datasets WHERE id = $1 AND version = $2', [ds.id, ds.version]);
      if (existing.rowCount) {
        console.log(`db:seed: ${ds.id}@${ds.version} already present.`);
        continue;
      }
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence,
           limitations, status, is_demo, layer_id, overlay_op, used_by, attribute_map)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,'draft',true,$10,$11,$12::jsonb,$13::jsonb)`,
        [
          ds.id, ds.version, ds.title, ds.custodian, ds.coverage, ds.sourceCrs, ds.scale, ds.licence,
          JSON.stringify(ds.limitations), ds.layerId, ds.overlayOp, JSON.stringify(ds.usedBy),
          JSON.stringify(ds.attributeMap),
        ],
      );
      for (const f of ds.features) {
        await client.query(
          `INSERT INTO layer_features (dataset_id, dataset_version, geom, attributes)
           VALUES ($1, $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $4::jsonb)`,
          [ds.id, ds.version, JSON.stringify(f.geometry), JSON.stringify(f.attributes)],
        );
      }
      await client.query('UPDATE datasets SET sealed_at = now() WHERE id = $1 AND version = $2', [ds.id, ds.version]);
      await client.query('COMMIT');
      console.log(`db:seed: loaded ${ds.id}@${ds.version} (${ds.features.length} features).`);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('db:seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
