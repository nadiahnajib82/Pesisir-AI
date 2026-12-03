// dsi.geological_stability (T-11): the least stable geology class mapped on the site.

import { z } from 'zod';
import { msg } from '@/lib/i18n/msg';
import { SCORED_OUTCOMES, worstOutcome, type ScoredOutcome } from './bands';
import { defineEvaluator, insufficient } from './define';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const GeologicalStabilityParams = z.strictObject({
  /** Geology attribute holding the stability class (see the dataset's attributeMap). */
  classAttribute: z.string().min(1),
  /** Outcome for each class value. A class not listed here, or no class, is unknown. */
  classes: z.record(z.string().min(1), z.enum(SCORED_OUTCOMES)),
});

export const geologicalStability = defineEvaluator({
  reads: 'layer',
  params: GeologicalStabilityParams,
  evaluate(params, layer) {
    const attribute = params.classAttribute;
    if (layer.features === undefined) return insufficient([msg(K.layerNoFeatures, { layer: layer.layerId })]);
    const onSite = layer.features.filter((f) => f.intersects);
    if (onSite.length === 0) return insufficient([msg(K.geologyNotMapped, { layer: layer.layerId })]);

    const known: ScoredOutcome[] = [];
    let unknown = 0;
    const evidence = onSite.map((f) => {
      const raw = f.attributes[attribute];
      const value = typeof raw === 'string' || typeof raw === 'number' ? String(raw) : null;
      const outcome = value !== null && Object.hasOwn(params.classes, value) ? params.classes[value] : undefined;
      if (outcome === undefined) {
        unknown += 1;
        return msg(K.geologyClassUnlisted, { layer: layer.layerId, attribute, value: value ?? '' });
      }
      known.push(outcome);
      return msg(K.geologyClass, { layer: layer.layerId, attribute, value: value!, outcome });
    });
    const outcome = worstOutcome(known, unknown);
    return outcome === null ? insufficient(evidence) : { applicability: 'yes', outcome, evidence };
  },
});
