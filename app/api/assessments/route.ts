// POST /api/assessments — save an assessment for sharing (ADR-08; T-14).
//
// The body is an AssessmentInput, never a result: the server recomputes the result itself, so a
// saved result is always one the engines produced. Stored without `notes`, with the config and
// dataset versions, and it expires after the retention period (100 days, T-19). Answers
// `{ id, resultId, createdAt, expiresAt }`; open it with GET /api/assessments/{id}.
//
// Most links need no save: a share link carries the inputs (GET /api/assess?a=…). Saving is for
// inputs too large for a link.
//
// Protection (T-20): the Vercel Firewall rate limit on /api/* (docs/api-protection.md), a strict
// input schema (unknown fields, such as a forged `result`, → 400), the body cap, the vertex limit
// and the stored-result cap.

import { logCause, withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { MAX_INPUT_BYTES, parseAssessmentInput } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { assessInput } from '@/lib/geo/queries/assess';
import { MAX_SAVED_RESULT_BYTES, saveAssessment } from '@/lib/geo/queries/assessments';
import { readJsonBody } from '@/lib/geo/queries/body';
import { getDb } from '@/lib/geo/queries/db';
import { msg } from '@/lib/i18n/msg';
import type { Msg } from '@/types';

const NO_STORE = { 'Cache-Control': 'no-store' };

const errors = (status: number, list: Msg[]): Response => Response.json({ errors: list }, { status, headers: NO_STORE });

const ROUTE = '/api/assessments';

export const POST = withRoute(ROUTE, async (request: Request): Promise<Response> => {
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errors(400, [query.error]);
  const body = await readJsonBody(request, MAX_INPUT_BYTES);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? errors(413, [msg('assessment.input.too_large', { maxKb: MAX_INPUT_BYTES / 1000 })])
      : errors(400, [msg('assessment.input.invalid')]);
  }
  const check = parseAssessmentInput(body.value);
  if (!check.ok) return errors(400, check.errors);

  try {
    const db = getDb();
    const outcome = await assessInput(db, check.input, loadActiveConfig(), new Date().toISOString());
    if (!outcome.ok) return errors(400, outcome.errors);
    const saved = await saveAssessment(db, check.input, outcome.result);
    if (!saved.ok) return errors(413, [msg('assessment.save.too_large', { maxKb: MAX_SAVED_RESULT_BYTES / 1000 })]);
    return Response.json({ ...saved.saved, resultId: outcome.result.id }, { status: 201, headers: NO_STORE });
  } catch (e) {
    logCause(ROUTE, 'save_failed', e);
    return errors(503, [msg('assessment.save.unavailable')]);
  }
});
