// How a DSI criterion evaluator is declared and bound to its criterion (ARCHITECTURE.md §8.3; T-11).
// Pure: no database, network, clock or randomness.
//
// An evaluator is registered by the id the DSI config names. Binding it to a criterion
// validates the criterion's `params` and `layers` against what the evaluator needs, so a
// wrong config fails before any site is assessed, never halfway through an assessment.
//
// Missing stays missing (P3), enforced here for every layer evaluator alike: a layer that is
// unavailable or absent from the SiteContext gives `insufficient_information`, and the
// evaluator itself only ever sees an available layer.

import type { z } from 'zod';
import type { CriterionOutcome, LayerFinding, Msg, SiteContext, Tri, VulnerabilityResult } from '@/types';
import type { DsiConfig } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export type DsiCriterion = DsiConfig['criteria'][number];

/**
 * What every evaluator reads. Development inputs are `context.input` (development type,
 * activities). `vulnerability` is the Module 1 result, reused as is: Module 2 never re-runs it.
 */
export interface EvaluatorInput {
  context: SiteContext;
  vulnerability: VulnerabilityResult;
}

/** One criterion's answer. Weight, name and category come from config, not from here. */
export interface EvaluatorOutcome {
  applicability: Tri;
  outcome: CriterionOutcome;
  evidence: Msg[];
}

/** The criterion's config does not fit its evaluator, or names no registered evaluator. */
export class DsiConfigError extends Error {
  readonly criterionId: string;
  readonly evaluatorId: string;

  constructor(criterion: Pick<DsiCriterion, 'id' | 'evaluator'>, problem: string) {
    super(`DSI criterion "${criterion.id}" (evaluator "${criterion.evaluator}"): ${problem}`);
    this.name = 'DsiConfigError';
    this.criterionId = criterion.id;
    this.evaluatorId = criterion.evaluator;
  }
}

/** An evaluator that reads no layer (e.g. Module 1's result, or the development inputs). */
interface SiteEvaluatorDef<P> {
  reads: 'site';
  params: z.ZodType<P>;
  evaluate(params: P, input: EvaluatorInput): EvaluatorOutcome;
}

/** An evaluator that reads exactly one layer, named in the criterion's `layers`. */
interface LayerEvaluatorDef<P> {
  reads: 'layer';
  params: z.ZodType<P>;
  /** Called only with an available layer: unavailable layers never reach the evaluator. */
  evaluate(params: P, layer: LayerFinding, input: EvaluatorInput): EvaluatorOutcome;
  /** Metres around the site the evaluator needs features for (lib/geo searches at least this far). */
  searchRadiusM?(params: P): number;
}

export type EvaluatorDef<P> = SiteEvaluatorDef<P> | LayerEvaluatorDef<P>;

/** An evaluator bound to one criterion's config. */
export interface BoundEvaluator {
  evaluate(input: EvaluatorInput): EvaluatorOutcome;
  /** Layers read, with how far around the site each must be searched. */
  layers: { layerId: string; searchRadiusM: number }[];
}

/** Binds an evaluator to a criterion. Throws `DsiConfigError` if the config does not fit. */
export type Evaluator = (criterion: DsiCriterion) => BoundEvaluator;

/** Insufficient information with applicability `yes`: the criterion applies, the data is missing. */
export function insufficient(evidence: Msg[]): EvaluatorOutcome {
  return { applicability: 'yes', outcome: 'insufficient_information', evidence };
}

function issues(error: z.ZodError): string {
  return error.issues.map((i) => `params${i.path.map((p) => `.${String(p)}`).join('')}: ${i.message}`).join('; ');
}

/** Turns an evaluator declaration into a registry entry. */
export function defineEvaluator<P>(def: EvaluatorDef<P>): Evaluator {
  return (criterion) => {
    const parsed = def.params.safeParse(criterion.params ?? {});
    if (!parsed.success) throw new DsiConfigError(criterion, issues(parsed.error));
    const params = parsed.data;
    const layerIds = criterion.layers ?? [];

    if (def.reads === 'site') {
      if (layerIds.length > 0) throw new DsiConfigError(criterion, `reads no layer, but layers lists ${layerIds.join(', ')}`);
      return { evaluate: (input) => def.evaluate(params, input), layers: [] };
    }

    if (layerIds.length !== 1) throw new DsiConfigError(criterion, `needs exactly one layer in layers, got ${layerIds.length}`);
    const layerId = layerIds[0]!;
    const searchRadiusM = def.searchRadiusM?.(params) ?? 0;
    return {
      layers: [{ layerId, searchRadiusM }],
      evaluate(input) {
        const layer = input.context.layers.find((l) => l.layerId === layerId);
        if (!layer) return insufficient([msg(K.layerNotInContext, { layer: layerId })]);
        if (layer.status === 'unavailable') {
          return insufficient([msg(K.layerUnavailable, { layer: layerId }), ...(layer.reason ? [layer.reason] : [])]);
        }
        return def.evaluate(params, layer, input);
      },
    };
  };
}
