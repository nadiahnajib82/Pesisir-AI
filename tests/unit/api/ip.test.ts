// Caller IP for per-IP limits (T-20): read from Vercel's headers, stored only as a salted hash.
import { describe, expect, it } from 'vitest';

import { clientIp, hashClientIp } from '@/lib/api/ip';

describe('clientIp', () => {
  it("takes the first x-forwarded-for address, else x-real-ip, else null", () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }))).toBe('203.0.113.9');
    expect(clientIp(new Headers({ 'x-real-ip': ' 198.51.100.4 ' }))).toBe('198.51.100.4');
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe('hashClientIp', () => {
  it('gives a scope the ai_usage table accepts, without the address in it', () => {
    const scope = hashClientIp('203.0.113.9', 'salt');
    expect(scope).toMatch(/^ip:[0-9a-f]{64}$/);
    expect(scope).not.toContain('203');
  });

  it('is stable for one IP and salt, and differs by IP and by salt', () => {
    expect(hashClientIp('203.0.113.9', 's')).toBe(hashClientIp('203.0.113.9', 's'));
    expect(hashClientIp('203.0.113.9', 's')).not.toBe(hashClientIp('203.0.113.10', 's'));
    expect(hashClientIp('203.0.113.9', 's')).not.toBe(hashClientIp('203.0.113.9', 't'));
  });

  it('puts callers without an IP in one shared bucket, never an unlimited one', () => {
    expect(hashClientIp(null, 's')).toBe(hashClientIp(null, 's'));
    expect(hashClientIp(null, 's')).toMatch(/^ip:[0-9a-f]{64}$/);
  });
});
