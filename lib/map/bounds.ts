// Bounding box of GeoJSON geometries, for "zoom to data" (T-17). Pure.

export type Bounds = [west: number, south: number, east: number, north: number];

function walk(coords: unknown, acc: Bounds): void {
  if (!Array.isArray(coords)) return;
  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    const [x, y] = coords as [number, number];
    acc[0] = Math.min(acc[0], x);
    acc[1] = Math.min(acc[1], y);
    acc[2] = Math.max(acc[2], x);
    acc[3] = Math.max(acc[3], y);
    return;
  }
  for (const c of coords) walk(c, acc);
}

/** The bounds of every geometry's coordinates, or null when there are none. */
export function boundsOf(geometries: readonly unknown[]): Bounds | null {
  const acc: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const g of geometries) {
    if (g && typeof g === 'object' && 'coordinates' in g) walk((g as { coordinates: unknown }).coordinates, acc);
  }
  return Number.isFinite(acc[0]) ? acc : null;
}
