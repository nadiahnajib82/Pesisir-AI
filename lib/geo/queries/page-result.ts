// The AssessmentResult behind a results page or the A4 report (ARCHITECTURE.md §6.2, §11; T-14).
// Server only. Both screens call this with their URL's search params, so they always render the
// same result object: a share link (`?a=`) recomputes it, a saved link (`?saved=`) reads it back.
// T-17 renders it on the screens.

import 'server-only';

import { decodeShareParam } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import type { AssessmentResult, Msg } from '@/types';
import { assessInput } from './assess';
import { findSavedAssessment } from './assessments';
import { getDb } from './db';
import type { SqlExecutor } from './features';

export type PageResult =
  | { ok: true; result: AssessmentResult; saved?: { id: string; expiresAt: string } }
  | { ok: false; status: 400 | 404 | 503; errors: Msg[] };

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined): string | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export async function resultForPage(params: Params, db: SqlExecutor = getDb(), now: () => string = () => new Date().toISOString()): Promise<PageResult> {
  const savedId = first(params.saved);
  try {
    if (savedId !== null) {
      const saved = await findSavedAssessment(db, savedId);
      if (!saved) return { ok: false, status: 404, errors: [{ key: 'assessment.saved.not_found' }] };
      return { ok: true, result: saved.result, saved: { id: saved.id, expiresAt: saved.expiresAt } };
    }
    const check = decodeShareParam(first(params.a));
    if (!check.ok) return { ok: false, status: 400, errors: check.errors };
    const outcome = await assessInput(db, check.input, loadActiveConfig(), now());
    if (!outcome.ok) return { ok: false, status: 400, errors: outcome.errors };
    return { ok: true, result: outcome.result };
  } catch (e) {
    console.error('resultForPage: assessment failed', e instanceof Error ? e.name : 'unknown error');
    return { ok: false, status: 503, errors: [{ key: 'assessment.unavailable' }] };
  }
}
