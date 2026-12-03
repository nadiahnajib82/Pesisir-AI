import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { isLayerId, parseBbox, segmentsIntersect, siteGeometry, validatePoint, validateSitePolygon } from '@/lib/geo/validate';
import type { AssessmentInput, LonLat } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';

const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;
const poly = (...rings: LonLat[][]) => ({ type: 'Polygon', coordinates: rings });
const square: LonLat[] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];

describe('validateSitePolygon', () => {
  it('accepts Demo Site A and a square with a hole', () => {
    expect(validateSitePolygon(siteA.site)).toEqual({ ok: true });
    const hole: LonLat[] = [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4], [0.2, 0.4], [0.2, 0.2]];
    expect(validateSitePolygon(poly(square, hole))).toEqual({ ok: true });
  });

  it('rejects anything that is not a single polygon', () => {
    const notPolygon = { ok: false, errors: [{ key: 'geo.polygon.not_single_polygon' }] };
    expect(validateSitePolygon({ type: 'MultiPolygon', coordinates: [[square]] })).toEqual(notPolygon);
    expect(validateSitePolygon({ type: 'Polygon', coordinates: [] })).toEqual(notPolygon);
    expect(validateSitePolygon(null)).toEqual(notPolygon);
    expect(validateSitePolygon('POLYGON((0 0,1 0,1 1,0 0))')).toEqual(notPolygon);
  });

  it('rejects a ring that is not closed', () => {
    expect(validateSitePolygon(poly([[0, 0], [1, 0], [1, 1], [0, 1]]))).toEqual({
      ok: false,
      errors: [{ key: 'geo.polygon.not_closed', params: { ring: 0 } }],
    });
  });

  it('rejects fewer than three distinct corners', () => {
    const tooFew = { ok: false, errors: [{ key: 'geo.polygon.too_few_vertices', params: { ring: 0, min: 3 } }] };
    expect(validateSitePolygon(poly([[0, 0], [1, 0], [0, 0]]))).toEqual(tooFew);
    expect(validateSitePolygon(poly([[0, 0], [1, 0], [0, 0], [1, 0], [0, 0]]))).toEqual(tooFew);
  });

  it('rejects self-intersection: a bow-tie, a repeated corner, an edge folding back', () => {
    const self = { ok: false, errors: [{ key: 'geo.polygon.self_intersection', params: { ring: 0 } }] };
    expect(validateSitePolygon(poly([[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]))).toEqual(self);
    expect(validateSitePolygon(poly([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 1], [0, 0]]))).toEqual(self);
    expect(validateSitePolygon(poly([[0, 0], [2, 0], [1, 0], [1, 1], [0, 0]]))).toEqual(self);
  });

  it('rejects out-of-range or non-numeric coordinates', () => {
    const bad = (ring: unknown[]) => validateSitePolygon({ type: 'Polygon', coordinates: [ring] });
    const err = { ok: false, errors: [{ key: 'geo.polygon.invalid_coordinate', params: { ring: 0 } }] };
    expect(bad([[0, 0], [181, 0], [1, 1], [0, 0]])).toEqual(err);
    expect(bad([[0, 0], [1, 91], [1, 1], [0, 0]])).toEqual(err);
    expect(bad([[0, 0], [1, Number.NaN], [1, 1], [0, 0]])).toEqual(err);
    expect(bad([[0, 0], ['1', 0], [1, 1], [0, 0]])).toEqual(err);
    expect(bad([[0, 0, 5], [1, 0], [1, 1], [0, 0]])).toEqual(err);
  });

  it('rejects a hole that crosses the outer ring', () => {
    const crossing: LonLat[] = [[0.5, 0.5], [1.5, 0.5], [1.5, 0.8], [0.5, 0.8], [0.5, 0.5]];
    expect(validateSitePolygon(poly(square, crossing))).toEqual({
      ok: false,
      errors: [{ key: 'geo.polygon.rings_intersect', params: { ring: 1 } }],
    });
  });
});

describe('segmentsIntersect', () => {
  it('handles crossing, touching, collinear and separate segments', () => {
    expect(segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [1, 0], [1, 0], [2, 1])).toBe(true);
    expect(segmentsIntersect([0, 0], [2, 0], [1, 0], [3, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [1, 0], [2, 0], [3, 0])).toBe(false);
    expect(segmentsIntersect([0, 0], [1, 0], [0, 1], [1, 1])).toBe(false);
  });
});

describe('siteGeometry', () => {
  it('prefers the polygon (Module 2), else uses the point (Module 1)', () => {
    const both = siteGeometry({ point: siteA.point, site: siteA.site });
    expect(both.ok && both.site.kind).toBe('polygon');
    const point = siteGeometry({ point: siteA.point });
    expect(point).toEqual({ ok: true, site: { kind: 'point', geometry: { type: 'Point', coordinates: siteA.point } } });
  });

  it('reports a missing site, a bad point and a bad polygon explicitly', () => {
    expect(siteGeometry({})).toEqual({ ok: false, errors: [{ key: 'geo.site.missing' }] });
    expect(siteGeometry({ point: [200, 0] })).toEqual({ ok: false, errors: [{ key: 'geo.point.invalid_coordinate' }] });
    expect(validatePoint([105, 6.5])).toEqual({ ok: true });
    expect(siteGeometry({ site: { type: 'Point' } }).ok).toBe(false);
  });
});

describe('layer endpoint inputs', () => {
  it('parses a valid bbox and rejects anything else', () => {
    expect(parseBbox('104.9,6.4,105.1,6.6')).toEqual([104.9, 6.4, 105.1, 6.6]);
    expect(parseBbox(null)).toBeNull();
    for (const bad of ['', '1,2,3', '1,2,3,4,5', '105.1,6.4,104.9,6.6', '0,0,0,0', 'a,b,c,d', '0,,1,1', '-200,0,1,1']) {
      expect(parseBbox(bad), bad).toBeNull();
    }
  });

  it('accepts layer-id slugs only', () => {
    expect(isLayerId('setback-zone')).toBe(true);
    for (const bad of ['', 'Setback', '../etc', 'a_b', '-a', 'a'.repeat(65)]) expect(isLayerId(bad), bad).toBe(false);
  });
});
