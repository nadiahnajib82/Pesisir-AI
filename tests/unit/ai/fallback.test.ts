// Template explanation (T-16): complete without AI, in English and Bahasa Melayu, built from the
// finished result only, and unknown stays unknown.
import { describe, expect, it } from 'vitest';

import { buildFallback, FALLBACK_MESSAGE_KEYS, renderFallback, type FallbackExplanation } from '@/lib/ai/fallback';
import { flattenMessages } from '@/lib/i18n/format';
import { getTranslator } from '@/lib/i18n/catalogues';
import { LOCALES } from '@/lib/i18n/locales';
import en from '@/messages/en.json';
import ms from '@/messages/ms.json';
import type { AssessmentResult, Msg } from '@/types';
import { demoSiteAResult } from '../../support/demo-result';

const result = demoSiteAResult();
const render = (f: FallbackExplanation, locale: 'en' | 'ms') => renderFallback(f, getTranslator(locale).msg).join('\n');
const keys = (f: FallbackExplanation): string[] => f.sections.flatMap((s) => s.lines.map((m: Msg) => m.key));

describe('template wording', () => {
  it('exists in both catalogues for every key the templates use', () => {
    const EN = flattenMessages(en);
    const MS = flattenMessages(ms);
    for (const k of Object.values(FALLBACK_MESSAGE_KEYS)) {
      expect(EN[k], k).toBeTruthy();
      expect(MS[k], k).toBeTruthy();
    }
    for (const s of ['published', 'calculated']) expect(EN[`ai.fallback.vulnerability.source.${s}`]).toBeTruthy();
  });
});

describe.each(LOCALES)('Demo Site A template explanation in %s', (locale) => {
  const text = render(buildFallback(result), locale);

  it('renders every sentence: no raw key and no unfilled placeholder', () => {
    expect(text).not.toMatch(/\bai\.fallback\./);
    expect(text).not.toMatch(/\{[A-Za-z0-9_|.]+\}/);
  });

  it('quotes the DSI and coverage as the scorecard shows them', () => {
    expect(text).toContain('56.7%');
    expect(text).toContain('78.9%');
    expect(text).toContain('2.84');
  });
});

describe('language follows the reader (acceptance criterion)', () => {
  it('is in Bahasa Melayu with BM selected and in English otherwise', () => {
    const f = buildFallback(result);
    const enText = render(f, 'en');
    const msText = render(f, 'ms');
    expect(enText).toContain('Development Suitability Index (DSI)');
    expect(enText).toContain('No verified prohibition applies.');
    expect(msText).toContain('Indeks Kesesuaian Pembangunan (DSI)');
    expect(msText).toContain('Tiada larangan disahkan yang terpakai.');
    expect(msText).toContain('Ini hanya penerangan saringan.');
    expect(msText).not.toContain('Development Suitability Index');
  });
});

describe('unknown stays unknown', () => {
  it('says there is no DSI, never 0%, when nothing could be scored', () => {
    const r: AssessmentResult = structuredClone(result);
    r.dsi!.value = { kind: 'insufficient_information' };
    const k = keys(buildFallback(r));
    expect(k).toContain(FALLBACK_MESSAGE_KEYS.dsiInsufficient);
    expect(k).not.toContain(FALLBACK_MESSAGE_KEYS.dsiScore);
    expect(render(buildFallback(r), 'en')).toContain('This is not a score of 0%.');
  });

  it('lists criteria without information, and names a missing vulnerability index as unknown', () => {
    const r: AssessmentResult = structuredClone(result);
    r.vulnerability.index = null;
    const text = render(buildFallback(r), 'en');
    expect(text).toContain('Insufficient information');
    expect(text).toContain('could not be worked out from the available data');
    expect(text).not.toContain('Coastal vulnerability index:');
  });

  it('counts unresolved rules and never calls the site clear of them', () => {
    const text = render(buildFallback(result), 'en');
    expect(text).toMatch(/Rules that could not be decided because data is missing: \d+\./);
  });

  it('explains a Module 1 only result without inventing a suitability outcome', () => {
    const r: AssessmentResult = { ...structuredClone(result), dsi: undefined, compliance: undefined, outcome: undefined };
    const f = buildFallback(r);
    expect(f.sections.map((s) => s.id)).not.toContain('suitability');
    expect(keys(f)).toContain(FALLBACK_MESSAGE_KEYS.outcomeNotRun);
  });
});

describe('labels', () => {
  it('flags demo data and always says it is a screening explanation only', () => {
    const k = keys(buildFallback(result));
    expect(k).toContain(FALLBACK_MESSAGE_KEYS.demo);
    expect(k.at(-1)).toBe(FALLBACK_MESSAGE_KEYS.screeningOnly);
    const verified: AssessmentResult = { ...structuredClone(result), provenance: { ...result.provenance, isDemo: false } };
    expect(keys(buildFallback(verified))).not.toContain(FALLBACK_MESSAGE_KEYS.demo);
  });

  it('gives sentences without closing punctuation a full stop', () => {
    const f: FallbackExplanation = { sections: [{ id: 'notes', lines: [{ key: 'config.text', params: { en: 'Review the layout', ms: 'Semak susun atur' } }] }] };
    expect(renderFallback(f, getTranslator('en').msg)).toEqual(['Review the layout.']);
  });
});
