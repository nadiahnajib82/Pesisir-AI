// Decides which database a process may connect to (T-2). Pure: takes the environment as
// an argument so it can be unit tested; ./db.ts passes `process.env`.
//
// Safety rule: a Vercel **preview** deployment must never reach the production database.
// The Neon–Vercel integration gives every preview its own `preview/<git-branch>` branch;
// this check is the second line of defence if that ever fails (for example a preview
// that inherited the production DATABASE_URL by mistake).

export interface DatabaseEnv {
  DATABASE_URL?: string;
  /** `production`, `preview` or `development`, set by Vercel. Unset locally and in CI. */
  VERCEL_ENV?: string;
  /** Host name of the production database endpoint (not a secret: it has no password). */
  PRODUCTION_DATABASE_HOST?: string;
}

export class DatabaseConfigError extends Error {
  override name = 'DatabaseConfigError';
}

/** Host of a postgres:// URL, lower-cased. Throws on anything that is not a postgres URL. */
export function databaseHost(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new DatabaseConfigError('DATABASE_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new DatabaseConfigError('DATABASE_URL must start with postgres:// or postgresql://.');
  }
  return parsed.hostname.toLowerCase();
}

/** Neon's pooled host adds `-pooler` to the endpoint id; compare endpoints, not URLs. */
function endpointOf(host: string): string {
  const [first, ...rest] = host.split('.');
  return [first.replace(/-pooler$/, ''), ...rest].join('.');
}

/**
 * Returns the connection string to use, or throws if this process must not connect.
 * Error messages never include the URL, so credentials cannot leak into logs.
 */
export function resolveDatabaseUrl(env: DatabaseEnv): string {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    throw new DatabaseConfigError('DATABASE_URL is not set. See .env.example.');
  }
  const host = databaseHost(url);

  if (env.VERCEL_ENV === 'preview') {
    const prodHost = env.PRODUCTION_DATABASE_HOST?.trim().toLowerCase();
    if (!prodHost) {
      throw new DatabaseConfigError(
        'PRODUCTION_DATABASE_HOST must be set for preview deployments so they can prove they are not using production.',
      );
    }
    if (endpointOf(host) === endpointOf(prodHost)) {
      throw new DatabaseConfigError('Refusing to connect: this preview deployment points at the production database.');
    }
  }
  return url;
}
