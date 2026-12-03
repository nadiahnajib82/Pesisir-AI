// dsi.environmental_sensitivity (T-11): how close the site is to a sensitive area.

import { z } from 'zod';
import { ComparisonSchema } from '@/lib/config';
import { compare } from '@/lib/compliance';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema, largestThreshold } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { nearestDistance, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const EnvironmentalSensitivityParams = z.strictObject({
  /** Bands over the distance (m) to the nearest sensitive feature; 0 means it touches the site. */
  distanceBands: BandsSchema,
  /** Which features count as sensitive. Absent: every feature of the layer. */
  where: ComparisonSchema.optional(),
});

export const environmentalSensitivity = defineEvaluator({
  reads: 'layer',
  params: EnvironmentalSensitivityParams,
  searchRadiusM: (p) => largestThreshold(p.distanceBands),
  evaluate(params, layer) {
    const { where } = params;
    const nearest = nearestDistance(layer, where ? (f) => compare(where, f.attributes[where.attribute]) : () => true);
    if (nearest === null) return insufficient([msg(K.layerNoFeatures, { layer: layer.layerId })]);
    const evidence = nearest.range.loOpen
      ? msg(K.environmentNoneWithin, { layer: layer.layerId, radiusM: nearest.range.lo })
      : msg(K.environmentNearest, { layer: layer.layerId, ...rangeParams(nearest.range) });
    return decide(params.distanceBands, nearest, [evidence], where ? { layer: layer.layerId, attribute: where.attribute } : null);
  },
});
