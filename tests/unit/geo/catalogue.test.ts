// The /data catalogue (T-15): pinned datasets, missing layers, config versions and the
// validation register, all from data — no database.
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import openItemsFile from '@/data/open-items.json';
import { loadActiveConfig, loadOpenItems, parseOpenItems } from '@/lib/config';
import { buildDataCatalogue, layerUses, type PinnedDatasetRow } from '@/lib/geo/catalogue';
import { pinnedDatasetsQuery } from '@/lib/geo/queries/datasets';
import { getTranslator } from '@/lib/i18n/catalogues';
import { LOCALES } from '@/lib/i18n/locales';
import type { Msg } from '@/types';

const config = loadActiveConfig();
const openItems = loadOpenItems();

/** A sealed row for a pinned dataset, as the query returns it. */
const row = (id: string, version: string, layerId: string | null, extra: Partial<PinnedDatasetRow> = {}): PinnedDatasetRow => ({
  id,
  version,
  title: `Title of ${id}`,
  custodian: 'Demo custodian',
  format: 'geojson',
  published: null,
  coverage: 'Pilot area',
  sourceCrs: 'EPSG:4326',
  scale: '1:10000',
  licence: 'Demo only',
  limitations: [],
  status: 'draft',
  isDemo: true,
  layerId,
  ...extra,
});

/** What the demo seed loads: every pinned dataset, overlay layers keeping their dataset id as layer id. */
const OVERLAY = new Set(['erosion', 'land-use-zoning', 'sensitive-ecosystems', 'setback-zone']);
const demoRows = Object.entries(config.datasets).map(([id, version]) => row(id, version, OVERLAY.has(id) ? id : null));

function collectMsgs(value: unknown, out: Msg[] = []): Msg[] {
  if (Array.isArray(value)) value.forEach((v) => collectMsgs(v, out));
  else if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if (typeof o.key === 'string' && Object.keys(o).every((k) => k === 'key' || k === 'params')) out.push(o as unknown as Msg);
    else Object.values(o).forEach((v) => collectMsgs(v, out));
  }
  return out;
}

describe('pinned datasets', () => {
  it('lists every pinned, sealed dataset with its metadata and demo flag', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    expect(cat.datasets?.map((d) => d.id)).toEqual(Object.keys(config.datasets).sort());
    expect(cat.datasets?.every((d) => d.isDemo)).toBe(true);
    expect(cat.isDemo).toBe(true);
    expect(cat.datasetsError).toBeNull();
  });

  it('shows geology and sea-level rise as not available in the demo, with what needs them', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    const missing = cat.notAvailable!.filter((n) => n.kind === 'layer');
    expect(missing.map((n) => n.layerId)).toEqual(['geology', 'sea-level-rise']);
    const geology = missing.find((n) => n.layerId === 'geology')!;
    expect(geology.reason).toEqual({ key: 'data.not_available.layer', params: { layer: 'geology' } });
    expect(geology.usedBy.map((u) => `${u.kind}:${u.id}`)).toEqual(['cvi_parameter:geology', 'dsi_criterion:geological_stability', 'rule:R-10']);
    // No pinned version is missing from the database in the demo.
    expect(cat.notAvailable!.filter((n) => n.kind === 'pin')).toEqual([]);
  });

  it('reflects a newly pinned dataset without a code change', () => {
    const pinned = { ...config, datasets: { ...config.datasets, geology: '2027.1' } };
    const rows = [...demoRows, row('geology', '2027.1', 'geology', { custodian: 'JMG', format: 'shapefile', isDemo: false })];
    const cat = buildDataCatalogue(rows, pinned, openItems);
    expect(cat.datasets?.find((d) => d.id === 'geology')).toMatchObject({ version: '2027.1', custodian: 'JMG', format: 'shapefile' });
    expect(cat.notAvailable!.map((n) => (n.kind === 'layer' ? n.layerId : n.datasetId))).toEqual(['sea-level-rise']);
  });

  it('lists a pin whose version is not loaded and sealed as not available', () => {
    const pinned = { ...config, datasets: { ...config.datasets, geology: '2027.1' } };
    const cat = buildDataCatalogue(demoRows, pinned, openItems);
    expect(cat.notAvailable).toContainEqual({
      kind: 'pin',
      datasetId: 'geology',
      version: '2027.1',
      reason: { key: 'data.not_available.pin', params: { dataset: 'geology', version: '2027.1' } },
    });
  });

  it('keeps datasets unknown, not empty, when the database cannot be read', () => {
    const cat = buildDataCatalogue(null, config, openItems);
    expect(cat.datasets).toBeNull();
    expect(cat.notAvailable).toBeNull();
    expect(cat.datasetsError).toEqual({ key: 'data.datasets_unavailable' });
    // Config and open items need no database.
    expect(cat.config.rules.version).toBe(config.rules.config.version);
    expect(cat.openItems.items.length).toBe(openItems.items.length);
    expect(cat.isDemo).toBe(config.isDraft);
  });

  it('every layer the config reads is either loaded or listed as not available', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    const loaded = new Set(cat.datasets!.map((d) => d.layerId));
    const missing = new Set(cat.notAvailable!.flatMap((n) => (n.kind === 'layer' ? [n.layerId] : [])));
    for (const layerId of layerUses(config).keys()) expect(loaded.has(layerId) || missing.has(layerId), layerId).toBe(true);
  });

  it('queries only pinned, sealed versions', () => {
    const { sql, params } = new PgDialect().sqlToQuery(pinnedDatasetsQuery({ erosion: '0.1.0-demo' }));
    expect(sql).toMatch(/\(\("d"\.id, "d"\.version\) IN \(VALUES \(\$1, \$2\)\) AND "d"\.sealed_at IS NOT NULL\)/);
    expect(params).toEqual(['erosion', '0.1.0-demo']);
    expect(new PgDialect().sqlToQuery(pinnedDatasetsQuery({})).sql).toMatch(/WHERE false/);
  });
});

describe('active config versions', () => {
  it('gives each pinned file its version, status and counts', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    const rules = config.rules.config.rules;
    expect(cat.config.rules).toMatchObject({
      id: 'rules',
      version: config.rules.config.version,
      status: config.rules.config.status,
      path: config.rules.path,
      summary: {
        key: 'data.config.rules_summary',
        params: { count: rules.length, verified: rules.filter((r) => r.status === 'verified').length },
      },
    });
    expect(cat.config.methodology.version).toBe(config.methodology.config.version);
    expect(cat.config.dsiConfig.summary).toEqual({
      key: 'data.config.dsi_summary',
      params: { count: config.dsiConfig.config.criteria.length, bands: config.dsiConfig.config.bands?.status ?? 'none' },
    });
  });

  it('renders "10 rules · 0 verified" for the demo rule set', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    expect(getTranslator('en').msg(cat.config.rules.summary)).toBe('10 rules · 0 verified');
    expect(getTranslator('ms').msg(cat.config.rules.summary)).toBe('10 peraturan · 0 disahkan');
  });
});

describe('open validation items', () => {
  it('come from data/open-items.json', () => {
    const cat = buildDataCatalogue(demoRows, config, openItems);
    expect(cat.openItems.updated).toBe(openItemsFile.updated);
    expect(cat.openItems.items.map((i) => i.id)).toEqual(openItemsFile.items.map((i) => i.id));
    expect(cat.openItems.items[0]!.title).toEqual({ key: 'config.text', params: openItemsFile.items[0]!.title });
  });

  it('follow an edit to the file with no code change', () => {
    const edited = parseOpenItems({
      ...openItemsFile,
      updated: '2027-01-15',
      items: [
        ...openItemsFile.items.slice(1),
        {
          id: 'new-item',
          title: { en: 'A new item', ms: 'Perkara baharu' },
          holds: 'data/rules/',
          state: 'in_progress',
          owner: 'Reviewer',
          agency: 'PLANMalaysia',
          targetDate: '2027-03-31',
          resolvedBy: null,
        },
      ],
    });
    const cat = buildDataCatalogue(demoRows, config, edited);
    expect(cat.openItems.updated).toBe('2027-01-15');
    expect(cat.openItems.items.map((i) => i.id)).not.toContain(openItemsFile.items[0]!.id);
    expect(cat.openItems.items.at(-1)).toMatchObject({ id: 'new-item', state: 'in_progress', owner: 'Reviewer', targetDate: '2027-03-31' });
  });
});

describe.each(LOCALES)('catalogue wording in %s', (locale) => {
  it('renders every message with no raw key or unfilled placeholder', () => {
    const t = getTranslator(locale);
    const pinned = { ...config, datasets: { ...config.datasets, extra: '1' } };
    const msgs = [
      ...collectMsgs(buildDataCatalogue(demoRows, pinned, openItems)),
      ...collectMsgs(buildDataCatalogue(null, config, openItems)),
    ];
    expect(msgs.length).toBeGreaterThan(0);
    for (const m of msgs) {
      const text = t.msg(m);
      expect(text, m.key).not.toBe(m.key);
      expect(text, `${m.key} → ${text}`).not.toMatch(/\{[A-Za-z0-9_|.]+\}/);
      expect(text, `${m.key} → ${text}`).not.toMatch(/data\.config\.bands/);
    }
  });
});
