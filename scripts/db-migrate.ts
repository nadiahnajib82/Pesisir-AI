// Applies pending migrations in drizzle/ (T-2). Runs in every Vercel build, so each preview
// deployment migrates its own Neon branch before the app is built.
//   npm run db:migrate
// Uses node-postgres over a direct TCP connection, which works with Neon and with the plain
// PostGIS database CI starts for the integration tests.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { requireOrSkip } from './db-env';

async function main() {
  const url = requireOrSkip('db:migrate');
  if (!url) return;
  const pool = new Pool({ connectionString: url });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: 'drizzle' });
    console.log('db:migrate: migrations applied.');
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('db:migrate failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
