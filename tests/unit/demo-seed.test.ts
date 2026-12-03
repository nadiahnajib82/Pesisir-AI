// Demo seed data (T-5): what is seeded, how it is flagged, and that it never reaches
// production. The seed itself runs against PostGIS in tests/db/demo-seed.test.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { DEMO_DIR, demoManifests, demoSeedSkipReason, pinProblems } from '@/scripts/seed/demo-seed';
import { knownConfigIds, usedByWarnings } from '@/scripts/import/map';
import { parseManifest } from '@/scripts/import/manifest';
import { configLayerIds } from '../reference/demo-site-a/facts';

const config = loadActiveConfig();
const manifests = demoManifests();
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const full = manifests.map((m) => parseManifest(readJson(m.path), m.path));

/** Deliberately not loaded, to exercise the `unavailable` path (ticket T-5). */
const MISSING_ON_PURPOSE = ['geology', 'sea-level-rise'];

describe('demo datasets', () => {
  it('covers the pilot mask, admin areas, UPZPs, the map layers, places and lots', () => {
    expect(manifests.map((m) => `${m.id} → ${m.table}`)).toEqual([
      'admin-boundaries → admin_areas',
      'cadastral-lots → lots',
      'erosion → layer_features',
      'land-use-zoning → layer_features',
      'pilot-area → admin_areas',
      'place-names → places',
      'sensitive-ecosystems → layer_features',
      'setback-zone → layer_features',
      'upzp → admin_areas',
    ]);
  });

  it('flags every dataset as demo and draft, with "DEMO" in its title and limitations', () => {
    for (const m of full) {
      expect(m.dataset.isDemo, m.dataset.id).toBe(true);
      expect(m.dataset.status, m.dataset.id).toBe('draft');
      expect(m.dataset.title, m.dataset.id).toMatch(/^DEMO — .*\(not real data\)$/);
      expect(m.dataset.limitations.join(' '), m.dataset.id).toMatch(/DEMO: made-up/);
    }
  });

  it('is pinned exactly as seeded: no pin without a demo dataset, no demo dataset unpinned', () => {
    expect(pinProblems(manifests, config.datasets)).toEqual([]);
  });

  it('reports pin mismatches', () => {
    const [first, ...rest] = manifests;
    expect(pinProblems(rest, config.datasets)).toEqual([
      `${first!.id}@${first!.version} is pinned in data/active.json but has no demo dataset in scripts/seed/demo.`,
    ]);
    expect(pinProblems(manifests, { ...config.datasets, [first!.id]: '9.9.9' })).toEqual([
      `${first!.id}: the demo dataset is version ${first!.version} but data/active.json pins 9.9.9.`,
    ]);
    expect(pinProblems(manifests, { ...config.datasets, geology: '1' })[0]).toMatch(/^geology@1 is pinned/);
  });

  it('leaves geology and sea-level rise out on purpose, while the config still reads them', () => {
    const layers = full.map((m) => m.dataset.layerId).filter((l): l is string => l !== null);
    for (const id of MISSING_ON_PURPOSE) {
      expect(layers).not.toContain(id);
      expect(Object.keys(config.datasets)).not.toContain(id);
      expect(configLayerIds(config)).toContain(id);
    }
  });

  it('provides every other layer the pinned config reads', () => {
    const layers = new Set(full.map((m) => m.dataset.layerId));
    for (const id of configLayerIds(config)) {
      if (!MISSING_ON_PURPOSE.includes(id)) expect(layers.has(id), id).toBe(true);
    }
  });

  it('names only consumers that the pinned config defines (no usedBy warnings)', () => {
    for (const m of full) expect(usedByWarnings(m, knownConfigIds()), m.dataset.id).toEqual([]);
  });
});

describe('no real place is presented as the pilot location (brief §11)', () => {
  const sources = full.map((m) => readJson(join(DEMO_DIR, m.source.path)) as {
    features: { properties: Record<string, unknown> }[];
  });

  it('names every place, admin area and lot as demo', () => {
    const names = sources.flatMap((s) =>
      s.features.flatMap((f) => ['name', 'state', 'district', 'mukim'].map((k) => f.properties[k]).filter((v) => typeof v === 'string')),
    );
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect(n, String(n)).toMatch(/Demo|DEMO/);
  });

  it('keeps the demo area in open sea, inside its declared bounds', () => {
    for (const m of full) expect(m.bounds, m.dataset.id).toEqual([104.9, 6.4, 105.1, 6.6]);
  });
});

describe('the demo seed never runs on production', () => {
  const local = 'postgresql://u:p@localhost:5432/dev';
  const prod = 'postgresql://u:p@ep-prod-123.ap-southeast-1.aws.neon.tech/neondb';

  it('runs on a branch or local database', () => {
    expect(demoSeedSkipReason(local, {})).toBeNull();
    expect(demoSeedSkipReason(local, { VERCEL_ENV: 'preview', PRODUCTION_DATABASE_HOST: 'ep-prod-123.ap-southeast-1.aws.neon.tech' })).toBeNull();
  });

  it('skips a production build', () => {
    expect(demoSeedSkipReason(local, { VERCEL_ENV: 'production' })).toMatch(/production build/);
  });

  it('skips the production endpoint, pooled or not', () => {
    const env = { PRODUCTION_DATABASE_HOST: 'ep-prod-123.ap-southeast-1.aws.neon.tech' };
    expect(demoSeedSkipReason(prod, env)).toMatch(/production database/);
    expect(demoSeedSkipReason(prod.replace('ep-prod-123', 'ep-prod-123-pooler'), env)).toMatch(/production database/);
  });
});

describe('draft demo config (T-5)', () => {
  it('pins the 0.1.0 drafts, and every one of them is a draft', () => {
    for (const l of [config.methodology, config.dsiConfig, config.rules, config.matrix]) {
      expect(l.ref.version).toBe('0.1.0');
      expect(l.ref.status).toBe('draft');
    }
    expect(config.isDraft).toBe(true);
  });

  it('has no DSI bands and no CVI class boundaries, so nothing gets a class label', () => {
    expect(config.dsiConfig.config.bands).toBeNull();
    expect(config.methodology.config.classification).toBeNull();
    for (const c of config.methodology.config.components) expect(c.formulaStatus).toBe('draft');
  });

  it('keeps the DSI weights at 100 with no warning', () => {
    expect(config.warnings).toEqual([]);
    expect(config.dsiConfig.config.criteria.reduce((s, c) => s + c.weight, 0)).toBe(100);
  });

  it('has R-01 to R-10, all draft', () => {
    expect(config.rules.config.rules.map((r) => r.id)).toEqual(['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10']);
  });
});
