// What the interface shows when an API call fails (T-20). Browser-safe: no Node APIs.
//
// Rate limits are enforced by a Vercel Firewall rule at the edge (docs/api-protection.md), which
// answers 429 with Vercel's own body before our code runs. That body cannot carry a message key,
// so the interface recognises the status instead and shows `api.rate_limited` in the reader's
// language. Any other error uses the route's own message key when it sent one.

import type { Msg } from '@/types';

export const RATE_LIMITED: Msg = { key: 'api.rate_limited' };

/** The message for a failed response: 429 → rate limited; else the body's `error`, else the first of `errors`, else null. */
export function apiErrorMessage(status: number, body: unknown): Msg | null {
  if (status === 429) return RATE_LIMITED;
  if (!body || typeof body !== 'object') return null;
  const b = body as { error?: unknown; errors?: unknown };
  if (isMsg(b.error)) return b.error;
  if (Array.isArray(b.errors) && isMsg(b.errors[0])) return b.errors[0];
  return null;
}

function isMsg(v: unknown): v is Msg {
  return !!v && typeof v === 'object' && typeof (v as { key?: unknown }).key === 'string';
}
