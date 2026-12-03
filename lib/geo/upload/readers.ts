// Readers for the three boundary formats (T-7): bytes in → the geometries of every feature in
// the file, coordinates still in the source CRS. Deciding what to keep, reprojecting and
// validating happen once, for all formats, in ./index.ts.

import { DOMParser } from '@xmldom/xmldom';
import { unzipSync } from 'fflate';
import * as shapefile from 'shapefile';

import { epsgFromCrsName, type CrsSource } from './crs';
import { UploadError } from './errors';
import { MAX_UNZIPPED_BYTES } from './limits';

/** A GeoJSON-shaped geometry as read from the file, not yet checked. */
export interface RawGeometry {
  type: string;
  coordinates?: unknown;
  geometries?: RawGeometry[];
}

/** One geometry per feature in the file, plus where its CRS comes from. */
export interface Extracted {
  geometries: RawGeometry[];
  crs: CrsSource;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function decodeText(bytes: Uint8Array, format: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new UploadError('upload.unreadable', { format });
  }
}

// ---------- GeoJSON ----------

const GEOMETRY_TYPES = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection']);

function asGeometry(v: unknown): RawGeometry {
  if (!isObject(v) || typeof v.type !== 'string' || !GEOMETRY_TYPES.has(v.type)) {
    throw new UploadError('upload.unreadable', { format: 'geojson' });
  }
  if (v.type === 'GeometryCollection') {
    if (!Array.isArray(v.geometries)) throw new UploadError('upload.unreadable', { format: 'geojson' });
    return { type: v.type, geometries: v.geometries.map(asGeometry) };
  }
  return { type: v.type, coordinates: v.coordinates };
}

/** FeatureCollection, Feature or a bare geometry. Features without a geometry are skipped. */
export function readGeoJson(bytes: Uint8Array): Extracted {
  let doc: unknown;
  try {
    doc = JSON.parse(decodeText(bytes, 'geojson'));
  } catch (e) {
    if (e instanceof UploadError) throw e;
    throw new UploadError('upload.unreadable', { format: 'geojson' });
  }
  if (!isObject(doc)) throw new UploadError('upload.unreadable', { format: 'geojson' });

  // No `crs` member means EPSG:4326 (RFC 7946); 'none' also turns projected coordinates written
  // without a CRS into a clear "CRS missing" message instead of an invalid-coordinate one.
  let crs: CrsSource = { kind: 'none' };
  const crsName = isObject(doc.crs) && isObject(doc.crs.properties) ? doc.crs.properties.name : undefined;
  if (crsName !== undefined) {
    const code = typeof crsName === 'string' ? epsgFromCrsName(crsName) : undefined;
    if (!code) throw new UploadError('upload.crs.unsupported', { crs: String(crsName).slice(0, 80) });
    crs = { kind: 'epsg', code };
  }

  let geometries: RawGeometry[];
  if (doc.type === 'FeatureCollection') {
    if (!Array.isArray(doc.features)) throw new UploadError('upload.unreadable', { format: 'geojson' });
    geometries = doc.features.map(featureGeometry).filter((g): g is RawGeometry => g !== null);
  } else if (doc.type === 'Feature') {
    geometries = [featureGeometry(doc)].filter((g): g is RawGeometry => g !== null);
  } else {
    geometries = [asGeometry(doc)];
  }
  return { geometries, crs };
}

function featureGeometry(f: unknown): RawGeometry | null {
  if (!isObject(f) || f.type !== 'Feature') throw new UploadError('upload.unreadable', { format: 'geojson' });
  return f.geometry === null || f.geometry === undefined ? null : asGeometry(f.geometry);
}

// ---------- KML ----------

// KML is always WGS84 longitude, latitude[, altitude] (OGC KML 2.2 §6.2).

type XmlElement = {
  localName: string | null;
  textContent: string | null;
  childNodes: { length: number; [i: number]: unknown };
  nodeType: number;
};

const ELEMENT_NODE = 1;

function children(el: XmlElement, name?: string): XmlElement[] {
  const out: XmlElement[] = [];
  for (let i = 0; i < el.childNodes.length; i++) {
    const c = el.childNodes[i] as XmlElement;
    if (c.nodeType === ELEMENT_NODE && (name === undefined || c.localName === name)) out.push(c);
  }
  return out;
}

function descendants(el: XmlElement, name: string, out: XmlElement[] = []): XmlElement[] {
  for (const c of children(el)) {
    if (c.localName === name) out.push(c);
    else descendants(c, name, out);
  }
  return out;
}

function kmlCoordinates(el: XmlElement | undefined): number[][] {
  const text = el?.textContent ?? '';
  return text
    .replace(/\s*,\s*/g, ',')
    .trim()
    .split(/\s+/)
    .filter((t) => t !== '')
    .map((tuple) => tuple.split(',').map((n) => (n.trim() === '' ? NaN : Number(n))));
}

function linearRings(boundary: XmlElement[]): number[][][] {
  return boundary.flatMap((b) => children(b, 'LinearRing')).map((r) => kmlCoordinates(children(r, 'coordinates')[0]));
}

const KML_GEOMETRIES = new Set(['Point', 'LineString', 'LinearRing', 'Polygon', 'MultiGeometry', 'Model', 'Track', 'MultiTrack']);

function kmlGeometry(el: XmlElement): RawGeometry {
  switch (el.localName) {
    case 'Polygon': {
      const outer = linearRings(children(el, 'outerBoundaryIs'));
      const inner = linearRings(children(el, 'innerBoundaryIs'));
      if (outer.length !== 1) throw new UploadError('upload.unreadable', { format: 'kml' });
      return { type: 'Polygon', coordinates: [...outer, ...inner] };
    }
    case 'MultiGeometry':
      return { type: 'GeometryCollection', geometries: children(el).filter(isKmlGeometry).map(kmlGeometry) };
    default:
      return { type: el.localName ?? 'unknown' };
  }
}

const isKmlGeometry = (el: XmlElement) => el.localName !== null && KML_GEOMETRIES.has(el.localName);

/** Every Placemark with a geometry, wherever it sits (Document, Folder…). */
export function readKml(bytes: Uint8Array): Extracted {
  const text = decodeText(bytes, 'kml');
  let root: XmlElement | null = null;
  try {
    const doc = new DOMParser({ onError: () => undefined }).parseFromString(text, 'text/xml');
    root = doc.documentElement as unknown as XmlElement | null;
  } catch {
    root = null;
  }
  if (!root || root.localName !== 'kml') throw new UploadError('upload.unreadable', { format: 'kml' });

  const geometries: RawGeometry[] = [];
  for (const placemark of descendants(root, 'Placemark')) {
    const geom = children(placemark).find(isKmlGeometry);
    if (geom) geometries.push(kmlGeometry(geom));
  }
  return { geometries, crs: { kind: 'wgs84' } };
}

// ---------- zipped shapefile ----------

const base = (path: string) => path.replace(/^.*\//, '');
const stem = (path: string) => path.replace(/\.[^./]+$/, '').toLowerCase();

/** The .shp (and its .prj) from a zip. Only those parts are unpacked; attributes are not needed. */
export async function readZippedShapefile(bytes: Uint8Array): Promise<Extracted> {
  let declared = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        const name = base(f.name);
        // Skip folders and the resource forks macOS adds when zipping.
        if (f.name.startsWith('__MACOSX/') || name.startsWith('._') || name === '') return false;
        if (!/\.(shp|prj)$/i.test(name)) return false;
        declared += f.originalSize;
        if (declared > MAX_UNZIPPED_BYTES) throw new UploadError('upload.zip.too_large');
        return true;
      },
    });
  } catch (e) {
    if (e instanceof UploadError) throw e;
    throw new UploadError('upload.unreadable', { format: 'shapefile' });
  }

  const names = Object.keys(files);
  const shps = names.filter((n) => /\.shp$/i.test(n));
  if (shps.length === 0) throw new UploadError('upload.zip.no_shapefile');
  if (shps.length > 1) throw new UploadError('upload.zip.multiple_shapefiles', { count: shps.length });
  const shp = shps[0]!;
  const prj = names.find((n) => /\.prj$/i.test(n) && stem(n) === stem(shp));

  const geometries: RawGeometry[] = [];
  try {
    const source = await shapefile.openShp(files[shp]!);
    for (let r = await source.read(); !r.done; r = await source.read()) {
      if (r.value) geometries.push(r.value as RawGeometry);
    }
  } catch {
    throw new UploadError('upload.unreadable', { format: 'shapefile' });
  }

  const prjText = prj ? new TextDecoder().decode(files[prj]).trim() : '';
  return { geometries, crs: prjText ? { kind: 'wkt', text: prjText } : { kind: 'none' } };
}
