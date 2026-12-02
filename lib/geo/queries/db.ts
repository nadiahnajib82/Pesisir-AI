// Server-only database connection (T-2). The only place a database client is created.
//
// - `import 'server-only'` makes the build fail if a Client Component imports this file,
//   so DATABASE_URL can never end up in a browser bundle.
// - ESLint forbids database clients everywhere except lib/geo/queries and scripts/
//   (eslint.config.mjs), so engines stay pure (ARCHITECTURE.md P1).
// - Use from route handlers and Server Components only.

import 'server-only';

import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

import * as schema from './schema';
import { resolveDatabaseUrl } from './target';

export function createDb(url: string) {
  return drizzle({ client: neon(url), schema });
}

export type Db = ReturnType<typeof createDb>;

let cached: Db | undefined;

/** The shared connection for this server instance. Throws a clear error if misconfigured. */
export function getDb(): Db {
  cached ??= createDb(
    resolveDatabaseUrl({
      DATABASE_URL: process.env.DATABASE_URL,
      VERCEL_ENV: process.env.VERCEL_ENV,
      PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST,
    }),
  );
  return cached;
}
