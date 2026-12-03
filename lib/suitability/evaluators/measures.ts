// What DSI evaluators measure on an available layer (T-11). Pure.
//
// Each measure takes a three-valued feature test (`true`, `false`, or `null` when the
// attribute it reads is missing) and returns the range of values the measure may take, so
// unknown attributes widen the range instead of being read as "no".

import type { FeatureFinding, LayerFinding } from '@/types';
import type { Tri3 } from '@/lib/compliance';
import type { Range } from './bands';

export type FeatureTest = (feature: FeatureFinding) => Tri3;

export interface Measured {
  range: Range;
  /** Features whose test was unknown and that could change the value. */
  unknownFeatures: number;
}

/** A value with at most two decimals, for evidence shown to people. */
export const shown = (v: number): number => Math.round(v * 100) / 100;

/**
 * Share of the site (%) covered by features that pass `test`.
 *
 * `null` when it cannot be measured: no site area (a point, not a polygon) or no feature list.
 * A feature that may pass but has no measured overlap could cover the whole site. Shares of
 * overlapping features are added up, then capped at 100.
 */
export function overlapShare(layer: LayerFinding, siteAreaM2: number | undefined, test: FeatureTest): Measured | null {
  if (siteAreaM2 === undefined || !(siteAreaM2 > 0) || layer.features === undefined) return null;
  let sure = 0;
  let possible = 0;
  let unknownFeatures = 0;
  for (const f of layer.features) {
    if (!f.intersects) continue;
    const passes = test(f);
    if (passes === false) continue;
    const area = f.overlapM2 ?? siteAreaM2;
    if (passes === null || f.overlapM2 === undefined) unknownFeatures += 1;
    if (passes === true && f.overlapM2 !== undefined) sure += area;
    possible += area;
  }
  const pct = (m2: number) => Math.min(100, (100 * m2) / siteAreaM2);
  return { range: { lo: pct(sure), loOpen: false, hi: pct(possible) }, unknownFeatures };
}

/**
 * Distance (m) from the site to the nearest feature that passes `test`; 0 when one touches it.
 *
 * Features are known only within the layer's search radius (0 when not stated). When no
 * feature passes within it, the nearest one lies farther than the radius, or nowhere.
 * `null` when the layer has no feature list.
 */
export function nearestDistance(layer: LayerFinding, test: FeatureTest): Measured | null {
  if (layer.features === undefined) return null;
  const radius = layer.detail?.searchRadiusM ?? 0;
  let nearestPass = Infinity;
  let nearestUnknown = Infinity;
  for (const f of layer.features) {
    const passes = test(f);
    if (passes === true) nearestPass = Math.min(nearestPass, f.distanceM);
    else if (passes === null) nearestUnknown = Math.min(nearestUnknown, f.distanceM);
  }
  const unknownFeatures = layer.features.filter((f) => test(f) === null && f.distanceM < nearestPass).length;
  if (nearestPass !== Infinity) return { range: { lo: Math.min(nearestPass, nearestUnknown), loOpen: false, hi: nearestPass }, unknownFeatures };
  if (nearestUnknown !== Infinity) return { range: { lo: nearestUnknown, loOpen: false, hi: Infinity }, unknownFeatures };
  return { range: { lo: radius, loOpen: true, hi: Infinity }, unknownFeatures: 0 };
}

/** Values of a `;`-style list attribute, or `null` when the attribute is missing or not text. */
export function listValues(value: unknown, separator: string): string[] | null {
  if (typeof value !== 'string') return null;
  return value
    .split(separator)
    .map((v) => v.trim().toLowerCase())
    .filter((v) => v.length > 0);
}

/** Message params for a measured range: `min`, and `max` when it has an upper limit. */
export function rangeParams(range: Range): { min: number; max?: number } {
  return Number.isFinite(range.hi) ? { min: shown(range.lo), max: shown(range.hi) } : { min: shown(range.lo) };
}
