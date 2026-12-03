// The message catalogues, flattened for lookup (T-17). Server only: a page passes just the
// active locale's catalogue to the browser (components/i18n/I18nProvider), never both.

import 'server-only';

import en from '@/messages/en.json';
import ms from '@/messages/ms.json';
import { flattenMessages, translator, type Catalogue, type Translator } from './format';
import type { Locale } from './locales';

const CATALOGUES: Record<Locale, Catalogue> = {
  en: Object.freeze(flattenMessages(en)),
  ms: Object.freeze(flattenMessages(ms)),
};

export function getCatalogue(locale: Locale): Catalogue {
  return CATALOGUES[locale];
}

/** A translator for Server Components: `const t = getTranslator(locale); t('ui.nav.home')`. */
export function getTranslator(locale: Locale): Translator {
  return translator(CATALOGUES[locale], locale);
}
