// Strict query-string validation shared by the API routes (T-20).
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { MAX_QUERY_CHARS, MAX_QUERY_VALUE_CHARS, NO_QUERY, parseQuery } from '@/lib/api/query';
import { msg } from '@/lib/i18n/msg';

const params = (q: string) => new URLSearchParams(q);
const INVALID = { ok: false, error: { key: 'api.query.invalid' } };

describe('parseQuery', () => {
  it('accepts the declared parameters', () => {
    const schema = z.strictObject({ q: z.string(), bbox: z.string().optional() });
    expect(parseQuery(params('q=pekan'), schema)).toEqual({ ok: true, value: { q: 'pekan' } });
    expect(parseQuery(params('q=a&bbox=1,2,3,4'), schema)).toEqual({ ok: true, value: { q: 'a', bbox: '1,2,3,4' } });
  });

  it('refuses unknown parameters', () => {
    expect(parseQuery(params('q=a&extra=1'), z.strictObject({ q: z.string() }))).toEqual(INVALID);
    expect(parseQuery(params('anything=1'), NO_QUERY)).toEqual(INVALID);
    expect(parseQuery(params(''), NO_QUERY)).toEqual({ ok: true, value: {} });
  });

  it("ignores Vercel's own preview parameters (share links, protection bypass)", () => {
    const schema = z.strictObject({ q: z.string() });
    expect(parseQuery(params('q=a&_vercel_share=abc&x-vercel-protection-bypass=s&x-vercel-set-bypass-cookie=true'), schema)).toEqual({
      ok: true,
      value: { q: 'a' },
    });
    expect(parseQuery(params('_vercel_share=abc'), NO_QUERY)).toEqual({ ok: true, value: {} });
  });

  it('refuses look-alike names, so they cannot be used to get past the CDN cache', () => {
    for (const q of ['_vercelX=1', '_vercel_share2=1', 'x-vercel-anything=1']) expect(parseQuery(params(q), NO_QUERY), q).toEqual(INVALID);
  });

  it('refuses a parameter given twice', () => {
    expect(parseQuery(params('q=a&q=b'), z.strictObject({ q: z.string() }))).toEqual(INVALID);
  });

  it('refuses over-long values and query strings', () => {
    const schema = z.strictObject({ q: z.string().optional(), r: z.string().optional() });
    expect(parseQuery(params(`q=${'x'.repeat(MAX_QUERY_VALUE_CHARS + 1)}`), schema)).toEqual(INVALID);
    // Five values that are each short enough, but too long together.
    const keys = ['a', 'b', 'c', 'd', 'e'] as const;
    const value = 'x'.repeat(Math.min(MAX_QUERY_VALUE_CHARS, Math.ceil(MAX_QUERY_CHARS / keys.length)));
    const many = z.strictObject(Object.fromEntries(keys.map((k) => [k, z.string()])));
    expect(parseQuery(params(keys.map((k) => `${k}=${value}`).join('&')), many)).toEqual(INVALID);
  });

  it('lets the route map its own schema errors, but never an unknown-key error', () => {
    const schema = z.strictObject({ q: z.string().min(2) });
    const mapped = msg('search.query.too_short', { min: 2 });
    expect(parseQuery(params('q=a'), schema, () => mapped)).toEqual({ ok: false, error: mapped });
    expect(parseQuery(params('q=a'), schema)).toEqual(INVALID);
    expect(parseQuery(params('q=ab&z=1'), schema, () => mapped)).toEqual(INVALID);
  });

  it('lets a route widen the caps for one long parameter (the share link), and still enforces them', () => {
    const schema = z.strictObject({ a: z.string() });
    const long = 'x'.repeat(5000);
    expect(parseQuery(params(`a=${long}`), schema)).toEqual(INVALID);
    expect(parseQuery(params(`a=${long}`), schema, undefined, { maxValueChars: 8000, maxQueryChars: 8016 })).toEqual({ ok: true, value: { a: long } });
    expect(parseQuery(params(`a=${'x'.repeat(8001)}`), schema, undefined, { maxValueChars: 8000, maxQueryChars: 8016 })).toEqual(INVALID);
    // Widened caps never let unknown parameters through.
    expect(parseQuery(params('a=1&x=2'), schema, undefined, { maxValueChars: 8000, maxQueryChars: 8016 })).toEqual(INVALID);
  });
});
