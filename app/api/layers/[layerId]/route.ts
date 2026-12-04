// GET /api/layers/{layerId}?bbox=west,south,east,north — one map layer as GeoJSON (T-6).
//
// Reads the pinned, sealed version only, simplified for display. 404 when the layer has
// no pinned version: the map then shows it as unavailable, never as empty.

import { connection } from 'next/server';
import { z } from 'zod';

import { withRoute } from '@/lib/api/log';
import { parseQuery } from '@/lib/api/query';
import { loadActiveConfig } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { isLayerId, parseBbox } from '@/lib/geo/validate';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS, unavailableResponse } from '@/lib/geo/queries/http';
import { isLayerLoaded, layerCollection } from '@/lib/geo/queries/layers';

const ROUTE = '/api/layers/[layerId]';
const QUERY = z.strictObject({ bbox: z.string().optional() });

// The context is typed by hand (Next 16's async params), like /api/assessments/[id], so tests can
// import this file under Vitest's type check, where the generated RouteContext does not exist.
export const GET = withRoute(ROUTE, async (request: Request, ctx: { params: Promise<{ layerId: string }> }): Promise<Response> => {
  await connection();
  const { layerId } = await ctx.params;
  if (!isLayerId(layerId)) return errorResponse(400, msg('geo.layers.invalid_id'));

  const query = parseQuery(new URL(request.url).searchParams, QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const bboxText = query.value.bbox ?? null;
  const bbox = parseBbox(bboxText);
  if (bboxText !== null && bbox === null) return errorResponse(400, msg('geo.layers.invalid_bbox'));

  try {
    const db = getDb();
    const collection = await layerCollection(db, layerId, loadActiveConfig().datasets, bbox ?? undefined);
    if (!collection) {
      // Same reasons as the site context: never loaded vs loaded but not pinned.
      const reason = (await isLayerLoaded(db, layerId)) ? 'geo.layer.not_pinned' : 'geo.layer.not_loaded';
      return errorResponse(404, msg(reason, { layer: layerId }));
    }
    return Response.json(collection, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    return unavailableResponse(ROUTE, e);
  }
});
