// Shared by the database scripts: picks the connection string and applies the same safety
// checks as the app (lib/geo/queries/target.ts). Migrations prefer the direct (unpooled)
// connection that the Neon–Vercel integration provides as DATABASE_URL_UNPOOLED.
import { resolveDatabaseUrl } from '../lib/geo/queries/target';

export function scriptDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const url = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  if (!url) return undefined;
  return resolveDatabaseUrl({ ...env, DATABASE_URL: url });
}

/** On Vercel a missing DATABASE_URL is only tolerated outside production. */
export function requireOrSkip(scriptName: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const url = scriptDatabaseUrl(env);
  if (url) return url;
  if (env.VERCEL_ENV === 'production') {
    throw new Error(`${scriptName}: DATABASE_URL is not set for production.`);
  }
  console.warn(`${scriptName}: DATABASE_URL is not set — skipping.`);
  return null;
}
