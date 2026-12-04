// What the interface shows for a failed API call (T-20): an edge 429 becomes a translatable key.
import { describe, expect, it } from 'vitest';

import { apiErrorMessage, RATE_LIMITED } from '@/lib/api/client';
import en from '@/messages/en.json';
import ms from '@/messages/ms.json';

describe('apiErrorMessage', () => {
  it('maps any 429 to api.rate_limited, whatever the body (Vercel Firewall answers with its own)', () => {
    expect(RATE_LIMITED).toEqual({ key: 'api.rate_limited' });
    for (const body of [null, 'Too Many Requests', { error: { key: 'search.unavailable' } }]) {
      expect(apiErrorMessage(429, body)).toEqual(RATE_LIMITED);
    }
  });

  it('has wording for the rate-limit message in both languages', () => {
    expect(en.api.rate_limited).toMatch(/\S/);
    expect(ms.api.rate_limited).toMatch(/\S/);
  });

  it("otherwise uses the route's own message key", () => {
    expect(apiErrorMessage(400, { error: { key: 'search.query.too_long', params: { max: 64 } } })).toEqual({
      key: 'search.query.too_long',
      params: { max: 64 },
    });
    expect(apiErrorMessage(413, { errors: [{ key: 'upload.too_large' }] })).toEqual({ key: 'upload.too_large' });
  });

  it('returns null when there is no message key', () => {
    for (const body of [null, 'oops', {}, { error: 'text' }, { errors: [] }]) expect(apiErrorMessage(500, body)).toBeNull();
  });
});
