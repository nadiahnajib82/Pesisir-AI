// Locale routing helpers (T-17).
import { describe, expect, it } from 'vitest';

import { defaultLocale, isLocale, localeOfPath, localePath, stripLocale, switchLocalePath } from '@/lib/i18n/locales';

describe('locale paths', () => {
  it('switches the language and keeps the page', () => {
    expect(switchLocalePath('/en/results/scorecard', 'ms')).toBe('/ms/results/scorecard');
    expect(switchLocalePath('/ms', 'en')).toBe('/en');
    expect(switchLocalePath('/ms/', 'en')).toBe('/en/');
  });

  it('adds a prefix to paths without one', () => {
    expect(switchLocalePath('/', 'ms')).toBe('/ms');
    expect(switchLocalePath('/results', 'ms')).toBe('/ms/results');
    expect(switchLocalePath('/english-page', 'ms')).toBe('/ms/english-page');
  });

  it('reads and strips the prefix', () => {
    expect(localeOfPath('/ms/data')).toBe('ms');
    expect(localeOfPath('/fr/data')).toBeNull();
    expect(localeOfPath('/msx')).toBeNull();
    expect(stripLocale('/ms/results/checklist')).toBe('/results/checklist');
    expect(stripLocale('/en')).toBe('/');
    expect(stripLocale('/data')).toBe('/data');
    expect(localePath('ms', '/')).toBe('/ms');
    expect(localePath('en', '/data')).toBe('/en/data');
  });

  it('defaults from NEXT_PUBLIC_DEFAULT_LOCALE, falling back to English', () => {
    expect(defaultLocale('ms')).toBe('ms');
    expect(defaultLocale(' MS ')).toBe('ms');
    expect(defaultLocale('fr')).toBe('en');
    expect(defaultLocale(undefined)).toBe('en');
    expect(isLocale('en')).toBe(true);
    expect(isLocale('EN')).toBe(false);
  });
});
