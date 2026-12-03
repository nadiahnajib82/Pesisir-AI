// Context builder with fixtures, no database (T-6).
import { describe, expect, it } from 'vitest';

import { buildSiteContext, layerFinding, roundMeasure, toHectares, type LayerRequest, type RawDataset, type RawFeature, type RawLayer, type SiteQueryResult } from '@/lib/geo/context';
import type { SiteGeometry } from '@/lib/geo/validate';
import type { AssessmentInput, OverlayOp } from '@/types';

const ds = (id: string, layerId: string | null = null, overlayOp: OverlayOp | null = null): RawDataset => ({
  id,
  version: '1.0',
  status: 'draft',
  isDemo: true,
  layerId,
  overlayOp,
});

const feature = (over: Partial<RawFeature> & { featureId: number }): RawFeature => ({
  intersects: false,
  siteWithin: false,
  siteContains: false,
  distanceM: 0,
  overlapM2: null,
  attributes: {},
  ...over,
});

const layer = (id: string, op: OverlayOp, features: RawFeature[], extra: Partial<RawLayer> = {}): RawLayer => ({
  dataset: ds(id, id, op),
  featureCount: features.length || 3,
  overlapM2: null,
  features,
  ...extra,
});

const square = { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]] as [number, number][]] };
const polygonSite: SiteGeometry = { kind: 'polygon', geometry: square };
const pointSite: SiteGeometry = { kind: 'point', geometry: { type: 'Point', coordinates: [0.5, 0.5] } };
const input: AssessmentInput = { state: 'S', district: 'D', site: square };

function raw(over: Partial<SiteQueryResult> = {}): SiteQueryResult {
  return {
    areaM2: 46_200.123,
    pilot: { datasets: [ds('pilot-area')], covered: true },
    state: { code: 'ST', name: 'Negeri', dataset: ds('admin') },
    district: { code: 'DI', name: 'Daerah', dataset: ds('admin') },
    upzp: { code: 'U-04', name: 'UPZP 4', ncviValue: 2.84, ncviReference: 'ref', dataset: ds('upzp') },
    layers: {
      'setback-zone': layer('setback-zone', 'intersects', [feature({ featureId: 1, intersects: true, overlapM2: 4000.004, attributes: { setback_m: 60 } })], {
        overlapM2: 4000.004,
      }),
      'sensitive-ecosystems': layer('sensitive-ecosystems', 'distance', [
        feature({ featureId: 9, distanceM: 1413.2, overlapM2: 0, attributes: { ecosystem: 'seagrass' } }),
        feature({ featureId: 7, distanceM: 180.4, overlapM2: 0, attributes: { ecosystem: 'mangrove' } }),
      ]),
    },
    loadedLayerIds: ['sensitive-ecosystems', 'setback-zone', 'unpinned-layer'],
    ...over,
  };
}

const req = (layerId: string, searchRadiusM = 0): LayerRequest => ({ layerId, searchRadiusM });

describe('buildSiteContext', () => {
  const requests = [req('setback-zone'), req('sensitive-ecosystems', 1000), req('geology'), req('unpinned-layer')];

  it('builds the context for a polygon inside the pilot area', () => {
    const ctx = buildSiteContext(input, polygonSite, raw(), requests);
    expect(ctx.input).toBe(input);
    expect(ctx.areaM2).toBe(46_200.12);
    expect(ctx.inSupportedArea).toBe('yes');
    expect(ctx.coverageReason).toBeUndefined();
    expect(ctx.spatialUnit).toEqual({ scale: 'upzp', id: 'U-04' });
    expect(ctx.state).toEqual({ code: 'ST', name: 'Negeri' });
    expect(ctx.upzp).toEqual({ code: 'U-04', name: 'UPZP 4', ncvi: { value: 2.84, reference: 'ref' }, dataset: { id: 'upzp', version: '1.0', status: 'draft', isDemo: true } });
    expect(ctx.layers.map((l) => l.layerId)).toEqual(requests.map((r) => r.layerId));
  });

  it('reports the setback overlap area and the nearest mangrove', () => {
    const ctx = buildSiteContext(input, polygonSite, raw(), requests);
    const [setback, eco] = ctx.layers;
    expect(setback).toMatchObject({ status: 'intersects', overlayOp: 'intersects', detail: { areaM2: 4000, searchRadiusM: 0 } });
    expect(eco).toMatchObject({ status: 'intersects', overlayOp: 'distance', detail: { distanceM: 180.4, searchRadiusM: 1000, attributes: { ecosystem: 'mangrove' } } });
    expect(eco!.features!.map((f) => f.featureId)).toEqual([7, 9]); // nearest first
  });

  it('tells a layer that is not loaded from one that is loaded but not pinned; both unavailable', () => {
    const ctx = buildSiteContext(input, polygonSite, raw(), requests);
    expect(ctx.layers[2]).toEqual({ layerId: 'geology', status: 'unavailable', reason: { key: 'geo.layer.not_loaded' } });
    expect(ctx.layers[3]).toEqual({ layerId: 'unpinned-layer', status: 'unavailable', reason: { key: 'geo.layer.not_pinned' } });
  });

  it('outside the pilot area: coverage no, every layer unavailable, nothing clear', () => {
    const ctx = buildSiteContext(input, polygonSite, raw({ pilot: { datasets: [ds('pilot-area')], covered: false } }), requests);
    expect(ctx.inSupportedArea).toBe('no');
    expect(ctx.coverageReason).toEqual({ key: 'geo.coverage.outside_pilot_area' });
    expect(ctx.layers.every((l) => l.status === 'unavailable')).toBe(true);
    expect(ctx.layers[0]!.reason).toEqual({ key: 'geo.layer.outside_coverage' });
  });

  it('no pinned pilot mask: coverage unknown, layers unavailable', () => {
    const ctx = buildSiteContext(input, polygonSite, raw({ pilot: null }), requests);
    expect(ctx.inSupportedArea).toBe('unknown');
    expect(ctx.coverageReason).toEqual({ key: 'geo.coverage.mask_unavailable' });
    expect(ctx.layers[0]).toMatchObject({ status: 'unavailable', reason: { key: 'geo.layer.coverage_unknown' } });
  });

  it('point input: UPZP spatial unit, no area', () => {
    const ctx = buildSiteContext({ state: 'S', district: 'D', point: [0.5, 0.5] }, pointSite, raw({ areaM2: null }), requests);
    expect(ctx.spatialUnit).toEqual({ scale: 'upzp', id: 'U-04' });
    expect(ctx.upzp?.ncvi?.value).toBe(2.84);
    expect('areaM2' in ctx).toBe(false);
  });

  it('no UPZP found: spatial unit is the site; a UPZP without a published NCVI has ncvi null', () => {
    expect(buildSiteContext(input, polygonSite, raw({ upzp: null }), []).spatialUnit).toEqual({ scale: 'site' });
    const ctx = buildSiteContext(input, polygonSite, raw({ upzp: { code: 'U', name: 'U', ncviValue: null, ncviReference: null, dataset: ds('upzp') } }), []);
    expect(ctx.upzp?.ncvi).toBeNull();
  });

  it('lists each dataset version read once, sorted, for provenance', () => {
    const ctx = buildSiteContext(input, polygonSite, raw(), requests);
    expect(ctx.datasets.map((d) => d.id)).toEqual(['admin', 'pilot-area', 'sensitive-ecosystems', 'setback-zone', 'upzp']);
  });
});

describe('layerFinding: overlay operations', () => {
  const inside = (l: RawLayer, r: LayerRequest) => layerFinding(r, raw({ layers: { [r.layerId]: l } }), 'yes');

  it('intersects: clear when nothing touches the site, with nearby features still listed', () => {
    const f = inside(layer('zoning', 'intersects', [feature({ featureId: 1, distanceM: 200, overlapM2: 0 })]), req('zoning', 500));
    expect(f).toMatchObject({ status: 'clear', detail: { searchRadiusM: 500 } });
    expect(f.detail!.areaM2).toBeUndefined();
    expect(f.features).toHaveLength(1);
  });

  it('distance: clear means nothing within the search radius', () => {
    const f = inside(layer('eco', 'distance', [feature({ featureId: 1, distanceM: 1200 })]), req('eco', 1000));
    expect(f).toMatchObject({ status: 'clear', detail: { searchRadiusM: 1000 } });
    expect(f.detail!.distanceM).toBeUndefined();
  });

  it('distance: a feature touching the site counts at radius 0, with distance 0', () => {
    const f = inside(layer('eco', 'distance', [feature({ featureId: 1, intersects: true, distanceM: 1e-9 })]), req('eco'));
    expect(f).toMatchObject({ status: 'intersects', detail: { distanceM: 0 } });
  });

  it('within: matches only when the site lies inside a feature', () => {
    const touching = inside(layer('zone', 'within', [feature({ featureId: 1, intersects: true })]), req('zone'));
    expect(touching.status).toBe('clear');
    const insideOf = inside(layer('zone', 'within', [feature({ featureId: 1, intersects: true, siteWithin: true })]), req('zone'));
    expect(insideOf.status).toBe('intersects');
  });

  it('contains: matches only when the site contains a feature', () => {
    expect(inside(layer('pts', 'contains', [feature({ featureId: 1, intersects: true })]), req('pts')).status).toBe('clear');
    expect(inside(layer('pts', 'contains', [feature({ featureId: 1, intersects: true, siteContains: true })]), req('pts')).status).toBe('intersects');
  });

  it('an empty pinned layer is unavailable, not clear', () => {
    const f = inside(layer('eco', 'distance', [], { featureCount: 0 }), req('eco', 1000));
    expect(f).toMatchObject({ status: 'unavailable', reason: { key: 'geo.layer.empty' }, dataset: { id: 'eco' } });
  });

  it('a pinned dataset without an overlay operation is unavailable', () => {
    const l = layer('odd', 'intersects', [feature({ featureId: 1, intersects: true })]);
    l.dataset.overlayOp = null;
    expect(inside(l, req('odd'))).toMatchObject({ status: 'unavailable', reason: { key: 'geo.layer.no_overlay_op' } });
  });
});

describe('measures', () => {
  it('rounds to 0.01 and converts m² to hectares', () => {
    expect(roundMeasure(180.4049)).toBe(180.4);
    expect(roundMeasure(4000.005)).toBe(4000.01);
    expect(toHectares(46_200)).toBe(4.62);
  });
});
