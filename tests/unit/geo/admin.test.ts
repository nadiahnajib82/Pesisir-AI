// Grouping states and districts for the location form, and GET /api/admin-areas (T-17).
import { describe, expect, it, vi } from 'vitest';

import { groupAdminAreas } from '@/lib/geo/admin';

const execute = vi.fn();
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), connection: async () => {} }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({ execute }) }));
const { GET } = await import('@/app/api/admin-areas/route');

const row = (level: string, code: string, name: string, parent: string | null = null) => ({
  level, code, name, parent_code: parent, dataset_id: 'admin-boundaries', dataset_version: '0.1.0-demo', status: 'draft', is_demo: true,
});

describe('groupAdminAreas', () => {
  it('puts districts under their state, sorted by name, and leaves orphans out', () => {
    const list = groupAdminAreas([
      row('district', 'D2', 'Timur', 'S1'),
      row('state', 'S1', 'Negeri Demo'),
      row('district', 'D1', 'Barat', 'S1'),
      row('district', 'DX', 'Orphan', 'NOPE'),
    ]);
    expect(list.states).toEqual([{ code: 'S1', name: 'Negeri Demo', districts: [{ code: 'D1', name: 'Barat' }, { code: 'D2', name: 'Timur' }] }]);
    expect(list.datasets).toEqual([{ id: 'admin-boundaries', version: '0.1.0-demo', status: 'draft', isDemo: true }]);
  });
});

describe('GET /api/admin-areas', () => {
  it('answers the grouped list, cached like the map layers', async () => {
    execute.mockResolvedValueOnce({ rows: [row('state', 'S1', 'Negeri Demo'), row('district', 'D1', 'Barat', 'S1')] });
    const res = await GET(new Request('http://localhost/api/admin-areas'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage');
    expect((await res.json()).states[0].districts[0].name).toBe('Barat');
  });

  it('answers 503 with a message key and no details when the database fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    execute.mockRejectedValueOnce(new Error('connect ECONNREFUSED ep-secret.neon.tech'));
    const res = await GET(new Request('http://localhost/api/admin-areas'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { key: 'geo.admin.unavailable' } });
    expect(JSON.stringify(error.mock.calls)).not.toContain('ep-secret');
    error.mockRestore();
  });
});
