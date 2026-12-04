// AI spend protection around a provider call (T-20): the provider is only called after a slot is
// reserved, and every refusal or failure ends in the fallback with a notice key.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiLimits } from '@/lib/ai/limits';
import { AI_FALLBACK_NOTICE, runWithAiBudget } from '@/lib/api/ai-guard';

const LIMITS: AiLimits = { enabled: true, dailyCap: 3, perIpDailyLimit: 2, timeoutMs: 50, maxOutputTokens: 100, ipSalt: 's' };

const request = () => new Request('http://localhost/api/explain', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.9' } });

/** A fake executor answering the reservation query with the given flags. */
function db(ipOk: boolean, globalOk: boolean) {
  return { execute: vi.fn(async () => ({ rows: [{ ip_ok: ipOk, global_ok: globalOk }] })) };
}

afterEach(() => vi.restoreAllMocks());

describe('runWithAiBudget', () => {
  it('calls the provider after a slot is reserved, with a deadline and the limits', async () => {
    const call = vi.fn(async (signal: AbortSignal, limits: AiLimits) => `ok ${signal.aborted} ${limits.maxOutputTokens}`);
    const fake = db(true, true);
    expect(await runWithAiBudget({ request: request(), db: fake, limits: LIMITS, call })).toEqual({ ok: true, value: 'ok false 100' });
    expect(fake.execute).toHaveBeenCalled();
  });

  it('never calls the provider when AI is off', async () => {
    const call = vi.fn();
    const fake = db(true, true);
    expect(await runWithAiBudget({ request: request(), db: fake, limits: { ...LIMITS, enabled: false }, call })).toEqual({ ok: false, reason: 'disabled' });
    expect(call).not.toHaveBeenCalled();
    expect(fake.execute).not.toHaveBeenCalled();
  });

  it('never calls the provider past the per-IP limit or the daily cap', async () => {
    const call = vi.fn();
    expect(await runWithAiBudget({ request: request(), db: db(false, false), limits: LIMITS, call })).toEqual({ ok: false, reason: 'ip_limit' });
    expect(await runWithAiBudget({ request: request(), db: db(true, false), limits: LIMITS, call })).toEqual({ ok: false, reason: 'daily_cap' });
    expect(call).not.toHaveBeenCalled();
  });

  it('fails closed when the counters cannot be read: no provider call', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const call = vi.fn();
    const broken = { execute: vi.fn(async () => Promise.reject(new Error('db down at secret-host'))) };
    expect(await runWithAiBudget({ request: request(), db: broken, limits: LIMITS, call })).toEqual({ ok: false, reason: 'budget_unavailable' });
    expect(call).not.toHaveBeenCalled();
  });

  it('falls back when the provider is slower than the deadline, even if it ignores the signal', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const slow = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 1_000));
    expect(await runWithAiBudget({ request: request(), db: db(true, true), limits: LIMITS, call: slow })).toEqual({ ok: false, reason: 'timeout' });
    expect(JSON.stringify(error.mock.calls)).toContain('ai_timeout');
  });

  it('falls back when the provider fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const call = async () => {
      throw new Error('401 bad key sk-123');
    };
    expect(await runWithAiBudget({ request: request(), db: db(true, true), limits: LIMITS, call })).toEqual({ ok: false, reason: 'provider_error' });
  });

  it('has a translatable notice for every fallback reason', () => {
    expect(AI_FALLBACK_NOTICE.ip_limit).toEqual({ key: 'ai.notice.limit_reached' });
    expect(AI_FALLBACK_NOTICE.daily_cap).toEqual({ key: 'ai.notice.limit_reached' });
    for (const reason of ['disabled', 'budget_unavailable', 'timeout', 'provider_error'] as const) {
      expect(AI_FALLBACK_NOTICE[reason]).toEqual({ key: 'ai.notice.unavailable' });
    }
  });
});
