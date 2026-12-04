// AI spend protection around a provider call (T-20). Server only.
//
// T-16's /api/explain calls `runWithAiBudget` with a function that calls the provider. In order:
//   1. AI off (no key, or cap 0)            → not called, reason `disabled`
//   2. reserve a slot (per IP, then global)  → refused: `ip_limit` / `daily_cap`;
//      the counter store unreachable         → `budget_unavailable` (fail closed: no call)
//   3. call with a deadline                  → `timeout` / `provider_error` on failure
// On any of these the route answers with the template text (ARCHITECTURE.md §10) and the
// notice key from `AI_FALLBACK_NOTICE`, so the page is always complete.

import 'server-only';

import { readAiLimits, type AiLimits } from '@/lib/ai/limits';
import { reserveAiCall } from '@/lib/geo/queries/ai-usage';
import type { SqlExecutor } from '@/lib/geo/queries/features';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

import { clientIp, hashClientIp } from './ip';
import { errorName, logCause } from './log';

export type AiFallbackReason = 'disabled' | 'ip_limit' | 'daily_cap' | 'budget_unavailable' | 'timeout' | 'provider_error';

export type AiOutcome<T> = { ok: true; value: T } | { ok: false; reason: AiFallbackReason };

/** What the interface says next to the template text when AI was not used. */
export const AI_FALLBACK_NOTICE: Record<AiFallbackReason, Msg> = {
  disabled: msg('ai.notice.unavailable'),
  ip_limit: msg('ai.notice.limit_reached'),
  daily_cap: msg('ai.notice.limit_reached'),
  budget_unavailable: msg('ai.notice.unavailable'),
  timeout: msg('ai.notice.unavailable'),
  provider_error: msg('ai.notice.unavailable'),
};

export interface AiBudgetOptions<T> {
  request: Request;
  db: SqlExecutor;
  /** Calls the provider. Must pass `signal` to its fetch and ask for at most `limits.maxOutputTokens`. */
  call: (signal: AbortSignal, limits: AiLimits) => Promise<T>;
  /** Defaults to the server environment. */
  limits?: AiLimits;
  route?: string;
}

export async function runWithAiBudget<T>(opts: AiBudgetOptions<T>): Promise<AiOutcome<T>> {
  const route = opts.route ?? '/api/explain';
  const limits = opts.limits ?? readAiLimits(process.env);
  if (!limits.enabled) return { ok: false, reason: 'disabled' };

  try {
    const reservation = await reserveAiCall(opts.db, {
      ipScope: hashClientIp(clientIp(opts.request.headers), limits.ipSalt),
      perIpDailyLimit: limits.perIpDailyLimit,
      globalDailyCap: limits.dailyCap,
    });
    if (!reservation.ok) return { ok: false, reason: reservation.reason };
  } catch (e) {
    logCause(route, 'ai_budget_unavailable', e);
    return { ok: false, reason: 'budget_unavailable' };
  }

  const signal = AbortSignal.timeout(limits.timeoutMs);
  try {
    // The race enforces the deadline even if `call` forgets to pass the signal on.
    const deadline = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    return { ok: true, value: await Promise.race([opts.call(signal, limits), deadline]) };
  } catch (e) {
    const timedOut = signal.aborted || errorName(e) === 'TimeoutError';
    logCause(route, timedOut ? 'ai_timeout' : 'ai_provider_error', e);
    return { ok: false, reason: timedOut ? 'timeout' : 'provider_error' };
  }
}
