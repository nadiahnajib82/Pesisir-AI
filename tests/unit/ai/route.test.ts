// /api/explain (T-16): works with no key or the provider down, rejects invented numbers and falls
// back to the templates, accepts Bahasa Melayu decimal commas, and asks for the chosen language.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_EXPLAIN_BYTES } from '@/lib/ai/response';
import { DEFAULT_MODEL, GATEWAY_URL } from '@/lib/ai/provider';
import { demoSiteAResult } from '../../support/demo-result';

const resultForPage = vi.fn();
vi.mock('@/lib/geo/queries/page-result', () => ({ resultForPage }));
// T-20's spend counters: the real SQL is tested in tests/db/ai-usage.test.ts.
const reserveAiCall = vi.fn();
vi.mock('@/lib/geo/queries/ai-usage', () => ({ reserveAiCall }));
vi.mock('@/lib/geo/queries/db', () => ({ getDb: () => ({}) }));

const { POST } = await import('@/app/api/explain/route');

const result = demoSiteAResult();
const fetchMock = vi.fn();

const post = (body: unknown) =>
  POST(new Request('http://localhost/api/explain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const aiReply = (text: string) => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] }), { status: 200 });
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string) as { model: string; messages: { role: string; content: string }[] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('AI_PROVIDER_API_KEY', 'test-key');
  vi.stubEnv('AI_MODEL', '');
  vi.stubEnv('AI_USAGE_SALT', 'test-salt-at-least-16-chars');
  vi.stubEnv('AI_DAILY_CAP', '');
  vi.stubEnv('AI_PER_IP_DAILY_LIMIT', '');
  vi.stubEnv('AI_MAX_OUTPUT_TOKENS', '');
  vi.stubEnv('AI_TIMEOUT_MS', '');
  reserveAiCall.mockResolvedValue({ ok: true });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  resultForPage.mockResolvedValue({ ok: true, result });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('without AI (acceptance criterion: app works with no key or the endpoint down)', () => {
  it('answers at once with no key: no provider call and no database work (the page shows the template)', async () => {
    vi.stubEnv('AI_PROVIDER_API_KEY', '');
    const res = await post({ locale: 'en', a: 'share' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ source: 'fallback', reason: 'not_configured' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(resultForPage).not.toHaveBeenCalled();
  });

  it('treats a missing IP salt or a cap of 0 as AI off (T-20): no database work, no provider call', async () => {
    for (const [name, value] of [['AI_USAGE_SALT', ''], ['AI_DAILY_CAP', '0']] as const) {
      vi.stubEnv(name, value);
      expect(await (await post({ locale: 'en', a: 'share' })).json()).toEqual({ source: 'fallback', reason: 'not_configured' });
      vi.stubEnv('AI_USAGE_SALT', 'test-salt-at-least-16-chars');
      vi.stubEnv('AI_DAILY_CAP', '');
    }
    expect(resultForPage).not.toHaveBeenCalled();
    expect(reserveAiCall).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves the template text with the limit notice when the daily limit is reached (T-20)', async () => {
    for (const reason of ['ip_limit', 'daily_cap'] as const) {
      reserveAiCall.mockResolvedValueOnce({ ok: false, reason });
      const body = await (await post({ locale: 'en', a: 'share' })).json();
      expect(body).toMatchObject({ source: 'fallback', reason: 'limit_reached', notice: { key: 'ai.notice.limit_reached' } });
      expect(body.fallback.sections.length).toBeGreaterThan(0);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when the spend counters cannot be reached (T-20)', async () => {
    reserveAiCall.mockRejectedValueOnce(new Error('db down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const body = await (await post({ locale: 'en', a: 'share' })).json();
    expect(body).toMatchObject({ source: 'fallback', reason: 'unavailable', notice: { key: 'ai.notice.unavailable' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves the template text when the provider errors', async () => {
    fetchMock.mockResolvedValue(new Response('upstream error', { status: 502 }));
    const body = await (await post({ locale: 'en', a: 'share' })).json();
    expect(body).toMatchObject({ source: 'fallback', reason: 'unavailable', notice: { key: 'ai.notice.unavailable' } });
  });

  it('serves the template text when the provider times out or is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    expect(await (await post({ locale: 'en', a: 'share' })).json()).toMatchObject({ source: 'fallback', reason: 'unavailable' });
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await (await post({ locale: 'en', a: 'share' })).json()).toMatchObject({ source: 'fallback', reason: 'unavailable' });
  });

  it('serves the template text when the reply has no text', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [] }), { status: 200 }));
    expect(await (await post({ locale: 'en', a: 'share' })).json()).toMatchObject({ source: 'fallback', reason: 'unavailable' });
  });
});

describe('output check', () => {
  it('returns AI text whose numbers are all in the results', async () => {
    fetchMock.mockResolvedValue(aiReply('The DSI is 56.7% with 78.9% information coverage. It uses demo data and is a preliminary screening result only.'));
    const body = await (await post({ locale: 'en', a: 'share' })).json();
    expect(body.source).toBe('ai');
    expect(body.text).toContain('56.7%');
    expect(body.fallback.sections.length).toBeGreaterThan(0);
  });

  it('rejects a reply with an invented number and serves the template text (acceptance criterion)', async () => {
    fetchMock.mockResolvedValue(aiReply('The DSI is 56.7%, which would rise to 72.4% with a smaller footprint.'));
    const body = await (await post({ locale: 'en', a: 'share' })).json();
    expect(body).toMatchObject({ source: 'fallback', reason: 'rejected' });
    expect(body).not.toHaveProperty('text');
    expect(JSON.stringify(body)).not.toContain('72.4');
  });

  it('does not reject a Bahasa Melayu reply that uses decimal commas (acceptance criterion)', async () => {
    fetchMock.mockResolvedValue(aiReply('DSI tapak ini ialah 56,7% dengan liputan maklumat 78,9%. Data demo digunakan; ini hanya keputusan saringan awal.'));
    const body = await (await post({ locale: 'ms', a: 'share' })).json();
    expect(body.source).toBe('ai');
    expect(body.text).toContain('56,7%');
  });
});

describe('wording guards', () => {
  it('rejects a reply about demo data that does not say so', async () => {
    fetchMock.mockResolvedValue(aiReply('The DSI is 56.7% with 78.9% information coverage.'));
    expect(await (await post({ locale: 'en', a: 'share' })).json()).toMatchObject({ source: 'fallback', reason: 'rejected' });
  });

  it('rejects a reply that implies approval', async () => {
    fetchMock.mockResolvedValue(aiReply('Using demo data, the DSI is 56.7%, so the project will be approved.'));
    expect(await (await post({ locale: 'en', a: 'share' })).json()).toMatchObject({ source: 'fallback', reason: 'rejected' });
  });
});

describe('language (acceptance criterion: BM selected → AI asked for BM)', () => {
  it('asks the provider for Bahasa Melayu and words the payload in BM', async () => {
    fetchMock.mockResolvedValue(aiReply('Keputusan saringan sahaja.'));
    await post({ locale: 'ms', a: 'share' });
    const sent = sentBody();
    expect(sent.messages[0]!.content).toContain('Write the whole explanation in Bahasa Melayu.');
    expect(sent.messages[1]!.content).toContain('"language":"Bahasa Melayu"');
    expect(sent.messages[1]!.content).toContain('Bersyarat');
  });

  it('asks for English with EN selected', async () => {
    fetchMock.mockResolvedValue(aiReply('Screening result only.'));
    await post({ locale: 'en', a: 'share' });
    expect(sentBody().messages[0]!.content).toContain('Write the whole explanation in English.');
  });
});

describe('provider call', () => {
  it('posts to the AI Gateway with the server key, a timeout and a token cap', async () => {
    fetchMock.mockResolvedValue(aiReply('Screening result only.'));
    await post({ locale: 'en', a: 'share' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(GATEWAY_URL);
    expect(init.headers.authorization).toBe('Bearer test-key');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(sentBody()).toMatchObject({ model: DEFAULT_MODEL, max_tokens: 600 });
  });

  it('takes the token cap from AI_MAX_OUTPUT_TOKENS (T-20)', async () => {
    vi.stubEnv('AI_MAX_OUTPUT_TOKENS', '300');
    fetchMock.mockResolvedValue(aiReply('Screening result only.'));
    await post({ locale: 'en', a: 'share' });
    expect(sentBody()).toMatchObject({ max_tokens: 300 });
  });

  it('refuses query parameters (T-20)', async () => {
    const res = await POST(new Request('http://localhost/api/explain?x=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ locale: 'en', a: 'share' }) }));
    expect(res.status).toBe(400);
  });

  it('uses AI_MODEL when set', async () => {
    vi.stubEnv('AI_MODEL', 'anthropic/claude-haiku-4.5');
    fetchMock.mockResolvedValue(aiReply('Screening result only.'));
    await post({ locale: 'en', a: 'share' });
    expect(sentBody().model).toBe('anthropic/claude-haiku-4.5');
  });

  it('never logs the reply or the result', async () => {
    fetchMock.mockResolvedValue(aiReply('The DSI is 99.9%.'));
    await post({ locale: 'en', a: 'share' });
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls);
    expect(logged).not.toContain('99.9');
    expect(logged).not.toContain('56.7');
  });
});

describe('input', () => {
  it('recomputes the result from the share parameter or reads the saved one', async () => {
    fetchMock.mockImplementation(async () => aiReply('Screening result only, demo data.'));
    await post({ locale: 'en', a: 'abc' });
    expect(resultForPage).toHaveBeenLastCalledWith({ a: 'abc' });
    await post({ locale: 'ms', saved: '0f8fad5b-d9cb-469f-a165-70867728950e' });
    expect(resultForPage).toHaveBeenLastCalledWith({ saved: '0f8fad5b-d9cb-469f-a165-70867728950e' });
  });

  it('rejects bad bodies: no result reference, unknown fields, a result sent by the browser, bad locale, not JSON', async () => {
    for (const body of [{ locale: 'en' }, { locale: 'en', a: 'x', extra: 1 }, { locale: 'en', result: { id: 'x', dsi: { value: { kind: 'score', dsiPct: 99 } } } }, { locale: 'fr', a: 'x' }, { locale: 'en', a: 'x', saved: 'y' }, 'not json']) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect(resultForPage).not.toHaveBeenCalled();
  });

  it('refuses an oversized body', async () => {
    const res = await post({ locale: 'en', a: 'x'.repeat(MAX_EXPLAIN_BYTES) });
    expect(res.status).toBe(413);
  });

  it('passes on the results page errors (bad link, expired save, database down)', async () => {
    resultForPage.mockResolvedValue({ ok: false, status: 404, errors: [{ key: 'assessment.saved.not_found' }] });
    const res = await post({ locale: 'en', saved: '0f8fad5b-d9cb-469f-a165-70867728950e' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ errors: [{ key: 'assessment.saved.not_found' }] });
  });
});
