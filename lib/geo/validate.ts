// Site geometry validation (ARCHITECTURE.md §8.1; T-6). Pure: no database.
//
// Runs before any query, so an invalid polygon gets an explicit error and no assessment.
// PostGIS re-checks validity on the server (lib/geo/queries/site.ts) as a second line of
// defence for anything this misses (e.g. a hole outside its shell).

import type { LonLat, Msg, SitePolygon } from '@/types';
import { msg } from '@/lib/i18n/msg';

/**
 * A ring needs three distinct corners to enclose an area, plus the closing position that
 * repeats the first. This is the definition of a polygon, not a methodology value.
 */
export const MIN_RING_POSITIONS = 4;

export type GeometryCheck = { ok: true } | { ok: false; errors: Msg[] };

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** True if `p` is a WGS84 [longitude, latitude] pair. */
export function isLonLat(p: unknown): p is LonLat {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    isFiniteNumber(p[0]) &&
    isFiniteNumber(p[1]) &&
    p[0] >= -180 &&
    p[0] <= 180 &&
    p[1] >= -90 &&
    p[1] <= 90
  );
}

export function validatePoint(point: unknown): GeometryCheck {
  return isLonLat(point) ? { ok: true } : { ok: false, errors: [msg('geo.point.invalid_coordinate')] };
}

const samePosition = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1];

/** Sign of the cross product (b − a) × (c − a): which side of line ab the point c is on. */
function orient(a: LonLat, b: LonLat, c: LonLat): number {
  const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

/** For collinear a, b, c: true if c lies on segment ab. */
function onSegment(a: LonLat, b: LonLat, c: LonLat): boolean {
  return (
    Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1])
  );
}

/** True if closed segments ab and cd share at least one point. */
export function segmentsIntersect(a: LonLat, b: LonLat, c: LonLat, d: LonLat): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (
    (o1 === 0 && onSegment(a, b, c)) ||
    (o2 === 0 && onSegment(a, b, d)) ||
    (o3 === 0 && onSegment(c, d, a)) ||
    (o4 === 0 && onSegment(c, d, b))
  );
}

type Segment = [LonLat, LonLat];

function ringSegments(ring: LonLat[]): Segment[] {
  const segs: Segment[] = [];
  for (let i = 0; i + 1 < ring.length; i++) segs.push([ring[i]!, ring[i + 1]!]);
  return segs;
}

/** True if any two non-adjacent edges of a closed ring touch or cross, or two corners repeat. */
export function ringSelfIntersects(ring: LonLat[]): boolean {
  const segs = ringSegments(ring);
  const n = segs.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      const [a, b] = segs[i]!;
      const [c, d] = segs[j]!;
      if (adjacent) {
        // Neighbours share one corner; they must not fold back over each other.
        const shared = j === i + 1 ? b : a;
        const other1 = j === i + 1 ? a : b;
        const other2 = j === i + 1 ? d : c;
        if (orient(other1, shared, other2) === 0 && onSegment(other1, other2, shared) === false) return true;
        continue;
      }
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function ringsCross(r1: LonLat[], r2: LonLat[]): boolean {
  for (const [a, b] of ringSegments(r1)) for (const [c, d] of ringSegments(r2)) if (segmentsIntersect(a, b, c, d)) return true;
  return false;
}

/**
 * Checks that `site` is a single GeoJSON polygon with closed rings, at least three distinct
 * corners per ring, valid WGS84 coordinates, and no self-intersection. Every problem found is
 * returned, each as a message key.
 */
export function validateSitePolygon(site: unknown): GeometryCheck {
  if (typeof site !== 'object' || site === null || (site as { type?: unknown }).type !== 'Polygon') {
    return { ok: false, errors: [msg('geo.polygon.not_single_polygon')] };
  }
  const rings = (site as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(rings) || rings.length === 0 || !rings.every(Array.isArray)) {
    return { ok: false, errors: [msg('geo.polygon.not_single_polygon')] };
  }

  const errors: Msg[] = [];
  const add = (m: Msg) => {
    if (!errors.some((e) => e.key === m.key && JSON.stringify(e.params) === JSON.stringify(m.params))) errors.push(m);
  };

  const valid: LonLat[][] = [];
  (rings as unknown[][]).forEach((ring, index) => {
    if (!ring.every(isLonLat)) return add(msg('geo.polygon.invalid_coordinate', { ring: index }));
    const positions = ring as LonLat[];
    if (positions.length < 2 || !samePosition(positions[0]!, positions[positions.length - 1]!)) {
      return add(msg('geo.polygon.not_closed', { ring: index }));
    }
    const distinct = new Set(positions.slice(0, -1).map((p) => `${p[0]},${p[1]}`)).size;
    if (positions.length < MIN_RING_POSITIONS || distinct < MIN_RING_POSITIONS - 1) {
      return add(msg('geo.polygon.too_few_vertices', { ring: index, min: MIN_RING_POSITIONS - 1 }));
    }
    if (distinct !== positions.length - 1 || ringSelfIntersects(positions)) {
      return add(msg('geo.polygon.self_intersection', { ring: index }));
    }
    valid.push(positions);
  });

  if (errors.length === 0) {
    for (let i = 0; i < valid.length; i++) {
      for (let j = i + 1; j < valid.length; j++) {
        if (ringsCross(valid[i]!, valid[j]!)) add(msg('geo.polygon.rings_intersect', { ring: j }));
      }
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/** What the site is measured from: the polygon when there is one, otherwise the point. */
export type SiteGeometry = { kind: 'polygon'; geometry: SitePolygon } | { kind: 'point'; geometry: { type: 'Point'; coordinates: LonLat } };

/**
 * Validates the geometry of an assessment input and returns the geometry to query with.
 * Module 2 needs a polygon; Module 1 may start from a point alone (T-6).
 */
export function siteGeometry(input: { point?: unknown; site?: unknown }): { ok: true; site: SiteGeometry } | { ok: false; errors: Msg[] } {
  if (input.site !== undefined) {
    const check = validateSitePolygon(input.site);
    return check.ok ? { ok: true, site: { kind: 'polygon', geometry: input.site as SitePolygon } } : check;
  }
  if (input.point !== undefined) {
    const check = validatePoint(input.point);
    return check.ok ? { ok: true, site: { kind: 'point', geometry: { type: 'Point', coordinates: input.point as LonLat } } } : check;
  }
  return { ok: false, errors: [msg('geo.site.missing')] };
}

/** Map-view bounding box [west, south, east, north] in WGS84 degrees. */
export type BboxInput = [number, number, number, number];

/** Parses `west,south,east,north`. Returns null when it is not a valid WGS84 box. */
export function parseBbox(text: string | null): BboxInput | null {
  if (text === null) return null;
  const parts = text.split(',');
  if (parts.length !== 4 || parts.some((p) => p.trim() === '')) return null;
  const [w, s, e, n] = parts.map(Number) as BboxInput;
  if (!isLonLat([w, s]) || !isLonLat([e, n]) || w >= e || s >= n) return null;
  return [w, s, e, n];
}

/** Layer ids are lower-case slugs (same shape as the config's layer ids). */
export const isLayerId = (id: string): boolean => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 64;
