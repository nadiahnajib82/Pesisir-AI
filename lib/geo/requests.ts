// Which layers a site is overlaid on, and how far to look around it (T-6). Pure.
//
// Taken from the pinned config, so no distance is written in code: the search radius for a
// layer is the largest distance any rule trigger or DSI evaluator (T-11) on that layer
// uses. A layer read only by CVI parameters gets radius 0 (features touching the site).

import type { ActiveConfig } from '@/lib/config';
import { dsiSearchRadii } from '@/lib/suitability/evaluators';
import type { LayerRequest } from './context';

/** Every layer id the pinned config reads (DSI criteria, rule triggers, CVI source layers), with its search radius. */
export function layerRequestsFromConfig(config: Pick<ActiveConfig, 'dsiConfig' | 'rules' | 'methodology'>): LayerRequest[] {
  const radius = new Map<string, number>();
  const want = (layerId: string, distanceM = 0) => radius.set(layerId, Math.max(radius.get(layerId) ?? 0, distanceM));

  for (const c of config.dsiConfig.config.criteria) for (const l of c.layers ?? []) want(l);
  for (const [layerId, distanceM] of dsiSearchRadii(config.dsiConfig.config)) want(layerId, distanceM);
  for (const r of config.rules.config.rules) {
    for (const t of r.triggers) if (t.kind === 'layer') want(t.layer, t.distanceM ?? 0);
  }
  for (const comp of config.methodology.config.components) {
    for (const p of comp.parameters) if (p.sourceLayer) want(p.sourceLayer);
  }

  return [...radius.keys()].sort().map((layerId) => ({ layerId, searchRadiusM: radius.get(layerId)! }));
}

/** Same layers, each searched at least `minRadiusM` around the site (e.g. for a report map). */
export function widenRequests(requests: readonly LayerRequest[], minRadiusM: number): LayerRequest[] {
  return requests.map((r) => ({ ...r, searchRadiusM: Math.max(r.searchRadiusM, minRadiusM) }));
}
