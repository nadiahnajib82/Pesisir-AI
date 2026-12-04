// AssessmentInput: server-side validation, canonical form and share links (T-14).
// Pure and browser-safe: no Node-only APIs, so the interface can build share links too.
//
// The canonical form is what the engines run on and what the result id hashes, so the same
// inputs always give the same result: keys sorted, coordinates rounded to 6 decimals (about
// 0.1 m), activities sorted and de-duplicated, and free-text `notes` removed. A share link
// carries exactly this canonical form, so opening it recomputes the same result.

import { z } from 'zod';

import { MAX_VERTICES } from '@/lib/geo/upload/limits';
import { msg } from '@/lib/i18n/msg';
import { DEVELOPMENT_TYPES, type AssessmentInput, type LonLat, type Msg, type SitePolygon } from '@/types';

/** Coordinate decimals kept in canonical inputs and share links (6 ≈ 0.1 m). */
export const INPUT_DECIMALS = 6;
/** Largest JSON body /api/assess and /api/assessments accept (a 5,000-vertex polygon is ~200 KB). */
export const MAX_INPUT_BYTES = 512 * 1000;
/** Longest `?a=` share parameter. Longer inputs are shared by saving instead (ADR-08). */
export const MAX_SHARE_PARAM_CHARS = 8000;
export const MAX_ACTIVITIES = 50;
export const MAX_NOTES_CHARS = 2000;

const position = z.tuple([z.number().finite(), z.number().finite()]);
const name = z.string().trim().min(1).max(120);

/** The request body. Unknown keys are refused (T-20); geometry is checked in depth by lib/geo. */
export const AssessmentInputSchema = z.strictObject({
  state: name,
  district: name,
  point: position.optional(),
  site: z
    .strictObject({ type: z.literal('Polygon'), coordinates: z.array(z.array(position).min(1)).min(1) })
    .optional()
    .refine((s) => s === undefined || s.coordinates.reduce((n, r) => n + r.length, 0) <= MAX_VERTICES, {
      message: 'too_many_vertices',
    }),
  developmentType: z.enum(DEVELOPMENT_TYPES).optional(),
  activities: z
    .array(z.string().regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/).max(64))
    .max(MAX_ACTIVITIES)
    .optional(),
  notes: z.string().max(MAX_NOTES_CHARS).optional(),
});

export type InputCheck = { ok: true; input: AssessmentInput } | { ok: false; errors: Msg[] };

const round = (v: number): number => {
  const f = 10 ** INPUT_DECIMALS;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};
const roundPosition = (p: readonly number[]): LonLat => [round(p[0]!), round(p[1]!)];

/**
 * The canonical form of an input: what the engines run on, what the id hashes and what a share
 * link carries. Never contains `notes`.
 */
export function canonicalInput(input: AssessmentInput): AssessmentInput {
  const out: AssessmentInput = { state: input.state.trim(), district: input.district.trim() };
  if (input.point) out.point = roundPosition(input.point);
  if (input.site) {
    const site: SitePolygon = { type: 'Polygon', coordinates: input.site.coordinates.map((ring) => ring.map(roundPosition)) };
    out.site = site;
  }
  if (input.developmentType) out.developmentType = input.developmentType;
  const activities = [...new Set(input.activities ?? [])].sort();
  if (activities.length > 0) out.activities = activities;
  return out;
}

/** Validates an untrusted body and returns its canonical form, or message keys saying what is wrong. */
export function parseAssessmentInput(raw: unknown): InputCheck {
  const parsed = AssessmentInputSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues;
    if (issues.some((i) => i.code === 'unrecognized_keys')) return { ok: false, errors: [msg('api.request.unknown_fields')] };
    const tooMany = issues.some((i) => i.message === 'too_many_vertices');
    return { ok: false, errors: [tooMany ? msg('assessment.input.too_many_vertices', { max: MAX_VERTICES }) : msg('assessment.input.invalid')] };
  }
  const input = parsed.data as AssessmentInput;
  if (!input.point && !input.site) return { ok: false, errors: [msg('assessment.input.no_location')] };
  return { ok: true, input: canonicalInput(input) };
}

/** JSON with object keys sorted at every depth, so equal values always serialise the same way. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function toBase64Url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(param: string): string | null {
  if (!/^[A-Za-z0-9_-]*$/.test(param)) return null;
  try {
    const binary = atob(param.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

export type ShareParam = { ok: true; param: string } | { ok: false; error: Msg };

/**
 * The `?a=` value of a share link: the canonical input (never `notes`) as base64url JSON.
 * Inputs too large for a link answer `assessment.share.too_long`: share those by saving.
 */
export function encodeShareParam(input: AssessmentInput): ShareParam {
  const param = toBase64Url(stableStringify(canonicalInput(input)));
  if (param.length > MAX_SHARE_PARAM_CHARS) return { ok: false, error: msg('assessment.share.too_long', { max: MAX_SHARE_PARAM_CHARS }) };
  return { ok: true, param };
}

/** Reads a `?a=` value back into a validated, canonical input. */
export function decodeShareParam(param: string | null): InputCheck {
  if (!param) return { ok: false, errors: [msg('assessment.share.missing')] };
  if (param.length > MAX_SHARE_PARAM_CHARS) return { ok: false, errors: [msg('assessment.share.too_long', { max: MAX_SHARE_PARAM_CHARS })] };
  const text = fromBase64Url(param);
  if (text === null) return { ok: false, errors: [msg('assessment.share.invalid')] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: [msg('assessment.share.invalid')] };
  }
  return parseAssessmentInput(raw);
}

/**
 * Reads a `?a=` value as a draft for the input form (T-17): the same encoding as a share link, but a
 * location is not required yet, since the form is where the site gets drawn. Null when unreadable.
 */
export function decodeDraftParam(param: string | null): Partial<AssessmentInput> | null {
  if (!param || param.length > MAX_SHARE_PARAM_CHARS) return null;
  const text = fromBase64Url(param);
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = AssessmentInputSchema.partial().safeParse(raw);
  if (!parsed.success) return null;
  const draft = parsed.data as Partial<AssessmentInput>;
  return canonicalInput({ ...draft, state: draft.state ?? '', district: draft.district ?? '' });
}
