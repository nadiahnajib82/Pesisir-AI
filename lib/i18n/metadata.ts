// Page titles in the active language (T-17). Server only.

import 'server-only';

import { getTranslator } from './catalogues';
import { localeParam } from './page';

/** `generateMetadata` for a page whose title is the catalogue key `titleKey`. */
export function pageMetadata(titleKey: string) {
  return async ({ params }: { params: Promise<{ locale: string }> }) => {
    const locale = await localeParam(params);
    if (!locale) return {};
    const t = getTranslator(locale);
    return { title: `${t(titleKey)} · ${t('ui.brand.name')}` };
  };
}
