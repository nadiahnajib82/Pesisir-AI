// Renders interface keys and engine `Msg` values through a message catalogue (T-17).
// Pure: no React. Server Components and Client Components both call it with the
// catalogue of the active locale.
//
// Template syntax, in messages/{en,ms}.json:
// - `{name}`              the value of param `name`
// - `{reason|cvi.reason}` param `reason` looked up as the key `cvi.reason.<value>`;
//                          falls back to the raw value when no such key exists
//
// Engines send bilingual wording from config as params (`en`/`ms`, `valueEn`/`valueMs`).
// Two params are derived from them for the active locale: `{name}` and `{value}`.

import type { Msg } from '@/types';
import { LOCALE_TAGS, type Locale } from './locales';

/**
 * Same value as `CONFIG_TEXT_KEY` in lib/config/common (a test keeps them equal). Not imported
 * from there, so Zod stays out of the browser bundle.
 */
export const CONFIG_TEXT_KEY = 'config.text';

/** A flat catalogue: dotted key → template. */
export type Catalogue = Readonly<Record<string, string>>;
export type Params = Readonly<Record<string, string | number>>;

/** Flatten nested JSON (`{ ui: { nav: { home: "Home" } } }`) into dotted keys (`ui.nav.home`). */
export function flattenMessages(tree: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (tree === null || typeof tree !== 'object') return out;
  for (const [k, v] of Object.entries(tree as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flattenMessages(v, key));
  }
  return out;
}

/** The placeholders a template uses, as `name` or `name|prefix`. Exposed for the catalogue tests. */
export function placeholders(template: string): string[] {
  return [...template.matchAll(/\{([A-Za-z0-9_]+(?:\|[A-Za-z0-9_.]+)?)\}/g)].map((m) => m[1]!);
}

function formatValue(value: string | number, locale: Locale): string {
  return typeof value === 'number' ? value.toLocaleString(LOCALE_TAGS[locale], { maximumFractionDigits: 2 }) : value;
}

/** Params for the active locale: adds `name` (from `en`/`ms`) and `value` (from `valueEn`/`valueMs`) when present. */
function localizedParams(params: Params, locale: Locale): Params {
  const out: Record<string, string | number> = { ...params };
  const name = locale === 'ms' ? params.ms : params.en;
  if (name !== undefined && out.name === undefined) out.name = name;
  const value = locale === 'ms' ? params.valueMs : params.valueEn;
  if (value !== undefined && out.value === undefined) out.value = value;
  return out;
}

/** Fill a template's placeholders. A missing param stays visible as `{name}` so it is noticed. */
export function interpolate(template: string, params: Params, catalogue: Catalogue, locale: Locale): string {
  return template.replace(/\{([A-Za-z0-9_]+)(?:\|([A-Za-z0-9_.]+))?\}/g, (whole, name: string, prefix?: string) => {
    const raw = params[name];
    if (raw === undefined) return whole;
    if (prefix) {
      const sub = catalogue[`${prefix}.${raw}`];
      if (sub !== undefined) return sub;
    }
    return formatValue(raw, locale);
  });
}

/** Translate an interface key. Unknown keys render as the key itself, so a gap is visible rather than blank. */
export function translate(catalogue: Catalogue, locale: Locale, key: string, params: Params = {}): string {
  const template = catalogue[key];
  if (template === undefined) return key;
  return interpolate(template, localizedParams(params, locale), catalogue, locale);
}

/** Render an engine `Msg`. Config wording (`config.text`) picks the active language from its params. */
export function renderMsg(catalogue: Catalogue, locale: Locale, message: Msg): string {
  const params = message.params ?? {};
  if (message.key === CONFIG_TEXT_KEY) {
    const text = params[locale] ?? params.en;
    return text === undefined ? message.key : String(text);
  }
  return translate(catalogue, locale, message.key, params);
}

/** A bound translator for one locale: `t('ui.nav.home')`, `t.msg(finding.title)`. */
export interface Translator {
  (key: string, params?: Params): string;
  msg: (message: Msg) => string;
  locale: Locale;
}

export function translator(catalogue: Catalogue, locale: Locale): Translator {
  const t = ((key: string, params?: Params) => translate(catalogue, locale, key, params)) as Translator;
  t.msg = (message: Msg) => renderMsg(catalogue, locale, message);
  t.locale = locale;
  return t;
}
