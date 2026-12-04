// Saved assessments (ADR-08; T-14). Server only.
//
// A save stores the canonical inputs (never `notes`; the database rejects that key too),
// the config and dataset versions, and the result. Every row expires: `expires_at` defaults
// to 100 days after creation (agreed in T-19, migration 0004), and a daily cron deletes
// expired rows. Expired rows are never returned, even before the clean-up has run.

import 'server-only';

import { sql } from 'drizzle-orm';

import type { AssessmentInput, AssessmentResult } from '@/types';
import type { SqlExecutor } from './features';

/** Largest stored result, so one save cannot fill the database. */
export const MAX_SAVED_RESULT_BYTES = 1000 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isSavedId = (id: string): boolean => UUID.test(id);

export interface SavedAssessment {
  id: string;
  result: AssessmentResult;
  createdAt: string;
  expiresAt: string;
}

/** A copy of an input without free-text notes. */
function withoutNotes(input: AssessmentInput): AssessmentInput {
  const copy = { ...input };
  delete copy.notes;
  return copy;
}

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

export type SaveOutcome = { ok: true; saved: Omit<SavedAssessment, 'result'> } | { ok: false; reason: 'too_large' };

/** Stores a result. `input` must be canonical (lib/assessment `canonicalInput`), so it has no notes. */
export async function saveAssessment(db: SqlExecutor, input: AssessmentInput, result: AssessmentResult): Promise<SaveOutcome> {
  // Defence in depth: the input is canonical already, and the database rejects `notes` anywhere.
  const inputs = withoutNotes(input);
  const stored: AssessmentResult = { ...result, context: { ...result.context, input: withoutNotes(result.context.input) } };
  const resultJson = JSON.stringify(stored);
  if (new TextEncoder().encode(resultJson).byteLength > MAX_SAVED_RESULT_BYTES) return { ok: false, reason: 'too_large' };

  const p = result.provenance;
  const configVersions = { methodology: p.methodology, dsiConfig: p.dsiConfig, rules: p.rules, matrix: p.matrix, resultId: result.id };
  const res = await db.execute(sql`INSERT INTO assessments (inputs, config_versions, dataset_versions, result, is_demo)
    VALUES (${JSON.stringify(inputs)}::jsonb, ${JSON.stringify(configVersions)}::jsonb,
      ${JSON.stringify(p.datasets)}::jsonb, ${resultJson}::jsonb, ${p.isDemo})
    RETURNING id, created_at, expires_at`);
  const row = res.rows[0]!;
  return { ok: true, saved: { id: String(row.id), createdAt: iso(row.created_at), expiresAt: iso(row.expires_at) } };
}

/** A saved result that has not expired, or `null`. */
export async function findSavedAssessment(db: SqlExecutor, id: string): Promise<SavedAssessment | null> {
  if (!isSavedId(id)) return null;
  const res = await db.execute(sql`SELECT id, result, created_at, expires_at FROM assessments
    WHERE id = ${id}::uuid AND expires_at > now()`);
  const row = res.rows[0];
  if (!row) return null;
  const result = (typeof row.result === 'string' ? JSON.parse(row.result) : row.result) as AssessmentResult;
  return { id: String(row.id), result, createdAt: iso(row.created_at), expiresAt: iso(row.expires_at) };
}

/** Deletes every expired row and returns how many were removed. Only rows past `expires_at`. */
export async function deleteExpiredAssessments(db: SqlExecutor): Promise<number> {
  const res = await db.execute(sql`DELETE FROM assessments WHERE expires_at <= now() RETURNING id`);
  return res.rows.length;
}
