// Demo Site A facts measured through lib/geo (T-6 replaces T-5's hand-written SQL).
// The same pinned, sealed data and the same code path the app uses: loadSiteContext →
// SiteContext, then reshaped into the facts.json format the reference test reads.
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Client } from 'pg';

import { layerRequestsFromConfig, widenRequests } from '@/lib/geo/requests';
import { loadSiteContext } from '@/lib/geo/queries/site';
import type { ActiveConfig } from '@/lib/config';
import type { SiteContext, SitePolygon } from '@/types';
import { FACT_RADIUS_M, type LayerFacts, type SiteFacts } from '../reference/demo-site-a/facts';

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** Reshapes a SiteContext into the facts.json format. */
export function contextToFacts(context: SiteContext): SiteFacts {
  const layers: Record<string, LayerFacts> = {};
  for (const l of [...context.layers].sort((a, b) => (a.layerId < b.layerId ? -1 : 1))) {
    layers[l.layerId] =
      l.status === 'unavailable'
        ? { status: 'unavailable' }
        : {
            status: 'available',
            features: (l.features ?? []).map((f) => ({
              intersects: f.intersects,
              distanceM: Math.round(f.distanceM),
              ...(f.overlapM2 === undefined ? {} : { overlapHa: round(f.overlapM2 / 1e4, 2) }),
              attributes: f.attributes,
            })),
          };
  }
  return {
    site: {
      areaHa: round((context.areaM2 ?? NaN) / 1e4, 2),
      inPilotArea: context.inSupportedArea === 'yes',
      state: context.state?.name ?? null,
      district: context.district?.name ?? null,
      upzp:
        context.upzp && context.upzp.ncvi
          ? { code: context.upzp.code, ncvi: context.upzp.ncvi.value, reference: context.upzp.ncvi.reference }
          : null,
    },
    layers,
  };
}

/** Measures a site against the pinned demo data, searching every config layer FACT_RADIUS_M around it. */
export async function measureSite(client: Client, site: SitePolygon, config: ActiveConfig): Promise<SiteFacts> {
  const result = await loadSiteContext(
    drizzle({ client }),
    { state: '', district: '', site },
    config.datasets,
    widenRequests(layerRequestsFromConfig(config), FACT_RADIUS_M),
  );
  if (!result.ok) throw new Error(`site is invalid: ${result.errors.map((e) => e.key).join(', ')}`);
  return contextToFacts(result.context);
}
