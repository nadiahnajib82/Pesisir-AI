// UPZP overview layer for the national/state overview map (brief §6; T-6). Pure.
//
// Shows each UPZP's published NCVI value, and its class only when the pinned methodology
// has verified class boundaries. With the draft demo methodology the class stays null and
// the map shows the value as unclassified (ARCHITECTURE.md §8.2).

import type { DatasetRef, Msg } from '@/types';
import { configText, type CviMethodology } from '@/lib/config';

/** A configured NCVI class: its level (1–5) and its label as a translatable message. */
export interface LocalizedClass {
  level: number;
  label: Msg;
}

/**
 * The five-level class of a published NCVI value, from the methodology's classification.
 * Null when no classification is configured, when it is not verified, or when no class
 * interval contains the value.
 */
export function ncviClass(value: number | null, classification: CviMethodology['classification']): LocalizedClass | null {
  if (value === null || classification === null || classification.status !== 'verified') return null;
  const hit = classification.classes.find((c) => (c.min === null || value >= c.min) && (c.max === null || value < c.max));
  return hit ? { level: hit.level, label: configText(hit.label) } : null;
}

export interface OverviewUpzpRow {
  code: string;
  name: string;
  /** District code (the UPZP's parent). */
  parentCode: string | null;
  ncviValue: number | null;
  ncviReference: string | null;
  /** GeoJSON geometry, simplified for display. */
  geometry: unknown;
}

export interface OverviewFeature {
  type: 'Feature';
  id: string;
  geometry: unknown;
  properties: {
    code: string;
    name: string;
    parentCode: string | null;
    ncvi: number | null;
    ncviReference: string | null;
    /** Null until the methodology has verified class boundaries. */
    ncviClass: LocalizedClass | null;
    /** Always `published`: the overview never shows a site-level calculation. */
    source: 'published';
  };
}

export interface OverviewCollection {
  type: 'FeatureCollection';
  features: OverviewFeature[];
  /** Dataset versions the features come from; the map shows the demo label when any isDemo. */
  datasets: DatasetRef[];
  isDemo: boolean;
}

export function overviewCollection(
  rows: readonly OverviewUpzpRow[],
  datasets: readonly DatasetRef[],
  classification: CviMethodology['classification'],
): OverviewCollection {
  return {
    type: 'FeatureCollection',
    features: rows.map((r) => ({
      type: 'Feature',
      id: r.code,
      geometry: r.geometry,
      properties: {
        code: r.code,
        name: r.name,
        parentCode: r.parentCode,
        ncvi: r.ncviValue,
        ncviReference: r.ncviReference,
        ncviClass: ncviClass(r.ncviValue, classification),
        source: 'published',
      },
    })),
    datasets: [...datasets],
    isDemo: datasets.some((d) => d.isDemo),
  };
}
