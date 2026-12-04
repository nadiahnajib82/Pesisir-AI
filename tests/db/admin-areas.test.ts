// States and districts for the location form, from the seeded demo admin boundaries (T-17).
// Same rules as the other tests in tests/db: DATABASE_URL must be a disposable database
// with migrations applied and the demo seed loaded (npm run db:setup).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadActiveConfig } from '@/lib/config';
import { listAdminAreas } from '@/lib/geo/queries/admin';
import type { AssessmentInput } from '@/types';
import { DEMO_DIR, seedDemo } from '@/scripts/seed/demo-seed';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const pins = loadActiveConfig().datasets;
const siteA = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput;

beforeAll(async () => {
  await client.connect();
  await seedDemo(client); // idempotent: usually already seeded
});
afterAll(async () => {
  await client.end();
});

describe('listAdminAreas', () => {
  it('lists the pinned states with their districts, including Demo Site A’s', async () => {
    const list = await listAdminAreas(db, pins);
    const state = list.states.find((s) => s.name === siteA.state);
    expect(state).toBeTruthy();
    expect(state!.districts.map((d) => d.name)).toContain(siteA.district);
    expect(list.datasets.every((d) => d.isDemo)).toBe(true);
  });

  it('lists nothing when admin boundaries are not pinned', async () => {
    const without = Object.fromEntries(Object.entries(pins).filter(([k]) => k !== 'admin-boundaries'));
    expect((await listAdminAreas(db, without)).states).toEqual([]);
  });
});
