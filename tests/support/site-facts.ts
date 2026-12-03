// Measures a site against the pinned, sealed demo data in PostGIS (T-5 tests only).
// Same filter as the app: only the versions pinned in data/active.json, and only sealed ones.
// T-6 replaces this with lib/geo; until then it anchors the Demo Site A facts to real data.
import type { SitePolygon } from '@/types';
import type { Queryable } from '@/scripts/import';
import { FACT_RADIUS_M, type LayerFacts, type SiteFacts } from '../reference/demo-site-a/facts';

const PINNED = `JOIN jsonb_each_text($1::jsonb) pin ON d.id = pin.key AND d.version = pin.value AND d.sealed_at IS NOT NULL`;
const SITE = `(SELECT ST_SetSRID(ST_GeomFromGeoJSON($2), 4326) AS g) s`;

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export async function measureSite(
  db: Queryable,
  site: SitePolygon,
  pins: Readonly<Record<string, string>>,
  layerIds: readonly string[],
): Promise<SiteFacts> {
  const params = [JSON.stringify(pins), JSON.stringify(site)];

  const area = await db.query(`SELECT ST_Area(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)::geography) / 1e4 AS ha`, [params[1]]);

  const admin = await db.query(
    `SELECT a.level, a.code, a.name, a.ncvi_value, a.ncvi_reference,
            ST_CoveredBy(s.g, a.geom) AS covers, ST_Area(ST_Intersection(s.g, a.geom)) AS overlap
     FROM admin_areas a JOIN datasets d ON d.id = a.dataset_id AND d.version = a.dataset_version ${PINNED}
     CROSS JOIN ${SITE}
     WHERE ST_Intersects(a.geom, s.g)
     ORDER BY a.level, overlap DESC, a.code`,
    params,
  );
  const best = (level: string) => admin.rows.find((r) => r.level === level);
  const upzp = best('upzp');

  const features = await db.query(
    `SELECT d.layer_id, f.attributes, ST_Intersects(f.geom, s.g) AS intersects,
            ST_Distance(f.geom::geography, s.g::geography) AS distance_m,
            CASE WHEN ST_Dimension(f.geom) = 2 THEN ST_Area(ST_Intersection(f.geom, s.g)::geography) END AS overlap_m2
     FROM layer_features f JOIN datasets d ON d.id = f.dataset_id AND d.version = f.dataset_version ${PINNED}
     CROSS JOIN ${SITE}
     WHERE d.layer_id IS NOT NULL AND ST_DWithin(f.geom::geography, s.g::geography, $3)
     ORDER BY d.layer_id, distance_m, f.id`,
    [...params, FACT_RADIUS_M],
  );
  const available = await db.query(`SELECT DISTINCT d.layer_id FROM datasets d ${PINNED} WHERE d.layer_id IS NOT NULL`, [params[0]]);
  const loaded = new Set(available.rows.map((r) => String(r.layer_id)));

  const layers: Record<string, LayerFacts> = {};
  for (const id of [...layerIds].sort()) {
    if (!loaded.has(id)) {
      layers[id] = { status: 'unavailable' };
      continue;
    }
    layers[id] = {
      status: 'available',
      features: features.rows
        .filter((r) => r.layer_id === id)
        .map((r) => ({
          intersects: Boolean(r.intersects),
          distanceM: Math.round(Number(r.distance_m)),
          ...(r.overlap_m2 === null ? {} : { overlapHa: round(Number(r.overlap_m2) / 1e4, 2) }),
          attributes: r.attributes as Record<string, unknown>,
        })),
    };
  }

  return {
    site: {
      areaHa: round(Number(area.rows[0]!.ha), 2),
      inPilotArea: admin.rows.some((r) => r.level === 'pilot_mask' && r.covers === true),
      state: (best('state')?.name as string | undefined) ?? null,
      district: (best('district')?.name as string | undefined) ?? null,
      upzp: upzp ? { code: String(upzp.code), ncvi: Number(upzp.ncvi_value), reference: String(upzp.ncvi_reference) } : null,
    },
    layers,
  };
}
