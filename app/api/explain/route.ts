// /api/explain — plain-language explanation of one assessment (ARCHITECTURE.md §10; T-16).
//
// POST `{ locale: 'en' | 'ms', a: <share parameter> }` or `{ locale, saved: <saved id> }`:
// the same references the results page uses. The route recomputes (or reads back) the
// AssessmentResult on the server, so a browser cannot send it a made-up result or extra text.
//
// The answer is 200 in every case below. The template text comes with it whenever the result was
// loaded; the results page already renders it on its own, so the AI is never needed for a full page.
//   { source: 'ai', text, fallback }                         AI text, shown with an "AI-generated" label
//   { source: 'fallback', reason: 'limit_reached', notice }  the caller's or the site's daily AI limit
//   { source: 'fallback', reason: 'unavailable', notice }    provider error or timeout, or counters unreachable
//   { source: 'fallback', reason: 'rejected', fallback }     the reply failed the output check
//   { source: 'fallback', reason: 'not_configured' }         AI off: answered before any database work
// `fallback` is the deterministic template (lib/ai/fallback) as message keys, rendered by the
// page in the reader's language. Bad input → 400 `{ errors: Msg[] }`, as /api/assess does.
//
// Protection (T-20, docs/api-protection.md): the Firewall rate limit on /api/*, a strict body
// schema and body cap, no query parameters, and the provider call wrapped in `runWithAiBudget`:
// a per-IP daily allowance and a site-wide daily cap reserved before the call, the
// AI_TIMEOUT_MS deadline and the AI_MAX_OUTPUT_TOKENS cap. AI is off unless both
// AI_PROVIDER_API_KEY and AI_USAGE_SALT are set.

import { z } from 'zod';

import { buildFallback, buildMessages, buildPayload, checkExplanation, MAX_EXPLAIN_BYTES, MAX_EXPLAIN_SHARE_CHARS, type ExplainResponse } from '@/lib/ai';
import { aiConfigured, providerConfig, requestExplanation } from '@/lib/ai/provider';
import { AI_FALLBACK_NOTICE, runWithAiBudget } from '@/lib/api/ai-guard';
import { withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { readJsonBody } from '@/lib/geo/queries/body';
import { getDb } from '@/lib/geo/queries/db';
import { resultForPage } from '@/lib/geo/queries/page-result';
import { getTranslator } from '@/lib/i18n/catalogues';
import { LOCALES } from '@/lib/i18n/locales';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

const ROUTE = '/api/explain';
const NO_STORE = { 'Cache-Control': 'no-store' };
const Body = z.union([
  z.strictObject({ locale: z.enum(LOCALES), a: z.string().min(1).max(MAX_EXPLAIN_SHARE_CHARS) }),
  z.strictObject({ locale: z.enum(LOCALES), saved: z.string().min(1).max(64) }),
]);

const errors = (status: number, list: Msg[]): Response => Response.json({ errors: list }, { status, headers: NO_STORE });
const answer = (body: ExplainResponse): Response => Response.json(body, { headers: NO_STORE });

export const POST = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errors(400, [query.error]);
  const raw = await readJsonBody(request, MAX_EXPLAIN_BYTES);
  if (!raw.ok) {
    return raw.reason === 'too_large'
      ? errors(413, [msg('assessment.input.too_large', { maxKb: MAX_EXPLAIN_BYTES / 1000 })])
      : errors(400, [msg('assessment.input.invalid')]);
  }
  const body = Body.safeParse(raw.value);
  if (!body.success) return errors(400, [msg('assessment.input.invalid')]);
  const { locale } = body.data;

  // AI off (no key, no salt or a cap of 0): nothing to add to the template the page already
  // shows, so no database work either.
  const config = providerConfig();
  if (!config || !aiConfigured()) return answer({ source: 'fallback', reason: 'not_configured' });

  const page = await resultForPage('a' in body.data ? { a: body.data.a } : { saved: body.data.saved });
  if (!page.ok) return errors(page.status, page.errors);

  const fallback = buildFallback(page.result);
  const payload = buildPayload(page.result, getTranslator(locale));
  const messages = buildMessages(payload);
  const outcome = await runWithAiBudget({
    request,
    db: getDb(),
    route: ROUTE,
    call: (signal, limits) => requestExplanation(messages, config, fetch, { signal, maxOutputTokens: limits.maxOutputTokens }),
  });
  if (!outcome.ok) {
    const reason = outcome.reason === 'ip_limit' || outcome.reason === 'daily_cap' ? 'limit_reached' : 'unavailable';
    return answer({ source: 'fallback', reason, notice: AI_FALLBACK_NOTICE[outcome.reason], fallback });
  }
  const reply = outcome.value;
  if (!reply.ok) {
    console.warn('/api/explain: provider unavailable', reply.reason);
    return answer({ source: 'fallback', reason: 'unavailable', notice: AI_FALLBACK_NOTICE.provider_error, fallback });
  }

  const check = checkExplanation(reply.text, payload);
  if (!check.ok) {
    // The reason only, never the reply or the result: logs carry no site details (T-20).
    console.warn('/api/explain: AI reply rejected', check.reason);
    return answer({ source: 'fallback', reason: 'rejected', fallback });
  }
  return answer({ source: 'ai', text: reply.text, fallback });
});
