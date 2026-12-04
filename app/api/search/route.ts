// GET /api/search?q=… — place and lot search for the home screen (T-8).
//
// Answers `SearchResponse` (lib/geo/search): ranked places (a point) and lots (a boundary
// usable directly as the site polygon), each flagged in / outside / unknown pilot coverage.
// Bad input → 400 `{ error: Msg }`; database failure → 503 without internal details.
//
// Results only change when a reviewed PR moves a dataset pin (a new deployment, which clears
// the CDN), so identical queries are served from the CDN; that keeps typing-as-you-search
// fast and spares the database.
//
// TODO(T-20): rate limit this route (Vercel Firewall rule on /api/*, ADR-10). Until then the
// query length cap and the result limit in lib/geo/search are its only protection.

import { connection, type NextRequest } from 'next/server';

import { loadActiveConfig } from '@/lib/config';
import { parseSearchQuery } from '@/lib/geo/search';
import { getDb } from '@/lib/geo/queries/db';
import { errorResponse, LAYER_CACHE_HEADERS } from '@/lib/geo/queries/http';
import { searchPlacesAndLots } from '@/lib/geo/queries/search';
import { msg } from '@/lib/i18n/msg';

export async function GET(request: NextRequest): Promise<Response> {
  await connection();
  const parsed = parseSearchQuery(request.nextUrl.searchParams.get('q'));
  if (!parsed.ok) return errorResponse(400, parsed.error);

  try {
    const response = await searchPlacesAndLots(getDb(), parsed.q, loadActiveConfig().datasets);
    return Response.json(response, { headers: LAYER_CACHE_HEADERS });
  } catch (e) {
    console.error('/api/search: search query failed', e instanceof Error ? e.name : 'unknown error');
    return errorResponse(503, msg('search.unavailable'));
  }
}
