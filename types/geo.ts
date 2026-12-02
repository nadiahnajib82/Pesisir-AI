// Site context built by lib/geo from a point or polygon (ARCHITECTURE.md §7, §8.1; T-6).

import type { AssessmentInput } from './input';
import type { Msg, Tri } from './shared';

export type SpatialScale = 'national' | 'state' | 'upzp' | 'site';

export interface SpatialUnit {
  scale: SpatialScale;
  /** e.g. the UPZP id when `scale` is `upzp`. */
  id?: string;
}

/**
 * Result of overlaying the site on one layer. `unavailable` (layer missing, not pinned
 * or not covering the site) is never the same as `clear`.
 */
export type LayerStatus = 'intersects' | 'clear' | 'unavailable';

export interface LayerFinding {
  /** Stable layer id from dataset metadata, e.g. `setback-zone`. */
  layerId: string;
  status: LayerStatus;
  detail?: {
    areaM2?: number;
    distanceM?: number;
    attributes?: Record<string, unknown>;
  };
  /** Why the layer is unavailable, when it is. */
  reason?: Msg;
}

export interface SiteContext {
  input: AssessmentInput;
  /** Site area from the server-side geodesic calculation (T-6). */
  areaM2?: number;
  inSupportedArea: Tri;
  spatialUnit: SpatialUnit;
  layers: LayerFinding[];
}
