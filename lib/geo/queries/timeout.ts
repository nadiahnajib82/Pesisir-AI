// Query timeout for the app's database connection (T-20). Server only.
//
// The Neon HTTP driver sends every query as one HTTPS request and has no timeout setting of its
// own, so the request itself is given a deadline. A query that takes longer is abandoned with a
// `TimeoutError`; the route's catch turns that into a 503 instead of holding the function open.

import 'server-only';

/** Longest a single query from a route may take. Imports and migrations do not use this client. */
export const QUERY_TIMEOUT_MS = 8_000;

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** `fetch` with a deadline, keeping any abort signal the caller passed. */
export function fetchWithTimeout(ms: number = QUERY_TIMEOUT_MS, base: Fetch = (i, init) => fetch(i, init)): Fetch {
  return (input, init) => {
    const deadline = AbortSignal.timeout(ms);
    const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    return base(input, { ...init, signal });
  };
}
