// Number and date formatting for the screens and the report, in the active locale (T-17).
// Pure and browser-safe. Every figure on screen goes through here, so English and Bahasa Melayu
// show the same value with their own separators (56.7 / 56,7).

import { LOCALE_TAGS, type Locale } from './locales';

/** A number with a fixed number of decimals. */
export function formatNumber(value: number, locale: Locale, digits = 1): string {
  return value.toLocaleString(LOCALE_TAGS[locale], { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A percentage with one decimal, e.g. `56.7%`. */
export const formatPct = (value: number, locale: Locale): string => `${formatNumber(value, locale, 1)}%`;

/** A date (from an ISO string) as "4 Dec 2026", in Malaysia time. */
export function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(LOCALE_TAGS[locale], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
}

/** Hectares from square metres, two decimals. */
export const formatHectares = (m2: number, locale: Locale): string => formatNumber(m2 / 10_000, locale, 2);

/** A WGS84 coordinate pair as "lat, lon" with five decimals. Always a decimal point, as GPS tools expect. */
export const formatLatLon = ([lon, lat]: readonly [number, number]): string => `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
