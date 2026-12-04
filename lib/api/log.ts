// Route monitoring for the public API (T-20). Server only.
//
// Every API route handler is wrapped in `withRoute`. It:
// - writes one structured JSON line for every failed request (status ≥ 500 or a thrown error),
//   at error level, so it shows in Vercel's Runtime Logs and Observability (filter: level error,
//   or `"event":"api_error"`) and in the project's error alerts;
// - turns an unexpected throw into a 500 with a message key, never a stack trace or internals.
//
// Logs never contain personal data or request content: no IP, no query string, no body, no
// polygon, no error message (it may hold SQL or a connection host). Only the route, the method,
// the status, the duration and the error's class name are written.

import 'server-only';

import { msg } from '@/lib/i18n/msg';

export interface RouteLog {
  event: 'api_error';
  route: string;
  method: string;
  status: number;
  ms: number;
  /** Error class name only (`TimeoutError`, `NeonDbError`…), never its message. */
  error?: string;
  /** Short machine-readable reason a route gives for a 5xx it answered itself. */
  reason?: string;
}

/** The class name of a thrown value, safe to log. */
export const errorName = (e: unknown): string => (e instanceof Error ? e.name : 'unknown error');

export function logRouteError(entry: Omit<RouteLog, 'event'>): void {
  const line: RouteLog = { event: 'api_error', ...entry };
  console.error(JSON.stringify(line));
}

/**
 * Logs a failure a route handled itself (it answers 503 rather than throwing). The wrapper also
 * logs the 503, so this only adds the cause; use it where the cause matters for monitoring.
 */
export function logCause(route: string, reason: string, e: unknown): void {
  console.error(JSON.stringify({ event: 'api_cause', route, reason, error: errorName(e) }));
}

/** Wraps a route handler with error monitoring and a safe 500. Keeps the handler's signature. */
export function withRoute<R extends Request, A extends unknown[]>(
  route: string,
  handler: (request: R, ...rest: A) => Promise<Response>,
  now: () => number = () => performance.now(),
): (request: R, ...rest: A) => Promise<Response> {
  return async (request, ...rest) => {
    const started = now();
    const ms = () => Math.round(now() - started);
    try {
      const response = await handler(request, ...rest);
      if (response.status >= 500) logRouteError({ route, method: request.method, status: response.status, ms: ms() });
      return response;
    } catch (e) {
      logRouteError({ route, method: request.method, status: 500, ms: ms(), error: errorName(e) });
      return Response.json({ error: msg('api.unexpected_error') }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
  };
}
