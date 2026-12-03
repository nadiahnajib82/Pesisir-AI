// Site context and map layers against the seeded demo data in PostGIS (T-6).
// Same rules as the other tests in tests/db: DATABASE_URL must be a disposable database
// with migrations applied and the demo seed loaded (npm run db:setup).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { layerRequestsFromConfig } from '@/lib/geo/requests';
import { isLayerLoaded, layerCollection, listPinnedLayers, upzpOverview } from '@/lib/geo/queries/layers';
import { loadSiteContext } from '@/lib/geo/queries/site';
import type { AssessmentInput, LayerFinding, SiteContext } from '@/types';
import { DEMO_DIR, seedDemo } from '@/scripts/seed/demo-seed';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const config = loadActiveConfig();
const requests = layerRequestsFromConfig(config);
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;
const facts = JSON.parse(readFileSync(join(import.meta.dirname, '../reference/demo-site-a/facts.json'), 'utf8'));

const layer = (ctx: SiteContext, id: string): LayerFinding => ctx.layers.find((l) => l.layerId === id)!;

/** The active pins without one dataset id, as if its pin were removed from data/active.json. */
const pinsWithout = (id: string) => Object.fromEntries(Object.entries(config.datasets).filter(([k]) => k !== id));

async function context(input: AssessmentInput, pins = config.datasets): Promise<SiteContext> {
  const result = await loadSiteContext(db, input, pins, requests);
  if (!result.ok) throw new Error(result.errors.map((e) => e.key).join(', '));
  return result.context;
}

beforeAll(async () => {
  await client.connect();
  await seedDemo(client); // idempotent: usually already seeded
});

afterAll(async () => {
  await client.end();
});

describe('Demo Site A polygon (Module 2)', () => {
  let ctx: SiteContext;
  beforeAll(async () => {
    ctx = await context({ state: siteA.state, district: siteA.district, site: siteA.site });
  });

  it('measures the site geodesically: 4.62 ha, inside the pilot area', () => {
    expect(ctx.areaM2! / 1e4).toBeCloseTo(facts.site.areaHa, 2);
    expect(ctx.inSupportedArea).toBe('yes');
    expect(ctx.coverageReason).toBeUndefined();
    expect(ctx.state?.name).toBe('Negeri Demo');
    expect(ctx.district?.name).toBe('Daerah Demo Timur');
  });

  it('finds UPZP DEMO-UPZP-04 with published NCVI 2.84, and records the UPZP as the spatial unit', () => {
    expect(ctx.spatialUnit).toEqual({ scale: 'upzp', id: 'DEMO-UPZP-04' });
    expect(ctx.upzp).toMatchObject({ code: 'DEMO-UPZP-04', ncvi: { value: 2.84, reference: facts.site.upzp.reference } });
    expect(ctx.upzp!.dataset).toEqual({ id: 'upzp', version: config.datasets.upzp, status: 'draft', isDemo: true });
  });

  it('overlaps the setback zone by 0.4 ha (overlay_op intersects)', () => {
    const setback = layer(ctx, 'setback-zone');
    expect(setback.status).toBe('intersects');
    expect(setback.overlayOp).toBe('intersects');
    expect(Math.round((setback.detail!.areaM2! / 1e4) * 100) / 100).toBe(0.4);
    expect(setback.dataset).toMatchObject({ id: 'setback-zone', version: config.datasets['setback-zone'], isDemo: true });
  });

  it('finds the mangrove 180 m away (overlay_op distance, radius from the rules)', () => {
    const eco = layer(ctx, 'sensitive-ecosystems');
    expect(eco.overlayOp).toBe('distance');
    expect(eco.status).toBe('intersects');
    expect(eco.detail!.searchRadiusM).toBe(1000);
    expect(Math.round(eco.detail!.distanceM!)).toBe(180);
    expect(eco.detail!.attributes).toMatchObject({ ecosystem: 'mangrove' });
    // The seagrass bed 1413 m away is outside the 1000 m search radius.
    expect(eco.features!.map((f) => f.attributes.ecosystem)).toEqual(['mangrove']);
  });

  it('reads geology and sea-level rise as unavailable (not loaded), never clear', () => {
    for (const id of ['geology', 'sea-level-rise']) {
      expect(layer(ctx, id)).toEqual({ layerId: id, status: 'unavailable', reason: { key: 'geo.layer.not_loaded' } });
    }
  });

  it('lists every dataset version it read, all demo', () => {
    expect(ctx.datasets.map((d) => d.id)).toEqual(
      ['admin-boundaries', 'erosion', 'land-use-zoning', 'pilot-area', 'sensitive-ecosystems', 'setback-zone', 'upzp'],
    );
    for (const d of ctx.datasets) expect(d).toMatchObject({ version: config.datasets[d.id], isDemo: true });
  });
});

describe('point input (Module 1)', () => {
  it('returns the UPZP and coverage status with no polygon', async () => {
    const ctx = await context({ state: siteA.state, district: siteA.district, point: siteA.point });
    expect(ctx.inSupportedArea).toBe('yes');
    expect(ctx.spatialUnit).toEqual({ scale: 'upzp', id: 'DEMO-UPZP-04' });
    expect(ctx.upzp?.ncvi?.value).toBe(2.84);
    expect(ctx.areaM2).toBeUndefined();
  });

  it('marks a point outside the pilot area as not supported and every layer unavailable', async () => {
    const ctx = await context({ state: '', district: '', point: [104.0, 3.0] });
    expect(ctx.inSupportedArea).toBe('no');
    expect(ctx.coverageReason).toEqual({ key: 'geo.coverage.outside_pilot_area' });
    expect(ctx.spatialUnit).toEqual({ scale: 'site' });
    expect(ctx.upzp).toBeUndefined();
    for (const l of ctx.layers) expect(l.status, l.layerId).toBe('unavailable');
  });
});

describe('pins and validation', () => {
  it('reads a loaded but unpinned layer as unavailable, never clear', async () => {
    const ctx = await context({ state: '', district: '', site: siteA.site }, pinsWithout('setback-zone'));
    expect(layer(ctx, 'setback-zone')).toEqual({ layerId: 'setback-zone', status: 'unavailable', reason: { key: 'geo.layer.not_pinned' } });
  });

  it('gives coverage unknown and layers unavailable when the pilot mask is not pinned', async () => {
    const ctx = await context({ state: '', district: '', site: siteA.site }, pinsWithout('pilot-area'));
    expect(ctx.inSupportedArea).toBe('unknown');
    expect(layer(ctx, 'setback-zone').reason).toEqual({ key: 'geo.layer.coverage_unknown' });
  });

  it('rejects an invalid polygon with an explicit error and no context', async () => {
    const bowtie = { type: 'Polygon' as const, coordinates: [[[105, 6.5], [105.001, 6.501], [105.001, 6.5], [105, 6.501], [105, 6.5]] as [number, number][]] };
    const result = await loadSiteContext(db, { state: '', district: '', site: bowtie }, config.datasets, requests);
    expect(result).toEqual({ ok: false, errors: [{ key: 'geo.polygon.self_intersection', params: { ring: 0 } }] });
  });

  it('re-checks validity in PostGIS (a hole outside its shell passes the ring checks)', async () => {
    const shell: [number, number][] = [[105, 6.5], [105.001, 6.5], [105.001, 6.501], [105, 6.501], [105, 6.5]];
    const hole: [number, number][] = [[105.01, 6.51], [105.011, 6.51], [105.011, 6.511], [105.01, 6.511], [105.01, 6.51]];
    const result = await loadSiteContext(db, { state: '', district: '', site: { type: 'Polygon', coordinates: [shell, hole] } }, config.datasets, requests);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]!.key).toBe('geo.polygon.invalid');
  });
});

describe('map layers (endpoint data)', () => {
  it('lists the pinned overlay layers for the toggles', async () => {
    const layers = await listPinnedLayers(db, config.datasets);
    expect(layers.map((l) => l.layerId)).toEqual(['erosion', 'land-use-zoning', 'sensitive-ecosystems', 'setback-zone']);
    for (const l of layers) expect(l.dataset).toMatchObject({ version: config.datasets[l.dataset.id], isDemo: true });
  });

  it('serves a layer as GeoJSON from its pinned version, filtered by bbox', async () => {
    const all = await layerCollection(db, 'sensitive-ecosystems', config.datasets);
    expect(all?.type).toBe('FeatureCollection');
    expect(all?.features.length).toBe(3);
    expect(all?.isDemo).toBe(true);
    expect(all?.truncated).toBe(false);
    expect((all?.features[0]!.geometry as { type: string }).type).toMatch(/Polygon/);

    const none = await layerCollection(db, 'sensitive-ecosystems', config.datasets, [0, 0, 1, 1]);
    expect(none?.features).toEqual([]);
  });

  it('returns null for a layer with no pinned version, so the map shows it as unavailable', async () => {
    expect(await layerCollection(db, 'geology', config.datasets)).toBeNull();
    expect(await layerCollection(db, 'setback-zone', pinsWithout('setback-zone'))).toBeNull();
    // The endpoint tells the two apart, like the site context does.
    expect(await isLayerLoaded(db, 'geology')).toBe(false);
    expect(await isLayerLoaded(db, 'setback-zone')).toBe(true);
  });

  it('serves the UPZP overview with published NCVI and no class under the draft methodology', async () => {
    const overview = await upzpOverview(db, config.datasets, config.methodology.config.classification);
    expect(overview.features.length).toBe(6);
    expect(overview.isDemo).toBe(true);
    const u4 = overview.features.find((f) => f.id === 'DEMO-UPZP-04')!;
    expect(u4.properties).toMatchObject({ ncvi: 2.84, ncviClass: null, source: 'published' });
    expect(overview.datasets).toEqual([{ id: 'upzp', version: config.datasets.upzp, status: 'draft', isDemo: true }]);
  });
});
