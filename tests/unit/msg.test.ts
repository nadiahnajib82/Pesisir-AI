import { describe, expect, it } from 'vitest';
import { msg } from '@/lib/i18n/msg';

describe('msg', () => {
  it('builds a key-only message', () => {
    expect(msg('geo.layer.unavailable')).toEqual({ key: 'geo.layer.unavailable' });
  });

  it('keeps params for interpolation', () => {
    expect(msg('dsi.coverage', { pct: 78.9 })).toEqual({ key: 'dsi.coverage', params: { pct: 78.9 } });
  });

  it('rejects English sentences passed as keys', () => {
    expect(() => msg('Hazard layer not loaded')).toThrow(/Invalid message key/);
    expect(() => msg('')).toThrow(/Invalid message key/);
  });
});
