// Read retries in the browser (T-17): a waking database answers 503 for a few seconds.
import { describe, expect, it, vi } from 'vitest';

import { getWithRetry } from '@/lib/api/retry';

const res = (status: number) => new Response('{}', { status });

describe('getWithRetry', () => {
  it('retries 502/503/504 and network errors, then returns the first good answer', async () => {
    const f = vi.fn().mockResolvedValueOnce(res(503)).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(res(200));
    expect((await getWithRetry('/api/x', {}, { delayMs: 1, fetchImpl: f })).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
    expect(f.mock.calls.every((c) => c[1].method === 'GET')).toBe(true);
  });

  it('gives back the last answer after the retries, for the caller to show', async () => {
    const f = vi.fn().mockResolvedValue(res(503));
    expect((await getWithRetry('/api/x', {}, { retries: 2, delayMs: 1, fetchImpl: f })).status).toBe(503);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('never retries client errors or a rate limit', async () => {
    for (const status of [400, 404, 429]) {
      const f = vi.fn().mockResolvedValue(res(status));
      expect((await getWithRetry('/api/x', {}, { delayMs: 1, fetchImpl: f })).status).toBe(status);
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it('stops at once when aborted', async () => {
    const ac = new AbortController();
    const f = vi.fn().mockImplementation(async () => {
      ac.abort();
      return res(503);
    });
    await expect(getWithRetry('/api/x', { signal: ac.signal }, { delayMs: 50, fetchImpl: f })).rejects.toBeDefined();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
