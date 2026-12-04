// Query timeout on the app's database connection (T-20).
import { describe, expect, it, vi } from 'vitest';

import { fetchWithTimeout, QUERY_TIMEOUT_MS } from '@/lib/geo/queries/timeout';

/** A fake fetch that only settles when its signal aborts (or never, if none). */
const hanging = vi.fn(
  (_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason), { once: true })),
);

describe('fetchWithTimeout', () => {
  it('has a deadline of a few seconds by default', () => {
    expect(QUERY_TIMEOUT_MS).toBeGreaterThan(0);
    expect(QUERY_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('abandons a request that passes the deadline with a TimeoutError', async () => {
    const timed = fetchWithTimeout(20, hanging);
    await expect(timed('https://db.example/sql', { method: 'POST' })).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it("still honours the caller's own abort signal", async () => {
    const own = new AbortController();
    const pending = fetchWithTimeout(10_000, hanging)('https://db.example/sql', { signal: own.signal });
    own.abort(new DOMException('stop', 'AbortError'));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('passes the request through when it is fast enough', async () => {
    const fast = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response('ok'));
    const res = await fetchWithTimeout(1_000, fast)('https://db.example/sql', { method: 'POST', body: 'x' });
    expect(await res.text()).toBe('ok');
    expect(fast).toHaveBeenCalledWith('https://db.example/sql', expect.objectContaining({ method: 'POST', body: 'x' }));
  });
});
