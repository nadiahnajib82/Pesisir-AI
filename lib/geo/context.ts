// Turns what PostGIS found about a site into a SiteContext (ARCHITECTURE.md §8.1; T-6).
//
// Pure: lib/geo/queries runs the spatial queries against the pinned dataset versions and
// hands the plain rows here, so this file can be unit tested with fixtures and no database.
//
// Missing stays missing (P3): a layer that is not loaded, not pinned, has no features, or
// does not cover the site is `unavailable`, never `clear`.

import type {
  AdminAreaRef,
  AssessmentInput,
  DatasetRef,
  FeatureFinding,
  LayerFinding,
  Msg,
  OverlayOp,
  SiteContext,
  SpatialUnit,
  Tri,
  UpzpUnit,
  VerificationStatus,
} from '@/types';
import { msg } from '@/lib/i18n/msg';
import type { SiteGeometry } from './validate';

/** A dataset version as the queries read it from the `datasets` table. */
export interface RawDataset {
  id: string;
  version: string;
  status: VerificationStatus;
  isDemo: boolean;
  layerId: string | null;
  overlayOp: OverlayOp | null;
}

/** One feature of a pinned layer that intersects the site or lies within the search radius. */
export interface RawFeature {
  featureId: number;
  intersects: boolean;
  /** The site lies inside the feature (ST_CoveredBy(site, feature)). */
  siteWithin: boolean;
  /** The site contains the feature (ST_Covers(site, feature)). */
  siteContains: boolean;
  distanceM: number;
  /** Geodesic overlap in m², or null when the feature or the site is not a polygon. */
  overlapM2: number | null;
  attributes: Record<string, unknown>;
}

/** A layer whose dataset version is pinned and sealed. */
export interface RawLayer {
  dataset: RawDataset;
  /** Features in the pinned version, anywhere. 0 means the layer is empty, so unavailable. */
  featureCount: number;
  /** Geodesic area of the union of all overlaps in m² (overlapping features counted once), or null. */
  overlapM2: number | null;
  features: RawFeature[];
}

export interface RawAdminArea {
  code: string;
  name: string;
  dataset: RawDataset;
}

export interface RawUpzp extends RawAdminArea {
  ncviValue: number | null;
  ncviReference: string | null;
}

/** Everything the queries found about one site. */
export interface SiteQueryResult {
  /** Geodesic area of the site polygon in m²; null for a point. */
  areaM2: number | null;
  /** Pilot-area mask: null when no pinned pilot mask exists, so coverage is unknown. */
  pilot: { datasets: RawDataset[]; covered: boolean } | null;
  state: RawAdminArea | null;
  district: RawAdminArea | null;
  /** For a point, the UPZP containing it; for a polygon, the one it overlaps most. */
  upzp: RawUpzp | null;
  /** Requested layers that have a pinned, sealed version, keyed by layer id. */
  layers: Record<string, RawLayer>;
  /** Layer ids that exist in the database in any version, pinned or not. */
  loadedLayerIds: string[];
}

/** A layer the engines read, and how far around the site to look for its features. */
export interface LayerRequest {
  layerId: string;
  /** Metres. 0 means only features touching the site. */
  searchRadiusM: number;
}

/** Rounds to 0.01 so results do not depend on floating-point noise between PostGIS builds. */
export const roundMeasure = (v: number): number => Math.round(v * 100) / 100;

/** Square metres → hectares. */
export const toHectares = (m2: number): number => m2 / 10_000;

export function datasetRef(d: RawDataset): DatasetRef {
  return { id: d.id, version: d.version, status: d.status, isDemo: d.isDemo };
}

function coverage(raw: SiteQueryResult): { inSupportedArea: Tri; reason?: Msg } {
  if (raw.pilot === null) return { inSupportedArea: 'unknown', reason: msg('geo.coverage.mask_unavailable') };
  return raw.pilot.covered ? { inSupportedArea: 'yes' } : { inSupportedArea: 'no', reason: msg('geo.coverage.outside_pilot_area') };
}

function unavailable(layerId: string, reason: Msg, dataset?: RawDataset): LayerFinding {
  return {
    layerId,
    status: 'unavailable',
    ...(dataset ? { dataset: datasetRef(dataset), overlayOp: dataset.overlayOp ?? undefined } : {}),
    reason,
  };
}

/** True if a feature satisfies the layer's overlay operation. */
function matches(op: OverlayOp, f: RawFeature, searchRadiusM: number): boolean {
  switch (op) {
    case 'intersects':
      return f.intersects;
    case 'within':
      return f.siteWithin;
    case 'contains':
      return f.siteContains;
    case 'distance':
      return f.intersects || f.distanceM <= searchRadiusM;
  }
}

function featureFinding(f: RawFeature): FeatureFinding {
  return {
    featureId: f.featureId,
    intersects: f.intersects,
    distanceM: f.intersects ? 0 : roundMeasure(f.distanceM),
    ...(f.overlapM2 === null ? {} : { overlapM2: roundMeasure(f.overlapM2) }),
    attributes: f.attributes,
  };
}

/** Overlays one requested layer, following the overlay operation its dataset declares. */
export function layerFinding(request: LayerRequest, raw: SiteQueryResult, inSupportedArea: Tri): LayerFinding {
  const { layerId, searchRadiusM } = request;
  const layer = raw.layers[layerId];

  if (!layer) {
    return unavailable(layerId, raw.loadedLayerIds.includes(layerId) ? msg('geo.layer.not_pinned') : msg('geo.layer.not_loaded'));
  }
  const op = layer.dataset.overlayOp;
  if (op === null) return unavailable(layerId, msg('geo.layer.no_overlay_op'), layer.dataset);
  if (inSupportedArea === 'no') return unavailable(layerId, msg('geo.layer.outside_coverage'), layer.dataset);
  if (inSupportedArea === 'unknown') return unavailable(layerId, msg('geo.layer.coverage_unknown'), layer.dataset);
  if (layer.featureCount === 0) return unavailable(layerId, msg('geo.layer.empty'), layer.dataset);

  const features = [...layer.features]
    .sort((a, b) => a.distanceM - b.distanceM || a.featureId - b.featureId)
    .map((f) => ({ raw: f, finding: featureFinding(f) }));
  const hits = features.filter((f) => matches(op, f.raw, searchRadiusM));
  const nearest = hits[0];

  const detail: NonNullable<LayerFinding['detail']> = { searchRadiusM };
  if (op === 'intersects' && hits.length > 0 && layer.overlapM2 !== null) detail.areaM2 = roundMeasure(layer.overlapM2);
  if (nearest) {
    detail.distanceM = nearest.finding.distanceM;
    detail.attributes = nearest.finding.attributes;
  }

  return {
    layerId,
    status: hits.length > 0 ? 'intersects' : 'clear',
    dataset: datasetRef(layer.dataset),
    overlayOp: op,
    detail,
    features: features.map((f) => f.finding),
  };
}

const adminRef = (a: RawAdminArea): AdminAreaRef => ({ code: a.code, name: a.name });

function upzpUnit(u: RawUpzp): UpzpUnit {
  return {
    ...adminRef(u),
    ncvi: u.ncviValue === null || u.ncviReference === null ? null : { value: u.ncviValue, reference: u.ncviReference },
    dataset: datasetRef(u.dataset),
  };
}

/**
 * Builds the SiteContext for a validated site geometry from the query results.
 * `layers` keeps the order of `requests`.
 */
export function buildSiteContext(
  input: AssessmentInput,
  site: SiteGeometry,
  raw: SiteQueryResult,
  requests: readonly LayerRequest[],
): SiteContext {
  const { inSupportedArea, reason } = coverage(raw);
  const spatialUnit: SpatialUnit = raw.upzp ? { scale: 'upzp', id: raw.upzp.code } : { scale: 'site' };
  const layers = requests.map((r) => layerFinding(r, raw, inSupportedArea));

  const read = new Map<string, DatasetRef>();
  const note = (d: RawDataset) => read.set(`${d.id}@${d.version}`, datasetRef(d));
  raw.pilot?.datasets.forEach(note);
  for (const a of [raw.state, raw.district, raw.upzp]) if (a) note(a.dataset);
  for (const r of requests) {
    const layer = raw.layers[r.layerId];
    if (layer) note(layer.dataset);
  }

  return {
    input,
    ...(site.kind === 'polygon' && raw.areaM2 !== null ? { areaM2: roundMeasure(raw.areaM2) } : {}),
    inSupportedArea,
    ...(reason ? { coverageReason: reason } : {}),
    spatialUnit,
    ...(raw.state ? { state: adminRef(raw.state) } : {}),
    ...(raw.district ? { district: adminRef(raw.district) } : {}),
    ...(raw.upzp ? { upzp: upzpUnit(raw.upzp) } : {}),
    layers,
    datasets: [...read.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, d]) => d),
  };
}
