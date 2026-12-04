// Every public API route (T-20): unknown query parameters are refused with a message key
// before the database is touched, and a database failure is logged without details.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const execute = vi.fn();
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), connection: async () => {} }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({ execute }) }));

const routes = {
  data: (await import('@/app/api/data/route')).GET,
  adminAreas: (await import('@/app/api/admin-areas/route')).GET,
  layers: (await import('@/app/api/layers/route')).GET,
  overview: (await import('@/app/api/overview/route')).GET,
  search: (await import('@/app/api/search/route')).GET,
  layer: (await import('@/app/api/layers/[layerId]/route')).GET,
  assess: (await import('@/app/api/assess/route')).GET,
  saved: (await import('@/app/api/assessments/[id]/route')).GET,
};

const req = (path: string) => new Request(`http://localhost${path}`);
const ctx = (layerId: string) => ({ params: Promise.resolve({ layerId }) });

const calls: [string, () => Promise<Response>][] = [
  ['/api/data', () => routes.data(req('/api/data?x=1'))],
  ['/api/admin-areas', () => routes.adminAreas(req('/api/admin-areas?x=1'))],
  ['/api/layers', () => routes.layers(req('/api/layers?x=1'))],
  ['/api/overview', () => routes.overview(req('/api/overview?x=1'))],
  ['/api/search', () => routes.search(req('/api/search?q=pekan&x=1'))],
  ['/api/layers/[layerId]', () => routes.layer(req('/api/layers/erosion?bbox=1,2,3,4&x=1'), ctx('erosion'))],
  ['/api/assess (share link)', () => routes.assess(req('/api/assess?a=abc&x=1'))],
  [
    '/api/assessments/[id]',
    () => routes.saved(req('/api/assessments/0b8f1c2e-1d3a-4b5c-9d6e-7f8091a2b3c4?x=1'), { params: Promise.resolve({ id: '0b8f1c2e-1d3a-4b5c-9d6e-7f8091a2b3c4' }) }),
  ],
];

// Braces matter: a function returned from beforeEach runs as a teardown, which would call the mock.
beforeEach(() => {
  execute.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('public API routes', () => {
  it.each(calls)('%s refuses unknown query parameters without touching the database', async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    // The map routes answer { error }, the assessment routes { errors: [...] } (their existing shapes).
    const body = (await res.json()) as { error?: { key: string }; errors?: { key: string }[] };
    expect(body.error ?? body.errors?.[0]).toEqual({ key: 'api.query.invalid' });
    expect(execute).not.toHaveBeenCalled();
  });

  it('logs a database failure as an api_error line with no connection details', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    execute.mockRejectedValue(Object.assign(new Error('timeout talking to ep-secret.neon.tech'), { name: 'TimeoutError' }));
    const res = await routes.layers(req('/api/layers'));
    expect(res.status).toBe(503);
    const logged = error.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>);
    expect(logged).toContainEqual(expect.objectContaining({ event: 'api_error', route: '/api/layers', status: 503 }));
    expect(logged).toContainEqual(expect.objectContaining({ event: 'api_cause', route: '/api/layers', error: 'TimeoutError' }));
    expect(JSON.stringify(error.mock.calls)).not.toContain('ep-secret');
  });
});
