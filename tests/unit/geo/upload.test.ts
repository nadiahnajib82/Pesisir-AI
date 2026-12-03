// Site boundary upload (T-7): every format gives the same polygon, every bad file a message key.
// Fixtures in tests/fixtures/upload are Demo Site A's boundary in each format (make.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { strToU8, unzipSync, zipSync } from 'fflate';
import proj4 from 'proj4';
import { describe, expect, it } from 'vitest';

import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, MAX_VERTICES, parseBoundaryUpload, type UploadResult } from '@/lib/geo/upload';
import { siteGeometry, validateSitePolygon } from '@/lib/geo/validate';
import type { AssessmentInput, LonLat, Msg, SitePolygon } from '@/types';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import { RSO_3375 } from '../../fixtures/import/rso-sample/source';
import { RSO_3375_OGC_PRJ } from '../../fixtures/upload/prj';
import { polygonShapefileBuffers } from '../../support/shapefile-writer';

const FIXTURES = join(import.meta.dirname, '../../fixtures/upload');
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)));
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;

const upload = (name: string, bytes: Uint8Array | string) =>
  parseBoundaryUpload({ name, bytes: typeof bytes === 'string' ? strToU8(bytes) : bytes });

async function polygonOf(name: string, bytes: Uint8Array | string = fixture(name)): Promise<Extract<UploadResult, { ok: true }>> {
  const r = await upload(name, bytes);
  if (!r.ok) throw new Error(`${name}: ${r.errors.map((e) => e.key).join(', ')}`);
  return r;
}

async function errorsOf(name: string, bytes: Uint8Array | string): Promise<Msg[]> {
  const r = await upload(name, bytes);
  if (r.ok) throw new Error(`${name}: expected an error`);
  return r.errors;
}

/** Demo Site A as the upload returns it: same vertices, outer ring anticlockwise (RFC 7946). */
const ringA = siteA.site!.coordinates[0]!;
const expectedA: SitePolygon = { type: 'Polygon', coordinates: [[...ringA].reverse()] };

const square: LonLat[] = [[105, 6.4], [105.01, 6.4], [105.01, 6.41], [105, 6.41], [105, 6.4]];
const hole: LonLat[] = [[105.002, 6.402], [105.002, 6.404], [105.004, 6.404], [105.004, 6.402], [105.002, 6.402]];

const geojson = (doc: unknown) => JSON.stringify(doc);
const feature = (geometry: unknown) => ({ type: 'Feature', properties: {}, geometry });
const fc = (...features: unknown[]) => geojson({ type: 'FeatureCollection', features });
const kmlCoords = (ring: number[][]) => `<coordinates>${ring.map((p) => p.join(',')).join(' ')}</coordinates>`;
const kmlPolygon = (outer: number[][], ...holes: number[][][]) =>
  `<Polygon><outerBoundaryIs><LinearRing>${kmlCoords(outer)}</LinearRing></outerBoundaryIs>${holes
    .map((h) => `<innerBoundaryIs><LinearRing>${kmlCoords(h)}</LinearRing></innerBoundaryIs>`)
    .join('')}</Polygon>`;
const kml = (...placemarks: string[]) =>
  `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${placemarks
    .map((p) => `<Placemark>${p}</Placemark>`)
    .join('')}</Document></kml>`;

/** The fixture shapefile's parts, so tests can re-zip them with changes. */
function shapefileParts(zip = 'demo-site-a.zip'): Record<string, Uint8Array> {
  return unzipSync(fixture(zip));
}

/** A zipped shapefile (no .prj, degrees) of the given records. */
function zippedShapefile(records: [number, number][][][]): Uint8Array {
  const { shp, shx, dbf } = polygonShapefileBuffers(records.map((rings) => ({ rings, attributes: { ID: 1 } })));
  return zipSync({ 'b.shp': shp, 'b.shx': shx, 'b.dbf': dbf });
}

describe('each format gives the same polygon (acceptance criterion 1)', () => {
  it('GeoJSON, KML and zipped shapefile of Demo Site A give one identical polygon', async () => {
    const results = await Promise.all(['demo-site-a.geojson', 'demo-site-a.kml', 'demo-site-a.zip'].map((f) => polygonOf(f)));
    expect(results.map((r) => r.format)).toEqual(['geojson', 'kml', 'shapefile']);
    for (const r of results) {
      expect(r.site).toEqual(expectedA);
      expect(r.sourceCrs).toBe('EPSG:4326');
    }
  });

  it('reprojects a shapefile in GDM2000 / Peninsula RSO (ESRI .prj) to the same boundary', async () => {
    const r = await polygonOf('demo-site-a-rso.zip');
    expect(r.sourceCrs).toBe('GDM_2000_Peninsula_RSO');
    r.site.coordinates[0]!.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(expectedA.coordinates[0]![i]![0], 7); // within ~1 cm
      expect(p[1]).toBeCloseTo(expectedA.coordinates[0]![i]![1], 7);
    });
  });

  it('reprojects the same shapefile with an OGC WKT .prj (GDAL, PostGIS) to the same boundary', async () => {
    const zip = zipSync({ ...shapefileParts('demo-site-a-rso.zip'), 'boundary.prj': strToU8(RSO_3375_OGC_PRJ) });
    const r = await polygonOf('a.zip', zip);
    expect(r.sourceCrs).toBe('GDM2000 / Peninsula RSO');
    r.site.coordinates[0]!.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(expectedA.coordinates[0]![i]![0], 7);
      expect(p[1]).toBeCloseTo(expectedA.coordinates[0]![i]![1], 7);
    });
  });

  it('reprojects a GeoJSON that declares EPSG:3375 to the same boundary', async () => {
    const r = await polygonOf('demo-site-a-rso.geojson');
    expect(r.sourceCrs).toBe('EPSG:3375');
    r.site.coordinates[0]!.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(expectedA.coordinates[0]![i]![0], 7);
      expect(p[1]).toBeCloseTo(expectedA.coordinates[0]![i]![1], 7);
    });
  });

  it('reprojects WGS84 / UTM 48N declared in GeoJSON', async () => {
    const toUtm = proj4('EPSG:4326', '+proj=utm +zone=48 +datum=WGS84 +units=m +no_defs');
    const doc = { type: 'Feature', crs: { type: 'name', properties: { name: 'EPSG:32648' } }, geometry: { type: 'Polygon', coordinates: [square.map((p) => toUtm.forward(p))] } };
    const r = await polygonOf('utm.geojson', geojson(doc));
    expect(r.sourceCrs).toBe('EPSG:32648');
    expect(r.site.coordinates[0]![0]![0]).toBeCloseTo(105, 7);
    expect(r.site.coordinates[0]![0]![1]).toBeCloseTo(6.4, 7);
  });

  it('keeps holes, in every format, with the hole clockwise', async () => {
    // `square` is anticlockwise and `hole` clockwise already; feed both the wrong way round.
    const want: SitePolygon = { type: 'Polygon', coordinates: [square, hole] };
    const flipped = [[...square].reverse(), [...hole].reverse()];
    expect((await polygonOf('a.geojson', geojson({ type: 'Polygon', coordinates: flipped }))).site).toEqual(want);
    expect((await polygonOf('a.kml', kml(kmlPolygon(flipped[0]!, flipped[1]!)))).site).toEqual(want);
    expect((await polygonOf('a.zip', zippedShapefile([[square, hole]]))).site).toEqual(want);
  });

  it('accepts a Feature, a bare geometry, .json, CRS84, and a one-part MultiPolygon or MultiGeometry', async () => {
    const want = { type: 'Polygon', coordinates: [square] };
    expect((await polygonOf('a.json', geojson(feature({ type: 'Polygon', coordinates: [square] })))).site).toEqual(want);
    expect((await polygonOf('a.geojson', geojson({ type: 'MultiPolygon', coordinates: [[square]] }))).site).toEqual(want);
    const crs84 = { ...feature({ type: 'Polygon', coordinates: [square] }), crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } } };
    expect((await polygonOf('a.geojson', geojson(crs84))).site).toEqual(want);
    expect((await polygonOf('a.kml', kml(`<MultiGeometry>${kmlPolygon(square)}</MultiGeometry>`))).site).toEqual(want);
  });

  it('drops altitude and repeated consecutive vertices', async () => {
    const withZ = [[105, 6.4, 3], [105.01, 6.4, 3], [105.01, 6.4, 3], [105.01, 6.41, 3], [105, 6.41, 3], [105, 6.4, 3]];
    expect((await polygonOf('a.geojson', geojson({ type: 'Polygon', coordinates: [withZ] }))).site.coordinates).toEqual([square]);
    expect((await polygonOf('a.kml', kml(kmlPolygon(withZ)))).site.coordinates).toEqual([square]);
  });

  it('reads KML with namespace prefixes and comments', async () => {
    const text = `<?xml version="1.0"?><!-- exported --><k:kml xmlns:k="http://www.opengis.net/kml/2.2"><k:Placemark><k:Polygon><k:outerBoundaryIs><k:LinearRing><k:coordinates>${square
      .map((p) => p.join(', '))
      .join('\n')}</k:coordinates></k:LinearRing></k:outerBoundaryIs></k:Polygon></k:Placemark></k:kml>`;
    expect((await polygonOf('a.kml', text)).site.coordinates).toEqual([square]);
  });

  it('accepts a shapefile without .prj when its coordinates are degrees', async () => {
    const parts = shapefileParts();
    delete parts['boundary.prj'];
    const r = await polygonOf('a.zip', zipSync(parts));
    expect(r.site).toEqual(expectedA);
  });

  it('ignores macOS resource forks and folders inside the zip', async () => {
    const parts = shapefileParts();
    const zip = zipSync({ site: Object.fromEntries(Object.entries(parts)), '__MACOSX/site/._boundary.shp': strToU8('junk') });
    expect((await polygonOf('a.zip', zip)).site).toEqual(expectedA);
  });
});

describe('an uploaded site behaves like a drawn one (acceptance criterion 3)', () => {
  it('passes the same T-6 checks and gives the polygon to query with', async () => {
    for (const f of ['demo-site-a.geojson', 'demo-site-a.kml', 'demo-site-a.zip']) {
      const { site } = await polygonOf(f);
      expect(validateSitePolygon(site)).toEqual({ ok: true });
      const drawn = siteGeometry({ site: siteA.site });
      const uploaded = siteGeometry({ site });
      expect(uploaded.ok && uploaded.site.kind).toBe('polygon');
      expect(drawn.ok && uploaded.ok).toBe(true);
    }
  });

  it('returns T-6 validation errors unchanged (e.g. a self-intersecting bow tie)', async () => {
    const bowTie = [[105, 6.4], [105.01, 6.41], [105.01, 6.4], [105, 6.41], [105, 6.4]];
    expect(await errorsOf('a.geojson', geojson({ type: 'Polygon', coordinates: [bowTie] }))).toEqual([
      { key: 'geo.polygon.self_intersection', params: { ring: 0 } },
    ]);
  });

  it('returns T-6 errors for an unclosed ring', async () => {
    const open = square.slice(0, 4);
    expect(await errorsOf('a.kml', kml(kmlPolygon(open)))).toEqual([{ key: 'geo.polygon.not_closed', params: { ring: 0 } }]);
  });
});

describe('bad files give a clear message key (acceptance criterion 2)', () => {
  it('refuses other file types', async () => {
    for (const name of ['site.txt', 'site.kmz', 'site.gpx', 'site.dwg', 'site']) {
      expect(await errorsOf(name, 'x')).toEqual([{ key: 'upload.unsupported_type' }]);
    }
  });

  it('asks for a zip when a bare shapefile part is uploaded', async () => {
    expect(await errorsOf('site.shp', 'x')).toEqual([{ key: 'upload.shapefile.not_zipped' }]);
  });

  it('refuses empty and oversized files', async () => {
    expect(await errorsOf('a.geojson', new Uint8Array())).toEqual([{ key: 'upload.file.empty' }]);
    expect(await errorsOf('a.geojson', new Uint8Array(MAX_UPLOAD_BYTES + 1))).toEqual([{ key: 'upload.too_large', params: { maxMb: MAX_UPLOAD_MB } }]);
  });

  it('caps the file below Vercel’s 4.5 MB request body limit', async () => {
    const { MAX_REQUEST_BYTES } = await import('@/lib/geo/upload');
    expect(MAX_REQUEST_BYTES).toBeLessThanOrEqual(4.5 * 1000 * 1000);
    expect(MAX_UPLOAD_BYTES).toBeLessThan(MAX_REQUEST_BYTES);
  });

  it('refuses a boundary with too many vertices', async () => {
    const n = MAX_VERTICES; // + the closing vertex = one too many
    const ring = Array.from({ length: n }, (_, i) => [105 + 0.01 * Math.cos((2 * Math.PI * i) / n), 6.4 + 0.01 * Math.sin((2 * Math.PI * i) / n)]);
    ring.push(ring[0]!);
    expect(await errorsOf('a.geojson', geojson({ type: 'Polygon', coordinates: [ring] }))).toEqual([
      { key: 'upload.too_many_vertices', params: { max: MAX_VERTICES, count: n + 1 } },
    ]);
  });

  it('refuses multi-part geometries in every format', async () => {
    const other = square.map(([x, y]) => [x + 0.1, y]);
    const multi = { key: 'upload.multi_part', params: { parts: 2 } };
    expect(await errorsOf('a.geojson', geojson({ type: 'MultiPolygon', coordinates: [[square], [other]] }))).toEqual([multi]);
    expect(await errorsOf('a.kml', kml(`<MultiGeometry>${kmlPolygon(square)}${kmlPolygon(other)}</MultiGeometry>`))).toEqual([multi]);
    // Two outer rings in one shapefile record: the reader returns a MultiPolygon.
    expect(await errorsOf('a.zip', zippedShapefile([[square, other as LonLat[]]]))).toEqual([multi]);
  });

  it('refuses several features in every format', async () => {
    const other = square.map(([x, y]) => [x + 0.1, y]);
    const many = { key: 'upload.multiple_features', params: { count: 2 } };
    const poly = (c: number[][]) => feature({ type: 'Polygon', coordinates: [c] });
    expect(await errorsOf('a.geojson', fc(poly(square), poly(other)))).toEqual([many]);
    expect(await errorsOf('a.kml', kml(kmlPolygon(square), kmlPolygon(other)))).toEqual([many]);
    expect(await errorsOf('a.zip', zippedShapefile([[square], [other as LonLat[]]]))).toEqual([many]);
  });

  it('refuses files with no polygon, or a point or line instead', async () => {
    expect(await errorsOf('a.geojson', fc())).toEqual([{ key: 'upload.no_polygon' }]);
    expect(await errorsOf('a.geojson', fc({ type: 'Feature', properties: {}, geometry: null }))).toEqual([{ key: 'upload.no_polygon' }]);
    expect(await errorsOf('a.kml', kml('<name>empty</name>'))).toEqual([{ key: 'upload.no_polygon' }]);
    expect(await errorsOf('a.geojson', geojson({ type: 'Point', coordinates: [105, 6.4] }))).toEqual([{ key: 'upload.not_polygon', params: { type: 'Point' } }]);
    expect(await errorsOf('a.kml', kml('<LineString><coordinates>105,6.4 105.1,6.4</coordinates></LineString>'))).toEqual([
      { key: 'upload.not_polygon', params: { type: 'LineString' } },
    ]);
  });

  it('refuses unreadable files', async () => {
    expect(await errorsOf('a.geojson', '{ not json')).toEqual([{ key: 'upload.unreadable', params: { format: 'geojson' } }]);
    expect(await errorsOf('a.geojson', geojson({ type: 'Banana' }))).toEqual([{ key: 'upload.unreadable', params: { format: 'geojson' } }]);
    expect(await errorsOf('a.geojson', new Uint8Array([0xff, 0xfe, 0x00]))).toEqual([{ key: 'upload.unreadable', params: { format: 'geojson' } }]);
    expect(await errorsOf('a.kml', '<html><body>not kml</body></html>')).toEqual([{ key: 'upload.unreadable', params: { format: 'kml' } }]);
    expect(await errorsOf('a.kml', '<kml><Placemark><Polygon>')).toEqual([{ key: 'upload.unreadable', params: { format: 'kml' } }]);
    expect(await errorsOf('a.zip', 'not a zip')).toEqual([{ key: 'upload.unreadable', params: { format: 'shapefile' } }]);
    expect(await errorsOf('a.zip', zipSync({ 'b.shp': strToU8('garbage, not a shapefile') }))).toEqual([
      { key: 'upload.unreadable', params: { format: 'shapefile' } },
    ]);
  });

  it('refuses non-numeric coordinates', async () => {
    const bad = [[105, 6.4], ['105.01', 6.4], [105.01, 6.41], [105, 6.4]];
    expect(await errorsOf('a.geojson', geojson({ type: 'Polygon', coordinates: [bad] }))).toEqual([{ key: 'upload.invalid_coordinates' }]);
    expect(await errorsOf('a.kml', kml(kmlPolygon([[105, 6.4], [105.01, 6.4], [105.01, 6.41], [105, 6.4]]).replace('105.01,6.4 ', 'abc,6.4 ')))).toEqual([
      { key: 'upload.invalid_coordinates' },
    ]);
  });

  it('refuses zips without exactly one shapefile', async () => {
    expect(await errorsOf('a.zip', zipSync({ 'readme.txt': strToU8('hi') }))).toEqual([{ key: 'upload.zip.no_shapefile' }]);
    const parts = shapefileParts();
    expect(await errorsOf('a.zip', zipSync({ 'a.shp': parts['boundary.shp']!, 'b.shp': parts['boundary.shp']! }))).toEqual([
      { key: 'upload.zip.multiple_shapefiles', params: { count: 2 } },
    ]);
  });

  it('refuses a CRS it cannot reproject, and projected coordinates with no CRS', async () => {
    const declared = (name: string) => geojson({ ...feature({ type: 'Polygon', coordinates: [square] }), crs: { type: 'name', properties: { name } } });
    expect(await errorsOf('a.geojson', declared('EPSG:2154'))).toEqual([{ key: 'upload.crs.unsupported', params: { crs: 'EPSG:2154' } }]);
    expect(await errorsOf('a.geojson', declared('my local grid'))).toEqual([{ key: 'upload.crs.unsupported', params: { crs: 'my local grid' } }]);

    const parts = shapefileParts('demo-site-a-rso.zip');
    expect(await errorsOf('a.zip', zipSync({ ...parts, 'boundary.prj': strToU8('PROJCS["Nonsense",FOO[]]') }))).toEqual([
      { key: 'upload.crs.unsupported', params: { crs: 'Nonsense' } },
    ]);
    delete parts['boundary.prj'];
    expect(await errorsOf('a.zip', zipSync(parts))).toEqual([{ key: 'upload.crs.missing' }]);

    const toRso = proj4('EPSG:4326', RSO_3375);
    expect(await errorsOf('a.geojson', geojson({ type: 'Polygon', coordinates: [square.map((p) => toRso.forward(p))] }))).toEqual([
      { key: 'upload.crs.missing' },
    ]);
  });
});
