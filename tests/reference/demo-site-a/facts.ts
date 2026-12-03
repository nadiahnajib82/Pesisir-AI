// What PostGIS reports about Demo Site A in the seeded demo data (T-5).
//
// `facts.json` holds these facts. tests/db/demo-seed.test.ts measures them again after a
// real seed and fails if they drift, so the database-free reference test
// (tests/reference/demo-site-a.test.ts) always runs on what the demo data really contains.
// Since T-6 they are measured through lib/geo (`loadSiteContext` → `SiteContext`,
// tests/support/site-facts.ts), the same code path the app uses.
import type { ActiveConfig } from '@/lib/config';

/** Features farther than this from the site are left out of the facts. Covers every rule distance. */
export const FACT_RADIUS_M = 1500;

/** What the demo data says about one layer around the site. */
export interface LayerFacts {
  /** `unavailable`: no pinned, sealed dataset has this layer id. Never the same as no features. */
  status: 'available' | 'unavailable';
  /** Features within FACT_RADIUS_M, nearest first. */
  features?: {
    intersects: boolean;
    /** Geodesic distance to the site, rounded to the metre (0 when they intersect). */
    distanceM: number;
    /** Geodesic area of the overlap with the site in hectares, 2 decimals; polygons only. */
    overlapHa?: number;
    attributes: Record<string, unknown>;
  }[];
}

export interface SiteFacts {
  site: {
    areaHa: number;
    inPilotArea: boolean;
    state: string | null;
    district: string | null;
    upzp: { code: string; ncvi: number; reference: string } | null;
  };
  layers: Record<string, LayerFacts>;
}

/** Every layer id the pinned config reads: DSI criterion layers, rule layer triggers and CVI source layers. */
export function configLayerIds(config: ActiveConfig): string[] {
  const ids = new Set<string>();
  for (const c of config.dsiConfig.config.criteria) for (const l of c.layers ?? []) ids.add(l);
  for (const r of config.rules.config.rules) for (const t of r.triggers) if (t.kind === 'layer') ids.add(t.layer);
  for (const comp of config.methodology.config.components) for (const p of comp.parameters) if (p.sourceLayer) ids.add(p.sourceLayer);
  return [...ids].sort();
}
