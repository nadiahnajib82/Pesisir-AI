// Site context built by lib/geo from a point or polygon (ARCHITECTURE.md §7, §8.1; T-6).

import type { AssessmentInput } from './input';
import type { DatasetRef, Msg, Tri } from './shared';

export type SpatialScale = 'national' | 'state' | 'upzp' | 'site';

export interface SpatialUnit {
  scale: SpatialScale;
  /** e.g. the UPZP code when `scale` is `upzp`. */
  id?: string;
}

/** Overlay operation declared per layer in `datasets.overlay_op` (ARCHITECTURE.md §8.1). */
export type OverlayOp = 'intersects' | 'within' | 'distance' | 'contains';

/**
 * Result of overlaying the site on one layer. `unavailable` (layer missing, not pinned
 * or not covering the site) is never the same as `clear`.
 *
 * `intersects` means the layer's overlay operation found a match:
 * - `intersects`: a feature touches or overlaps the site;
 * - `within`: the site lies inside a feature;
 * - `contains`: the site contains a feature;
 * - `distance`: a feature lies within `detail.searchRadiusM` of the site.
 */
export type LayerStatus = 'intersects' | 'clear' | 'unavailable';

/** One feature of a layer near the site. Engines read attributes through the layer's `attribute_map`. */
export interface FeatureFinding {
  featureId: number;
  /** True if the feature touches or overlaps the site. */
  intersects: boolean;
  /** Geodesic distance to the site in metres (0 when they intersect). */
  distanceM: number;
  /** Geodesic area of the overlap with the site in m²; polygon features and polygon sites only. */
  overlapM2?: number;
  attributes: Record<string, unknown>;
}

export interface LayerFinding {
  /** Stable layer id from dataset metadata, e.g. `setback-zone`. */
  layerId: string;
  status: LayerStatus;
  /** The pinned dataset version read for this layer. Absent when no pinned version exists. */
  dataset?: DatasetRef;
  /** Overlay operation the status was decided with. */
  overlayOp?: OverlayOp;
  detail?: {
    /** Total geodesic overlap with the site in m² (`intersects` layers, polygon sites). */
    areaM2?: number;
    /** Geodesic distance to the nearest feature found, in metres. */
    distanceM?: number;
    /**
     * How far around the site features were looked for. A `clear` distance layer means
     * "nothing within this distance", not "nothing anywhere".
     */
    searchRadiusM?: number;
    /** Attributes of the nearest matching feature. */
    attributes?: Record<string, unknown>;
  };
  /** Every feature that intersects the site or lies within `searchRadiusM`, nearest first. */
  features?: FeatureFinding[];
  /** Why the layer is unavailable, when it is. */
  reason?: Msg;
}

/** An administrative area the site falls in. */
export interface AdminAreaRef {
  code: string;
  name: string;
}

/** The UPZP planning unit the site falls in, with its published NCVI when there is one. */
export interface UpzpUnit extends AdminAreaRef {
  /** Published NCVI (never a site-level calculation, ARCHITECTURE.md §8.2). Null if none is published. */
  ncvi: { value: number; reference: string } | null;
  dataset: DatasetRef;
}

export interface SiteContext {
  input: AssessmentInput;
  /** Site area from the server-side geodesic calculation (T-6). Polygon input only. */
  areaM2?: number;
  inSupportedArea: Tri;
  /** Why coverage is `no` or `unknown`, when it is. */
  coverageReason?: Msg;
  /** The unit a vulnerability score applies to: the UPZP when one is found (score inherited from UPZP scale). */
  spatialUnit: SpatialUnit;
  state?: AdminAreaRef;
  district?: AdminAreaRef;
  upzp?: UpzpUnit;
  layers: LayerFinding[];
  /** Every dataset version read to build this context, for `Provenance.datasets`. */
  datasets: DatasetRef[];
}
