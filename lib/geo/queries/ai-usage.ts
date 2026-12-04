// AI explanation usage counters (T-20). Server only.
//
// `reserveAiCall` takes one slot from the caller's daily allowance and one from the global daily
// cap in a single SQL statement, before the AI provider is called. Postgres locks each counter
// row while it is updated, so concurrent requests queue on it and the global count can never pass
// the cap. A slot is spent even if the provider then fails: the cap limits attempts, which is
// what costs money.

import 'server-only';

import { sql } from 'drizzle-orm';

import type { SqlExecutor } from './features';

/** Malaysia time: the "day" of a daily cap starts at midnight in the pilot area. */
export const AI_USAGE_TIME_ZONE = 'Asia/Kuala_Lumpur';

export type AiReservation = { ok: true } | { ok: false; reason: 'ip_limit' | 'daily_cap' };

export interface AiReservationRequest {
  /** `ip:` + 64 hex characters (see lib/api/ip `hashClientIp`). */
  ipScope: string;
  /** Most AI calls one caller may make in a day. Must be ≥ 1. */
  perIpDailyLimit: number;
  /** Most AI calls the whole site may make in a day. Must be ≥ 1. */
  globalDailyCap: number;
}

const today = sql`(now() AT TIME ZONE ${AI_USAGE_TIME_ZONE})::date`;

/**
 * Reserves one AI call, or says which limit stops it. The global row is only touched when the
 * per-IP row accepted the call; a call the global cap then refuses still uses the caller's slot,
 * which errs on the side of fewer calls.
 */
export async function reserveAiCall(db: SqlExecutor, req: AiReservationRequest): Promise<AiReservation> {
  if (!/^ip:[0-9a-f]{64}$/.test(req.ipScope)) throw new Error('reserveAiCall: invalid ipScope');
  if (!(req.perIpDailyLimit >= 1) || !(req.globalDailyCap >= 1)) throw new Error('reserveAiCall: limits must be at least 1');

  const { rows } = await db.execute(sql`
    WITH ip AS (
      INSERT INTO ai_usage (day, scope, count) VALUES (${today}, ${req.ipScope}, 1)
      ON CONFLICT (day, scope) DO UPDATE SET count = ai_usage.count + 1
        WHERE ai_usage.count < ${req.perIpDailyLimit}
      RETURNING 1
    ),
    glob AS (
      INSERT INTO ai_usage (day, scope, count)
        SELECT ${today}, 'global', 1 WHERE EXISTS (SELECT 1 FROM ip)
      ON CONFLICT (day, scope) DO UPDATE SET count = ai_usage.count + 1
        WHERE ai_usage.count < ${req.globalDailyCap}
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM ip) AS ip_ok, EXISTS (SELECT 1 FROM glob) AS global_ok
  `);
  const row = rows[0] ?? {};
  // Keep only today and yesterday: counters are useless after that, and hashed IPs go with them.
  await db.execute(sql`DELETE FROM ai_usage WHERE day < ${today} - 1`);

  if (row.ip_ok !== true) return { ok: false, reason: 'ip_limit' };
  if (row.global_ok !== true) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}
