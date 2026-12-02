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

/**
 * True if `host` reaches the same Neon endpoint as `prodHost`. Neon serves one endpoint
 * under several names (`ep-x`, `ep-x-pooler`, `ep-x-dsr`, `ep-x-dsr-pooler`, …), so compare
 * the endpoint id (`ep-x`) and the rest of the domain, not the full host.
 */
export function isSameEndpoint(host: string, prodHost: string): boolean {
  const [label, ...domain] = host.toLowerCase().split('.');
  const [prodLabel, ...prodDomain] = prodHost.toLowerCase().split('.');
  const prodId = prodLabel.replace(/(-dsr)?(-pooler)?$/, '');
  return domain.join('.') === prodDomain.join('.') && (label === prodId || label.startsWith(`${prodId}-`));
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
    if (isSameEndpoint(host, prodHost)) {
      throw new DatabaseConfigError('Refusing to connect: this preview deployment points at the production database.');
    }
  }
  return url;
}

/** True if this URL points at the production endpoint (used by scripts that must never write there). */
export function pointsAtProduction(url: string, env: DatabaseEnv): boolean {
  const prodHost = env.PRODUCTION_DATABASE_HOST?.trim();
  return Boolean(prodHost) && isSameEndpoint(databaseHost(url), prodHost!);
}
