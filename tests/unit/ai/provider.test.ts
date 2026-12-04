// AI provider call (T-16): AI is off without a key, and every failure comes back as a reason,
// never an exception, so the route can always serve the template text.
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_MODEL, GATEWAY_URL, MAX_OUTPUT_TOKENS, providerConfig, requestExplanation } from '@/lib/ai/provider';

const config = { apiKey: 'k', model: DEFAULT_MODEL };
const messages = [{ role: 'user' as const, content: 'x' }];
const respond = (body: string, status = 200) => vi.fn(async () => new Response(body, { status }));

describe('providerConfig', () => {
  it('is null without a key, so AI stays off', () => {
    expect(providerConfig({})).toBeNull();
    expect(providerConfig({ AI_PROVIDER_API_KEY: '   ' })).toBeNull();
  });

  it('ignores the Vercel OIDC token: only an explicit key turns AI on', () => {
    expect(providerConfig({ VERCEL_OIDC_TOKEN: 'oidc' })).toBeNull();
  });

  it('uses the default model unless AI_MODEL is set', () => {
    expect(providerConfig({ AI_PROVIDER_API_KEY: 'k' })).toEqual({ apiKey: 'k', model: DEFAULT_MODEL });
    expect(providerConfig({ AI_PROVIDER_API_KEY: 'k', AI_MODEL: 'anthropic/claude-haiku-4.5' })?.model).toBe('anthropic/claude-haiku-4.5');
  });
});

describe('requestExplanation', () => {
  it('returns the reply text', async () => {
    const f = respond(JSON.stringify({ choices: [{ message: { content: '  Hello.  ' } }] }));
    expect(await requestExplanation(messages, config, f)).toEqual({ ok: true, text: 'Hello.' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(GATEWAY_URL);
    expect(JSON.parse(String(init.body))).toMatchObject({ model: DEFAULT_MODEL, max_tokens: MAX_OUTPUT_TOKENS, stream: false });
  });

  it('reports an HTTP error', async () => {
    expect(await requestExplanation(messages, config, respond('rate limited', 429))).toEqual({ ok: false, reason: 'http' });
  });

  it('reports a body that is not JSON, or has no text', async () => {
    expect(await requestExplanation(messages, config, respond('<html>'))).toEqual({ ok: false, reason: 'bad_response' });
    expect(await requestExplanation(messages, config, respond(JSON.stringify({ choices: [] })))).toEqual({ ok: false, reason: 'bad_response' });
    expect(await requestExplanation(messages, config, respond(JSON.stringify({ choices: [{ message: { content: 42 } }] })))).toEqual({ ok: false, reason: 'bad_response' });
    expect(await requestExplanation(messages, config, respond(JSON.stringify({ choices: [{ message: { content: '  ' } }] })))).toEqual({ ok: false, reason: 'bad_response' });
  });

  it('reports a timeout and a network failure without throwing', async () => {
    const timeout = vi.fn(async () => {
      throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    });
    expect(await requestExplanation(messages, config, timeout)).toEqual({ ok: false, reason: 'timeout' });
    const down = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await requestExplanation(messages, config, down)).toEqual({ ok: false, reason: 'network' });
  });
});
