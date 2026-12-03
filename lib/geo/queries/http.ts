// Shared bits for the map-layer route handlers (T-6). Server only.

import 'server-only';

import type { Msg } from '@/types';

/**
 * Layers only change when a reviewed PR moves a pin, which is a new deployment, and a
 * deployment clears Vercel's CDN cache. So the CDN may keep responses for an hour.
 */
export const LAYER_CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' };

/** JSON error body: a message key for the interface, never internal details. */
export function errorResponse(status: number, error: Msg): Response {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Logs the failure server-side and answers 503 without leaking the cause (it may name the database). */
export function unavailableResponse(route: string, e: unknown): Response {
  console.error(`${route}: layer query failed`, e instanceof Error ? e.name : 'unknown error');
  return errorResponse(503, { key: 'geo.layers.unavailable' });
}
