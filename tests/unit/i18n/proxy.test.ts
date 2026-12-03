// Language routing proxy (T-17).
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

const req = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, 'http://localhost'), cookie ? { headers: { cookie } } : undefined);

afterEach(() => vi.unstubAllEnvs());

describe('proxy', () => {
  it('leaves locale-prefixed paths alone', () => {
    expect(proxy(req('/ms/results'))).toBeUndefined();
  });

  it('redirects to the remembered language, keeping path and query', () => {
    const res = proxy(req('/results/scorecard?site=abc', 'pesisir-locale=ms'));
    expect(res?.status).toBe(307);
    expect(res?.headers.get('location')).toBe('http://localhost/ms/results/scorecard?site=abc');
  });

  it('falls back to NEXT_PUBLIC_DEFAULT_LOCALE, then English', () => {
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_LOCALE', 'ms');
    expect(proxy(req('/'))?.headers.get('location')).toBe('http://localhost/ms');
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_LOCALE', '');
    expect(proxy(req('/data', 'pesisir-locale=fr'))?.headers.get('location')).toBe('http://localhost/en/data');
  });
});
