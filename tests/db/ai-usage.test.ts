// AI usage counters in Postgres (T-20): the daily cap holds under concurrent requests.
// Same rules as the other tests in tests/db: DATABASE_URL must be a disposable database with
// migrations applied.
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { reserveAiCall } from '@/lib/geo/queries/ai-usage';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('tests/db needs DATABASE_URL for a disposable Neon branch.');

// A pool, so the reservations below really run at the same time on separate connections.
const pool = new Pool({ connectionString: url, max: 10 });
const db = drizzle({ client: pool });

const scope = (n: number) => `ip:${n.toString(16).padStart(64, '0')}`;

beforeEach(async () => {
  await pool.query('DELETE FROM ai_usage');
});

afterAll(async () => {
  await pool.query('DELETE FROM ai_usage');
  await pool.end();
});

describe('reserveAiCall', () => {
  it('never lets the global count pass the daily cap, however many requests arrive at once', async () => {
    const cap = 7;
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => reserveAiCall(db, { ipScope: scope(i), perIpDailyLimit: 5, globalDailyCap: cap })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(cap);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === 'daily_cap')).toBe(true);
    const { rows } = await pool.query("SELECT count FROM ai_usage WHERE scope = 'global'");
    expect(rows).toEqual([{ count: cap }]);
  });

  it('limits one caller per day, also under concurrency, without spending global slots', async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, () => reserveAiCall(db, { ipScope: scope(1), perIpDailyLimit: 3, globalDailyCap: 100 })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(results.filter((r) => !r.ok && r.reason === 'ip_limit')).toHaveLength(9);
    const { rows } = await pool.query("SELECT count FROM ai_usage WHERE scope = 'global'");
    expect(rows).toEqual([{ count: 3 }]);
  });

  it('starts a new day from zero and deletes counters older than yesterday', async () => {
    await pool.query(
      `INSERT INTO ai_usage (day, scope, count) VALUES
         ((now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date - 1, 'global', 999),
         ((now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date - 3, 'global', 999),
         ((now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date - 3, $1, 5)`,
      [scope(2)],
    );
    expect(await reserveAiCall(db, { ipScope: scope(2), perIpDailyLimit: 1, globalDailyCap: 1 })).toEqual({ ok: true });
    const { rows } = await pool.query(
      "SELECT ((now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date - day) AS age, scope, count FROM ai_usage ORDER BY age, scope",
    );
    expect(rows).toEqual([
      { age: 0, scope: 'global', count: 1 },
      { age: 0, scope: scope(2), count: 1 },
      { age: 1, scope: 'global', count: 999 },
    ]);
  });

  it('refuses a raw IP or a zero limit before touching the database', async () => {
    await expect(reserveAiCall(db, { ipScope: '203.0.113.9', perIpDailyLimit: 1, globalDailyCap: 1 })).rejects.toThrow('invalid ipScope');
    await expect(reserveAiCall(db, { ipScope: scope(3), perIpDailyLimit: 0, globalDailyCap: 1 })).rejects.toThrow('at least 1');
  });

  it('is enforced by the table too: no raw IP can be stored', async () => {
    await expect(pool.query("INSERT INTO ai_usage (day, scope, count) VALUES (current_date, 'ip:203.0.113.9', 1)")).rejects.toThrow();
  });
});
