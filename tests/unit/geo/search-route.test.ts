// GET /api/search (T-8): validation, response shape, caching and failure without leaking details.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const execute = vi.fn();

vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), connection: async () => {} }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({ execute }) }));

const { GET } = await import('@/app/api/search/route');

const get = (query: string) => GET(new NextRequest(`http://localhost/api/search${query}`));

beforeEach(() => {
  execute.mockReset();
});

describe('GET /api/search', () => {
  it('answers 400 with a message key for a missing or too short query, without touching the database', async () => {
    for (const q of ['', '?q=', '?q=a']) {
      const res = await get(q);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: { key: 'search.query.too_short', params: { min: 2 } } });
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it('answers 400 for a query that is too long', async () => {
    const res = await get(`?q=${'x'.repeat(65)}`);
    expect(res.status).toBe(400);
    expect((await res.json()).error.key).toBe('search.query.too_long');
  });

  it('returns ranked results from the query, cacheable on the CDN', async () => {
    execute.mockResolvedValue({
      rows: [
        {
          kind: 'place', id: 3, label: 'Pekan Demo', sub_kind: 'town', mukim: null, state: 'Negeri Demo', district: 'Daerah Demo Barat',
          score: 1, in_pilot: true, geometry: { type: 'Point', coordinates: [104.98, 6.48] }, parts: 1,
          dataset_id: 'place-names', dataset_version: '0.1.0-demo', status: 'draft', is_demo: true,
        },
      ],
    });
    const res = await get('?q=%20pek%20');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage');
    const body = await res.json();
    expect(body).toMatchObject({ query: 'pek', isDemo: true, results: [{ kind: 'place', name: 'Pekan Demo', point: [104.98, 6.48] }] });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('answers 503 with a message key when the database fails, and logs no details', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    execute.mockImplementation(async () => {
      throw new Error('connect ECONNREFUSED postgres://secret@host');
    });
    const res = await get('?q=pekan');
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: { key: 'search.unavailable' } });
    expect(JSON.stringify(error.mock.calls)).not.toContain('secret');
    error.mockRestore();
  });

  it('refuses unknown or repeated query parameters without touching the database (T-20)', async () => {
    for (const q of ['?q=pekan&cachebust=1', '?q=pekan&q=demo', `?q=pekan&x=${'y'.repeat(300)}`]) {
      const res = await get(q);
      expect(res.status, q).toBe(400);
      expect(await res.json()).toEqual({ error: { key: 'api.query.invalid' } });
    }
    expect(execute).not.toHaveBeenCalled();
  });
});
