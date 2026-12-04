// /api/assess — run an assessment and return one AssessmentResult (ARCHITECTURE.md §6.2; T-14).
//
// - POST with an AssessmentInput as JSON.
// - GET  ?a=<share parameter>: the inputs of a share link (lib/assessment `encodeShareParam`).
//   Opening a link recomputes the result from the pinned versions; nothing is stored (ADR-08).
//
// Both validate on the server (Zod, then lib/geo for the geometry), load the active config and
// the site context for the pinned dataset versions, and call the pure runAssessment().
// Bad input → 400 `{ errors: Msg[] }`; body too large → 413; database failure → 503 without
// internal details. Free-text `notes` never reaches the engines or the response.
//
// Protection (T-20): the Vercel Firewall rate limit on /api/* (docs/api-protection.md), a strict
// input schema (unknown fields → 400), the body cap and the vertex limit; GET accepts only `a`.

import { connection } from 'next/server';
import { z } from 'zod';

import { logCause, withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { decodeShareParam, MAX_INPUT_BYTES, MAX_SHARE_PARAM_CHARS, parseAssessmentInput, type InputCheck } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { assessInput } from '@/lib/geo/queries/assess';
import { readJsonBody } from '@/lib/geo/queries/body';
import { getDb } from '@/lib/geo/queries/db';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

const ROUTE = '/api/assess';
const NO_STORE = { 'Cache-Control': 'no-store' };

const errors = (status: number, list: Msg[]): Response => Response.json({ errors: list }, { status, headers: NO_STORE });

async function respond(check: InputCheck): Promise<Response> {
  if (!check.ok) return errors(400, check.errors);
  try {
    const outcome = await assessInput(getDb(), check.input, loadActiveConfig(), new Date().toISOString());
    if (!outcome.ok) return errors(400, outcome.errors);
    return Response.json(outcome.result, { headers: NO_STORE });
  } catch (e) {
    logCause(ROUTE, 'assessment_failed', e);
    return errors(503, [msg('assessment.unavailable')]);
  }
}

export const POST = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errors(400, [query.error]);
  const body = await readJsonBody(request, MAX_INPUT_BYTES);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? errors(413, [msg('assessment.input.too_large', { maxKb: MAX_INPUT_BYTES / 1000 })])
      : errors(400, [msg('assessment.input.invalid')]);
  }
  return respond(parseAssessmentInput(body.value));
});

const SHARE_QUERY = z.strictObject({ a: z.string().optional() });
// A share link carries the whole canonical input; decodeShareParam gives the precise message when
// it is too long, so the query check only refuses what is far past that limit.
const SHARE_LIMITS = { maxValueChars: MAX_SHARE_PARAM_CHARS * 2, maxQueryChars: MAX_SHARE_PARAM_CHARS * 2 + 64 };

export const GET = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, SHARE_QUERY, undefined, SHARE_LIMITS);
  if (!query.ok) return errors(400, [query.error]);
  return respond(decodeShareParam(query.value.a ?? null));
});
