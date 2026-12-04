// Place and lot search against the seeded demo data in PostGIS (T-8).
// Same rules as the other tests in tests/db: DATABASE_URL must be a disposable database
// with migrations applied and the demo seed loaded (npm run db:setup).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { isSelectable, parseSearchQuery, type LotResult, type PlaceResult } from '@/lib/geo/search';
import { searchPlacesAndLots } from '@/lib/geo/queries/search';
import type { AssessmentInput } from '@/types';
import { DEMO_DIR, seedDemo } from '@/scripts/seed/demo-seed';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const pins = loadActiveConfig().datasets;
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;

const pinsWithout = (id: string) => Object.fromEntries(Object.entries(pins).filter(([k]) => k !== id));

async function search(text: string, p = pins) {
  const q = parseSearchQuery(text);
  if (!q.ok) throw new Error(q.error.key);
  return searchPlacesAndLots(db, q.q, p);
}

/** Same ring regardless of start corner or direction. */
const ringKey = (ring: number[][]) => {
  const pts = ring.slice(0, -1).map((p) => p.map((n) => n.toFixed(6)).join(','));
  const rotations = (list: string[]) => list.map((_, i) => [...list.slice(i), ...list.slice(0, i)].join(' '));
  return [...rotations(pts), ...rotations([...pts].reverse())].sort()[0];
};

beforeAll(async () => {
  await client.connect();
  await seedDemo(client); // idempotent: usually already seeded
});

afterAll(async () => {
  await client.end();
});

describe('place search', () => {
  it('returns ranked matches for part of a place name', async () => {
    const { results, isDemo } = await search('kampung');
    expect(results.map((r) => r.kind === 'place' && r.name)).toEqual(['Kampung Demo Hulu', 'Kampung Demo Pantai']);
    expect(isDemo).toBe(true);
  });

  it('puts names starting with the text before names that only contain it', async () => {
    const names = (await search('pantai')).results.map((r) => (r as PlaceResult).name);
    expect(names).toEqual(['Pantai Demo A', 'Kampung Demo Pantai']);
  });

  it('matches a prefix and tolerates a typo', async () => {
    expect((await search('pek')).results.map((r) => (r as PlaceResult).name)).toEqual(['Pekan Demo']);
    expect((await search('kampong demo')).results.map((r) => (r as PlaceResult).name)).toContain('Kampung Demo Hulu');
  });

  it('returns a place as a point inside the pilot area, with its dataset', async () => {
    const [pekan] = (await search('Pekan Demo')).results as PlaceResult[];
    expect(pekan).toMatchObject({ kind: 'place', placeKind: 'town', inPilotArea: 'yes', score: 1, district: 'Daerah Demo Barat' });
    expect(pekan!.point[0]).toBeCloseTo(104.98, 1);
    expect(pekan!.point[1]).toBeCloseTo(6.48, 1);
    expect(pekan!.dataset).toEqual({ id: 'place-names', version: '0.1.0-demo', status: 'draft', isDemo: true });
    expect(isSelectable(pekan!)).toBe(true);
  });

  it('treats LIKE wildcards literally', async () => {
    expect((await search('%%')).results).toEqual([]);
    expect((await search('__')).results).toEqual([]);
  });

  it('returns nothing for text that matches nothing', async () => {
    expect((await search('zzqx')).results).toEqual([]);
  });
});

describe('lot search', () => {
  it('returns ranked matches for part of a lot number, exact match first', async () => {
    const lots = (await search('1001')).results as LotResult[];
    expect(lots[0]!.lotNo).toBe('Lot 1001');
    expect(lots.every((l) => l.kind === 'lot')).toBe(true);
    expect((await search('lot 100')).results.map((r) => (r as LotResult).lotNo)).toEqual(['Lot 1001', 'Lot 1002', 'Lot 1003', 'Lot 1004']);
  });

  it('returns Lot 1001 with its boundary, usable directly as the Demo Site A polygon', async () => {
    const [lot] = (await search('Lot 1001')).results as LotResult[];
    expect(lot).toMatchObject({ kind: 'lot', lotNo: 'Lot 1001', mukim: 'Mukim Demo', inPilotArea: 'yes', siteErrors: [] });
    expect(lot!.site?.type).toBe('Polygon');
    expect(ringKey(lot!.site!.coordinates[0]!)).toBe(ringKey(siteA.site!.coordinates[0]!));
    expect(isSelectable(lot!)).toBe(true);
  });
});

describe('pins and coverage', () => {
  it('reads only pinned datasets: no place pin, no places', async () => {
    const { results } = await search('demo', pinsWithout('place-names'));
    expect(results.some((r) => r.kind === 'place')).toBe(false);
    expect(results.some((r) => r.kind === 'lot')).toBe(false); // "demo" is no lot number
  });

  it('reads only pinned datasets: no lot pin, no lots', async () => {
    expect((await search('1001', pinsWithout('cadastral-lots'))).results).toEqual([]);
  });

  it('flags matches outside the pilot area, lists them last and does not let them be used', async () => {
    // A sealed places dataset with one place outside the pilot area, rolled back afterwards.
    await client.query('BEGIN');
    try {
      await client.query(
        `INSERT INTO datasets (id, version, title, custodian, coverage, source_crs, scale, licence, is_demo)
         VALUES ('t8-outside', '1', 'T-8 test', 'test', 'test', 'EPSG:4326', 'n/a', 'test', true)`,
      );
      await client.query(
        `INSERT INTO places (dataset_id, dataset_version, name, kind, state, district, geom)
         VALUES ('t8-outside', '1', 'Kampung Luar Demo', 'village', 'Negeri Demo', 'Daerah Demo Barat', ST_SetSRID(ST_MakePoint(110, 2), 4326))`,
      );
      await client.query(`UPDATE datasets SET sealed_at = now() WHERE id = 't8-outside'`);

      const { results } = await search('kampung', { ...pins, 't8-outside': '1' });
      expect(results.map((r) => [(r as PlaceResult).name, r.inPilotArea])).toEqual([
        ['Kampung Demo Hulu', 'yes'],
        ['Kampung Demo Pantai', 'yes'],
        ['Kampung Luar Demo', 'no'],
      ]);
      expect(isSelectable(results[2]!)).toBe(false);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('leaves coverage unknown when no pilot area is pinned', async () => {
    const { results } = await search('kampung', pinsWithout('pilot-area'));
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.inPilotArea === 'unknown')).toBe(true);
    expect(results.every(isSelectable)).toBe(true);
  });
});
