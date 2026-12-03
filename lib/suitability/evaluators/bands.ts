// Threshold bands for DSI evaluators (T-11). Pure. Every number lives in the DSI config;
// this file only reads them.
//
// A band list maps a measured value to a scored outcome:
//
//   [{ "upTo": 0, "outcome": "meets" }, { "upTo": 5, "outcome": "conditional" }, { "upTo": null, "outcome": "does_not_meet" }]
//
// Band i covers (upTo of band i−1, upTo of band i]; the first band has no lower limit and
// the last one (upTo null) no upper limit, so every value falls in exactly one band.
//
// Unknown data gives a range of possible values rather than a value. The outcome is decided
// only when every band the range touches has the same outcome; otherwise it stays undecided.

import { z } from 'zod';
import type { CriterionOutcome } from '@/types';

export const SCORED_OUTCOMES = ['meets', 'conditional', 'does_not_meet'] as const satisfies readonly CriterionOutcome[];
export type ScoredOutcome = (typeof SCORED_OUTCOMES)[number];

export const BandsSchema = z
  .array(z.strictObject({ upTo: z.number().finite().nullable(), outcome: z.enum(SCORED_OUTCOMES) }))
  .min(1)
  .superRefine((bands, ctx) => {
    bands.forEach((b, i) => {
      const last = i === bands.length - 1;
      if (last && b.upTo !== null) ctx.addIssue({ code: 'custom', message: 'the last band must have upTo null', path: [i, 'upTo'] });
      if (!last && b.upTo === null) ctx.addIssue({ code: 'custom', message: 'only the last band may have upTo null', path: [i, 'upTo'] });
      const prev = bands[i - 1]?.upTo;
      if (prev != null && b.upTo !== null && b.upTo <= prev) {
        ctx.addIssue({ code: 'custom', message: 'upTo must increase from band to band', path: [i, 'upTo'] });
      }
    });
  });
export type Bands = z.infer<typeof BandsSchema>;

/**
 * The values a measure may take: from `lo` (excluded when `loOpen`) to `hi` (included;
 * `Infinity` for no upper limit). A known value is `{ lo: v, loOpen: false, hi: v }`.
 */
export interface Range {
  lo: number;
  loOpen: boolean;
  hi: number;
}

export const exactly = (v: number): Range => ({ lo: v, loOpen: false, hi: v });

/** The outcome for every value in `range`, or `null` when the range spans bands with different outcomes. */
export function bandOutcome(bands: Bands, range: Range): ScoredOutcome | null {
  const touched = new Set<ScoredOutcome>();
  let below = -Infinity;
  for (const b of bands) {
    const upTo = b.upTo ?? Infinity;
    const reachesLo = range.loOpen ? upTo > range.lo : upTo >= range.lo;
    if (reachesLo && below < range.hi) touched.add(b.outcome);
    below = upTo;
  }
  return touched.size === 1 ? [...touched][0]! : null;
}

/** The largest finite threshold in the bands, or 0 when there is none. */
export function largestThreshold(bands: Bands): number {
  return bands.reduce((max, b) => (b.upTo !== null && b.upTo > max ? b.upTo : max), 0);
}

const RANK: Record<ScoredOutcome, number> = { meets: 0, conditional: 1, does_not_meet: 2 };

/**
 * The least favourable outcome, deciding what the worst item means for the criterion.
 * `unknownItems` items have no known outcome: they could be anything, so the result is
 * decided only if the known items already reach `does_not_meet`.
 */
export function worstOutcome(known: readonly ScoredOutcome[], unknownItems: number): ScoredOutcome | null {
  const worst = known.reduce<ScoredOutcome>((w, o) => (RANK[o] > RANK[w] ? o : w), 'meets');
  if (unknownItems > 0 && worst !== 'does_not_meet') return null;
  return worst;
}
