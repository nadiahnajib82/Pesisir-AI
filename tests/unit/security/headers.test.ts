// Security headers (T-20): a CSP that lets MapLibre run and blocks everything else.
import { describe, expect, it } from 'vitest';

import { contentSecurityPolicy, securityHeaders } from '@/lib/security/headers';

const directives = (csp: string) => Object.fromEntries(csp.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));

describe('contentSecurityPolicy', () => {
  const prod = directives(contentSecurityPolicy({ isDev: false, isPreview: false }));

  it('allows what MapLibre needs: blob workers, data/blob images, our own API', () => {
    expect(prod['worker-src']).toEqual(["'self'", 'blob:']);
    expect(prod['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(prod['connect-src']).toEqual(["'self'"]);
  });

  it('blocks framing, plugins and outside scripts in production', () => {
    expect(prod['frame-ancestors']).toEqual(["'none'"]);
    expect(prod['object-src']).toEqual(["'none'"]);
    expect(prod['script-src']).toEqual(["'self'", "'unsafe-inline'"]);
    expect(prod['upgrade-insecure-requests']).toEqual([]);
  });

  it("adds 'unsafe-eval' only in development and vercel.live only on previews", () => {
    expect(directives(contentSecurityPolicy({ isDev: true, isPreview: false }))['script-src']).toContain("'unsafe-eval'");
    const preview = directives(contentSecurityPolicy({ isDev: false, isPreview: true }));
    expect(preview['script-src']).toContain('https://vercel.live');
    expect(preview['frame-src']).toEqual(['https://vercel.live']);
    expect(prod['frame-src']).toEqual(["'none'"]);
    expect(JSON.stringify(prod)).not.toContain('vercel.live');
  });
});

describe('securityHeaders', () => {
  it('sets the standard headers', () => {
    const map = Object.fromEntries(securityHeaders({ isDev: false, isPreview: false }).map((h) => [h.key, h.value]));
    expect(map['X-Content-Type-Options']).toBe('nosniff');
    expect(map['X-Frame-Options']).toBe('DENY');
    expect(map['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(map['Permissions-Policy']).toContain('camera=()');
    expect(map['Content-Security-Policy']).toContain("default-src 'self'");
  });
});
