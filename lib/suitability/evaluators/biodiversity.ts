// dsi.biodiversity (T-11): how close the site is to protected or high-value habitat.

import { z } from 'zod';
import { ComparisonSchema } from '@/lib/config';
import { compare } from '@/lib/compliance';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema, largestThreshold } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { nearestDistance, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const BiodiversityParams = z.strictObject({
  /** Which habitat features count, e.g. `{ "attribute": "protected", "op": "eq", "value": true }`. */
  habitat: ComparisonSchema,
  /** Bands over the distance (m) to the nearest such habitat; 0 means it touches the site. */
  distanceBands: BandsSchema,
});

export const biodiversity = defineEvaluator({
  reads: 'layer',
  params: BiodiversityParams,
  searchRadiusM: (p) => largestThreshold(p.distanceBands),
  evaluate(params, layer) {
    const { habitat } = params;
    const nearest = nearestDistance(layer, (f) => compare(habitat, f.attributes[habitat.attribute]));
    if (nearest === null) return insufficient([msg(K.layerNoFeatures, { layer: layer.layerId })]);
    const attribute = habitat.attribute;
    const evidence = nearest.range.loOpen
      ? msg(K.biodiversityNoneWithin, { layer: layer.layerId, attribute, radiusM: nearest.range.lo })
      : msg(K.biodiversityNearest, { layer: layer.layerId, attribute, ...rangeParams(nearest.range) });
    return decide(params.distanceBands, nearest, [evidence], { layer: layer.layerId, attribute });
  },
});
