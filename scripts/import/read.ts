// Source readers (T-4): shapefile, GeoJSON or CSV in → plain features out, coordinates still
// in the source CRS. Reprojection, validity checks and loading happen in the database
// (./load.ts), where PostGIS and PROJ do the maths.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { parse as parseCsv } from 'csv-parse/sync';
import * as shapefile from 'shapefile';

import { ImportError, type Manifest } from './manifest';

/** Geometry types the pipeline accepts. GeometryCollection is refused: no table holds one. */
export const GEOMETRY_TYPES = ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'] as const;
export type GeometryType = (typeof GEOMETRY_TYPES)[number];

/** A GeoJSON geometry (coordinates in the source CRS), or WKT text from a CSV column. */
export type SourceGeometry = { type: GeometryType; coordinates: unknown } | { wkt: string };

export interface SourceFeature {
  /** 1-based position in the source, used in every message and in the report. */
  index: number;
  geometry: SourceGeometry;
  attributes: Record<string, unknown>;
}

export interface SourceData {
  features: SourceFeature[];
  /** Every attribute name seen in the source. */
  fields: string[];
  /** Contents of the shapefile's `.prj`, if there is one (checked against `sourceCrs`). */
  prj?: string;
  /** CRS a GeoJSON file declares in its legacy `crs` member, as `EPSG:<code>`. */
  declaredCrs?: string;
}

export async function readSource(manifest: Manifest, manifestPath: string): Promise<SourceData> {
  const path = resolve(dirname(manifestPath), manifest.source.path);
  if (!existsSync(path)) throw new ImportError(`Source file not found: ${manifest.source.path}`);
  switch (manifest.source.format) {
    case 'shapefile':
      return readShapefile(path, manifest.source.encoding);
    case 'geojson':
      return readGeoJson(readFileSync(path, 'utf8'));
    case 'csv':
      return readCsv(readFileSync(path, 'utf8'), manifest.source.geometry);
  }
}

// ---------- shapefile ----------

function sibling(shpPath: string, ext: string): string | undefined {
  const base = shpPath.replace(/\.shp$/i, '');
  for (const candidate of [`${base}.${ext}`, `${base}.${ext.toUpperCase()}`]) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

export async function readShapefile(shpPath: string, encoding?: string): Promise<SourceData> {
  if (!/\.shp$/i.test(shpPath)) throw new ImportError('A shapefile source must point at the .shp file.');
  const dbf = sibling(shpPath, 'dbf');
  if (!dbf) throw new ImportError('The shapefile has no .dbf next to it, so its attributes are missing.');
  const cpg = sibling(shpPath, 'cpg');
  const prjPath = sibling(shpPath, 'prj');
  const enc = encoding ?? (cpg ? readFileSync(cpg, 'utf8').trim() : undefined) ?? 'windows-1252';

  const source = await shapefile.open(shpPath, dbf, { encoding: enc });
  const raw: { geometry: unknown; properties: Record<string, unknown> | null }[] = [];
  for (let r = await source.read(); !r.done; r = await source.read()) {
    raw.push({ geometry: r.value.geometry, properties: r.value.properties });
  }
  return {
    ...toFeatures(raw),
    prj: prjPath ? readFileSync(prjPath, 'utf8').trim() : undefined,
  };
}

// ---------- GeoJSON ----------

/** `EPSG:<code>` from the names GeoJSON files use for a CRS, or undefined if unrecognised. */
export function epsgFromCrsName(name: string): string | undefined {
  if (/^urn:ogc:def:crs:OGC:(1\.3:)?CRS84$/i.test(name)) return 'EPSG:4326';
  const m = /^(?:urn:ogc:def:crs:EPSG:[\d.]*:|EPSG:)(\d+)$/i.exec(name.trim());
  return m ? `EPSG:${m[1]}` : undefined;
}

export function readGeoJson(text: string): SourceData {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new ImportError('The GeoJSON file is not valid JSON.');
  }
  const obj = doc as { type?: unknown; features?: unknown; crs?: { properties?: { name?: unknown } } };
  let list: unknown[];
  if (obj?.type === 'FeatureCollection' && Array.isArray(obj.features)) list = obj.features;
  else if (obj?.type === 'Feature') list = [obj];
  else throw new ImportError('The GeoJSON file must be a FeatureCollection or a Feature.');

  let declaredCrs: string | undefined;
  const crsName = obj.crs?.properties?.name;
  if (typeof crsName === 'string') {
    declaredCrs = epsgFromCrsName(crsName);
    if (!declaredCrs) throw new ImportError(`The GeoJSON file declares a CRS the importer does not recognise: "${crsName}".`);
  }
  const raw = list.map((f) => {
    const feat = f as { type?: unknown; geometry?: unknown; properties?: unknown };
    if (feat?.type !== 'Feature') throw new ImportError('Every item in the GeoJSON features list must be a Feature.');
    return { geometry: feat.geometry, properties: (feat.properties ?? null) as Record<string, unknown> | null };
  });
  return { ...toFeatures(raw), declaredCrs };
}

// ---------- CSV ----------

type CsvGeometry = { x: string; y: string } | { wkt: string };

export function readCsv(text: string, geometry: CsvGeometry): SourceData {
  let rows: Record<string, string>[];
  try {
    rows = parseCsv(text, { columns: true, bom: true, skip_empty_lines: true, trim: true });
  } catch (err) {
    throw new ImportError(`The CSV file could not be read: ${err instanceof Error ? err.message : String(err)}`);
  }
  const header = rows.length ? Object.keys(rows[0]) : [];
  const needed = 'wkt' in geometry ? [geometry.wkt] : [geometry.x, geometry.y];
  for (const col of needed) {
    if (!header.includes(col)) throw new ImportError(`The CSV file has no "${col}" column (named in source.geometry).`);
  }
  const problems: string[] = [];
  const features: SourceFeature[] = rows.map((row, i) => {
    const index = i + 1;
    const attributes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) if (!needed.includes(k)) attributes[k] = v === '' ? null : v;
    if ('wkt' in geometry) {
      const wkt = row[geometry.wkt];
      if (!wkt) problems.push(`row ${index}: no geometry in "${geometry.wkt}"`);
      return { index, geometry: { wkt }, attributes };
    }
    const x = Number(row[geometry.x]);
    const y = Number(row[geometry.y]);
    if (row[geometry.x] === '' || row[geometry.y] === '' || !Number.isFinite(x) || !Number.isFinite(y)) {
      problems.push(`row ${index}: "${geometry.x}"/"${geometry.y}" are not numbers`);
    }
    return { index, geometry: { type: 'Point', coordinates: [x, y] }, attributes };
  });
  if (problems.length) throw new ImportError(`The CSV file has rows without a usable location:\n${list(problems)}`);
  return { features, fields: header.filter((h) => !needed.includes(h)) };
}

// ---------- shared ----------

function list(lines: string[], max = 20): string {
  const shown = lines.slice(0, max).map((l) => `  - ${l}`);
  if (lines.length > max) shown.push(`  - … and ${lines.length - max} more`);
  return shown.join('\n');
}

function isGeometryType(t: unknown): t is GeometryType {
  return typeof t === 'string' && (GEOMETRY_TYPES as readonly string[]).includes(t);
}

/** Checks every feature has a supported, non-empty geometry; throws listing every one that does not. */
function toFeatures(raw: { geometry: unknown; properties: Record<string, unknown> | null }[]): Omit<SourceData, 'prj' | 'declaredCrs'> {
  if (raw.length === 0) throw new ImportError('The source has no features.');
  const problems: string[] = [];
  const fields = new Set<string>();
  const features = raw.map((r, i): SourceFeature => {
    const index = i + 1;
    const g = r.geometry as { type?: unknown; coordinates?: unknown } | null;
    if (!g) problems.push(`feature ${index}: no geometry`);
    else if (!isGeometryType(g.type)) problems.push(`feature ${index}: geometry type ${String(g.type)} is not supported`);
    else if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) problems.push(`feature ${index}: empty geometry`);
    const attributes = { ...(r.properties ?? {}) };
    Object.keys(attributes).forEach((k) => fields.add(k));
    return { index, geometry: g as SourceGeometry, attributes };
  });
  if (problems.length) {
    throw new ImportError(`Some features cannot be imported (a missing feature could make a constraint look clear):\n${list(problems)}`);
  }
  return { features, fields: [...fields] };
}
