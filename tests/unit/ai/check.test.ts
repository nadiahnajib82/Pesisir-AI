// The AI output check (T-16): invented numbers are rejected, number formats are normalised
// first (decimal commas, trailing zeros, rounding, thousands separators), counting words pass.
import { describe, expect, it } from 'vitest';

import { allowedNumbers, checkExplanation, MAX_EXPLANATION_CHARS, readings } from '@/lib/ai/check';

const payload = {
  suitability: { dsiPercent: 56.7, coveragePercent: 78.9, criteriaCountByOutcome: { does_not_meet: 1, conditional: 3 } },
  coastalVulnerability: { index: 2.84 },
  rules: { findings: [{ rule: 'No building within 60 m of the shoreline', source: 'Garis Panduan 2019, s. 4.2' }] },
  area: 1234.5,
};

const ok = (text: string) => expect(checkExplanation(text, payload)).toEqual({ ok: true });
const rejected = (text: string, reason = 'invented_number') => expect(checkExplanation(text, payload)).toMatchObject({ ok: false, reason });

describe('readings', () => {
  it('reads one separator as a decimal mark, and as thousands when three digits follow', () => {
    expect(readings('56.7')).toEqual([{ value: 56.7, decimals: 1 }]);
    expect(readings('56,7')).toEqual([{ value: 56.7, decimals: 1 }]);
    expect(readings('1,234').map((r) => r.value)).toEqual([1.234, 1234]);
  });

  it('reads mixed separators with the last one as the decimal mark', () => {
    expect(readings('1,234.5')).toEqual([{ value: 1234.5, decimals: 1 }]);
    expect(readings('1.234,5')).toEqual([{ value: 1234.5, decimals: 1 }]);
    expect(readings('1,234,567')).toEqual([{ value: 1234567, decimals: 0 }]);
  });

  it('reads a date-like token as its parts', () => {
    expect(readings('4.12.2026').map((r) => r.value)).toEqual([4, 12, 2026]);
  });
});

describe('allowedNumbers', () => {
  it('collects number values and the numbers inside texts', () => {
    const allowed = allowedNumbers(payload);
    for (const n of [56.7, 78.9, 1, 3, 2.84, 60, 2019, 4.2, 1234.5]) expect(allowed).toContain(n);
  });
});

describe('checkExplanation', () => {
  it('accepts numbers that are in the payload, written the English way', () => {
    ok('The DSI is 56.7% with 78.9% coverage. One criterion does not meet the requirements and 3 are conditional.');
  });

  it('accepts a Bahasa Melayu reply with decimal commas (acceptance criterion)', () => {
    ok('DSI ialah 56,7% dengan liputan maklumat 78,9%. Indeks kerentanan pantai ialah 2,84.');
  });

  it('accepts trailing zeros, rounding to fewer places and thousands separators', () => {
    ok('A DSI of 56.70%, roughly 57%, and an index of about 2.8. The area is 1,234.5 or 1.234,5.');
  });

  it('rejects a number that is not in the payload (acceptance criterion)', () => {
    rejected('The DSI is 63.2%, which is good.');
    rejected('Coverage is 80%.');
    rejected('The site would score 100 after mitigation.');
  });

  it('does not let a rounding stand in for a different value', () => {
    rejected('The DSI is 56.8%.');
    rejected('Coverage is 78.95%.');
  });

  it('checks every part of a date-like token', () => {
    ok('See section 4.2 of the 2019 guideline.');
    rejected('Data dated 4.12.2026.');
  });

  it('allows small counting words but rejects larger spelled-out numbers', () => {
    ok('Two rules are unresolved and one criterion does not meet. Tiga kriteria bersyarat, sepuluh disemak.');
    rejected('Fifty-seven percent of the weight was assessed.', 'number_word');
    rejected('Lima puluh tujuh peratus dinilai.', 'number_word');
  });

  it('rejects quantifiers that imply a calculation', () => {
    rejected('Coverage is about half of the weight.', 'number_word');
    rejected('The setback would need to be twice as wide.', 'number_word');
    rejected('Separuh daripada kriteria dinilai.', 'number_word');
  });

  it('rejects digits from other scripts, which cannot be checked', () => {
    rejected('The DSI is \u0665\u0666.\u0667%.', 'other_digits');
    rejected('Coverage is \uFF17\uFF18.\uFF19%.', 'other_digits');
  });

  it('requires a demo or draft note when the payload uses demo data', () => {
    const demo = { ...payload, usesDemoOrDraftData: true };
    expect(checkExplanation('The DSI is 56.7%.', demo)).toMatchObject({ ok: false, reason: 'missing_demo_note' });
    expect(checkExplanation('The DSI is 56.7%. These results use demo data.', demo)).toEqual({ ok: true });
    expect(checkExplanation('DSI ialah 56,7%. Keputusan ini menggunakan data draf.', demo)).toEqual({ ok: true });
    expect(checkExplanation('The DSI is 56.7%.', { ...payload, usesDemoOrDraftData: false })).toEqual({ ok: true });
  });

  it('rejects replies that state or predict approval, in English and Bahasa Melayu', () => {
    rejected('With these results the development will be approved.', 'implies_approval');
    rejected('The project is likely to be approved.', 'implies_approval');
    rejected('Pembangunan ini akan diluluskan.', 'implies_approval');
    ok('This is a screening result only and does not mean the development is approved.');
    ok('Keputusan saringan ini tidak bermakna pembangunan akan diluluskan.');
    rejected('There is no doubt the development is approved.', 'implies_approval');
    rejected('This is not a guarantee, but the project will be approved.', 'implies_approval');
    rejected('The development is permitted under the zoning.', 'implies_approval');
    rejected('The proposal can be granted.', 'implies_approval');
    rejected('Projek ini akan dibenarkan oleh pihak berkuasa.', 'implies_approval');
    rejected('Permohonan ini pasti lulus.', 'implies_approval');
    ok('Pembangunan ini tidak akan dibenarkan tanpa kajian.');
  });

  it('does not reject harmless wording that only looks like approval or a quantifier', () => {
    ok('Planning approval is likely required before any works start.');
    ok('Under the rule, an exemption could be granted by the authority.');
    ok('Building is permitted only with consent from the authority.');
    ok('Please double-check the site boundary with the local authority.');
  });

  it('rejects empty and overlong replies', () => {
    rejected('   ', 'empty');
    rejected('a'.repeat(MAX_EXPLANATION_CHARS + 1), 'too_long');
  });
});
