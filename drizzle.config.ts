// drizzle-kit configuration (T-2). Migrations are plain SQL files in drizzle/, reviewed in PRs.
// `npm run db:generate` writes a new migration from lib/geo/queries/schema.ts;
// `npm run db:migrate` applies pending migrations to the database in DATABASE_URL.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/geo/queries/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  // PostGIS owns these; never diff or drop them.
  extensionsFilters: ['postgis'],
  strict: true,
  verbose: true,
});
