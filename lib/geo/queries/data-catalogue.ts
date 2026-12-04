// The data & methodology catalogue (T-15), read once for both GET /api/data and the /data page
// (T-17), so the two always agree. Server only.

import 'server-only';

import { logCause } from '@/lib/api/log';
import { loadActiveConfig, loadOpenItems } from '@/lib/config';
import { buildDataCatalogue, type DataCatalogue, type PinnedDatasetRow } from '@/lib/geo/catalogue';
import { listPinnedDatasets } from './datasets';
import { getDb } from './db';
import type { SqlExecutor } from './features';

/** The catalogue, and whether the dataset rows could be read (a failed read must not be cached). */
export async function readDataCatalogue(route: string, db: SqlExecutor = getDb()): Promise<{ catalogue: DataCatalogue; datasetsRead: boolean }> {
  const config = loadActiveConfig();
  let rows: PinnedDatasetRow[] | null = null;
  try {
    rows = await listPinnedDatasets(db, config.datasets);
  } catch (e) {
    // Config and open items need no database, so they are still served; datasets read as unknown.
    logCause(route, 'dataset_query_failed', e);
  }
  return { catalogue: buildDataCatalogue(rows, config, loadOpenItems()), datasetsRead: rows !== null };
}
