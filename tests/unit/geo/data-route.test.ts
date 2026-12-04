// GET /api/data (T-15): the catalogue from the pinned rows, still answering when the database fails.
import { describe, expect, it, vi } from 'vitest';

const execute = vi.fn();
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({ execute }) }));

const { GET } = await import('@/app/api/data/route');

const dbRow = {
  id: 'erosion',
  version: '0.1.0-demo',
  title: 'Erosion',
  custodian: 'JPS',
  source_format: 'geojson',
  published: '2026-11-01',
  coverage: 'Pilot area',
  source_crs: 'EPSG:3375',
  scale: '1:25000',
  licence: 'Demo only',
  limitations: ['Illustrative'],
  status: 'draft',
  is_demo: true,
  layer_id: 'erosion',
};

describe('GET /api/data', () => {
  it('returns the pinned datasets, missing layers, config versions and open items', async () => {
    execute.mockResolvedValueOnce({ rows: [dbRow] });
    const res = await GET(new Request('http://localhost/api/data'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toMatch(/s-maxage/);
    const body = await res.json();
    expect(body.datasets).toEqual([
      {
        id: 'erosion',
        version: '0.1.0-demo',
        title: 'Erosion',
        custodian: 'JPS',
        format: 'geojson',
        published: '2026-11-01',
        coverage: 'Pilot area',
        sourceCrs: 'EPSG:3375',
        scale: '1:25000',
        licence: 'Demo only',
        limitations: ['Illustrative'],
        status: 'draft',
        isDemo: true,
        layerId: 'erosion',
      },
    ]);
    expect(body.notAvailable.some((n: { layerId?: string }) => n.layerId === 'geology')).toBe(true);
    expect(body.config.rules.summary.key).toBe('data.config.rules_summary');
    expect(body.openItems.items.length).toBeGreaterThan(0);
    expect(body.isDemo).toBe(true);
  });

  it('keeps a not-recorded format as null', async () => {
    execute.mockResolvedValueOnce({ rows: [{ ...dbRow, source_format: null, published: null }] });
    const body = await (await GET(new Request('http://localhost/api/data'))).json();
    expect(body.datasets[0]).toMatchObject({ format: null, published: null });
  });

  it('still serves config and open items when the database fails, uncached', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    execute.mockRejectedValueOnce(new Error('connection refused to secret-host'));
    const res = await GET(new Request('http://localhost/api/data'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toMatchObject({ datasets: null, notAvailable: null, datasetsError: { key: 'data.datasets_unavailable' } });
    expect(body.openItems.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(error.mock.calls)).not.toContain('secret-host');
    error.mockRestore();
  });
});
