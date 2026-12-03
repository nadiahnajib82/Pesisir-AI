// Writes the demo GeoJSON sources (T-5). NOT real data.
//
//   npx tsx scripts/seed/demo/make.ts
//
// The demo area is a made-up coastline placed in open sea, about 300 km from any land
// (around 105.0°E, 6.5°N), so it cannot be mistaken for a real place or presented as the
// pilot location (brief §11). Everything is drawn here in metres on a local grid: x east,
// y north, shoreline along y = 0, land at y < 0. The files are written in WGS 84 / UTM
// zone 48N (EPSG:32648), whose central meridian is 105°E, so every import also exercises
// the pipeline's reprojection to EPSG:4326.
//
// Distances on the grid are ground metres: the UTM scale factor (0.9996 on the central
// meridian) is applied when writing, so PostGIS measures the same figures on the ellipsoid.
// The figures the mockup shows for Demo Site A follow from the geometry below:
//   - site area 4.62 ha (200 m × 220 m plus a 22 m gable);
//   - 0.4 ha inside the setback zone (200 m × 20 m: the site starts 40 m inland, the zone is 60 m deep);
//   - the nearest mangrove stand 180 m from the site boundary (site edge x = 600, stand from x = 780).
// tests/db/demo-seed.test.ts measures them in PostGIS after a real import.
//
// The manifests (*.manifest.json) are written by hand and kept next to these files.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import proj4 from 'proj4';

const DIR = import.meta.dirname;
const UTM48N = '+proj=utm +zone=48 +datum=WGS84 +units=m +no_defs';
/** Grid origin (x = 0, y = 0) in EPSG:32648: easting of 105°E, northing near 6.5°N. */
const ORIGIN = { e: 500_000, n: 718_476 };
const K0 = 0.9996;

type Pt = [number, number];
type Props = Record<string, string | number | boolean | null>;

const toUtm = ([x, y]: Pt): Pt => [round(ORIGIN.e + x * K0, 3), round(ORIGIN.n + y * K0, 3)];
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** Closed ring from a list of corners. */
const ring = (pts: Pt[]): Pt[] => [...pts, pts[0]!];
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

/**
 * Adds a vertex at least every 100 m. A long straight edge on the UTM grid is not straight
 * in longitude/latitude, so without these the reprojected 8 km setback zone would sag by a
 * few centimetres and the site overlap would no longer be the 0.4 ha drawn here.
 */
const STEP = 100;
function densify(pts: Pt[]): Pt[] {
  const out: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / STEP));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}

const polygon = (r: Pt[]) => ({ type: 'Polygon', coordinates: [densify(r).map(toUtm)] });
/** Lots keep exactly their drawn corners: Lot 1001 must be the same five-vertex polygon as Demo Site A. */
const parcel = (r: Pt[]) => ({ type: 'Polygon', coordinates: [r.map(toUtm)] });
const line = (pts: Pt[]) => ({ type: 'LineString', coordinates: densify(pts).map(toUtm) });
const point = (p: Pt) => ({ type: 'Point', coordinates: toUtm(p) });

function write(name: string, features: { geometry: unknown; properties: Props }[]) {
  // One feature per line, so a diff shows which feature changed.
  const head = `{"type":"FeatureCollection","name":${JSON.stringify(name)},"crs":{"type":"name","properties":{"name":"urn:ogc:def:crs:EPSG::32648"}},"features":[`;
  const body = features.map((f) => JSON.stringify({ type: 'Feature', properties: f.properties, geometry: f.geometry }));
  writeFileSync(join(DIR, `${name}.geojson`), `${head}\n${body.join(',\n')}\n]}\n`);
}

// ---------- the area ----------

const STATE = 'Negeri Demo';
const WEST = 'Daerah Demo Barat';
const EAST = 'Daerah Demo Timur';

/** Demo Site A: five vertices, 4.62 ha, its north edge 40 m inland. */
const SITE_A: Pt[] = ring([[400, -40], [600, -40], [600, -260], [500, -282], [400, -260]]);

write('pilot-area', [
  { properties: { level: 'pilot_mask', code: 'DEMO-PILOT', name: 'Demo pilot area (fictional)' }, geometry: polygon(rect(-4000, -3000, 4000, 600)) },
]);

write('admin-boundaries', [
  { properties: { level: 'state', code: 'DEMO-N', name: STATE, parent: null }, geometry: polygon(rect(-5000, -4000, 5000, 600)) },
  { properties: { level: 'district', code: 'DEMO-D1', name: WEST, parent: 'DEMO-N' }, geometry: polygon(rect(-5000, -4000, 0, 600)) },
  { properties: { level: 'district', code: 'DEMO-D2', name: EAST, parent: 'DEMO-N' }, geometry: polygon(rect(0, -4000, 5000, 600)) },
]);

// Six coastal planning units across the pilot area. Demo Site A lies in DEMO-UPZP-04,
// whose published NCVI is the mockup's 2.84. All values are illustrative.
const NCVI = [1.92, 2.35, 3.41, 2.84, 3.07, 2.58];
const STRIP = 8000 / NCVI.length;
write(
  'upzp',
  NCVI.map((ncvi, i) => {
    const x0 = -4000 + i * STRIP;
    const n = String(i + 1).padStart(2, '0');
    return {
      properties: { code: `DEMO-UPZP-${n}`, name: `UPZP Demo ${n}`, district: x0 < 0 ? 'DEMO-D1' : 'DEMO-D2', ncvi },
      geometry: polygon(rect(round(x0, 3), -3000, round(x0 + STRIP, 3), 600)),
    };
  }),
);

// ---------- map layers ----------

write('setback-zone', [
  { properties: { zone: 'Coastal setback zone (demo)', setback_m: 60 }, geometry: polygon(rect(-4000, -60, 4000, 0)) },
]);

// Shoreline segments. The one next to Demo Site A is mapped as eroding but has no class
// yet, so rules that need the class stay unresolved ("to confirm").
write('erosion', [
  { properties: { segment: 'DEMO-E1', erosion_class: null }, geometry: line([[650, 0], [950, 0], [1250, 0]]) },
  { properties: { segment: 'DEMO-E2', erosion_class: 'critical' }, geometry: line([[-1500, 0], [-1150, 0], [-800, 0]]) },
  { properties: { segment: 'DEMO-E3', erosion_class: 'significant' }, geometry: line([[2500, 0], [2850, 0], [3200, 0]]) },
]);

write('land-use-zoning', [
  { properties: { zone_code: 'T', zone: 'tourism', permitted: 'tourism;commercial' }, geometry: polygon(rect(200, -700, 1400, -20)) },
  { properties: { zone_code: 'R', zone: 'residential', permitted: 'residential;commercial' }, geometry: polygon(rect(-1500, -1500, 200, -20)) },
  { properties: { zone_code: 'A', zone: 'agriculture', permitted: 'aquaculture' }, geometry: polygon(rect(1400, -1500, 3000, -20)) },
  { properties: { zone_code: 'AQ', zone: 'aquaculture', permitted: 'aquaculture' }, geometry: polygon(rect(3000, -800, 4000, -20)) },
]);

write('sensitive-ecosystems', [
  // 180 m east of Demo Site A, not protected, no ESA rank recorded yet.
  { properties: { name: 'Demo mangrove stand 1', ecosystem: 'mangrove', protected: false, esa_rank: null }, geometry: polygon(rect(780, -200, 1000, -20)) },
  { properties: { name: 'Demo mangrove reserve', ecosystem: 'mangrove', protected: true, esa_rank: 1 }, geometry: polygon(rect(-2500, -300, -2000, -20)) },
  { properties: { name: 'Demo seagrass bed', ecosystem: 'seagrass', protected: false, esa_rank: 2 }, geometry: polygon(rect(2000, 150, 2600, 450)) },
]);

// ---------- search ----------

write('place-names', [
  { properties: { name: 'Pekan Demo', kind: 'town', district: WEST }, geometry: point([-2000, -1500]) },
  { properties: { name: 'Muara Demo', kind: 'estuary', district: WEST }, geometry: point([-800, -30]) },
  { properties: { name: 'Pantai Demo A', kind: 'beach', district: EAST }, geometry: point([500, -10]) },
  { properties: { name: 'Kampung Demo Pantai', kind: 'village', district: EAST }, geometry: point([700, -500]) },
  { properties: { name: 'Kampung Demo Hulu', kind: 'village', district: EAST }, geometry: point([2500, -2200]) },
].map((f) => ({ ...f, properties: { ...f.properties, state: STATE } })));

// Lot 1001 is Demo Site A, so selecting it in lot search (T-8) fills the site polygon.
write('cadastral-lots', [
  { properties: { lot: 'Lot 1001', mukim: 'Mukim Demo' }, geometry: parcel(SITE_A) },
  { properties: { lot: 'Lot 1002', mukim: 'Mukim Demo' }, geometry: parcel(rect(620, -260, 760, -40)) },
  { properties: { lot: 'Lot 1003', mukim: 'Mukim Demo' }, geometry: parcel(rect(220, -260, 380, -40)) },
  { properties: { lot: 'Lot 1004', mukim: 'Mukim Demo' }, geometry: parcel(rect(400, -500, 600, -300)) },
].map((f) => ({ ...f, properties: { ...f.properties, state: STATE, district: EAST } })));

// ---------- Demo Site A, as the assessment input ----------

const toLonLat = (p: Pt): Pt => {
  const [lon, lat] = proj4(UTM48N, 'EPSG:4326', toUtm(p));
  return [round(lon!, 7), round(lat!, 7)];
};

const demoSiteA = {
  $comment: 'Demo Site A (T-5): the assessment input behind the mockup figures. Fictional, demo only. Written by make.ts.',
  state: STATE,
  district: EAST,
  point: toLonLat([500, -150]),
  site: { type: 'Polygon', coordinates: [SITE_A.map(toLonLat)] },
  developmentType: 'tourism',
  activities: ['building_near_shoreline', 'coastal_engineering_works', 'drainage_outfall'],
};
// Coordinate pairs on one line each, the rest indented.
const pretty = JSON.stringify(demoSiteA, null, 2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]');
writeFileSync(join(DIR, 'demo-site-a.json'), `${pretty}\n`);

console.log(`Wrote demo sources to ${DIR}`);
