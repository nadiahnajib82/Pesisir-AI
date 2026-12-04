// GET /api/cron/cleanup-assessments — delete expired saved assessments (ADR-08; T-14).
//
// Called once a day by Vercel Cron (vercel.json). Vercel sends `Authorization: Bearer
// $CRON_SECRET` when the project has a CRON_SECRET environment variable; anything else answers
// 401, and the route refuses to run at all until CRON_SECRET is set. It deletes only rows whose
// `expires_at` has passed; those are already hidden from GET /api/assessments/{id}.

import { connection } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

import { deleteExpiredAssessments } from '@/lib/geo/queries/assessments';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse } from '@/lib/geo/queries/http';
import { msg } from '@/lib/i18n/msg';

function authorised(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request): Promise<Response> {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) return errorResponse(503, msg('assessment.cleanup.not_configured'));
  if (!authorised(request.headers.get('authorization'), secret)) return errorResponse(401, msg('assessment.cleanup.unauthorised'));

  try {
    const deleted = await deleteExpiredAssessments(getDb());
    console.info('/api/cron/cleanup-assessments: expired saved assessments deleted', deleted);
    return Response.json({ deleted }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('/api/cron/cleanup-assessments: clean-up failed', e instanceof Error ? e.name : 'unknown error');
    return errorResponse(503, msg('assessment.save.unavailable'));
  }
}
