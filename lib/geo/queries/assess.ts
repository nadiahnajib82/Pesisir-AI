// Load → assess, shared by /api/assess, saving, and the results pages (ARCHITECTURE.md §6.2; T-14).
// Server only. The pure orchestrator is lib/assessment; this file only feeds it.

import 'server-only';

import { runAssessment, type AssessmentConfig } from '@/lib/assessment';
import { layerRequestsFromConfig } from '@/lib/geo/requests';
import type { AssessmentInput, AssessmentResult, Msg } from '@/types';
import type { SqlExecutor } from './features';
import { loadSiteContext } from './site';

export type AssessOutcome = { ok: true; result: AssessmentResult } | { ok: false; errors: Msg[] };

/**
 * One AssessmentResult for a canonical input (lib/assessment `parseAssessmentInput`):
 * site context from the pinned dataset versions, then `runAssessment()`.
 * An invalid geometry answers its errors; a database failure throws.
 */
export async function assessInput(
  db: SqlExecutor,
  input: AssessmentInput,
  config: AssessmentConfig,
  assessedAt: string,
): Promise<AssessOutcome> {
  const loaded = await loadSiteContext(db, input, config.datasets, layerRequestsFromConfig(config));
  if (!loaded.ok) return loaded;
  return { ok: true, result: runAssessment({ context: loaded.context, config, assessedAt }) };
}
