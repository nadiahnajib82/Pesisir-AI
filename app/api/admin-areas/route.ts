// GET /api/admin-areas — the states and districts for the location form (T-17): names from the
// pinned admin-boundaries dataset versions, grouped by state. No geometry.
//
// Protection (T-20): the Vercel Firewall rate limit on /api/*, no query parameters (so the CDN
// cache cannot be bypassed), cached like the map layers; a database failure → 503 with no details.

import { connection } from 'next/server';

import { logCause, withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { loadActiveConfig } from '@/lib/config';
import { listAdminAreas } from '@/lib/geo/queries/admin';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS } from '@/lib/geo/queries/http';

const ROUTE = '/api/admin-areas';

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  try {
    const list = await listAdminAreas(getDb(), loadActiveConfig().datasets);
    return Response.json(list, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    logCause(ROUTE, 'admin_query_failed', e);
    return errorResponse(503, { key: 'geo.admin.unavailable' });
  }
});
