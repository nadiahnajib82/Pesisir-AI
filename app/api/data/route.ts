// GET /api/data — the data & methodology catalogue for /data (T-15): every pinned dataset
// with its metadata and demo flag, the layers the config needs but cannot read, the active
// methodology / DSI / rules versions with status and counts, and the validation register
// from data/open-items.json. Nothing is hard-coded: a new pin or an edited open-items.json
// shows up without a code change.

import { connection } from 'next/server';

import { loadActiveConfig, loadOpenItems } from '@/lib/config';
import { buildDataCatalogue, type PinnedDatasetRow } from '@/lib/geo/catalogue';
import { listPinnedDatasets } from '@/lib/geo/queries/datasets';
import { getDb } from '@/lib/geo/queries/db';
import { LAYER_CACHE_HEADERS } from '@/lib/geo/queries/http';

export async function GET(): Promise<Response> {
  await connection();
  const config = loadActiveConfig();
  let rows: PinnedDatasetRow[] | null = null;
  try {
    rows = await listPinnedDatasets(getDb(), config.datasets);
  } catch (e) {
    // Config and open items need no database, so they are still served; datasets read as unknown.
    console.error('/api/data: dataset query failed', e instanceof Error ? e.name : 'unknown error');
  }
  const catalogue = buildDataCatalogue(rows, config, loadOpenItems());
  // Pins and open-items.json only change with a deployment, which clears the CDN cache.
  // A failed read must not be cached.
  return Response.json(catalogue, { headers: rows === null ? { 'Cache-Control': 'no-store' } : LAYER_CACHE_HEADERS });
}
