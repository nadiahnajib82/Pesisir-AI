// Test fixtures for the DSI evaluators (T-11). Every threshold below is a test value, not
// agreed methodology; the demo config's own values are exercised by the Demo Site A test.

import { DsiCriterionSchema } from '@/lib/config';
import { resolveCriterion, type DsiCriterion, type EvaluatorInput } from '@/lib/suitability';
import type { AssessmentInput, FeatureFinding, LayerFinding, SiteContext, VulnerabilityResult } from '@/types';

export const SITE_M2 = 10_000;

export function criterion(evaluator: string, params: Record<string, unknown>, over: Partial<DsiCriterion> = {}): DsiCriterion {
  return DsiCriterionSchema.parse({
    id: evaluator.replace('dsi.', ''),
    name: { en: evaluator, ms: `${evaluator} (BM)` },
    category: 'pesisirai',
    evaluator,
    weight: 10,
    params,
    ...over,
  });
}

export const feature = (over: Partial<FeatureFinding> = {}): FeatureFinding => ({
  featureId: 1,
  intersects: true,
  distanceM: 0,
  overlapM2: SITE_M2,
  attributes: {},
  ...over,
});

/** An available layer, status derived from its features the way lib/geo does for `intersects`. */
export const layer = (layerId: string, features: FeatureFinding[], over: Partial<LayerFinding> = {}): LayerFinding => ({
  layerId,
  status: features.some((f) => f.intersects) ? 'intersects' : 'clear',
  overlayOp: 'intersects',
  detail: { searchRadiusM: 0 },
  features,
  ...over,
});

export const unavailable = (layerId: string): LayerFinding => ({ layerId, status: 'unavailable', reason: { key: 'geo.layer.not_loaded' } });

const baseInput: AssessmentInput = { state: 'Negeri Demo', district: 'Daerah Demo', developmentType: 'tourism', activities: [] };

export function vulnerability(index: number | null, over: Partial<VulnerabilityResult> = {}): VulnerabilityResult {
  return {
    source: 'published',
    spatialUnit: { scale: 'upzp', id: 'TEST-UPZP-1' },
    components: [],
    index,
    classLabel: null,
    contributingFactors: [],
    limitations: [],
    breakdown: [],
    ...over,
  };
}

export function input(
  layers: LayerFinding[],
  over: { input?: Partial<AssessmentInput>; context?: Partial<SiteContext>; vulnerability?: VulnerabilityResult } = {},
): EvaluatorInput {
  return {
    context: {
      input: { ...baseInput, ...over.input },
      areaM2: SITE_M2,
      inSupportedArea: 'yes',
      spatialUnit: { scale: 'site' },
      layers,
      datasets: [],
      ...over.context,
    },
    vulnerability: over.vulnerability ?? vulnerability(null),
  };
}

/** Evaluate one criterion through the registry, as the engine does. */
export const run = (c: DsiCriterion, i: EvaluatorInput) => resolveCriterion(c).evaluate(i);

export const bands = (...xs: [number | null, 'meets' | 'conditional' | 'does_not_meet'][]) =>
  xs.map(([upTo, outcome]) => ({ upTo, outcome }));
