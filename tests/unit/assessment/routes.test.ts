// /api/assess, /api/assessments and the clean-up cron (T-14): validation, size limits, share
// links without a stored row, saving without notes, expiry and failures without leaking details.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { encodeShareParam, MAX_INPUT_BYTES } from '@/lib/assessment/input';
import type { AssessmentInput, AssessmentResult } from '@/types';

const assessInput = vi.fn();
const saveAssessment = vi.fn();
const findSavedAssessment = vi.fn();
const deleteExpiredAssessments = vi.fn();

vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), connection: async () => {} }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({ execute: vi.fn() }) }));
vi.mock('@/lib/geo/queries/assess', () => ({ assessInput }));
vi.mock('@/lib/geo/queries/assessments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/geo/queries/assessments')>()),
  saveAssessment,
  findSavedAssessment,
  deleteExpiredAssessments,
}));

const assess = await import('@/app/api/assess/route');
const save = await import('@/app/api/assessments/route');
const saved = await import('@/app/api/assessments/[id]/route');
const cron = await import('@/app/api/cron/cleanup-assessments/route');

const input: AssessmentInput = {
  state: 'Negeri Demo',
  district: 'Daerah Demo Timur',
  site: { type: 'Polygon', coordinates: [[[105.0036, 6.4996], [105.0054, 6.4996], [105.0054, 6.4976], [105.0036, 6.4996]]] },
  developmentType: 'tourism',
  notes: 'private remarks',
};
const fakeResult = { id: 'a'.repeat(32), provenance: { isDemo: true } } as unknown as AssessmentResult;

const post = (url: string, body: string, headers: Record<string, string> = {}) =>
  new Request(url, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } });

beforeEach(() => {
  vi.clearAllMocks();
  assessInput.mockResolvedValue({ ok: true, result: fakeResult });
});

describe('POST /api/assess', () => {
  it('assesses the canonical input, without notes, and never caches', async () => {
    const res = await assess.POST(post('http://localhost/api/assess', JSON.stringify(input)));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(fakeResult);
    const [, given, , at] = assessInput.mock.calls[0]!;
    expect(given).not.toHaveProperty('notes');
    expect(new Date(at).toISOString()).toBe(at);
  });

  it('answers 400 with message keys for bad JSON or input, without assessing', async () => {
    const bad = await assess.POST(post('http://localhost/api/assess', '{not json'));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ errors: [{ key: 'assessment.input.invalid' }] });
    const noLocation = await assess.POST(post('http://localhost/api/assess', JSON.stringify({ state: 'A', district: 'B' })));
    expect((await noLocation.json()).errors[0].key).toBe('assessment.input.no_location');
    expect(assessInput).not.toHaveBeenCalled();
  });

  it('answers 413 past the body limit, reading no further', async () => {
    const big = JSON.stringify({ ...input, notes: 'x'.repeat(MAX_INPUT_BYTES) });
    const res = await assess.POST(post('http://localhost/api/assess', big));
    expect(res.status).toBe(413);
    expect((await res.json()).errors[0]).toEqual({ key: 'assessment.input.too_large', params: { maxKb: MAX_INPUT_BYTES / 1000 } });
    expect(assessInput).not.toHaveBeenCalled();
  });

  it('passes geometry errors from lib/geo through as 400', async () => {
    assessInput.mockResolvedValue({ ok: false, errors: [{ key: 'geo.polygon.self_intersects' }] });
    const res = await assess.POST(post('http://localhost/api/assess', JSON.stringify(input)));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ errors: [{ key: 'geo.polygon.self_intersects' }] });
  });

  it('answers 503 when the database fails, and logs no details', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    assessInput.mockRejectedValue(new Error('connect ECONNREFUSED postgres://secret@host'));
    const res = await assess.POST(post('http://localhost/api/assess', JSON.stringify(input)));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ errors: [{ key: 'assessment.unavailable' }] });
    expect(JSON.stringify(error.mock.calls)).not.toContain('secret');
    error.mockRestore();
  });
});

describe('GET /api/assess?a= (share link)', () => {
  it('recomputes the same input a POST gives, and stores nothing', async () => {
    const encoded = encodeShareParam(input);
    if (!encoded.ok) throw new Error('fixture too large');
    await assess.POST(post('http://localhost/api/assess', JSON.stringify(input)));
    const res = await assess.GET(new NextRequest(`http://localhost/api/assess?a=${encoded.param}`));
    expect(res.status).toBe(200);
    expect(assessInput.mock.calls[1]![1]).toEqual(assessInput.mock.calls[0]![1]);
    expect(saveAssessment).not.toHaveBeenCalled();
  });

  it('answers 400 for a missing or damaged link', async () => {
    expect((await (await assess.GET(new NextRequest('http://localhost/api/assess'))).json()).errors[0].key).toBe('assessment.share.missing');
    expect((await assess.GET(new NextRequest('http://localhost/api/assess?a=***'))).status).toBe(400);
  });
});

describe('POST /api/assessments (save)', () => {
  it('recomputes on the server and saves without notes', async () => {
    saveAssessment.mockResolvedValue({ ok: true, saved: { id: '0b8f1c2e-1d3a-4b5c-9d6e-7f8091a2b3c4', createdAt: 'c', expiresAt: 'e' } });
    const res = await save.POST(post('http://localhost/api/assessments', JSON.stringify(input)));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: '0b8f1c2e-1d3a-4b5c-9d6e-7f8091a2b3c4', createdAt: 'c', expiresAt: 'e', resultId: fakeResult.id });
    const [, storedInput, storedResult] = saveAssessment.mock.calls[0]!;
    expect(storedInput).not.toHaveProperty('notes');
    expect(storedInput).not.toHaveProperty('result');
    expect(storedResult).toBe(fakeResult);
  });

  it('refuses a body that carries a result or any other unknown field (T-20)', async () => {
    const res = await save.POST(post('http://localhost/api/assessments', JSON.stringify({ ...input, result: { forged: true } })));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ errors: [{ key: 'api.request.unknown_fields' }] });
    expect(saveAssessment).not.toHaveBeenCalled();
  });

  it('answers 413 when the result is too large to store', async () => {
    saveAssessment.mockResolvedValue({ ok: false, reason: 'too_large' });
    const res = await save.POST(post('http://localhost/api/assessments', JSON.stringify(input)));
    expect(res.status).toBe(413);
    expect((await res.json()).errors[0].key).toBe('assessment.save.too_large');
  });
});

describe('GET /api/assessments/{id}', () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as unknown as Parameters<typeof saved.GET>[1];

  it('answers 404 for a malformed id without touching the database', async () => {
    const res = await saved.GET(new NextRequest('http://localhost/api/assessments/1'), ctx('1; drop table'));
    expect(res.status).toBe(404);
    expect(findSavedAssessment).not.toHaveBeenCalled();
  });

  it('answers 404 for an expired or unknown id, and the saved result otherwise', async () => {
    const id = '0b8f1c2e-1d3a-4b5c-9d6e-7f8091a2b3c4';
    findSavedAssessment.mockResolvedValueOnce(null);
    expect((await saved.GET(new NextRequest(`http://localhost/api/assessments/${id}`), ctx(id))).status).toBe(404);
    findSavedAssessment.mockResolvedValueOnce({ id, result: fakeResult, createdAt: 'c', expiresAt: 'e' });
    const res = await saved.GET(new NextRequest(`http://localhost/api/assessments/${id}`), ctx(id));
    expect(res.status).toBe(200);
    expect((await res.json()).result).toEqual(fakeResult);
  });
});

describe('GET /api/cron/cleanup-assessments', () => {
  afterEach(() => vi.unstubAllEnvs());
  const call = (auth?: string) => cron.GET(new Request('http://localhost/api/cron/cleanup-assessments', { headers: auth ? { authorization: auth } : {} }));

  it('refuses to run until CRON_SECRET is set', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer anything')).status).toBe(503);
    expect(deleteExpiredAssessments).not.toHaveBeenCalled();
  });

  it('refuses a wrong or missing secret', async () => {
    vi.stubEnv('CRON_SECRET', 'test-only-secret');
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    expect(deleteExpiredAssessments).not.toHaveBeenCalled();
  });

  it('deletes expired rows with the right secret', async () => {
    vi.stubEnv('CRON_SECRET', 'test-only-secret');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    deleteExpiredAssessments.mockResolvedValue(3);
    const res = await call('Bearer test-only-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 3 });
  });
});
