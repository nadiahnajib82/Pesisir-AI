// An uploaded site behaves exactly like a drawn one downstream (T-7): Demo Site A uploaded as
// GeoJSON, KML or a zipped shapefile (including one in GDM2000 RSO) gives the same site
// context from PostGIS as the drawn polygon. Same rules as the other tests in tests/db.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { layerRequestsFromConfig } from '@/lib/geo/requests';
import { loadSiteContext } from '@/lib/geo/queries/site';
import { parseBoundaryUpload } from '@/lib/geo/upload';
import type { AssessmentInput, SiteContext } from '@/types';
import { DEMO_DIR, seedDemo } from '@/scripts/seed/demo-seed';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const config = loadActiveConfig();
const requests = layerRequestsFromConfig(config);
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;
const FIXTURES = join(import.meta.dirname, '../fixtures/upload');

async function context(input: AssessmentInput): Promise<SiteContext> {
  const result = await loadSiteContext(db, input, config.datasets, requests);
  if (!result.ok) throw new Error(result.errors.map((e) => e.key).join(', '));
  return result.context;
}

/**
 * Deep equality where numbers (areas, distances) may differ by one part in a million: PostGIS
 * can differ in the last bits for a ring walked the other way, or reprojected from RSO (the
 * vertices move by well under a micrometre).
 */
function expectSame(actual: unknown, expected: unknown, path = 'context'): void {
  if (typeof expected === 'number' && typeof actual === 'number') {
    expect(Math.abs(actual - expected), path).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(expected)));
  } else if (Array.isArray(expected)) {
    expect(Array.isArray(actual) && actual.length, path).toBe(expected.length);
    expected.forEach((v, i) => expectSame((actual as unknown[])[i], v, `${path}[${i}]`));
  } else if (expected && typeof expected === 'object') {
    expect(Object.keys(actual as object).sort(), path).toEqual(Object.keys(expected).sort());
    for (const [k, v] of Object.entries(expected)) expectSame((actual as Record<string, unknown>)[k], v, `${path}.${k}`);
  } else {
    expect(actual, path).toEqual(expected);
  }
}

beforeAll(async () => {
  await client.connect();
  await seedDemo(client);
});

afterAll(async () => {
  await client.end();
});

describe('uploaded Demo Site A', () => {
  let drawn: SiteContext;
  beforeAll(async () => {
    drawn = await context({ state: siteA.state, district: siteA.district, site: siteA.site });
  });

  it.each(['demo-site-a.geojson', 'demo-site-a.kml', 'demo-site-a.zip', 'demo-site-a-rso.zip', 'demo-site-a-rso.geojson'])(
    '%s gives the same site context as the drawn polygon',
    async (name) => {
      const upload = await parseBoundaryUpload({ name, bytes: new Uint8Array(readFileSync(join(FIXTURES, name))) });
      if (!upload.ok) throw new Error(upload.errors.map((e) => e.key).join(', '));
      const uploaded = await context({ state: siteA.state, district: siteA.district, site: upload.site });
      expect(uploaded.inSupportedArea).toBe('yes');
      // Everything but the echoed input, whose ring the upload stores anticlockwise (RFC 7946).
      expectSame({ ...uploaded, input: undefined }, { ...drawn, input: undefined });
    },
  );
});
