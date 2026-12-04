// POST /api/upload (T-7): multipart in, site polygon or message keys out, size-capped.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { POST } from '@/app/api/upload/route';
import { MAX_REQUEST_BYTES, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, parseBoundaryUpload } from '@/lib/geo/upload';

const FIXTURES = join(import.meta.dirname, '../../fixtures/upload');

function post(form: FormData | BodyInit, headers: Record<string, string> = {}): Promise<Response> {
  return POST(new Request('http://localhost/api/upload', { method: 'POST', body: form, headers }));
}

const formWith = (...files: File[]) => {
  const form = new FormData();
  for (const f of files) form.append('file', f);
  return form;
};

describe('POST /api/upload', () => {
  it('returns the same site polygon the parser gives, not cached', async () => {
    const bytes = readFileSync(join(FIXTURES, 'demo-site-a.kml'));
    const res = await post(formWith(new File([bytes], 'demo-site-a.kml')));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const direct = await parseBoundaryUpload({ name: 'demo-site-a.kml', bytes: new Uint8Array(bytes) });
    expect(direct.ok).toBe(true);
    if (direct.ok) expect(await res.json()).toEqual({ site: direct.site, format: 'kml', sourceCrs: 'EPSG:4326' });
  });

  it('answers 422 with the parser’s message keys for a bad file', async () => {
    const res = await post(formWith(new File(['hello'], 'notes.txt')));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ key: 'upload.unsupported_type' }] });
  });

  it('answers 400 when there is no file, several files, or no multipart body', async () => {
    expect(await (await post(new FormData())).json()).toEqual({ errors: [{ key: 'upload.file.missing' }] });
    const form = new FormData();
    form.append('file', 'just text');
    expect((await post(form)).status).toBe(400);
    const two = await post(formWith(new File(['{}'], 'a.geojson'), new File(['{}'], 'b.geojson')));
    expect(two.status).toBe(400);
    expect(await two.json()).toEqual({ errors: [{ key: 'upload.file.multiple', params: { count: 2 } }] });
    const json = await post(JSON.stringify({ type: 'Polygon' }), { 'content-type': 'application/json' });
    expect(json.status).toBe(400);
  });

  it('answers 413 for a file over the cap, and for a body over the request limit whatever its headers say', async () => {
    const tooLarge = { errors: [{ key: 'upload.too_large', params: { maxMb: MAX_UPLOAD_MB } }] };
    const big = await post(formWith(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.geojson')));
    expect(big.status).toBe(413);
    expect(await big.json()).toEqual(tooLarge);

    const declared = await post(new FormData(), { 'content-length': String(MAX_REQUEST_BYTES + 1) });
    expect(declared.status).toBe(413);

    // A streamed body with no Content-Length is still cut off at the limit.
    const huge = new Uint8Array(MAX_REQUEST_BYTES + 1);
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(huge);
        c.close();
      },
    });
    const streamed = await POST(
      new Request('http://localhost/api/upload', {
        method: 'POST',
        body: stream,
        headers: { 'content-type': 'multipart/form-data; boundary=x' },
        duplex: 'half',
      } as RequestInit),
    );
    expect(streamed.status).toBe(413);
  });

  it('refuses form fields other than `file` and any query parameter (T-20)', async () => {
    const bytes = readFileSync(join(FIXTURES, 'demo-site-a.kml'));
    const form = formWith(new File([bytes], 'demo-site-a.kml'));
    form.append('notes', 'my name and phone number');
    const extra = await post(form);
    expect(extra.status).toBe(400);
    expect(await extra.json()).toEqual({ errors: [{ key: 'api.request.unknown_fields' }] });

    const query = await POST(
      new Request('http://localhost/api/upload?debug=1', { method: 'POST', body: formWith(new File([bytes], 'demo-site-a.kml')) }),
    );
    expect(query.status).toBe(400);
    expect(await query.json()).toEqual({ errors: [{ key: 'api.query.invalid' }] });
  });
});
