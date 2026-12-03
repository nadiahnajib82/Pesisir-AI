// Layer requests from config, the overview layer and the pinning of every geo query (T-6). No database.
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { loadActiveConfig, type CviMethodology } from '@/lib/config';
import { ncviClass, overviewCollection } from '@/lib/geo/overview';
import { layerRequestsFromConfig, widenRequests } from '@/lib/geo/requests';
import { pinnedDatasetsFilter } from '@/lib/geo/queries/features';
import { layerDisplayQuery, overviewQuery, pinnedLayersQuery } from '@/lib/geo/queries/layers';
import {
  adminAreasQuery,
  layerDatasetsQuery,
  layerFeaturesNearSiteQuery,
  layerOverlapQuery,
  pilotQuery,
} from '@/lib/geo/queries/site';
import type { SiteGeometry } from '@/lib/geo/validate';
import { configLayerIds } from '../../reference/demo-site-a/facts';

const config = loadActiveConfig();
const dialect = new PgDialect();

describe('layerRequestsFromConfig', () => {
  it('requests every layer the config reads, with the largest rule distance as search radius', () => {
    const requests = layerRequestsFromConfig(config);
    expect(requests.map((r) => r.layerId)).toEqual(configLayerIds(config));
    const radius = Object.fromEntries(requests.map((r) => [r.layerId, r.searchRadiusM]));
    // From data/rules/rules-0.1.0.json: R-02 (1000 m) and R-07 (500 m) on sensitive-ecosystems, R-09 (200 m) on erosion.
    expect(radius).toMatchObject({ 'sensitive-ecosystems': 1000, erosion: 200, 'setback-zone': 0, geology: 0, 'sea-level-rise': 0 });
  });

  it('widens radii without lowering any', () => {
    expect(widenRequests([{ layerId: 'a', searchRadiusM: 2000 }, { layerId: 'b', searchRadiusM: 0 }], 1500)).toEqual([
      { layerId: 'a', searchRadiusM: 2000 },
      { layerId: 'b', searchRadiusM: 1500 },
    ]);
  });
});

const classes = (status: 'draft' | 'verified'): CviMethodology['classification'] => ({
  status,
  classes: [1, 2, 3, 4, 5].map((level) => ({
    level,
    label: { en: `Class ${level}`, ms: `Kelas ${level}` },
    min: level === 1 ? null : level,
    max: level === 5 ? null : level + 1,
  })),
});

describe('UPZP overview', () => {
  it('gives no class without verified boundaries (the draft demo methodology has none)', () => {
    expect(config.methodology.config.classification).toBeNull();
    expect(ncviClass(2.84, null)).toBeNull();
    expect(ncviClass(2.84, classes('draft'))).toBeNull();
    expect(ncviClass(null, classes('verified'))).toBeNull();
  });

  it('classifies with verified boundaries, label as a config-text message', () => {
    expect(ncviClass(2.84, classes('verified'))).toEqual({ level: 2, label: { key: 'config.text', params: { en: 'Class 2', ms: 'Kelas 2' } } });
    expect(ncviClass(0.5, classes('verified'))?.level).toBe(1);
    expect(ncviClass(9, classes('verified'))?.level).toBe(5);
  });

  it('builds a published-only feature collection flagged demo when any dataset is', () => {
    const c = overviewCollection(
      [{ code: 'U', name: 'U', parentCode: 'D', ncviValue: 2.84, ncviReference: 'ref', geometry: null }],
      [{ id: 'upzp', version: '1', status: 'draft', isDemo: true }],
      null,
    );
    expect(c.isDemo).toBe(true);
    expect(c.features[0]).toMatchObject({ id: 'U', properties: { ncvi: 2.84, ncviClass: null, source: 'published' } });
  });
});

describe('every geo query reads only pinned, sealed versions', () => {
  const pins = { 'setback-zone': '2026.1' };
  const site: SiteGeometry = { kind: 'polygon', geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } };
  const requests = [{ layerId: 'setback-zone', searchRadiusM: 0 }];

  it.each([
    ['pilot', pilotQuery(site, pins)],
    ['admin areas', adminAreasQuery(site, pins)],
    ['layer datasets', layerDatasetsQuery(['setback-zone'], pins)],
    ['features near site', layerFeaturesNearSiteQuery(site, requests, pins)],
    ['overlap', layerOverlapQuery(site, requests, pins)],
    ['layer list', pinnedLayersQuery(pins)],
    ['layer display', layerDisplayQuery('setback-zone', pins, [0, 0, 1, 1])],
    ['overview', overviewQuery(pins)],
  ])('%s', (_name, query) => {
    const q = dialect.sqlToQuery(query);
    expect(q.sql).toContain('sealed_at IS NOT NULL');
    expect(q.params).toContain('2026.1');
  });

  it('matches nothing when nothing is pinned', () => {
    expect(dialect.sqlToQuery(pinnedDatasetsFilter('d', {})).sql).toBe('false');
  });
});
