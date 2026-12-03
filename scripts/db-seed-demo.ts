// Seeds the demo data set (T-5) into a fresh database branch, so every preview has data.
//
//   npm run db:seed            (after npm run db:migrate; `npm run db:setup` runs both)
//
// - Loads every dataset in scripts/seed/demo through the import pipeline (T-4): each is
//   checked, reprojected to EPSG:4326 and sealed, and is flagged is_demo and draft.
// - Never runs on production: skipped when VERCEL_ENV=production or when DATABASE_URL is
//   the PRODUCTION_DATABASE_HOST endpoint (e.g. a local run pointed at production).
// - Idempotent: dataset versions already present are left alone.
// - Vercel runs it on every preview build (`npm run vercel-build`), so each preview's own
//   Neon branch is seeded automatically.
import { Client } from 'pg';

import { loadActiveConfig } from '../lib/config';
import { requireOrSkip } from './db-env';
import { ImportError } from './import';
import { demoManifests, demoSeedSkipReason, pinProblems, seedDemo } from './seed/demo-seed';

async function main() {
  if (process.env.VERCEL_ENV === 'production') {
    // Checked before DATABASE_URL, so a production build never even looks for a database here.
    console.log('db:seed: production build — demo seed skipped.');
    return;
  }
  const url = requireOrSkip('db:seed');
  if (!url) return;
  const skip = demoSeedSkipReason(url, { VERCEL_ENV: process.env.VERCEL_ENV, PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST });
  if (skip) {
    console.log(`db:seed: ${skip}`);
    return;
  }

  const manifests = demoManifests();
  for (const p of pinProblems(manifests, loadActiveConfig().datasets)) console.warn(`db:seed: warning: ${p}`);

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { loaded, skipped } = await seedDemo(client, { manifests, log: (line) => console.log(`db:seed: ${line}`) });
    console.log(`db:seed: done — ${loaded.length} loaded, ${skipped.length} already present. All demo data is flagged is_demo and draft.`);
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof ImportError ? `db:seed: ${err.message}` : `db:seed failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
