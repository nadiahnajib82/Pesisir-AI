// Demo Site A as a SiteContext, rebuilt from facts.json (measured through lib/geo by
// tests/db/demo-seed.test.ts), so engines can run on it without a database.
import type { AssessmentInput, LayerFinding, SiteContext } from '@/types';
import { FACT_RADIUS_M, type SiteFacts } from './facts';

/** Every layer in facts.json searched FACT_RADIUS_M around the site, the way lib/geo would report it. */
export function factsToContext(input: AssessmentInput, facts: SiteFacts): SiteContext {
  const layers: LayerFinding[] = Object.entries(facts.layers).map(([layerId, l]) => {
    if (l.status === 'unavailable') return { layerId, status: 'unavailable' };
    const features = (l.features ?? []).map((f, i) => ({
      featureId: i + 1,
      intersects: f.intersects,
      distanceM: f.distanceM,
      ...(f.overlapHa === undefined ? {} : { overlapM2: f.overlapHa * 1e4 }),
      attributes: f.attributes,
    }));
    return {
      layerId,
      status: features.length > 0 ? 'intersects' : 'clear',
      overlayOp: 'distance',
      detail: { searchRadiusM: FACT_RADIUS_M, ...(features[0] ? { attributes: features[0].attributes } : {}) },
      features,
    };
  });
  return {
    input,
    areaM2: facts.site.areaHa * 1e4,
    inSupportedArea: facts.site.inPilotArea ? 'yes' : 'no',
    spatialUnit: facts.site.upzp ? { scale: 'upzp', id: facts.site.upzp.code } : { scale: 'site' },
    layers,
    datasets: [],
  };
}
