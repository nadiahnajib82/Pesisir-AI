// Strict query-string validation for the public API routes (T-20).
//
// Every route declares the parameters it accepts as a Zod strict object. Anything else — an
// unknown parameter, the same parameter twice, a value that fails the schema — is refused with
// 400 before the database is touched. Refusing unknown parameters also stops callers from
// getting past the CDN cache by adding random `?x=…` values to cached GET routes.

import { z } from 'zod';

import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

/**
 * Longest value any query parameter may have. Routes set tighter limits in their own schema; the
 * one wider limit is the share link's `a` (MAX_SHARE_PARAM_CHARS), passed by /api/assess.
 */
export const MAX_QUERY_VALUE_CHARS = 256;

/** Longest whole query string accepted (all parameters together). */
export const MAX_QUERY_CHARS = 1024;

/**
 * Parameters Vercel itself adds to preview URLs (share links, deployment-protection bypass).
 * They are ignored here, never refused. Exact names only: a prefix match would let callers
 * add `?_vercelX=<random>` to get past the CDN cache.
 */
export const VERCEL_PARAMS: ReadonlySet<string> = new Set([
  '_vercel_share',
  '_vercel_jwt',
  'x-vercel-protection-bypass',
  'x-vercel-set-bypass-cookie',
]);

export const isVercelParam = (key: string): boolean => VERCEL_PARAMS.has(key);

export type QueryCheck<T> = { ok: true; value: T } | { ok: false; error: Msg };

/** Schema for a route that takes no query parameters. */
export const NO_QUERY = z.strictObject({});

const invalid = (): { ok: false; error: Msg } => ({ ok: false, error: msg('api.query.invalid') });

/**
 * Parses `params` against a strict object schema of string parameters (`z.strictObject`). The schema's own
 * refinements (lengths, formats) still produce the route's specific message keys: pass
 * `onSchemaError` to map them; otherwise `api.query.invalid` is returned.
 */
export interface QueryLimits {
  /** Longest value per parameter. Default MAX_QUERY_VALUE_CHARS. */
  maxValueChars?: number;
  /** Longest whole query string. Default MAX_QUERY_CHARS. */
  maxQueryChars?: number;
}

export function parseQuery<S extends z.ZodType>(
  params: URLSearchParams,
  schema: S,
  onSchemaError?: (issues: z.ZodError['issues']) => Msg | null,
  limits: QueryLimits = {},
): QueryCheck<z.output<S>> {
  const maxValue = limits.maxValueChars ?? MAX_QUERY_VALUE_CHARS;
  const maxQuery = limits.maxQueryChars ?? MAX_QUERY_CHARS;
  if (params.toString().length > maxQuery) return invalid();
  const raw: Record<string, string> = {};
  const seen = new Set<string>();
  for (const [key, value] of params) {
    if (isVercelParam(key)) continue;
    if (seen.has(key)) return invalid(); // the same parameter twice
    if (value.length > maxValue) return invalid();
    seen.add(key);
    raw[key] = value;
  }
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  const unknownKey = parsed.error.issues.some((i) => i.code === 'unrecognized_keys');
  if (unknownKey) return invalid();
  const mapped = onSchemaError?.(parsed.error.issues) ?? null;
  return mapped ? { ok: false, error: mapped } : invalid();
}
