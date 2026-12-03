// GET /api/overview — the national/state overview map layer (brief §6; T-6): every pinned
// UPZP with its published NCVI value, and its class only when the pinned methodology has
// verified class boundaries (null otherwise: shown as unclassified).

import { connection } from 'next/server';

import { loadActiveConfig } from '@/lib/config';
import { getDb } from '@/lib/geo/queries/db';
import { LAYER_CACHE_HEADERS, unavailableResponse } from '@/lib/geo/queries/http';
import { upzpOverview } from '@/lib/geo/queries/layers';

export async function GET(): Promise<Response> {
  await connection();
  const config = loadActiveConfig();
  try {
    const overview = await upzpOverview(getDb(), config.datasets, config.methodology.config.classification);
    return Response.json(overview, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    return unavailableResponse('/api/overview', e);
  }
}
