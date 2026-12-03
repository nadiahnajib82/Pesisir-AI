// Supported interface languages and the helpers that move between them (T-17).
// Pure: no React, no Next.js. The proxy, layouts and the header switch all use these.

export const LOCALES = ['en', 'ms'] as const;
export type Locale = (typeof LOCALES)[number];

/** Cookie that remembers the reader's language choice for the next visit. */
export const LOCALE_COOKIE = 'pesisir-locale';
/** One year, in seconds. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** BCP 47 tags for number and date formatting. */
export const LOCALE_TAGS: Record<Locale, string> = { en: 'en-MY', ms: 'ms-MY' };

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The configured default (`NEXT_PUBLIC_DEFAULT_LOCALE`), falling back to English when unset or unsupported. */
export function defaultLocale(configured: string | undefined): Locale {
  const v = configured?.trim().toLowerCase();
  return isLocale(v) ? v : 'en';
}

/** The locale prefix of a path (`/ms/results` → `ms`), or null when it has none. */
export function localeOfPath(pathname: string): Locale | null {
  const first = pathname.split('/')[1];
  return isLocale(first) ? first : null;
}

/** The same page in another language: `/en/results/scorecard` → `/ms/results/scorecard`. Unprefixed paths gain the prefix. */
export function switchLocalePath(pathname: string, to: Locale): string {
  const parts = pathname.split('/');
  if (isLocale(parts[1])) {
    parts[1] = to;
    return parts.join('/');
  }
  const rest = pathname === '/' || pathname === '' ? '' : pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `/${to}${rest}`;
}

/** An app path under a locale: `localePath('ms', '/results')` → `/ms/results`; `'/'` → `/ms`. */
export function localePath(locale: Locale, path: string): string {
  return path === '/' ? `/${locale}` : `/${locale}${path.startsWith('/') ? path : `/${path}`}`;
}

/** The path without its locale prefix: `/ms/results` → `/results`, `/ms` → `/`. */
export function stripLocale(pathname: string): string {
  if (localeOfPath(pathname) === null) return pathname || '/';
  const rest = pathname.split('/').slice(2).join('/');
  return rest ? `/${rest}` : '/';
}
