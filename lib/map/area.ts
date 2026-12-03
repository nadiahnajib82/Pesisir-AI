// Instant area preview for a drawn polygon (T-17). Pure.
//
// Spherical-excess approximation on the WGS84 equatorial radius (the method used by
// Mapbox's geojson-area and Turf.js). It is only a preview while drawing: results always use
// the area PostGIS measures on the server (ARCHITECTURE.md §6.2).

import type { LonLat, SitePolygon } from '@/types';

const EARTH_RADIUS_M = 6378137;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Absolute area of one ring in square metres. */
export function ringAreaM2(ring: readonly LonLat[]): number {
  const n = ring.length;
  if (n < 3) return 0;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const lower = ring[i]!;
    const middle = ring[(i + 1) % n]!;
    const upper = ring[(i + 2) % n]!;
    total += (rad(upper[0]) - rad(lower[0])) * Math.sin(rad(middle[1]));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/** Polygon area in square metres: outer ring minus holes. */
export function polygonAreaM2(polygon: SitePolygon): number {
  const [outer, ...holes] = polygon.coordinates;
  if (!outer) return 0;
  return Math.max(0, ringAreaM2(outer) - holes.reduce((sum, h) => sum + ringAreaM2(h), 0));
}

export const M2_PER_HECTARE = 10_000;
