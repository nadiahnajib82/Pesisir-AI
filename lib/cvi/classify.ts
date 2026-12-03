// Five-level vulnerability class (ARCHITECTURE.md §8.2; brief §6; T-9). Labels and every
// boundary come only from the methodology file; nothing is written here.

import type { Msg } from '@/types';
import { configText, type CviMethodology } from '@/lib/config';

export type CviClassification = CviMethodology['classification'];

export interface CviClass {
  level: number;
  label: Msg;
}

/**
 * The class a value falls in, by half-open interval [min, max), or `null` when there is no
 * value, no classification, the classification is not verified, or no class covers it.
 * `null` is shown as "unclassified (draft method)".
 */
export function classifyVulnerability(classification: CviClassification, value: number | null): CviClass | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (classification === null || classification.status !== 'verified') return null;
  const hit = classification.classes.find((c) => (c.min === null || value >= c.min) && (c.max === null || value < c.max));
  return hit ? { level: hit.level, label: configText(hit.label) } : null;
}
