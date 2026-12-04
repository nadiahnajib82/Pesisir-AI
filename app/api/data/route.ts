// GET /api/data — the data & methodology catalogue for /data (T-15): every pinned dataset
// with its metadata and demo flag, the layers the config needs but cannot read, the active
// methodology / DSI / rules versions with status and counts, and the validation register
// from data/open-items.json. Nothing is hard-coded: a new pin or an edited open-items.json
// shows up without a code change.

import { connection } from 'next/server';

import { withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { readDataCatalogue } from '@/lib/geo/queries/data-catalogue';
import { errorResponse, LAYER_CACHE_HEADERS } from '@/lib/geo/queries/http';

const ROUTE = '/api/data';

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const { catalogue, datasetsRead } = await readDataCatalogue(ROUTE);
  // Pins and open-items.json only change with a deployment, which clears the CDN cache.
  // A failed read must not be cached.
  return Response.json(catalogue, { headers: datasetsRead ? LAYER_CACHE_HEADERS : { 'Cache-Control': 'no-store' } });
});
