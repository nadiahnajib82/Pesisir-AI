// Output check for AI explanations (ARCHITECTURE.md §10; T-16). Pure.
//
// The AI may only repeat numbers that are in the payload it was given. Any other number is
// treated as invented and the whole reply is rejected (the route then serves the template text).
//
// Number formats are normalised before comparing, so these all match a payload value of 56.7:
//   56.7 · 56,7 (Bahasa Melayu decimal comma) · 56.70 · 57% (rounded) · 1,234.5 / 1.234,5
// Small counting words (one…ten, satu…sepuluh) are allowed; larger spelled-out numbers are not,
// because they cannot be checked against the payload.

export type CheckFailure = 'empty' | 'too_long' | 'invented_number' | 'number_word';
export type CheckResult = { ok: true } | { ok: false; reason: CheckFailure; detail: string };

/** Longest reply accepted, in characters. The prompt asks for well under this. */
export const MAX_EXPLANATION_CHARS = 2500;

/** One reading of a number token: its value and how many decimal places were written. */
export interface Reading {
  value: number;
  decimals: number;
}

const TOKEN = /\d+(?:[.,]\d+)*/g;

/** Number tokens in a text, as written (`56,7`, `1,234.5`, `4.12.2026`). */
export function numberTokens(text: string): string[] {
  return text.match(TOKEN) ?? [];
}

const int = (digits: string): Reading => ({ value: Number(digits), decimals: 0 });
const dec = (whole: string, frac: string): Reading => ({ value: Number(`${whole}.${frac}`), decimals: frac.length });

/**
 * Every plausible reading of one token. A token can be read more than one way: `1,234` is
 * 1234 in English and 1.234 in Bahasa Melayu, so both are returned. A token that cannot be one
 * number (a date such as `4.12.2026`) is read as its separate parts.
 */
export function readings(token: string): Reading[] {
  const parts = token.split(/[.,]/);
  const seps = token.replace(/\d/g, '');
  if (seps.length === 0) return [int(token)];

  // Both separators: the last one is the decimal mark, the others group thousands.
  if (seps.includes('.') && seps.includes(',')) {
    const decimalMark = seps[seps.length - 1]!;
    const at = token.lastIndexOf(decimalMark);
    const whole = token.slice(0, at).replace(/[.,]/g, '');
    const groupsOk = token.slice(0, at).split(/[.,]/).slice(1).every((g) => g.length === 3);
    if (groupsOk) return [dec(whole, token.slice(at + 1))];
    return parts.map(int);
  }

  // One separator: a decimal mark, or a thousands separator when exactly three digits follow.
  if (parts.length === 2) {
    const [whole, frac] = parts as [string, string];
    const out = [dec(whole, frac)];
    if (frac.length === 3 && whole.length <= 3 && whole !== '0') out.push(int(whole + frac));
    return out;
  }

  // The same separator repeated: thousands groups (`1,234,567`), otherwise separate parts.
  if (parts.slice(1).every((g) => g.length === 3) && parts[0]!.length <= 3) return [int(parts.join(''))];
  return parts.map(int);
}

/** Whether a token has to be checked part by part (it is not one number in any reading). */
function isCompound(token: string): boolean {
  const r = readings(token);
  const parts = token.split(/[.,]/);
  return parts.length > 2 && r.length === parts.length && r.every((x, i) => x.value === Number(parts[i]));
}

const roundTo = (v: number, d: number): number => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};

/** Decimal places of a payload value as written in JavaScript (`56.7` → 1). */
function decimalsOf(v: number): number {
  const s = String(v);
  if (s.includes('e')) return 0;
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

/** A reply number matches an allowed value if equal, or the same value rounded to fewer places (56.7 → 57). */
export function matchesAllowed(r: Reading, allowed: readonly number[]): boolean {
  return allowed.some((a) => {
    if (Math.abs(r.value - a) < 1e-9) return true;
    return r.decimals < decimalsOf(a) && Math.abs(roundTo(a, r.decimals) - r.value) < 1e-9;
  });
}

/** Every number the payload contains: number values, and every reading of numbers inside its texts. */
export function allowedNumbers(payload: unknown): number[] {
  const out = new Set<number>();
  const walk = (v: unknown): void => {
    if (typeof v === 'number' && Number.isFinite(v)) out.add(Math.abs(v));
    else if (typeof v === 'string') {
      for (const t of numberTokens(v)) for (const r of readings(t)) out.add(r.value);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(payload);
  return [...out];
}

// Spelled-out numbers above ten, in English and Bahasa Melayu. "one" to "ten" and "satu" to
// "sepuluh" are allowed counting words and are not listed.
const NUMBER_WORDS = new RegExp(
  [
    '\\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\\b',
    '\\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\\b',
    '\\b(?:sebelas|seratus|seribu|sejuta|juta|bilion)\\b',
    '\\b(?:dua|tiga|empat|lima|enam|tujuh|lapan|sembilan)\\s+(?:belas|puluh|ratus|ribu)\\b',
  ].join('|'),
  'i',
);

/** Accepts a reply only if every number in it is in the payload. */
export function checkExplanation(text: string, payload: unknown): CheckResult {
  const reply = text.trim();
  if (reply.length === 0) return { ok: false, reason: 'empty', detail: '' };
  if (reply.length > MAX_EXPLANATION_CHARS) return { ok: false, reason: 'too_long', detail: String(reply.length) };

  const word = reply.match(NUMBER_WORDS);
  if (word) return { ok: false, reason: 'number_word', detail: word[0] };

  const allowed = allowedNumbers(payload);
  for (const token of numberTokens(reply)) {
    const ok = isCompound(token)
      ? token.split(/[.,]/).every((p) => matchesAllowed(int(p), allowed))
      : readings(token).some((r) => matchesAllowed(r, allowed));
    if (!ok) return { ok: false, reason: 'invented_number', detail: token };
  }
  return { ok: true };
}
