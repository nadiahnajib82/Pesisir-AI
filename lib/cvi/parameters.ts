// Scores one CVI parameter from the site's layer findings (ARCHITECTURE.md §8.2; T-9).
//
// Missing stays missing (P3): an unavailable layer, no feature at the site, a null
// attribute or a value outside the scoring table gives `score: null`, never 0. Every
// score comes from the parameter's scoring table in the methodology file.

import type { LayerFinding, SiteContext } from '@/types';
import type { CviMethodology, LocalizedText } from '@/lib/config';
import { PARAMETER_MISSING_REASONS, type ParameterMissingReason } from './messages';

export type CviParameterConfig = CviMethodology['components'][number]['parameters'][number];
type ScoringTable = CviParameterConfig['scoring'];

export type ParameterScore =
  | {
      kind: 'scored';
      score: number;
      /** The raw attribute value read from the layer. */
      value: string | number;
      /** The category or range label the value matched. */
      matched: LocalizedText;
    }
  | { kind: 'missing'; reason: ParameterMissingReason; value?: unknown };

const missing = (reason: ParameterMissingReason, value?: unknown): ParameterScore =>
  value === undefined ? { kind: 'missing', reason } : { kind: 'missing', reason, value };

/** Looks a raw value up in the scoring table. `null` when the table does not cover it. */
export function scoreValue(table: ScoringTable, raw: unknown): { score: number; matched: LocalizedText } | null {
  if (table.kind === 'categories') {
    const hit = table.categories.find((c) =>
      typeof c.value === 'number'
        ? (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) && Number(raw) === c.value
        : typeof raw === 'string' && raw === c.value,
    );
    return hit ? { score: hit.score, matched: hit.label } : null;
  }
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return null;
  const hit = table.ranges.find((r) => (r.min === null || n >= r.min) && (r.max === null || n < r.max));
  return hit ? { score: hit.score, matched: hit.label } : null;
}

const isPresent = (v: unknown): v is string | number | boolean | object => v !== null && v !== undefined;

/**
 * The value is read from the layer's nearest matching feature (`detail.attributes`, T-6).
 * If another feature touching the site carries a different value, the parameter is left
 * missing: the methodology defines no rule to combine several values, so none is invented.
 */
export function scoreParameter(parameter: CviParameterConfig, context: Pick<SiteContext, 'layers'>): ParameterScore {
  if (parameter.sourceLayer === undefined) return missing(PARAMETER_MISSING_REASONS.noSourceLayer);
  const layer: LayerFinding | undefined = context.layers.find((l) => l.layerId === parameter.sourceLayer);
  if (!layer) return missing(PARAMETER_MISSING_REASONS.layerNotRequested);
  if (layer.status === 'unavailable') return missing(PARAMETER_MISSING_REASONS.layerUnavailable);
  if (layer.status === 'clear') return missing(PARAMETER_MISSING_REASONS.noFeatureAtSite);

  const { attribute } = parameter.scoring;
  const raw = layer.detail?.attributes?.[attribute];
  if (!isPresent(raw)) return missing(PARAMETER_MISSING_REASONS.attributeMissing);

  const others = (layer.features ?? []).filter((f) => f.intersects).map((f) => f.attributes[attribute]);
  if (others.some((v) => isPresent(v) && v !== raw)) return missing(PARAMETER_MISSING_REASONS.conflictingValues, raw);

  if (typeof raw !== 'string' && typeof raw !== 'number') return missing(PARAMETER_MISSING_REASONS.unscoredValue, raw);
  const hit = scoreValue(parameter.scoring, raw);
  if (!hit) return missing(PARAMETER_MISSING_REASONS.unscoredValue, raw);
  return { kind: 'scored', score: hit.score, value: raw, matched: hit.matched };
}
