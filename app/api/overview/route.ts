// GET /api/overview — the national/state overview map layer (brief §6; T-6): every pinned
// UPZP with its published NCVI value, and its class only when the pinned methodology has
// verified class boundaries (null otherwise: shown as unclassified).

import { connection } from 'next/server';

import { withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { loadActiveConfig } from '@/lib/config';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS, unavailableResponse } from '@/lib/geo/queries/http';
import { upzpOverview } from '@/lib/geo/queries/layers';

const ROUTE = '/api/overview';

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const config = loadActiveConfig();
  try {
    const overview = await upzpOverview(getDb(), config.datasets, config.methodology.config.classification);
    return Response.json(overview, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    return unavailableResponse(ROUTE, e);
  }
});
