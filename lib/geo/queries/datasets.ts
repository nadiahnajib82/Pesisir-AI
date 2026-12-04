// Pinned dataset metadata for /data (T-15). Server only.
//
// Reads every `datasets` row whose version is pinned in data/active.json and sealed, so a
// newly pinned version appears as soon as the pin moves, with no code change.

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import type { VerificationStatus } from '@/types';
import type { PinnedDatasetRow, SourceFormat } from '../catalogue';
import { pinnedDatasetsFilter, type SqlExecutor } from './features';
import type { DatasetPins } from './pins';

/** Metadata of every pinned, sealed dataset version. Exposed for tests. */
export function pinnedDatasetsQuery(pins: DatasetPins): SQL {
  return sql`SELECT d.id, d.version, d.title, d.custodian, d.source_format,
      to_char(d.published, 'YYYY-MM-DD') AS published,
      d.coverage, d.source_crs, d.scale, d.licence, d.limitations, d.status, d.is_demo, d.layer_id
    FROM datasets d
    WHERE ${pinnedDatasetsFilter('d', pins)}
    ORDER BY d.id`;
}

export async function listPinnedDatasets(db: SqlExecutor, pins: DatasetPins): Promise<PinnedDatasetRow[]> {
  const { rows } = await db.execute(pinnedDatasetsQuery(pins));
  return rows.map((r) => ({
    id: String(r.id),
    version: String(r.version),
    title: String(r.title),
    custodian: String(r.custodian),
    format: r.source_format === null ? null : (r.source_format as SourceFormat),
    published: r.published === null ? null : String(r.published),
    coverage: String(r.coverage),
    sourceCrs: String(r.source_crs),
    scale: String(r.scale),
    licence: String(r.licence),
    limitations: Array.isArray(r.limitations) ? r.limitations.map(String) : [],
    status: r.status as VerificationStatus,
    isDemo: Boolean(r.is_demo),
    layerId: r.layer_id === null ? null : String(r.layer_id),
  }));
}
