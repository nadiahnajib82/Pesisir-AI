// GET /api/layers — the map's layer toggles (T-6): every overlay layer with a pinned,
// sealed version, with its dataset version and demo flag. Layers the config reads but
// that have no pinned version are listed under `unavailable`, so the map shows them as
// unavailable instead of hiding them.

import { connection } from 'next/server';

import { withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { loadActiveConfig } from '@/lib/config';
import { layerRequestsFromConfig } from '@/lib/geo/requests';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS, unavailableResponse } from '@/lib/geo/queries/http';
import { listPinnedLayers } from '@/lib/geo/queries/layers';

const ROUTE = '/api/layers';

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const config = loadActiveConfig();
  try {
    const layers = await listPinnedLayers(getDb(), config.datasets);
    const pinned = new Set(layers.map((l) => l.layerId));
    const unavailable = layerRequestsFromConfig(config)
      .map((r) => r.layerId)
      .filter((id) => !pinned.has(id));
    return Response.json(
      { layers, unavailable, isDemo: layers.some((l) => l.dataset.isDemo) },
      { headers: LAYER_CACHE_HEADERS },
    );
  } catch (e) {
    return unavailableResponse(ROUTE, e);
  }
});
