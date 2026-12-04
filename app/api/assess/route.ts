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
// TODO(T-20): rate limit this route (Vercel Firewall rule on /api/*, ADR-10). Until then the
// body cap and the vertex limit are its only protection.

import { connection, type NextRequest } from 'next/server';

import { decodeShareParam, MAX_INPUT_BYTES, parseAssessmentInput, type InputCheck } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { assessInput } from '@/lib/geo/queries/assess';
import { readJsonBody } from '@/lib/geo/queries/body';
import { getDb } from '@/lib/geo/queries/db';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

const NO_STORE = { 'Cache-Control': 'no-store' };

const errors = (status: number, list: Msg[]): Response => Response.json({ errors: list }, { status, headers: NO_STORE });

async function respond(check: InputCheck): Promise<Response> {
  if (!check.ok) return errors(400, check.errors);
  try {
    const outcome = await assessInput(getDb(), check.input, loadActiveConfig(), new Date().toISOString());
    if (!outcome.ok) return errors(400, outcome.errors);
    return Response.json(outcome.result, { headers: NO_STORE });
  } catch (e) {
    console.error('/api/assess: assessment failed', e instanceof Error ? e.name : 'unknown error');
    return errors(503, [msg('assessment.unavailable')]);
  }
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJsonBody(request, MAX_INPUT_BYTES);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? errors(413, [msg('assessment.input.too_large', { maxKb: MAX_INPUT_BYTES / 1000 })])
      : errors(400, [msg('assessment.input.invalid')]);
  }
  return respond(parseAssessmentInput(body.value));
}

export async function GET(request: NextRequest): Promise<Response> {
  await connection();
  return respond(decodeShareParam(request.nextUrl.searchParams.get('a')));
}
