// Regenerates erosion-rso.{shp,shx,dbf,prj} from source.ts (T-4).
//   npx tsx tests/fixtures/import/rso-sample/make.ts
import { fileURLToPath } from 'node:url';

import proj4 from 'proj4';

import { writePolygonShapefile } from '../../../support/shapefile-writer';
import { RSO_3375, RSO_3375_PRJ, SAMPLE_FEATURES } from './source';

const toRso = proj4('EPSG:4326', RSO_3375);
const base = fileURLToPath(new URL('./erosion-rso', import.meta.url));
writePolygonShapefile(
  base,
  SAMPLE_FEATURES.map((f) => ({ rings: [f.lonLat.map((p) => toRso.forward(p) as [number, number])], attributes: f.attributes })),
  RSO_3375_PRJ,
);
console.log(`wrote ${base}.shp`);
