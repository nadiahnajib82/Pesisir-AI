// /api/explain — plain-language explanation of one assessment (ARCHITECTURE.md §10; T-16).
//
// POST `{ locale: 'en' | 'ms', a: <share parameter> }` or `{ locale, saved: <saved id> }`:
// the same references the results page uses. The route recomputes (or reads back) the
// AssessmentResult on the server, so a browser cannot send it a made-up result or extra text.
//
// The answer is 200 in every case below. The template text comes with it whenever the result was
// loaded; the results page already renders it on its own, so the AI is never needed for a full page.
//   { source: 'ai', text, fallback }                AI text, shown with an "AI-generated" label
//   { source: 'fallback', reason, fallback }        provider error or timeout, or a rejected reply
//   { source: 'fallback', reason: 'not_configured' } no key: answered before any database work
// `fallback` is the deterministic template (lib/ai/fallback) as message keys, rendered by the
// page in the reader's language. Bad input → 400 `{ errors: Msg[] }`, as /api/assess does.
//
// TODO(T-20): per-IP rate limit (Vercel Firewall `checkRateLimit`, ADR-10) and a daily spend cap.
// Until then: no key in Production, a short timeout, a token cap per call and a body cap.
// Cost note for T-20: with a key, every call recomputes the assessment (database reads) before
// calling the provider, so this is the costliest public route per request.

import { z } from 'zod';

import { buildFallback, buildMessages, buildPayload, checkExplanation, MAX_EXPLAIN_BYTES, MAX_EXPLAIN_SHARE_CHARS, type ExplainResponse } from '@/lib/ai';
import { providerConfig, requestExplanation } from '@/lib/ai/provider';
import { readJsonBody } from '@/lib/geo/queries/body';
import { resultForPage } from '@/lib/geo/queries/page-result';
import { getTranslator } from '@/lib/i18n/catalogues';
import { LOCALES } from '@/lib/i18n/locales';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

const NO_STORE = { 'Cache-Control': 'no-store' };
const Body = z.union([
  z.strictObject({ locale: z.enum(LOCALES), a: z.string().min(1).max(MAX_EXPLAIN_SHARE_CHARS) }),
  z.strictObject({ locale: z.enum(LOCALES), saved: z.string().min(1).max(64) }),
]);

const errors = (status: number, list: Msg[]): Response => Response.json({ errors: list }, { status, headers: NO_STORE });
const answer = (body: ExplainResponse): Response => Response.json(body, { headers: NO_STORE });

export async function POST(request: Request): Promise<Response> {
  const raw = await readJsonBody(request, MAX_EXPLAIN_BYTES);
  if (!raw.ok) {
    return raw.reason === 'too_large'
      ? errors(413, [msg('assessment.input.too_large', { maxKb: MAX_EXPLAIN_BYTES / 1000 })])
      : errors(400, [msg('assessment.input.invalid')]);
  }
  const body = Body.safeParse(raw.value);
  if (!body.success) return errors(400, [msg('assessment.input.invalid')]);
  const { locale } = body.data;

  // No key: nothing to add to the template the page already shows, so no database work either.
  const config = providerConfig();
  if (!config) return answer({ source: 'fallback', reason: 'not_configured' });

  const page = await resultForPage('a' in body.data ? { a: body.data.a } : { saved: body.data.saved });
  if (!page.ok) return errors(page.status, page.errors);

  const fallback = buildFallback(page.result);
  const payload = buildPayload(page.result, getTranslator(locale));
  const reply = await requestExplanation(buildMessages(payload), config);
  if (!reply.ok) {
    console.warn('/api/explain: provider unavailable', reply.reason);
    return answer({ source: 'fallback', reason: 'unavailable', fallback });
  }

  const check = checkExplanation(reply.text, payload);
  if (!check.ok) {
    // The reason only, never the reply or the result: logs carry no site details (T-20).
    console.warn('/api/explain: AI reply rejected', check.reason);
    return answer({ source: 'fallback', reason: 'rejected', fallback });
  }
  return answer({ source: 'ai', text: reply.text, fallback });
}
