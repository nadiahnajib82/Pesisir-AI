// GET /api/assessments/{id} — a saved assessment, while it has not expired (ADR-08; T-14).
//
// Answers `{ id, result, createdAt, expiresAt }`. The result is the one computed when it was
// saved, with the versions pinned then (its provenance says which). Unknown, malformed and
// expired ids all answer 404, so expired rows are never served, even before the clean-up runs.

import { connection } from 'next/server';

import { logCause, withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';

import { findSavedAssessment, isSavedId } from '@/lib/geo/queries/assessments';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse } from '@/lib/geo/queries/http';
import { msg } from '@/lib/i18n/msg';

// The context is typed by hand (Next 16's async params) rather than with the generated
// RouteContext, so the route test can import this file under Vitest's type check.
const ROUTE = '/api/assessments/[id]';

export const GET = withRoute(ROUTE, async (request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> => {
  await connection();
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errorResponse(400, query.error);
  const { id } = await ctx.params;
  if (!isSavedId(id)) return errorResponse(404, msg('assessment.saved.not_found'));
  try {
    const saved = await findSavedAssessment(getDb(), id);
    if (!saved) return errorResponse(404, msg('assessment.saved.not_found'));
    return Response.json(saved, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    logCause(ROUTE, 'lookup_failed', e);
    return errorResponse(503, msg('assessment.save.unavailable'));
  }
});
