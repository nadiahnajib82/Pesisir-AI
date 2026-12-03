// Import pipeline checks that need no database (T-4): manifest, readers, mapping.
// The database half is tested in tests/db/import.test.ts.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import proj4 from 'proj4';
import { describe, expect, it } from 'vitest';

import { ImportError, parseManifest, type Manifest } from '@/scripts/import/manifest';
import { checkAgainstSource, knownConfigIds, mapFeatures, prjKind, usedByWarnings } from '@/scripts/import/map';
import { epsgFromCrsName, readCsv, readGeoJson, readShapefile, type SourceData } from '@/scripts/import/read';
import { RSO_3375, RSO_3375_PRJ, SAMPLE_FEATURES } from '../fixtures/import/rso-sample/source';

const RSO_DIR = resolve(__dirname, '../fixtures/import/rso-sample');
const sample = (): Record<string, unknown> & { dataset: Record<string, unknown>; target: Record<string, unknown> } =>
  JSON.parse(readFileSync(resolve(RSO_DIR, 'manifest.json'), 'utf8'));

function errorOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ImportError);
    return (e as Error).message;
  }
  throw new Error('expected an ImportError');
}

const nonLayer = (target: Record<string, unknown>) => {
  const m = sample();
  m.dataset = { ...m.dataset, layerId: null, overlayOp: null };
  m.target = target;
  return m;
};

describe('manifest', () => {
  it('accepts the sample manifest', () => {
    expect(parseManifest(sample()).dataset.sourceCrs).toBe('EPSG:3375');
  });

  it.each(['layerId', 'overlayOp', 'usedBy', 'attributeMap', 'sourceCrs', 'licence', 'isDemo', 'published'])(
    'refuses a manifest without dataset.%s and says it is missing',
    (key) => {
      const m = sample();
      delete m.dataset[key];
      expect(errorOf(() => parseManifest(m))).toContain(`dataset.${key}: is missing`);
    },
  );

  it('requires layerId, overlayOp and a consumer for a map layer', () => {
    const m = sample();
    m.dataset = { ...m.dataset, layerId: null, overlayOp: null, usedBy: { cviParameters: [], dsiCriteria: [], ruleTriggers: [] } };
    const msg = errorOf(() => parseManifest(m));
    expect(msg).toContain('dataset.layerId: is required for a map layer');
    expect(msg).toContain('dataset.overlayOp: is required for a map layer');
    expect(msg).toContain('dataset.usedBy: must name at least one');
  });

  it('keeps layerId and overlayOp null for admin areas, places and lots', () => {
    const m = sample();
    m.target = { table: 'places', name: 'n', kind: 'k', state: 's', district: 'd' };
    expect(errorOf(() => parseManifest(m))).toContain('dataset.layerId: must be null for target places');
    expect(parseManifest(nonLayer({ table: 'places', name: 'n', kind: 'k', state: 's', district: 'd' })).target.table).toBe('places');
  });

  it('needs an EPSG code for sourceCrs', () => {
    const m = sample();
    m.dataset.sourceCrs = 'RSO';
    expect(errorOf(() => parseManifest(m))).toContain('dataset.sourceCrs: must be an EPSG code');
  });

  it('pairs a published NCVI value with its reference', () => {
    const m = nonLayer({ table: 'admin_areas', level: { value: 'upzp' }, code: 'K', name: 'N', ncviValue: 'NCVI' });
    expect(errorOf(() => parseManifest(m))).toContain('ncviValue and ncviReference go together');
  });

  it('refuses unknown keys, so a typo cannot silently drop a field', () => {
    const m = sample();
    m.dataset.atributeMap = [];
    expect(errorOf(() => parseManifest(m))).toMatch(/atributeMap/);
  });
});

describe('readers', () => {
  it('reads the RSO sample shapefile with its attributes and .prj', async () => {
    const data = await readShapefile(resolve(RSO_DIR, 'erosion-rso.shp'));
    expect(data.prj).toBe(RSO_3375_PRJ);
    expect(data.fields.sort()).toEqual(['CATATAN', 'KELAS', 'NAMA']);
    expect(data.features).toHaveLength(2);
    const toRso = proj4('EPSG:4326', RSO_3375);
    data.features.forEach((f, i) => {
      expect(f.attributes.KELAS).toBe(SAMPLE_FEATURES[i].attributes.KELAS);
      expect(f.attributes.NAMA).toBe(SAMPLE_FEATURES[i].attributes.NAMA);
      // Still in RSO metres: the reader never reprojects.
      const ring = (f.geometry as { coordinates: [number, number][][] }).coordinates[0];
      for (const p of SAMPLE_FEATURES[i].lonLat) {
        const [x, y] = toRso.forward(p);
        expect(ring.some(([rx, ry]) => Math.abs(rx - x) < 1e-6 && Math.abs(ry - y) < 1e-6)).toBe(true);
      }
    });
  });

  it('reads GeoJSON and the CRS it declares', () => {
    const text = JSON.stringify({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::3375' } },
      features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { a: 1 } }],
    });
    expect(readGeoJson(text)).toMatchObject({ declaredCrs: 'EPSG:3375', fields: ['a'], features: [{ index: 1, attributes: { a: 1 } }] });
    expect(epsgFromCrsName('urn:ogc:def:crs:OGC:1.3:CRS84')).toBe('EPSG:4326');
    expect(epsgFromCrsName('EPSG:3168')).toBe('EPSG:3168');
  });

  it('refuses features with no geometry instead of dropping them', () => {
    const text = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: null, properties: {} },
        { type: 'Feature', geometry: { type: 'GeometryCollection', geometries: [] }, properties: {} },
      ],
    });
    const msg = errorOf(() => readGeoJson(text));
    expect(msg).toContain('feature 1: no geometry');
    expect(msg).toContain('feature 2: geometry type GeometryCollection is not supported');
  });

  it('reads CSV points and WKT, and names rows without a location', () => {
    expect(readCsv('name,x,y\nA,103.1,5.3\n', { x: 'x', y: 'y' }).features[0]).toEqual({
      index: 1, geometry: { type: 'Point', coordinates: [103.1, 5.3] }, attributes: { name: 'A' },
    });
    expect(readCsv('name,geom\nA,POINT(1 2)\n', { wkt: 'geom' }).features[0].geometry).toEqual({ wkt: 'POINT(1 2)' });
    expect(errorOf(() => readCsv('name,x,y\nA,abc,5\nB,,5\n', { x: 'x', y: 'y' }))).toMatch(/row 1.*\n.*row 2/);
    expect(errorOf(() => readCsv('name,x\nA,1\n', { x: 'x', y: 'y' }))).toContain('no "y" column');
  });
});

describe('mapping', () => {
  const source = (attrs: Record<string, unknown>[], extra: Partial<SourceData> = {}): SourceData => ({
    features: attrs.map((a, i) => ({ index: i + 1, geometry: { type: 'Point', coordinates: [103, 5] }, attributes: a })),
    fields: [...new Set(attrs.flatMap(Object.keys))],
    ...extra,
  });

  it('stores only the attributes named in attributeMap', () => {
    const m = parseManifest(sample());
    const [f] = mapFeatures(m, source([{ KELAS: 3, NAMA: 'x', CATATAN: 'secret' }]));
    expect(f.attributes).toEqual({ KELAS: 3, NAMA: 'x' });
  });

  it('checks attributeMap and mapped fields against the source', () => {
    const m = parseManifest(sample());
    expect(errorOf(() => checkAgainstSource(m, source([{ KELAS: 1 }])))).toContain('attributeMap names "NAMA"');
    const admin = parseManifest(nonLayer({ table: 'admin_areas', level: { value: 'upzp' }, code: 'KOD', name: 'NAMA' }));
    expect(errorOf(() => checkAgainstSource(admin, source([{ NAMA: 'x', KELAS: 1 }])))).toContain('target.code reads "KOD"');
  });

  it('refuses a GeoJSON whose declared CRS contradicts sourceCrs', () => {
    const m = { ...parseManifest(sample()), source: { format: 'geojson', path: 'x' } } as Manifest;
    expect(errorOf(() => checkAgainstSource(m, source([{ KELAS: 1, NAMA: 'x' }], { declaredCrs: 'EPSG:4326' })))).toContain(
      'declares EPSG:4326 but the manifest says sourceCrs EPSG:3375',
    );
  });

  it('checks admin area levels, NCVI values and duplicate codes', () => {
    const m = parseManifest(nonLayer({
      table: 'admin_areas', level: 'L', code: 'C', name: 'N', ncviValue: 'V', ncviReference: { value: 'RFZPPN-2' },
    }));
    const msg = errorOf(() => mapFeatures(m, source([
      { L: 'upzp', C: 'A', N: 'a', V: 'x' },
      { L: 'district', C: 'B', N: 'b', V: 2 },
      { L: 'upzp', C: 'A', N: 'c', V: 1 },
      { L: 'county', C: 'D', N: 'd', V: null },
    ])));
    expect(msg).toContain('feature 1: ncviValue "x" is not a number');
    expect(msg).toContain('feature 2: only UPZPs carry a published NCVI value');
    expect(msg).toContain('feature 3: upzp code "A" is already used by feature 1');
    expect(msg).toContain('feature 4: level "county" must be one of');
  });

  it('tells a projected .prj from a geographic one', () => {
    expect(prjKind(RSO_3375_PRJ)).toBe('projected');
    expect(prjKind('GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984"]]')).toBe('geographic');
    expect(prjKind('nonsense')).toBeUndefined();
  });

  it('warns about usedBy ids no config file defines', () => {
    const known = knownConfigIds({
      'dsi/criteria-9.9.9.json': { criteria: [{ id: 'sample-erosion' }] },
      'rules/rules-9.9.9.json': { rules: [{ id: 'R-01' }] },
    });
    const m = parseManifest(sample());
    expect(usedByWarnings(m, known)).toEqual([]);
    m.dataset.usedBy.ruleTriggers = ['R-99'];
    expect(usedByWarnings(m, known)).toEqual(['usedBy.ruleTriggers: rule "R-99" is not defined in any config file in data/ yet']);
  });
});
