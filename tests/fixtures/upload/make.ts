// Regenerates the boundary upload fixtures (T-7): Demo Site A's boundary (T-5) written in every
// format the upload accepts, so tests can show each gives the same polygon.
//   npx tsx tests/fixtures/upload/make.ts
//
//   demo-site-a.geojson      FeatureCollection, EPSG:4326
//   demo-site-a.kml          one Placemark
//   demo-site-a.zip          shapefile (.shp .shx .dbf .prj), EPSG:4326
//   demo-site-a-rso.zip      shapefile in GDM2000 / Peninsula RSO (EPSG:3375), ESRI .prj (as ArcGIS writes it)
//   demo-site-a-rso.geojson  GeoJSON declaring EPSG:3375 in its legacy `crs` member
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zipSync } from 'fflate';
import proj4 from 'proj4';

import { DEMO_DIR } from '../../../scripts/seed/demo-seed';
import { writePolygonShapefile } from '../../support/shapefile-writer';
import { RSO_3375 } from '../import/rso-sample/source';
import { RSO_3375_ESRI_PRJ, WGS84_PRJ } from './prj';

const OUT = fileURLToPath(new URL('.', import.meta.url));
const site = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')).site as { coordinates: [number, number][][] };
const ring = site.coordinates[0]!;
const toRso = proj4('EPSG:4326', RSO_3375);
const rsoRing = ring.map((p) => toRso.forward(p) as [number, number]);

const MTIME = new Date('2026-01-01T00:00:00Z'); // fixed, so the zips are reproducible

function zippedShapefile(file: string, rings: [number, number][][], prj: string) {
  const dir = mkdtempSync(join(tmpdir(), 'pesisir-upload-'));
  try {
    writePolygonShapefile(join(dir, 'boundary'), [{ rings, attributes: { NAMA: 'Demo Site A' } }], prj);
    const parts = Object.fromEntries(
      ['shp', 'shx', 'dbf', 'prj'].map((ext) => [`boundary.${ext}`, [readFileSync(join(dir, `boundary.${ext}`)), { mtime: MTIME }]]),
    );
    writeFileSync(join(OUT, file), zipSync(parts as Parameters<typeof zipSync>[0]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const feature = (coordinates: [number, number][][]) => ({
  type: 'Feature',
  properties: { name: 'Demo Site A (fictional)' },
  geometry: { type: 'Polygon', coordinates },
});

writeFileSync(join(OUT, 'demo-site-a.geojson'), JSON.stringify({ type: 'FeatureCollection', features: [feature([ring])] }, null, 2) + '\n');
writeFileSync(
  join(OUT, 'demo-site-a-rso.geojson'),
  JSON.stringify(
    { type: 'FeatureCollection', crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::3375' } }, features: [feature([rsoRing])] },
    null,
    2,
  ) + '\n',
);
writeFileSync(
  join(OUT, 'demo-site-a.kml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>Demo Site A (fictional)</name>
    <Folder>
      <Placemark>
        <name>Demo Site A</name>
        <Polygon>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>
                ${ring.map(([x, y]) => `${x},${y},0`).join(' ')}
              </coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>
      </Placemark>
    </Folder>
  </Document>
</kml>
`,
);
zippedShapefile('demo-site-a.zip', [ring], WGS84_PRJ);
zippedShapefile('demo-site-a-rso.zip', [rsoRing], RSO_3375_ESRI_PRJ);
console.log(`wrote upload fixtures to ${OUT}`);
