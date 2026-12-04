// Assessments against the seeded demo data in PostGIS (T-14): a share link reproduces the
// result with no database row, saved results never keep notes, and expired rows are hidden and
// then removed by the clean-up. Same rules as the other tests in tests/db: DATABASE_URL must be
// a disposable database with migrations applied and the demo seed loaded.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { decodeShareParam, encodeShareParam, parseAssessmentInput } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { assessInput } from '@/lib/geo/queries/assess';
import { deleteExpiredAssessments, findSavedAssessment, saveAssessment } from '@/lib/geo/queries/assessments';
import { DEMO_DIR, seedDemo } from '@/scripts/seed/demo-seed';
import type { AssessmentInput, AssessmentResult } from '@/types';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

const client = new Client({ connectionString: url });
const db = drizzle({ client });
const config = loadActiveConfig();
const AT = '2026-12-04T03:00:00.000Z';

// The seed file's `$comment` is documentation, not an input field: the strict schema (T-20) refuses it.
const demoInput = JSON.parse(readFileSync(join(DEMO_DIR, 'demo-site-a.json'), 'utf8')) as AssessmentInput & { $comment?: string };
delete demoInput.$comment;
const parsed = parseAssessmentInput({ ...demoInput, notes: 'private remarks that must never be stored' });
if (!parsed.ok) throw new Error('Demo Site A input does not validate');
const siteA = parsed.input;

const rowCount = async (): Promise<number> => Number((await client.query('SELECT count(*) AS n FROM assessments')).rows[0].n);

async function assess(input: AssessmentInput): Promise<AssessmentResult> {
  const r = await assessInput(db, input, config, AT);
  if (!r.ok) throw new Error(r.errors.map((e) => e.key).join(', '));
  return r.result;
}

beforeAll(async () => {
  await client.connect();
  await seedDemo(client); // idempotent: usually already seeded
});

afterAll(async () => {
  await client.end();
});

describe('Demo Site A through the database', () => {
  it('a URL-encoded link reproduces the result and id with no database row', async () => {
    const before = await rowCount();
    const direct = await assess(siteA);
    const link = encodeShareParam(siteA);
    if (!link.ok) throw new Error('Demo Site A should fit in a link');
    const decoded = decodeShareParam(link.param);
    if (!decoded.ok) throw new Error('link did not decode');
    const fromLink = await assess(decoded.input);
    expect(fromLink).toEqual(direct);
    expect(fromLink.id).toBe(direct.id);
    expect(await rowCount()).toBe(before);
  });

  it('reads dataset versions from the pins and marks demo data', async () => {
    const r = await assess(siteA);
    expect(r.provenance.isDemo).toBe(true);
    for (const d of r.provenance.datasets) expect(config.datasets[d.id]).toBe(d.version);
    expect(r.dsi?.value.kind).toBe('score');
    expect(r.outcome?.value).toBeNull(); // no validated bands in the demo config
  });
});

describe('saved assessments', () => {
  it('saves without notes, with a 100-day expiry, and reads it back', async () => {
    const result = await assess(siteA);
    const saved = await saveAssessment(db, siteA, result);
    if (!saved.ok) throw new Error('save refused');
    const row = (await client.query('SELECT inputs, result, expires_at - created_at AS kept FROM assessments WHERE id = $1', [saved.saved.id])).rows[0];
    expect(JSON.stringify(row.inputs)).not.toContain('notes');
    expect(JSON.stringify(row.result)).not.toContain('private remarks');
    expect(row.kept.days).toBe(100);

    const found = await findSavedAssessment(db, saved.saved.id);
    expect(found?.result).toEqual(result);
  });

  it('hides expired rows and the clean-up deletes them, and only them', async () => {
    const result = await assess(siteA);
    const fresh = await saveAssessment(db, siteA, result);
    if (!fresh.ok) throw new Error('save refused');
    const expired = (
      await client.query(
        `INSERT INTO assessments (inputs, config_versions, dataset_versions, result, is_demo, created_at, expires_at)
         VALUES ('{}'::jsonb, '{}'::jsonb, '[]'::jsonb, '{}'::jsonb, true, now() - interval '101 days', now() - interval '1 day')
         RETURNING id`,
      )
    ).rows[0].id as string;

    expect(await findSavedAssessment(db, expired)).toBeNull();
    expect(await deleteExpiredAssessments(db)).toBeGreaterThanOrEqual(1);
    expect((await client.query('SELECT 1 FROM assessments WHERE id = $1', [expired])).rowCount).toBe(0);
    expect(await findSavedAssessment(db, fresh.saved.id)).not.toBeNull();
  });
});
