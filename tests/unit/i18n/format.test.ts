// Rendering interface keys and engine Msg values (T-17).
import { describe, expect, it } from 'vitest';

import { CONFIG_TEXT_KEY as CONFIG_KEY_FROM_CONFIG, configText } from '@/lib/config/common';
import { CONFIG_TEXT_KEY, flattenMessages, placeholders, renderMsg, translate, translator } from '@/lib/i18n/format';

const cat = {
  'a.hello': 'Hello {name}',
  'a.reason': 'No score: {reason|r}.',
  'r.missing': 'data missing',
  'a.count': '{n} items',
};

describe('flattenMessages', () => {
  it('turns nested JSON into dotted keys', () => {
    expect(flattenMessages({ ui: { nav: { home: 'Home' } }, x: 'y' })).toEqual({ 'ui.nav.home': 'Home', x: 'y' });
  });
});

describe('translate', () => {
  it('fills params and looks up enum values under a prefix', () => {
    expect(translate(cat, 'en', 'a.reason', { reason: 'missing' })).toBe('No score: data missing.');
    expect(translate(cat, 'en', 'a.reason', { reason: 'other' })).toBe('No score: other.');
  });

  it('takes {name} from the bilingual en/ms params for the active locale', () => {
    expect(translate(cat, 'en', 'a.hello', { en: 'Erosion', ms: 'Hakisan' })).toBe('Hello Erosion');
    expect(translate(cat, 'ms', 'a.hello', { en: 'Erosion', ms: 'Hakisan' })).toBe('Hello Hakisan');
  });

  it('formats numbers for the locale', () => {
    expect(translate(cat, 'en', 'a.count', { n: 12500 })).toBe('12,500 items');
  });

  it('shows a missing key or param instead of hiding it', () => {
    expect(translate(cat, 'en', 'nope')).toBe('nope');
    expect(translate(cat, 'en', 'a.hello')).toBe('Hello {name}');
  });

  it('lists placeholders', () => {
    expect(placeholders('{a} and {b|x.y}')).toEqual(['a', 'b|x.y']);
  });
});

describe('renderMsg', () => {
  it('renders config wording in the active language', () => {
    const m = configText({ en: 'Coastal setback', ms: 'Anjakan pantai' });
    expect(renderMsg(cat, 'en', m)).toBe('Coastal setback');
    expect(renderMsg(cat, 'ms', m)).toBe('Anjakan pantai');
  });

  it('uses the same config key as lib/config', () => {
    expect(CONFIG_TEXT_KEY).toBe(CONFIG_KEY_FROM_CONFIG);
  });

  it('binds a translator', () => {
    const t = translator(cat, 'ms');
    expect(t.locale).toBe('ms');
    expect(t.msg({ key: 'a.hello', params: { en: 'x', ms: 'y' } })).toBe('Hello y');
  });
});
