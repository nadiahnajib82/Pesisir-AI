// The /api/explain request limit and response shape (T-16), shared by the route and the page.

import { MAX_SHARE_PARAM_CHARS } from '@/lib/assessment/input';
import type { Msg } from '@/types';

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
  // `notice` (T-20's AI_FALLBACK_NOTICE) says why the AI version is missing: the daily limit, or unavailable.
  | { source: 'fallback'; reason: 'unavailable' | 'limit_reached'; notice: Msg; fallback: FallbackExplanation }
  | { source: 'fallback'; reason: 'rejected'; fallback: FallbackExplanation }
  | { source: 'fallback'; reason: 'not_configured' };
