// The /api/explain request limit and response shape (T-16), shared by the route and the page.

import { MAX_SHARE_PARAM_CHARS } from '@/lib/assessment/input';
import type { FallbackExplanation } from './fallback';

/** Longest share parameter /api/explain accepts: the same cap as share links. */
export const MAX_EXPLAIN_SHARE_CHARS = MAX_SHARE_PARAM_CHARS;
/** Request body cap: a share parameter plus a little JSON around it. */
export const MAX_EXPLAIN_BYTES = MAX_EXPLAIN_SHARE_CHARS + 1000;

/**
 * What /api/explain answers with status 200. The template text comes with every answer for a
 * loaded result; with no key the route answers before loading anything.
 */
export type ExplainResponse =
  | { source: 'ai'; text: string; fallback: FallbackExplanation }
  | { source: 'fallback'; reason: 'unavailable' | 'rejected'; fallback: FallbackExplanation }
  | { source: 'fallback'; reason: 'not_configured' };
