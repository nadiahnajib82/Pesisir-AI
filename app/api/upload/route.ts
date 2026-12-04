// POST /api/upload — site boundary upload (T-7). multipart/form-data with one `file` field
// (GeoJSON, KML or zipped shapefile). Answers `{ site, format, sourceCrs }`, where `site` is the
// EPSG:4326 polygon to use exactly like a drawn one (`AssessmentInput.site`), or
// `{ errors: Msg[] }` with message keys for the interface.
//
// The file is read into memory, parsed and dropped: nothing is written to disk or the database.
//
// Protection (T-20): the Vercel Firewall rate limit on /api/* (docs/api-protection.md), no query
// parameters and no form field but `file` accepted, the body size cap below and the vertex limit
// in lib/geo/upload.

import type { Msg } from '@/types';
import { withRoute } from '@/lib/api/log';
import { NO_QUERY, parseQuery } from '@/lib/api/query';
import { msg } from '@/lib/i18n/msg';
import { MAX_REQUEST_BYTES, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, parseBoundaryUpload } from '@/lib/geo/upload';

const NO_STORE = { 'Cache-Control': 'no-store' };

function errors(status: number, list: Msg[]): Response {
  return Response.json({ errors: list }, { status, headers: NO_STORE });
}

const tooLarge = () => errors(413, [msg('upload.too_large', { maxMb: MAX_UPLOAD_MB })]);

/** The request body, or null once it passes `limit` bytes (whatever Content-Length claims). */
async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    body.set(c, at);
    at += c.byteLength;
  }
  return body;
}

export const POST = withRoute('/api/upload', async (request: Request): Promise<Response> => {
  const query = parseQuery(new URL(request.url).searchParams, NO_QUERY);
  if (!query.ok) return errors(400, [query.error]);

  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_REQUEST_BYTES) return tooLarge();

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) return errors(400, [msg('upload.file.missing')]);

  const body = await readCapped(request, MAX_REQUEST_BYTES);
  if (body === null) return tooLarge();

  let form: FormData;
  try {
    form = await new Response(body as BodyInit, { headers: { 'content-type': contentType } }).formData();
  } catch {
    return errors(400, [msg('upload.file.missing')]);
  }

  if ([...form.keys()].some((k) => k !== 'file')) return errors(400, [msg('api.request.unknown_fields')]);
  const files = form.getAll('file').filter((f): f is File => typeof f !== 'string');
  if (files.length === 0) return errors(400, [msg('upload.file.missing')]);
  if (files.length > 1) return errors(400, [msg('upload.file.multiple', { count: files.length })]);
  const file = files[0]!;
  if (file.size > MAX_UPLOAD_BYTES) return tooLarge();

  const result = await parseBoundaryUpload({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  if (!result.ok) return errors(422, result.errors);
  return Response.json({ site: result.site, format: result.format, sourceCrs: result.sourceCrs }, { headers: NO_STORE });
});
