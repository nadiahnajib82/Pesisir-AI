// GET /api/assessments/{id} — a saved assessment, while it has not expired (ADR-08; T-14).
//
// Answers `{ id, result, createdAt, expiresAt }`. The result is the one computed when it was
// saved, with the versions pinned then (its provenance says which). Unknown, malformed and
// expired ids all answer 404, so expired rows are never served, even before the clean-up runs.

import { connection, type NextRequest } from 'next/server';

import { findSavedAssessment, isSavedId } from '@/lib/geo/queries/assessments';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse } from '@/lib/geo/queries/http';
import { msg } from '@/lib/i18n/msg';

export async function GET(_request: NextRequest, ctx: RouteContext<'/api/assessments/[id]'>): Promise<Response> {
  await connection();
  const { id } = await ctx.params;
  if (!isSavedId(id)) return errorResponse(404, msg('assessment.saved.not_found'));
  try {
    const saved = await findSavedAssessment(getDb(), id);
    if (!saved) return errorResponse(404, msg('assessment.saved.not_found'));
    return Response.json(saved, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('/api/assessments/[id]: lookup failed', e instanceof Error ? e.name : 'unknown error');
    return errorResponse(503, msg('assessment.save.unavailable'));
  }
}
