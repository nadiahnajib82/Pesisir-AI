// AssessmentInput validation, canonical form and share links (T-14, ADR-08).
import { describe, expect, it } from 'vitest';

import {
  canonicalInput,
  decodeDraftParam,
  decodeShareParam,
  encodeShareParam,
  MAX_SHARE_PARAM_CHARS,
  parseAssessmentInput,
  stableStringify,
} from '@/lib/assessment/input';
import { MAX_VERTICES } from '@/lib/geo/upload/limits';
import type { AssessmentInput } from '@/types';

const site: AssessmentInput = {
  state: ' Negeri Demo ',
  district: 'Daerah Demo Timur',
  site: { type: 'Polygon', coordinates: [[[105.00361644, 6.4996367], [105.0054245, 6.4996367], [105.0054245, 6.4976474], [105.00361644, 6.4996367]]] },
  developmentType: 'tourism',
  activities: ['dredging', 'coastal_engineering_works', 'dredging'],
  notes: 'call the owner on Monday',
};

describe('parseAssessmentInput', () => {
  it('returns the canonical form: trimmed, rounded, sorted activities, no notes', () => {
    const r = parseAssessmentInput(site);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.input).not.toHaveProperty('notes');
    expect(r.input.state).toBe('Negeri Demo');
    expect(r.input.activities).toEqual(['coastal_engineering_works', 'dredging']);
    expect(r.input.site!.coordinates[0]![0]).toEqual([105.003616, 6.499637]);
  });

  it('refuses unknown keys, at the top level and in the site (T-20)', () => {
    const unknown = { ok: false, errors: [{ key: 'api.request.unknown_fields' }] };
    expect(parseAssessmentInput({ ...site, $comment: 'x', isAdmin: true })).toEqual(unknown);
    expect(parseAssessmentInput({ ...site, site: { ...site.site, crs: 'EPSG:3857' } })).toEqual(unknown);
  });

  it('refuses a body without a location', () => {
    expect(parseAssessmentInput({ state: 'A', district: 'B' })).toEqual({ ok: false, errors: [{ key: 'assessment.input.no_location' }] });
  });

  it('refuses malformed input with a message key, not an English string', () => {
    for (const bad of [null, 'text', { state: '', district: 'B', point: [1, 2] }, { ...site, developmentType: 'casino' }, { ...site, activities: ['Not An Id'] }]) {
      expect(parseAssessmentInput(bad)).toEqual({ ok: false, errors: [{ key: 'assessment.input.invalid' }] });
    }
  });

  it('refuses a polygon over the vertex limit', () => {
    const ring = Array.from({ length: MAX_VERTICES + 1 }, (_, i) => [100 + i * 1e-5, 5] as [number, number]);
    const r = parseAssessmentInput({ state: 'A', district: 'B', site: { type: 'Polygon', coordinates: [ring] } });
    expect(r).toEqual({ ok: false, errors: [{ key: 'assessment.input.too_many_vertices', params: { max: MAX_VERTICES } }] });
  });
});

describe('share links', () => {
  it('round-trip to the same canonical input, without notes', () => {
    const encoded = encodeShareParam(site);
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    expect(encoded.param).toMatch(/^[A-Za-z0-9_-]+$/);
    const decoded = decodeShareParam(encoded.param);
    expect(decoded).toEqual({ ok: true, input: canonicalInput(site) });
    expect(JSON.stringify(decoded)).not.toContain('Monday');
  });

  it('carry non-ASCII names intact', () => {
    const input = { ...site, district: 'Daerah Pantai — Tanjung' };
    const encoded = encodeShareParam(input);
    expect(encoded.ok && decodeShareParam(encoded.param)).toMatchObject({ ok: true, input: { district: 'Daerah Pantai — Tanjung' } });
  });

  it('refuse inputs too large for a link, pointing to saving instead', () => {
    const ring = Array.from({ length: 2000 }, (_, i) => [100 + i * 1e-4, 5 + (i % 7) * 1e-4] as [number, number]);
    const r = encodeShareParam({ state: 'A', district: 'B', site: { type: 'Polygon', coordinates: [ring] } });
    expect(r).toEqual({ ok: false, error: { key: 'assessment.share.too_long', params: { max: MAX_SHARE_PARAM_CHARS } } });
  });

  it('reject missing, damaged and oversized parameters', () => {
    expect(decodeShareParam(null)).toEqual({ ok: false, errors: [{ key: 'assessment.share.missing' }] });
    expect(decodeShareParam('***')).toEqual({ ok: false, errors: [{ key: 'assessment.share.invalid' }] });
    expect(decodeShareParam(btoa('not json'))).toEqual({ ok: false, errors: [{ key: 'assessment.share.invalid' }] });
    expect(decodeShareParam('a'.repeat(MAX_SHARE_PARAM_CHARS + 1)).ok).toBe(false);
  });
});

describe('stableStringify', () => {
  it('serialises equal objects identically whatever the key order', () => {
    expect(stableStringify({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: 3 } })).toBe(stableStringify({ a: { c: 3, d: [2, { x: 2, y: 1 }] }, b: 1 }));
    expect(stableStringify({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});

describe('form drafts (T-17)', () => {
  it('reads a link with only a state and district: the form adds the site', () => {
    const draft = encodeShareParam({ state: 'Negeri Demo', district: 'Daerah Demo Timur' });
    expect(draft.ok && decodeDraftParam(draft.param)).toEqual({ state: 'Negeri Demo', district: 'Daerah Demo Timur' });
  });

  it('reads back the full inputs of a result being edited', () => {
    const full = encodeShareParam(site);
    expect(full.ok && decodeDraftParam(full.param)).toEqual(canonicalInput(site));
  });

  it('ignores unreadable or unexpected drafts instead of failing the form', () => {
    expect(decodeDraftParam(null)).toBeNull();
    expect(decodeDraftParam('***')).toBeNull();
    expect(decodeDraftParam(btoa(JSON.stringify({ state: 'X', result: { id: 'forged' } })).replace(/=+$/, ''))).toBeNull();
  });
});
