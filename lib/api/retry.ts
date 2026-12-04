// Retrying read-only requests from the browser (T-17). Browser-safe: no Node APIs.
//
// A Neon compute that has scaled to zero takes a moment to wake, and the first queries after a
// quiet spell can miss the server's 8 s deadline (lib/geo/queries/timeout.ts) and come back as
// 503. Reads are safe to repeat, so GET requests for map layers, the overview, the state list and
// assessment links are retried a couple of times before the screen says they are unavailable.
// Writes (running, saving, uploads, the AI explanation) are never retried here: a write that
// timed out may still have happened.

/** Statuses worth one more try: the service was briefly unavailable. Never 4xx or 429. */
const RETRYABLE = new Set([502, 503, 504]);

/** Tries after the first, and the first wait (doubled each time). Tests may shorten them. */
export const readRetry = { retries: 2, delayMs: 1_500 };

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

/**
 * GET with up to `retries` more tries after a 502/503/504 or a network error, waiting `delayMs`
 * then twice that. Returns the last response (or throws the last network error), so callers handle
 * failures exactly as before. An abort stops at once.
 */
export async function getWithRetry(
  url: string,
  init: RequestInit = {},
  { retries = readRetry.retries, delayMs = readRetry.delayMs, fetchImpl = fetch }: { retries?: number; delayMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchImpl(url, { ...init, method: 'GET' });
      if (!RETRYABLE.has(res.status) || attempt >= retries) return res;
    } catch (e) {
      if (init.signal?.aborted || attempt >= retries) throw e;
    }
    await wait(delayMs * 2 ** attempt, init.signal);
  }
}
