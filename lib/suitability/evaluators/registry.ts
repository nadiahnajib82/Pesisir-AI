// The DSI evaluator registry (ARCHITECTURE.md §8.3; T-11). Pure.
//
// The DSI config names an evaluator id for each criterion. `resolveEvaluators` binds every
// criterion to its evaluator and checks its params, so an unknown id or a bad param is a
// config error before any site is assessed.

import type { DevelopmentType, DsiResult } from '@/types';
import type { DsiConfig } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { scoreDsi, type CriterionEvaluation, type DsiScoringConfig } from '../score';
import { aquacultureZoneFit } from './aquaculture-zone-fit';
import { biodiversity } from './biodiversity';
import { coastalSetback } from './coastal-setback';
import { coastalVulnerability } from './coastal-vulnerability';
import { DsiConfigError, type BoundEvaluator, type DsiCriterion, type Evaluator, type EvaluatorInput, type EvaluatorOutcome } from './define';
import { developmentActivities } from './development-activities';
import { environmentalSensitivity } from './environmental-sensitivity';
import { geologicalStability } from './geological-stability';
import { hazardExposure } from './hazard-exposure';
import { landUseCompatibility } from './land-use-compatibility';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

/** Every evaluator, by the id the DSI config uses. */
export const EVALUATORS: Readonly<Record<string, Evaluator>> = Object.freeze({
  'dsi.coastal_vulnerability': coastalVulnerability,
  'dsi.coastal_setback': coastalSetback,
  'dsi.land_use_compatibility': landUseCompatibility,
  'dsi.environmental_sensitivity': environmentalSensitivity,
  'dsi.hazard_exposure': hazardExposure,
  'dsi.biodiversity': biodiversity,
  'dsi.development_activities': developmentActivities,
  'dsi.geological_stability': geologicalStability,
  'dsi.aquaculture_zone_fit': aquacultureZoneFit,
});

/** A criterion bound to its evaluator. */
export interface ResolvedCriterion extends BoundEvaluator {
  criterionId: string;
}

/** Applies the criterion's `appliesTo` before its evaluator runs. */
function applicability(appliesTo: readonly DevelopmentType[] | undefined, input: EvaluatorInput): EvaluatorOutcome | null {
  if (appliesTo === undefined) return null;
  const type = input.context.input.developmentType;
  const list = appliesTo.join(', ');
  if (type === undefined) {
    return { applicability: 'unknown', outcome: 'insufficient_information', evidence: [msg(K.developmentTypeUnknown, { appliesTo: list })] };
  }
  if (!appliesTo.includes(type)) {
    return { applicability: 'no', outcome: 'not_applicable', evidence: [msg(K.developmentTypeNotCovered, { developmentType: type, appliesTo: list })] };
  }
  return null;
}

/** Binds one criterion to its evaluator. Throws `DsiConfigError` for an unknown id or bad params. */
export function resolveCriterion(criterion: DsiCriterion): ResolvedCriterion {
  if (!Object.hasOwn(EVALUATORS, criterion.evaluator)) throw new DsiConfigError(criterion, 'no evaluator is registered with this id');
  const bound = EVALUATORS[criterion.evaluator]!(criterion);
  return {
    criterionId: criterion.id,
    layers: bound.layers,
    evaluate: (input) => applicability(criterion.appliesTo, input) ?? bound.evaluate(input),
  };
}

/** Binds every criterion of a DSI config. Throws `DsiConfigError` on the first that does not fit. */
export function resolveEvaluators(config: Pick<DsiConfig, 'criteria'>): ResolvedCriterion[] {
  return config.criteria.map(resolveCriterion);
}

/** Evaluates every configured criterion for one site. */
export function evaluateCriteria(config: Pick<DsiConfig, 'criteria'>, input: EvaluatorInput): CriterionEvaluation[] {
  return resolveEvaluators(config).map((c) => ({ criterionId: c.criterionId, ...c.evaluate(input) }));
}

/** Module 2's DSI for one site: evaluate every criterion, then score them (T-10). */
export function assessSuitability(config: DsiScoringConfig, input: EvaluatorInput): DsiResult {
  return scoreDsi(config, evaluateCriteria(config, input));
}

/**
 * How far around the site each layer must be searched for the DSI evaluators, from the
 * distances in their params. lib/geo widens its layer requests to at least these.
 */
export function dsiSearchRadii(config: Pick<DsiConfig, 'criteria'>): Map<string, number> {
  const radii = new Map<string, number>();
  for (const c of resolveEvaluators(config)) {
    for (const l of c.layers) radii.set(l.layerId, Math.max(radii.get(l.layerId) ?? 0, l.searchRadiusM));
  }
  return radii;
}
