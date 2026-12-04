// Calls the AI provider for /api/explain (ARCHITECTURE.md §10; T-16). Server only.
//
// Vercel AI Gateway, OpenAI-compatible chat completions, plain fetch (no SDK). The key is read
// from the environment here and nowhere else, and only on the server:
//   AI_PROVIDER_API_KEY  an AI Gateway API key. Unset → no AI call, the template text is served.
//   AI_MODEL             optional, defaults to DEFAULT_MODEL.
// The key must be set explicitly: the deployment's own Vercel OIDC token is deliberately not
// used, so AI stays off in any environment where nobody has turned it on.

import 'server-only';

import type { ChatMessage } from './prompt';

export const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';
export const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';
/** Short on purpose: the template text is already on screen while the reader waits. */
export const TIMEOUT_MS = 8000;
/** Enough for ~200 words in either language, and a ceiling on cost per call. */
export const MAX_OUTPUT_TOKENS = 600;

export interface ProviderConfig {
  apiKey: string;
  model: string;
}

export type ProviderReply = { ok: true; text: string } | { ok: false; reason: 'timeout' | 'network' | 'http' | 'bad_response' };

type Env = Readonly<Record<string, string | undefined>>;

/** The provider settings, or `null` when no key is set (AI off). */
export function providerConfig(env: Env = process.env): ProviderConfig | null {
  const apiKey = env.AI_PROVIDER_API_KEY?.trim();
  if (!apiKey) return null;
  const model = env.AI_MODEL?.trim() || DEFAULT_MODEL;
  return { apiKey, model };
}

/** One chat completion. Never throws: every failure comes back as a reason, for the fallback. */
export async function requestExplanation(messages: ChatMessage[], config: ProviderConfig, fetchImpl: typeof fetch = fetch): Promise<ProviderReply> {
  let res: Response;
  try {
    res = await fetchImpl(GATEWAY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, messages, max_tokens: MAX_OUTPUT_TOKENS, temperature: 0.2, stream: false }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    return { ok: false, reason: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
  }
  if (!res.ok) return { ok: false, reason: 'http' };
  try {
    const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const text = body.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim().length > 0 ? { ok: true, text: text.trim() } : { ok: false, reason: 'bad_response' };
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    return { ok: false, reason: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'bad_response' };
  }
}
