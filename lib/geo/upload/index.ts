// Site boundary upload (T-7): a GeoJSON, KML or zipped shapefile in → one site polygon in
// EPSG:4326, checked by the same validation a drawn polygon gets (T-6). Pure: no database, no
// network, nothing written to disk. The caller keeps the bytes only for the length of the call.
//
// Steps, the same for every format:
//   1. pick the reader from the file name (and the zip signature);
//   2. exactly one feature, with one polygon (a multi-geometry of one part is unwrapped);
//   3. at most MAX_VERTICES vertices;
//   4. reproject to EPSG:4326 when the file declares another CRS;
//   5. normalise: 2D positions, no repeated consecutive vertices, outer ring anticlockwise and
//      holes clockwise (RFC 7946), so the same boundary gives the same polygon in every format;
//   6. validateSitePolygon (T-6).

import type { Msg, SitePolygon } from '@/types';

import { validateSitePolygon } from '../validate';
import { toWgs84 } from './crs';
import { UploadError } from './errors';
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, MAX_VERTICES } from './limits';
import { readGeoJson, readKml, readZippedShapefile, type Extracted, type RawGeometry } from './readers';

export { MAX_REQUEST_BYTES, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, MAX_VERTICES } from './limits';

export type BoundaryFormat = 'geojson' | 'kml' | 'shapefile';

export interface BoundaryFile {
  name: string;
  bytes: Uint8Array;
}

export type UploadResult =
  | {
      ok: true;
      /** Same shape as a drawn site: pass it as `AssessmentInput.site`. */
      site: SitePolygon;
      format: BoundaryFormat;
      /** The CRS the file was read in, e.g. `EPSG:4326` or the .prj's name. */
      sourceCrs: string;
    }
  | { ok: false; errors: Msg[] };

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const isZip = (b: Uint8Array) => ZIP_SIGNATURE.every((v, i) => b[i] === v);

/** The format of an upload, from its extension; a `.zip` must also look like one. */
export function detectFormat(file: BoundaryFile): BoundaryFormat {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name.trim())?.[1]?.toLowerCase();
  switch (ext) {
    case 'geojson':
    case 'json':
      return 'geojson';
    case 'kml':
      return 'kml';
    case 'zip':
      if (!isZip(file.bytes)) throw new UploadError('upload.unreadable', { format: 'shapefile' });
      return 'shapefile';
    case 'shp':
    case 'shx':
    case 'dbf':
    case 'prj':
      // A bare shapefile part has no CRS or is missing its geometry: ask for the zip.
      throw new UploadError('upload.shapefile.not_zipped');
    default:
      throw new UploadError('upload.unsupported_type');
  }
}

/** Reads, reprojects and validates an uploaded boundary. Every failure is a message key. */
export async function parseBoundaryUpload(file: BoundaryFile): Promise<UploadResult> {
  try {
    if (file.bytes.byteLength === 0) throw new UploadError('upload.file.empty');
    if (file.bytes.byteLength > MAX_UPLOAD_BYTES) throw new UploadError('upload.too_large', { maxMb: MAX_UPLOAD_MB });
    const format = detectFormat(file);
    const extracted = await read(format, file.bytes);
    const { site, sourceCrs } = toSitePolygon(extracted);
    const check = validateSitePolygon(site);
    return check.ok ? { ok: true, site, format, sourceCrs } : check;
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, errors: [e.msg] };
    throw e;
  }
}

function read(format: BoundaryFormat, bytes: Uint8Array): Promise<Extracted> | Extracted {
  switch (format) {
    case 'geojson':
      return readGeoJson(bytes);
    case 'kml':
      return readKml(bytes);
    case 'shapefile':
      return readZippedShapefile(bytes);
  }
}

/** The single polygon in a file, or why there is not exactly one. */
export function singlePolygon(geometries: RawGeometry[]): unknown[] {
  if (geometries.length === 0) throw new UploadError('upload.no_polygon');
  if (geometries.length > 1) throw new UploadError('upload.multiple_features', { count: geometries.length });
  let g = geometries[0]!;
  // A multi-geometry holding one part is not really multi-part (many tools always write one).
  for (;;) {
    if (g.type === 'MultiPolygon' && Array.isArray(g.coordinates) && g.coordinates.length === 1) {
      g = { type: 'Polygon', coordinates: g.coordinates[0] };
    } else if (g.type === 'GeometryCollection' && g.geometries?.length === 1) {
      g = g.geometries[0]!;
    } else break;
  }
  if (g.type === 'MultiPolygon' || g.type === 'GeometryCollection') {
    const parts = g.type === 'MultiPolygon' ? (g.coordinates as unknown[]).length : g.geometries!.length;
    if (parts === 0) throw new UploadError('upload.no_polygon');
    throw new UploadError('upload.multi_part', { parts });
  }
  if (g.type !== 'Polygon') throw new UploadError('upload.not_polygon', { type: g.type });
  if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) throw new UploadError('upload.no_polygon');
  return g.coordinates;
}

const isPosition = (p: unknown): p is number[] =>
  Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Twice the signed area of a ring: positive when anticlockwise. */
function signedArea(ring: [number, number][]): number {
  let a = 0;
  for (let i = 0; i + 1 < ring.length; i++) a += ring[i]![0] * ring[i + 1]![1] - ring[i + 1]![0] * ring[i]![1];
  return a;
}

function toSitePolygon(extracted: Extracted): { site: SitePolygon; sourceCrs: string } {
  const rings = singlePolygon(extracted.geometries);
  if (!rings.every(Array.isArray)) throw new UploadError('upload.unreadable', { format: 'polygon' });
  const vertices = (rings as unknown[][]).reduce((n, r) => n + r.length, 0);
  if (vertices > MAX_VERTICES) throw new UploadError('upload.too_many_vertices', { max: MAX_VERTICES, count: vertices });
  if (!(rings as unknown[][]).every((r) => r.every(isPosition))) {
    throw new UploadError('upload.invalid_coordinates');
  }

  const source = (rings as number[][][]).map((r) => r.map((p) => [p[0]!, p[1]!] as [number, number]));
  const { transform, sourceCrs } = toWgs84(extracted.crs, source.flat());

  const coordinates = source.map((ring, i) => {
    const out: [number, number][] = [];
    for (const p of ring.map(transform)) {
      const last = out[out.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
    }
    const anticlockwise = signedArea(out) > 0;
    return anticlockwise === (i === 0) ? out : out.reverse();
  });
  return { site: { type: 'Polygon', coordinates }, sourceCrs };
}
