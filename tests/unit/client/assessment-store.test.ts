// @vitest-environment jsdom
// The browser's result store (T-17): one fetch per result, reused across tabs and language switches
// (memory) and reloads (sessionStorage); a new run primes it; too-long inputs are saved instead.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readRetry } from '@/lib/api/retry';
import { encodeShareParam } from '@/lib/assessment/input';
import {
  clearResultMemory,
  loadResult,
  MAX_CACHED_RESULTS,
  peekResult,
  primeResult,
  refFromSearch,
  refQuery,
  runAssessment,
} from '@/lib/client/assessment-store';
import type { AssessmentInput } from '@/types';
import { demoSiteAResult } from '../../support/demo-result';

const result = demoSiteAResult();
const fetchMock = vi.fn();
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  readRetry.retries = 0; // retries have their own tests (tests/unit/api/retry.test.ts)
  clearResultMemory();
  sessionStorage.clear();
  fetchMock.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('references in the URL', () => {
  it('reads ?saved= before ?a=, as the server does, and writes them back', () => {
    expect(refFromSearch('a=abc')).toEqual({ a: 'abc' });
    expect(refFromSearch('a=abc&saved=0f8f')).toEqual({ saved: '0f8f' });
    expect(refFromSearch('x=1')).toBeNull();
    expect(refQuery({ a: 'a-b_c' })).toBe('a=a-b_c');
    expect(refQuery({ saved: 'id' })).toBe('saved=id');
  });
});

describe('loadResult', () => {
  it('fetches a share link once, then serves it from memory (tab or language switch: no re-run)', async () => {
    fetchMock.mockImplementation(() => ok(result));
    const first = await loadResult({ a: 'abc' }, fetchMock);
    const second = await loadResult({ a: 'abc' }, fetchMock);
    expect(first).toMatchObject({ ok: true, result: { id: result.id } });
    expect(second).toMatchObject({ ok: true, result: { id: result.id } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/assess?a=abc');
    expect(peekResult({ a: 'abc' })?.result.id).toBe(result.id);
  });

  it('shares one request between callers that ask at the same time', async () => {
    fetchMock.mockImplementation(() => ok(result));
    await Promise.all([loadResult({ a: 'x' }, fetchMock), loadResult({ a: 'x' }, fetchMock)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('survives a reload through sessionStorage', async () => {
    fetchMock.mockImplementation(() => ok(result));
    await loadResult({ a: 'abc' }, fetchMock);
    clearResultMemory(); // a reload empties memory, not sessionStorage
    expect(peekResult({ a: 'abc' })).toBeNull();
    expect(await loadResult({ a: 'abc' }, fetchMock)).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads a saved assessment with its expiry', async () => {
    fetchMock.mockImplementation(() => ok({ id: 'id-1', result, createdAt: 'c', expiresAt: '2027-03-14T00:00:00.000Z' }));
    const out = await loadResult({ saved: 'id-1' }, fetchMock);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/assessments/id-1');
    expect(out).toMatchObject({ ok: true, saved: { id: 'id-1', expiresAt: '2027-03-14T00:00:00.000Z' } });
  });

  it('passes on the route’s message keys, does not cache failures, and names a rate limit', async () => {
    fetchMock.mockReturnValueOnce(ok({ errors: [{ key: 'assessment.share.invalid' }] }, 400));
    expect(await loadResult({ a: 'bad' }, fetchMock)).toEqual({ ok: false, errors: [{ key: 'assessment.share.invalid' }] });
    fetchMock.mockReturnValueOnce(ok({ error: { key: 'assessment.saved.not_found' } }, 404));
    expect(await loadResult({ saved: 'gone' }, fetchMock)).toEqual({ ok: false, errors: [{ key: 'assessment.saved.not_found' }] });
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response('Too Many Requests', { status: 429 })));
    expect(await loadResult({ a: 'bad' }, fetchMock)).toEqual({ ok: false, errors: [{ key: 'api.rate_limited' }] });
    fetchMock.mockReturnValueOnce(Promise.reject(new TypeError('offline')));
    expect(await loadResult({ a: 'bad' }, fetchMock)).toEqual({ ok: false, errors: [{ key: 'assessment.unavailable' }] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('retries a 503 from a waking database before giving up', async () => {
    readRetry.retries = 2;
    readRetry.delayMs = 1;
    fetchMock.mockReturnValueOnce(ok({ errors: [{ key: 'assessment.unavailable' }] }, 503)).mockImplementation(() => ok(result));
    expect(await loadResult({ a: 'cold' }, fetchMock)).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it(`keeps at most ${MAX_CACHED_RESULTS} results`, () => {
    for (let i = 0; i <= MAX_CACHED_RESULTS; i++) primeResult({ a: `r${i}` }, { result });
    expect(peekResult({ a: 'r0' })).toBeNull();
    expect(peekResult({ a: `r${MAX_CACHED_RESULTS}` })).not.toBeNull();
    expect(JSON.parse(sessionStorage.getItem('pesisir-results')!)).toHaveLength(MAX_CACHED_RESULTS);
  });

  it('still works when sessionStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    fetchMock.mockImplementation(() => ok(result));
    expect(await loadResult({ a: 'q' }, fetchMock)).toMatchObject({ ok: true });
    expect(await loadResult({ a: 'q' }, fetchMock)).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('runAssessment', () => {
  const input: AssessmentInput = { ...result.context.input, notes: 'private' };

  it('posts the input (notes included), primes the store, and returns a share link without notes', async () => {
    fetchMock.mockImplementation(() => ok(result));
    const out = await runAssessment(input, fetchMock);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/assess');
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toMatchObject({ notes: 'private' });
    const share = encodeShareParam(input);
    expect(share.ok && out.ref).toEqual({ a: share.ok ? share.param : '' });
    expect(atob(('a' in out.ref ? out.ref.a : '').replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('private');
    // Opening the results page afterwards does not run it again.
    await loadResult(out.ref, fetchMock);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('saves a site too large for a link and opens the saved copy', async () => {
    const ring: [number, number][] = Array.from({ length: 1200 }, (_, i) => [105 + Math.cos(i) * 0.001, 6.5 + Math.sin(i) * 0.001]);
    ring.push(ring[0]!);
    const big: AssessmentInput = { ...result.context.input, site: { type: 'Polygon', coordinates: [ring] } };
    expect(encodeShareParam(big).ok).toBe(false);
    fetchMock
      .mockReturnValueOnce(ok({ id: 'sv', resultId: result.id, createdAt: 'c', expiresAt: 'e' }, 201))
      .mockReturnValueOnce(ok({ id: 'sv', result, createdAt: 'c', expiresAt: 'e' }));
    const out = await runAssessment(big, fetchMock);
    expect(out).toMatchObject({ ok: true, ref: { saved: 'sv' }, savedBecauseTooLong: true });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/assessments', '/api/assessments/sv']);
  });

  it('passes on validation errors', async () => {
    fetchMock.mockReturnValueOnce(ok({ errors: [{ key: 'assessment.input.no_location' }] }, 400));
    expect(await runAssessment(input, fetchMock)).toEqual({ ok: false, errors: [{ key: 'assessment.input.no_location' }] });
  });
});
