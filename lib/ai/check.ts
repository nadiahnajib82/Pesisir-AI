// Output check for AI explanations (ARCHITECTURE.md §10; T-16). Pure.
//
// The AI may only repeat numbers that are in the payload it was given. Any other number is
// treated as invented and the whole reply is rejected (the route then serves the template text).
//
// Number formats are normalised before comparing, so these all match a payload value of 56.7:
//   56.7 · 56,7 (Bahasa Melayu decimal comma) · 56.70 · 57% (rounded) · 1,234.5 / 1.234,5
// Small counting words (one…ten, satu…sepuluh) are allowed; larger spelled-out numbers and
// quantifiers that imply a calculation ("half", "twice", "separuh") are not, because they cannot
// be checked against the payload. Digits in other scripts are rejected for the same reason.
//
// Two wording guards back up the prompt rules: a reply about demo or draft data must say so, and
// a reply must not state that the development is or will be approved.
//
// Limit (by design): a number is accepted if it appears anywhere in the payload, so the check
// cannot tell if the AI put a real number in the wrong place (78.9 for the DSI). The prompt rule
// and the "AI-generated" label cover that; the scorecard remains the reference.

export type CheckFailure = 'empty' | 'too_long' | 'invented_number' | 'number_word' | 'other_digits' | 'missing_demo_note' | 'implies_approval';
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
    // Quantifiers that imply a calculation.
    '\\b(?:half|halves|halved|double[sd]?(?!-)|twice|triple[sd]?|thrice|quadruple[sd]?|separuh|ganda)\\b',
  ].join('|'),
  'i',
);

/** A decimal digit from any script other than 0–9 (Arabic-Indic, full-width, …). */
const OTHER_DIGITS = new RegExp('\\p{Nd}', 'u');

/** Mentions of demo or draft data, in English and Bahasa Melayu. */
const DEMO_NOTE = /\b(?:demo\w*|draft?\w*)\b/i;

/**
 * Statements that the development is, or will be, approved (English and Bahasa Melayu).
 * "Approved" is caught on its own; "permitted" and "granted" only with the development as the
 * subject, because rule texts restated by the AI use them too ("an exemption could be granted").
 */
const IMPLIES_APPROVAL = new RegExp(
  [
    '\\b(?:is|are|will be|would be|can be|could be|has been|have been|should be|likely to be)\\s+approved\\b',
    '\\b(?:development|project|proposal|application|site|it)\\s+(?:is|will be|would be|can be|could be|has been|should be|is likely to be)\\s+(?:permitted|granted)\\b',
    '\\bapproval\\s+(?:is|will be)\\s+(?:guaranteed|assured|certain)\\b',
    '\\b(?:akan|telah|sudah|boleh|dijangka|mungkin)\\s+diluluskan\\b',
    '\\b(?:pembangunan|projek|cadangan|permohonan|tapak|ia)\\s+(?:ini\\s+)?(?:akan|telah|sudah|boleh|dijangka|mungkin)\\s+(?:dibenarkan|diberi\\s+kelulusan)\\b',
    '\\b(?:akan|pasti|dijangka)\\s+lulus\\b',
  ].join('|'),
  'gi',
);

/**
 * A negation shortly before a phrase ("does not mean … is approved", "tidak akan diluluskan").
 * "No doubt" is not a negation. This is a heuristic: the prompt rule, the "AI-generated" label and
 * the scorecard remain the reference.
 */
const NEGATION_BEFORE = /\b(?:not|never|nor|without|cannot|bukan|tidak|belum|tanpa)\b|\bno\b(?!\s+doubt)/i;
const NEGATION_WINDOW = 40;
/** A negation only counts inside the same clause: the window starts after the last clause break. */
const CLAUSE_BREAK = /[,;:.!?]|\b(?:but|however|yet|although|though|tetapi|namun|walaupun)\b/gi;

function sameClause(before: string): string {
  let start = 0;
  for (const m of before.matchAll(CLAUSE_BREAK)) start = (m.index ?? 0) + m[0].length;
  return before.slice(start);
}

/** The first statement of approval that is not negated just before it, or `null`. */
function approvalClaim(reply: string): string | null {
  for (const m of reply.matchAll(IMPLIES_APPROVAL)) {
    const at = m.index ?? 0;
    const before = sameClause(reply.slice(Math.max(0, at - NEGATION_WINDOW), at));
    if (!NEGATION_BEFORE.test(before)) return m[0];
  }
  return null;
}

const usesDemoData = (payload: unknown): boolean =>
  payload !== null && typeof payload === 'object' && (payload as { usesDemoOrDraftData?: unknown }).usesDemoOrDraftData === true;

/** Accepts a reply only if every number in it is in the payload and it passes the wording guards. */
export function checkExplanation(text: string, payload: unknown): CheckResult {
  const reply = text.trim();
  if (reply.length === 0) return { ok: false, reason: 'empty', detail: '' };
  if (reply.length > MAX_EXPLANATION_CHARS) return { ok: false, reason: 'too_long', detail: String(reply.length) };

  const word = reply.match(NUMBER_WORDS);
  if (word) return { ok: false, reason: 'number_word', detail: word[0] };
  const other = reply.replace(/[0-9]/g, '').match(OTHER_DIGITS);
  if (other) return { ok: false, reason: 'other_digits', detail: other[0] };

  const allowed = allowedNumbers(payload);
  for (const token of numberTokens(reply)) {
    const ok = isCompound(token)
      ? token.split(/[.,]/).every((p) => matchesAllowed(int(p), allowed))
      : readings(token).some((r) => matchesAllowed(r, allowed));
    if (!ok) return { ok: false, reason: 'invented_number', detail: token };
  }

  const approval = approvalClaim(reply);
  if (approval) return { ok: false, reason: 'implies_approval', detail: approval };
  if (usesDemoData(payload) && !DEMO_NOTE.test(reply)) return { ok: false, reason: 'missing_demo_note', detail: '' };
  return { ok: true };
}
