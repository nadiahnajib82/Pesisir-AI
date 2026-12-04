// GET /api/search?q=… — place and lot search for the home screen (T-8).
//
// Answers `SearchResponse` (lib/geo/search): ranked places (a point) and lots (a boundary
// usable directly as the site polygon), each flagged in / outside / unknown pilot coverage.
// Bad input → 400 `{ error: Msg }`; database failure → 503 without internal details.
//
// Results only change when a reviewed PR moves a dataset pin (a new deployment, which clears
// the CDN), so identical queries are served from the CDN; that keeps typing-as-you-search
// fast and spares the database.
//
// Protection (T-20): the Vercel Firewall rate limit on /api/* (docs/api-protection.md), only the
// `q` parameter accepted (anything else → 400), the query length cap and the result limit.

import { connection } from 'next/server';
import { z } from 'zod';

import { logCause, withRoute } from '@/lib/api/log';
import { parseQuery } from '@/lib/api/query';
import { loadActiveConfig } from '@/lib/config';
import { parseSearchQuery } from '@/lib/geo/search';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS } from '@/lib/geo/queries/http';
import { searchPlacesAndLots } from '@/lib/geo/queries/search';
import { msg } from '@/lib/i18n/msg';

const ROUTE = '/api/search';
const QUERY = z.strictObject({ q: z.string().optional() });

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const parsed = parseSearchQuery(query.value.q ?? null);
  if (!parsed.ok) return errorResponse(400, parsed.error);

  try {
    const response = await searchPlacesAndLots(getDb(), parsed.q, loadActiveConfig().datasets);
    return Response.json(response, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    logCause(ROUTE, 'search_query_failed', e);
    return errorResponse(503, msg('search.unavailable'));
  }
});
