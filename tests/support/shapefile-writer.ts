// Minimal ESRI shapefile writer for test fixtures (T-4): polygons only, text and number
// attributes, plus a .prj. Written from the format spec, independently of the `shapefile`
// reader the importer uses, so a fixture round trip tests the reader too.

import { writeFileSync } from 'node:fs';

export interface PolygonRecord {
  /** Rings of [x, y] in the shapefile's CRS; the first is the outer ring. Closed. */
  rings: [number, number][][];
  attributes: Record<string, string | number>;
}

/** Shapefiles want outer rings clockwise (and holes anticlockwise). */
function clockwise(ring: [number, number][]): boolean {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) area += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
  return area > 0;
}

function orient(rings: [number, number][][]): [number, number][][] {
  return rings.map((r, i) => (clockwise(r) === (i === 0) ? r : [...r].reverse()));
}

function header(fileLengthBytes: number, bbox: number[]): Buffer {
  const h = Buffer.alloc(100);
  h.writeInt32BE(9994, 0);
  h.writeInt32BE(fileLengthBytes / 2, 24);
  h.writeInt32LE(1000, 28);
  h.writeInt32LE(5, 32); // Polygon
  bbox.forEach((v, i) => h.writeDoubleLE(v, 36 + i * 8));
  return h;
}

function bboxOf(points: [number, number][]): number[] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function dbf(records: PolygonRecord[]): Buffer {
  const names = Object.keys(records[0]?.attributes ?? {});
  const fields = names.map((name) => {
    const numeric = records.every((r) => typeof r.attributes[name] === 'number');
    const values = records.map((r) => String(r.attributes[name] ?? ''));
    const length = Math.max(1, ...values.map((v) => Buffer.byteLength(v, 'latin1')));
    const decimals = numeric ? Math.max(0, ...values.map((v) => (v.split('.')[1] ?? '').length)) : 0;
    return { name, type: numeric ? 'N' : 'C', length: Math.min(254, numeric ? Math.max(length, 10) : length), decimals };
  });
  const headerLength = 32 + fields.length * 32 + 1;
  const recordLength = 1 + fields.reduce((s, f) => s + f.length, 0);
  const buf = Buffer.alloc(headerLength + records.length * recordLength + 1, 0x20);
  buf.fill(0, 0, headerLength);
  buf.writeUInt8(0x03, 0);
  buf.writeUInt8(126, 1); // 2026
  buf.writeUInt8(1, 2);
  buf.writeUInt8(1, 3);
  buf.writeUInt32LE(records.length, 4);
  buf.writeUInt16LE(headerLength, 8);
  buf.writeUInt16LE(recordLength, 10);
  fields.forEach((f, i) => {
    const at = 32 + i * 32;
    buf.write(f.name.slice(0, 10), at, 'latin1');
    buf.write(f.type, at + 11, 'latin1');
    buf.writeUInt8(f.length, at + 16);
    buf.writeUInt8(f.decimals, at + 17);
  });
  buf.writeUInt8(0x0d, headerLength - 1);
  records.forEach((r, ri) => {
    let at = headerLength + ri * recordLength;
    buf.write(' ', at++, 'latin1');
    for (const f of fields) {
      const v = String(r.attributes[f.name] ?? '');
      const text = f.type === 'N' ? v.padStart(f.length) : v.padEnd(f.length);
      buf.write(text, at, f.length, 'latin1');
      at += f.length;
    }
  });
  buf.writeUInt8(0x1a, buf.length - 1);
  return buf;
}

/** The `.shp`, `.shx` and `.dbf` bytes for `records`, in memory. */
export function polygonShapefileBuffers(records: PolygonRecord[]): { shp: Buffer; shx: Buffer; dbf: Buffer } {
  const contents = records.map((r) => {
    const rings = orient(r.rings);
    const points = rings.flat();
    const buf = Buffer.alloc(44 + rings.length * 4 + points.length * 16);
    buf.writeInt32LE(5, 0);
    bboxOf(points).forEach((v, i) => buf.writeDoubleLE(v, 4 + i * 8));
    buf.writeInt32LE(rings.length, 36);
    buf.writeInt32LE(points.length, 40);
    let start = 0;
    rings.forEach((ring, i) => {
      buf.writeInt32LE(start, 44 + i * 4);
      start += ring.length;
    });
    points.forEach(([x, y], i) => {
      buf.writeDoubleLE(x, 44 + rings.length * 4 + i * 16);
      buf.writeDoubleLE(y, 44 + rings.length * 4 + i * 16 + 8);
    });
    return buf;
  });
  const bbox = bboxOf(records.flatMap((r) => r.rings.flat()));

  const shpParts: Buffer[] = [];
  const shxParts: Buffer[] = [];
  let offset = 100;
  contents.forEach((c, i) => {
    const rh = Buffer.alloc(8);
    rh.writeInt32BE(i + 1, 0);
    rh.writeInt32BE(c.length / 2, 4);
    shpParts.push(rh, c);
    const ix = Buffer.alloc(8);
    ix.writeInt32BE(offset / 2, 0);
    ix.writeInt32BE(c.length / 2, 4);
    shxParts.push(ix);
    offset += 8 + c.length;
  });
  return {
    shp: Buffer.concat([header(offset, bbox), ...shpParts]),
    shx: Buffer.concat([header(100 + records.length * 8, bbox), ...shxParts]),
    dbf: dbf(records),
  };
}

/** Writes `<base>.shp`, `.shx`, `.dbf` and (if given) `.prj`. */
export function writePolygonShapefile(base: string, records: PolygonRecord[], prj?: string): void {
  const { shp, shx, dbf } = polygonShapefileBuffers(records);
  writeFileSync(`${base}.shp`, shp);
  writeFileSync(`${base}.shx`, shx);
  writeFileSync(`${base}.dbf`, dbf);
  if (prj !== undefined) writeFileSync(`${base}.prj`, prj);
}
