// Demo seed against a real PostGIS database (T-5). Same rules as the other tests in
// tests/db: DATABASE_URL must be a disposable database with migrations applied.
//   DATABASE_URL=... npm run test:db
//
// If the demo geometry changes on purpose, rewrite the facts file with
//   UPDATE_DEMO_FACTS=1 npm run test:db
// and review the diff of tests/reference/demo-site-a/facts.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { listPinnedLayerFeatures } from '@/lib/geo/queries/features';
import type { SitePolygon } from '@/types';
import { DEMO_DIR, demoManifests, seedDemo, type SeedResult } from '@/scripts/seed/demo-seed';
import { configLayerIds, type SiteFacts } from '../reference/demo-site-a/facts';
import { measureSite } from '../support/site-facts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const config = loadActiveConfig();
const manifests = demoManifests();
const FACTS_FILE = join(import.meta.dirname, '../reference/demo-site-a/facts.json');
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as { site: SitePolygon };

let first: SeedResult;
let second: SeedResult;

beforeAll(async () => {
  await client.connect();
  // CI has usually seeded already (npm run db:seed twice), so the first run may skip everything.
  first = await seedDemo(client, { manifests });
  second = await seedDemo(client, { manifests });
});

afterAll(async () => {
  await client.end();
});

describe('demo seed (T-5)', () => {
  it('leaves every demo dataset version in the database, sealed', async () => {
    expect(first.loaded.length + first.skipped.length).toBe(manifests.length);
    const { rows } = await client.query(
      `SELECT d.id, d.version, d.sealed_at FROM datasets d JOIN jsonb_each_text($1::jsonb) pin ON d.id = pin.key AND d.version = pin.value`,
      [JSON.stringify(config.datasets)],
    );
    expect(rows.map((r) => `${r.id}@${r.version}`).sort()).toEqual(manifests.map((m) => `${m.id}@${m.version}`).sort());
    for (const r of rows) expect(r.sealed_at, `${r.id} is sealed`).not.toBeNull();
  });

  it('is idempotent: a second run loads nothing and changes nothing', async () => {
    expect(second.loaded).toEqual([]);
    expect(second.skipped.map((s) => s.id).sort()).toEqual(manifests.map((m) => m.id).sort());
  });

  it('flags everything it seeded as demo and draft', async () => {
    const { rows } = await client.query(
      `SELECT d.id, d.is_demo, d.status FROM datasets d JOIN jsonb_each_text($1::jsonb) pin ON d.id = pin.key AND d.version = pin.value`,
      [JSON.stringify(config.datasets)],
    );
    expect(rows.length).toBe(manifests.length);
    for (const r of rows) {
      expect(r.is_demo, r.id).toBe(true);
      expect(r.status, r.id).toBe('draft');
    }
  });

  it('loads every feature into its table, reprojected to EPSG:4326', async () => {
    const counts = await client.query(
      `SELECT 'layer_features' AS t, count(*)::int AS n, min(ST_SRID(geom)) AS srid, max(ST_SRID(geom)) AS srid2 FROM layer_features f JOIN jsonb_each_text($1::jsonb) p ON f.dataset_id = p.key AND f.dataset_version = p.value
       UNION ALL SELECT 'admin_areas', count(*)::int, min(ST_SRID(geom)), max(ST_SRID(geom)) FROM admin_areas a JOIN jsonb_each_text($1::jsonb) p ON a.dataset_id = p.key AND a.dataset_version = p.value
       UNION ALL SELECT 'places', count(*)::int, min(ST_SRID(geom)), max(ST_SRID(geom)) FROM places pl JOIN jsonb_each_text($1::jsonb) p ON pl.dataset_id = p.key AND pl.dataset_version = p.value
       UNION ALL SELECT 'lots', count(*)::int, min(ST_SRID(geom)), max(ST_SRID(geom)) FROM lots l JOIN jsonb_each_text($1::jsonb) p ON l.dataset_id = p.key AND l.dataset_version = p.value`,
      [JSON.stringify(config.datasets)],
    );
    const byTable = Object.fromEntries(counts.rows.map((r) => [r.t, r]));
    expect(byTable.layer_features.n).toBe(11);
    expect(byTable.admin_areas.n).toBe(10);
    expect(byTable.places.n).toBe(5);
    expect(byTable.lots.n).toBe(4);
    for (const r of counts.rows) expect([r.srid, r.srid2]).toEqual([4326, 4326]);
  });

  it('gives the overview map a published NCVI value on every demo UPZP', async () => {
    const { rows } = await client.query(
      `SELECT code, ncvi_value, ncvi_reference FROM admin_areas WHERE dataset_id = 'upzp' AND dataset_version = $1 AND level = 'upzp' ORDER BY code`,
      [config.datasets.upzp],
    );
    expect(rows.length).toBe(6);
    for (const r of rows) {
      expect(Number(r.ncvi_value)).toBeGreaterThan(0);
      expect(r.ncvi_reference).toMatch(/^DEMO/);
    }
  });

  it('reads the demo layers through the pinned-version filter', async () => {
    const db = drizzle({ client });
    const setback = await listPinnedLayerFeatures(db, 'setback-zone', config.datasets);
    expect(setback.map((f) => f.datasetVersion)).toEqual([config.datasets['setback-zone']]);
  });

  it('leaves geology and sea-level rise out, so they read as unavailable', async () => {
    const { rows } = await client.query(`SELECT count(*)::int AS n FROM datasets WHERE layer_id IN ('geology', 'sea-level-rise')`);
    expect(rows[0]!.n).toBe(0);
  });
});

describe('Demo Site A in the seeded data', () => {
  let facts: SiteFacts;

  beforeAll(async () => {
    facts = await measureSite(client, siteA.site, config.datasets, configLayerIds(config));
    if (process.env.UPDATE_DEMO_FACTS === '1') writeFileSync(FACTS_FILE, `${JSON.stringify(facts, null, 2)}\n`);
  });

  it('matches the mockup: 4.62 ha, 0.4 ha in the setback zone, mangrove 180 m away, UPZP NCVI 2.84', () => {
    expect(facts.site).toMatchObject({ areaHa: 4.62, inPilotArea: true, state: 'Negeri Demo', district: 'Daerah Demo Timur' });
    expect(facts.site.upzp).toMatchObject({ code: 'DEMO-UPZP-04', ncvi: 2.84 });
    expect(facts.layers['setback-zone']!.features![0]).toMatchObject({ intersects: true, overlapHa: 0.4 });
    const mangrove = facts.layers['sensitive-ecosystems']!.features!.find((f) => f.attributes.ecosystem === 'mangrove');
    expect(mangrove).toMatchObject({ intersects: false, distanceM: 180 });
    expect(facts.layers.geology).toEqual({ status: 'unavailable' });
    expect(facts.layers['sea-level-rise']).toEqual({ status: 'unavailable' });
  });

  it('agrees with tests/reference/demo-site-a/facts.json, which the reference test runs on', () => {
    expect(facts).toEqual(JSON.parse(readFileSync(FACTS_FILE, 'utf8')));
  });
});
