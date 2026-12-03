// Locale from a route's params, for pages under app/[locale] (T-17). Pure.

import { isLocale, type Locale } from './locales';

/** The locale segment, or null when it is not supported (the caller then calls notFound()). */
export async function localeParam(params: Promise<{ locale: string }>): Promise<Locale | null> {
  const { locale } = await params;
  return isLocale(locale) ? locale : null;
}
