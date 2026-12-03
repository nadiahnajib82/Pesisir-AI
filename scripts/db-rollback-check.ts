// Proves every migration is reversible (T-2): runs each rollback in drizzle/down/ in reverse
// order, checks the database is empty again, then re-applies all migrations.
//
// DESTRUCTIVE — for throwaway databases only. Runs only when ALLOW_DB_ROLLBACK=yes, never on
// Vercel, and never against PRODUCTION_DATABASE_HOST. CI runs it on its PostGIS container.
//   ALLOW_DB_ROLLBACK=yes npm run db:rollback-check
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { pointsAtProduction } from '../lib/geo/queries/target';
import { scriptDatabaseUrl } from './db-env';

async function main() {
  if (process.env.ALLOW_DB_ROLLBACK !== 'yes') throw new Error('set ALLOW_DB_ROLLBACK=yes (throwaway databases only).');
  if (process.env.VERCEL_ENV) throw new Error('never runs on Vercel.');
  const url = scriptDatabaseUrl();
  if (!url) throw new Error('DATABASE_URL is not set.');
  if (pointsAtProduction(url, { PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST })) {
    throw new Error('refusing: DATABASE_URL is the production database.');
  }

  const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as { entries: { tag: string }[] };
  const pool = new Pool({ connectionString: url });
  try {
    const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations');
    const applied = journal.entries.slice(0, rows[0].n).map((e) => e.tag).reverse();
    for (const tag of applied) {
      await pool.query(readFileSync(join('drizzle', 'down', `${tag}.sql`), 'utf8'));
      console.log(`db:rollback-check: rolled back ${tag}`);
    }
    await pool.query('DELETE FROM drizzle.__drizzle_migrations');

    const tables = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'spatial_ref_sys'",
    );
    const types = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname IN ('admin_level','overlay_op','verification_status')",
    );
    if (tables.rows[0].n !== 0 || types.rows[0].n !== 0) {
      throw new Error(`rollback left ${tables.rows[0].n} tables and ${types.rows[0].n} enum types behind.`);
    }

    await migrate(drizzle({ client: pool }), { migrationsFolder: 'drizzle' });
    console.log(`db:rollback-check: ${applied.length} migrations rolled back cleanly and re-applied.`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('db:rollback-check failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
