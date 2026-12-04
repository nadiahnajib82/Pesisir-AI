// The states and districts for the location form (T-17), from the pinned admin-boundaries
// dataset versions. Server only. Names only, no geometry: the form sends the chosen state and
// district as `AssessmentInput.state` / `district`, which the compliance engine compares with
// each rule's jurisdiction (lib/compliance/triggers.ts).

import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import { groupAdminAreas, type AdminAreaList, type AdminRow } from '../admin';
import { pinnedRowsFilter, type SqlExecutor } from './features';
import type { DatasetPins } from './pins';

/** Every pinned state and district, with its dataset version. Exposed for tests. */
export function adminAreaListQuery(pins: DatasetPins): SQL {
  return sql`SELECT a.level, a.code, a.name, a.parent_code,
      d.id AS dataset_id, d.version AS dataset_version, d.status, d.is_demo
    FROM admin_areas a
    JOIN datasets d ON d.id = a.dataset_id AND d.version = a.dataset_version
    WHERE a.level IN ('state', 'district') AND ${pinnedRowsFilter('a', pins)}
    ORDER BY a.level DESC, a.name, a.code`;
}

export type { AdminAreaList };

export async function listAdminAreas(db: SqlExecutor, pins: DatasetPins): Promise<AdminAreaList> {
  const { rows } = await db.execute(adminAreaListQuery(pins));
  return groupAdminAreas(rows as AdminRow[]);
}
