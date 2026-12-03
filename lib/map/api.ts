// Shapes of the T-6 map endpoints as the browser sees them (T-17). Types only: the
// browser never imports lib/geo/queries, it calls these routes:
// - GET /api/layers            → LayerList
// - GET /api/layers/{layerId}  → LayerFeatures (404 with a Msg when not pinned)
// - GET /api/overview          → OverviewCollection (lib/geo/overview)

import type { DatasetRef, Msg, OverlayOp } from '@/types';

export type { OverviewCollection, OverviewFeature } from '@/lib/geo/overview';

export interface LayerInfo {
  layerId: string;
  title: string;
  overlayOp: OverlayOp;
  dataset: DatasetRef;
}

export interface LayerList {
  layers: LayerInfo[];
  /** Layers the config reads but that have no pinned version: shown as unavailable, never hidden. */
  unavailable: string[];
  isDemo: boolean;
}

export interface LayerFeatures {
  type: 'FeatureCollection';
  features: { type: 'Feature'; id: number; geometry: unknown; properties: Record<string, unknown> }[];
  truncated: boolean;
  isDemo: boolean;
}

export interface ApiError {
  error: Msg;
}

export const MAP_ENDPOINTS = {
  layers: '/api/layers',
  layer: (layerId: string) => `/api/layers/${encodeURIComponent(layerId)}`,
  overview: '/api/overview',
} as const;
