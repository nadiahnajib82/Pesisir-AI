// Import pipeline against a real PostGIS database (T-4). Same rules as the other tests in
// tests/db: DATABASE_URL must be a disposable database with migrations applied.
//   DATABASE_URL=... npm run test:db
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { listPinnedLayerFeatures } from '@/lib/geo/queries/features';
import { ImportError, runImport } from '@/scripts/import';
import { SAMPLE_FEATURES } from '../fixtures/import/rso-sample/source';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const RUN = `i${process.pid}`;
const dir = mkdtempSync(join(tmpdir(), 'pesisir-import-'));
const RSO_DIR = resolve(__dirname, '../fixtures/import/rso-sample');
const sampleManifest = JSON.parse(readFileSync(join(RSO_DIR, 'manifest.json'), 'utf8'));

type Json = Record<string, unknown>;

/** Writes a manifest (and optional source file) into a temp folder and returns its path. */
function manifestFile(name: string, manifest: Json, source?: { file: string; content: string }): string {
  if (source) writeFileSync(join(dir, source.file), source.content);
  const path = join(dir, `${name}.json`);
  writeFileSync(path, JSON.stringify(manifest));
  return path;
}

function layerDataset(id: string, version: string, extra: Json = {}): Json {
  return {
    id, version, title: `test ${id}`, custodian: 'test', published: null, coverage: 'test', sourceCrs: 'EPSG:4326',
    scale: 'test', licence: 'test', limitations: [], status: 'draft', isDemo: true,
    layerId: `${id}-layer`, overlayOp: 'intersects',
    usedBy: { cviParameters: [], dsiCriteria: ['test-criterion'], ruleTriggers: [] },
    attributeMap: [{ attribute: 'v', meaning: 'test value' }],
    ...extra,
  };
}

const square = (x: number, y = 5, d = 0.01) => ({
  type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]],
});
/** A self-intersecting "bow tie": invalid, repairable into two triangles. */
const bowTie = { type: 'Polygon', coordinates: [[[103.1, 5.1], [103.2, 5.2], [103.2, 5.1], [103.1, 5.2], [103.1, 5.1]]] };

const featureCollection = (features: { geometry: unknown; properties: Json }[]) =>
  JSON.stringify({ type: 'FeatureCollection', features: features.map((f) => ({ type: 'Feature', ...f })) });

async function datasetRow(id: string, version: string) {
  const { rows } = await client.query('SELECT source_crs, source_format, sealed_at FROM datasets WHERE id = $1 AND version = $2', [id, version]);
  return rows[0] as { source_crs: string; source_format: string | null; sealed_at: Date | null } | undefined;
}

beforeAll(async () => {
  await client.connect();
});

afterAll(async () => {
  // Rows live only on the disposable database, which is thrown away afterwards.
  await client.end();
});

describe('shapefile in a projected CRS', () => {
  const id = `${RUN}-rso`;

  it('reprojects GDM2000 / Peninsula RSO (EPSG:3375) to correct EPSG:4326 coordinates', async () => {
    const path = manifestFile('rso', {
      ...sampleManifest,
      dataset: { ...sampleManifest.dataset, id, layerId: `${id}-layer` },
      source: { ...sampleManifest.source, path: join(RSO_DIR, 'erosion-rso.shp') },
    });
    const report = await runImport(client, path);
    expect(report).toMatchObject({ featureCount: 2, sealed: true, sourceCrs: 'EPSG:3375', fixed: [] });

    const features = await listPinnedLayerFeatures(db, `${id}-layer`, { [id]: '1' });
    expect(features).toHaveLength(2);
    features.forEach((f, i) => {
      const ring = (f.geometry as { coordinates: [number, number][][] }).coordinates[0];
      const expected = SAMPLE_FEATURES[i].lonLat;
      // proj4js projected the fixture; PostGIS/PROJ must bring it back to within ~1 cm.
      const corners = (r: [number, number][]) => r.slice(0, -1).map((p) => p.map((v) => v.toFixed(7)).join(',')).sort();
      expect(corners(ring)).toEqual(corners(expected));
      ring.forEach(([lon, lat]) => {
        const nearest = Math.min(...expected.map(([x, y]) => Math.hypot(x - lon, y - lat)));
        expect(nearest).toBeLessThan(1e-7);
      });
      // Only the attributes in attributeMap are stored.
      expect(f.attributes).toEqual({ KELAS: SAMPLE_FEATURES[i].attributes.KELAS, NAMA: SAMPLE_FEATURES[i].attributes.NAMA });
    });

    const row = await datasetRow(id, '1');
    expect(row?.source_crs).toBe('EPSG:3375');
    expect(row?.source_format).toBe('shapefile');
    expect(row?.sealed_at).not.toBeNull();
  });

  it('refuses a sourceCrs that contradicts the .prj', async () => {
    const path = manifestFile('rso-wrong-crs', {
      ...sampleManifest,
      dataset: { ...sampleManifest.dataset, id: `${id}-wrong`, layerId: `${id}-wrong-layer`, sourceCrs: 'EPSG:4326' },
      source: { ...sampleManifest.source, path: join(RSO_DIR, 'erosion-rso.shp') },
    });
    await expect(runImport(client, path)).rejects.toThrow(/\.prj describes a projected CRS/);
    expect(await datasetRow(`${id}-wrong`, '1')).toBeUndefined();
  });
});

describe('metadata', () => {
  it('fails with a clear message and writes nothing when metadata is incomplete', async () => {
    const id = `${RUN}-incomplete`;
    const dataset = layerDataset(id, '1');
    delete dataset.attributeMap;
    delete dataset.overlayOp;
    const path = manifestFile('incomplete', { dataset, source: { format: 'geojson', path: 'incomplete.geojson' }, target: { table: 'layer_features' } }, {
      file: 'incomplete.geojson',
      content: featureCollection([{ geometry: square(103.1), properties: { v: 1 } }]),
    });
    const error = await runImport(client, path).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImportError);
    expect((error as Error).message).toMatch(/nothing was imported/);
    expect((error as Error).message).toMatch(/dataset\.attributeMap: is missing/);
    expect((error as Error).message).toMatch(/dataset\.overlayOp: is missing/);
    expect(await datasetRow(id, '1')).toBeUndefined();
  });

  it('refuses an attributeMap entry the source does not have', async () => {
    const id = `${RUN}-badattr`;
    const path = manifestFile('badattr', {
      dataset: layerDataset(id, '1', { attributeMap: [{ attribute: 'nope', meaning: 'x' }] }),
      source: { format: 'geojson', path: 'badattr.geojson' },
      target: { table: 'layer_features' },
    }, { file: 'badattr.geojson', content: featureCollection([{ geometry: square(103.1), properties: { v: 1 } }]) });
    await expect(runImport(client, path)).rejects.toThrow(/attributeMap names "nope"/);
    expect(await datasetRow(id, '1')).toBeUndefined();
  });
});

describe('versions', () => {
  const id = `${RUN}-versions`;
  const layer = `${id}-layer`;
  const importVersion = (version: string, xs: number[]) =>
    runImport(client, manifestFile(`v${version}`, {
      dataset: layerDataset(id, version),
      source: { format: 'geojson', path: `v${version}.geojson` },
      target: { table: 'layer_features' },
    }, { file: `v${version}.geojson`, content: featureCollection(xs.map((x) => ({ geometry: square(x), properties: { v: x } }))) }));

  it('keeps old versions queryable after a new import', async () => {
    await importVersion('1', [103.1, 103.2]);
    await importVersion('2', [104.0]);

    const v1 = await listPinnedLayerFeatures(db, layer, { [id]: '1' });
    const v2 = await listPinnedLayerFeatures(db, layer, { [id]: '2' });
    expect(v1.map((f) => f.attributes.v)).toEqual([103.1, 103.2]);
    expect(v2.map((f) => f.attributes.v)).toEqual([104.0]);
  });

  it('never overwrites an existing version', async () => {
    await expect(importVersion('1', [105.0])).rejects.toThrow(/already exists\. Dataset versions are immutable/);
    const v1 = await listPinnedLayerFeatures(db, layer, { [id]: '1' });
    expect(v1.map((f) => f.attributes.v)).toEqual([103.1, 103.2]);
  });

  it('names the dataset that already owns a layer id', async () => {
    const other = `${RUN}-other`;
    await expect(runImport(client, manifestFile('other', {
      dataset: layerDataset(other, '1', { layerId: layer }),
      source: { format: 'geojson', path: 'other.geojson' },
      target: { table: 'layer_features' },
    }, { file: 'other.geojson', content: featureCollection([{ geometry: square(103.1), properties: { v: 1 } }]) })))
      .rejects.toThrow(`Layer id "${layer}" already belongs to dataset "${id}"`);
    expect(await datasetRow(other, '1')).toBeUndefined();
  });

  it('a dry run checks everything and saves nothing', async () => {
    const report = await runImport(client, manifestFile('dry', {
      dataset: layerDataset(`${RUN}-dry`, '1'),
      source: { format: 'geojson', path: 'dry.geojson' },
      target: { table: 'layer_features' },
    }, { file: 'dry.geojson', content: featureCollection([{ geometry: square(103.1), properties: { v: 1 } }]) }), { dryRun: true });
    expect(report).toMatchObject({ dryRun: true, sealed: false, featureCount: 1 });
    expect(await datasetRow(`${RUN}-dry`, '1')).toBeUndefined();
  });
});

describe('invalid geometries', () => {
  const source = (file: string) => ({
    file,
    content: featureCollection([
      { geometry: square(103.3), properties: { v: 'ok' } },
      { geometry: bowTie, properties: { v: 'bow tie' } },
    ]),
  });

  it('fixes them and reports what changed', async () => {
    const id = `${RUN}-fix`;
    const report = await runImport(client, manifestFile('fix', {
      dataset: layerDataset(id, '1'), source: { format: 'geojson', path: 'fix.geojson' }, target: { table: 'layer_features' },
    }, source('fix.geojson')));
    expect(report.fixed).toHaveLength(1);
    expect(report.fixed[0]).toMatchObject({ index: 2 });
    expect(report.fixed[0].reason).toMatch(/self-intersection/i);

    const { rows } = await client.query(
      `SELECT bool_and(ST_IsValid(geom)) AS valid, count(*)::int AS n FROM layer_features WHERE dataset_id = $1`, [id]);
    expect(rows[0]).toEqual({ valid: true, n: 2 });
  });

  it('rejects the whole import when invalidGeometry is "reject"', async () => {
    const id = `${RUN}-reject`;
    await expect(runImport(client, manifestFile('reject', {
      dataset: layerDataset(id, '1'), source: { format: 'geojson', path: 'reject.geojson' }, target: { table: 'layer_features' },
      invalidGeometry: 'reject',
    }, source('reject.geojson')))).rejects.toThrow(/feature 2: Self-intersection/i);
    expect(await datasetRow(id, '1')).toBeUndefined();
  });

  it('refuses features that land outside the bounds (wrong sourceCrs)', async () => {
    const id = `${RUN}-bounds`;
    // Lon/lat coordinates wrongly declared as RSO metres end up near 0°, 0°.
    await expect(runImport(client, manifestFile('bounds', {
      dataset: layerDataset(id, '1', { sourceCrs: 'EPSG:3375' }), source: { format: 'geojson', path: 'bounds.geojson' }, target: { table: 'layer_features' },
    }, { file: 'bounds.geojson', content: featureCollection([{ geometry: square(103.1), properties: { v: 1 } }]) }))).rejects.toThrow(/sourceCrs is probably wrong/);
    expect(await datasetRow(id, '1')).toBeUndefined();
  });
});

describe('admin areas, places and lots', () => {
  const nonLayer = (id: string): Json => layerDataset(id, '1', { layerId: null, overlayOp: null, attributeMap: [] });

  it('loads UPZPs with their published NCVI values as MultiPolygons', async () => {
    const id = `${RUN}-upzp`;
    await runImport(client, manifestFile('upzp', {
      dataset: nonLayer(id),
      source: { format: 'geojson', path: 'upzp.geojson' },
      target: { table: 'admin_areas', level: { value: 'upzp' }, code: 'KOD', name: 'NAMA', parentCode: 'DAERAH', ncviValue: 'NCVI', ncviReference: { value: 'RFZPPN-2 Jilid 2' } },
    }, { file: 'upzp.geojson', content: featureCollection([
      { geometry: square(103.1), properties: { KOD: 'U1', NAMA: 'UPZP Satu', DAERAH: 'D1', NCVI: 2.5 } },
      { geometry: square(103.2), properties: { KOD: 'U2', NAMA: 'UPZP Dua', DAERAH: 'D1', NCVI: '3.25' } },
    ]) }));
    const { rows } = await client.query(
      `SELECT code, level::text, ncvi_value::float AS ncvi, ncvi_reference, GeometryType(geom) AS type
       FROM admin_areas WHERE dataset_id = $1 ORDER BY code`, [id]);
    expect(rows).toEqual([
      { code: 'U1', level: 'upzp', ncvi: 2.5, ncvi_reference: 'RFZPPN-2 Jilid 2', type: 'MULTIPOLYGON' },
      { code: 'U2', level: 'upzp', ncvi: 3.25, ncvi_reference: 'RFZPPN-2 Jilid 2', type: 'MULTIPOLYGON' },
    ]);
  });

  it('loads places from a CSV of coordinates', async () => {
    const id = `${RUN}-places`;
    await runImport(client, manifestFile('places', {
      dataset: nonLayer(id),
      source: { format: 'csv', path: 'places.csv', geometry: { x: 'lon', y: 'lat' } },
      target: { table: 'places', name: 'nama', kind: { value: 'village' }, state: 'negeri', district: 'daerah' },
    }, { file: 'places.csv', content: 'nama,lon,lat,negeri,daerah\nKampung Contoh,103.13,5.33,Demo,Demo Daerah\n' }));
    const { rows } = await client.query(`SELECT name, kind, ST_AsText(geom) AS wkt FROM places WHERE dataset_id = $1`, [id]);
    expect(rows).toEqual([{ name: 'Kampung Contoh', kind: 'village', wkt: 'POINT(103.13 5.33)' }]);
  });

  it('refuses points in a table that holds areas', async () => {
    const id = `${RUN}-lots`;
    await expect(runImport(client, manifestFile('lots', {
      dataset: nonLayer(id),
      source: { format: 'csv', path: 'lots.csv', geometry: { x: 'lon', y: 'lat' } },
      target: { table: 'lots', lotNo: 'lot', state: { value: 'Demo' }, district: { value: 'Demo' } },
    }, { file: 'lots.csv', content: 'lot,lon,lat\n123,103.13,5.33\n' }))).rejects.toThrow(/lots holds areas only/);
    expect(await datasetRow(id, '1')).toBeUndefined();
  });
});
