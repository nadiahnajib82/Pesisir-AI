// Route monitoring (T-20): failures logged as one structured line, with no personal data.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { logCause, withRoute } from '@/lib/api/log';

afterEach(() => vi.restoreAllMocks());

const lines = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>);

describe('withRoute', () => {
  it('passes successful responses through without logging', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = withRoute('/api/x', async () => Response.json({ fine: true }));
    const res = await handler(new Request('http://localhost/api/x'));
    expect(res.status).toBe(200);
    expect(error).not.toHaveBeenCalled();
  });

  it('logs a 5xx the route answered, with route, method, status and duration only', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let t = 100;
    const handler = withRoute('/api/x', async () => new Response(null, { status: 503 }), () => (t += 25));
    await handler(new Request('http://localhost/api/x?q=Lot%20123', { headers: { 'x-forwarded-for': '203.0.113.9' } }));
    expect(lines(error)).toEqual([{ event: 'api_error', route: '/api/x', method: 'GET', status: 503, ms: 25 }]);
  });

  it('turns a throw into a 500 with a message key, logging only the error class', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = withRoute('/api/x', async (): Promise<Response> => {
      throw new TypeError('connect ECONNREFUSED postgres://user:secret@db-host/neondb');
    });
    const res = await handler(new Request('http://localhost/api/x', { method: 'POST', body: '{"site":[[1,2]]}' }));
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: { key: 'api.unexpected_error' } });
    expect(lines(error)).toMatchObject([{ event: 'api_error', route: '/api/x', method: 'POST', status: 500, error: 'TypeError' }]);
    const logged = JSON.stringify(error.mock.calls);
    for (const leak of ['secret', 'db-host', 'site', '203.0.113']) expect(logged).not.toContain(leak);
  });

  it('keeps extra handler arguments (route context)', async () => {
    const handler = withRoute('/api/x/[id]', async (_r: Request, ctx: { params: Promise<{ id: string }> }) =>
      Response.json({ id: (await ctx.params).id }),
    );
    const res = await handler(new Request('http://localhost/api/x/7'), { params: Promise.resolve({ id: '7' }) });
    expect(await res.json()).toEqual({ id: '7' });
  });
});

describe('logCause', () => {
  it('logs the reason and error class, never the message', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    logCause('/api/search', 'search_query_failed', new Error('relation "lots" at host secret-host'));
    expect(lines(error)).toEqual([{ event: 'api_cause', route: '/api/search', reason: 'search_query_failed', error: 'Error' }]);
  });
});
