// dsi.hazard_exposure (T-11): how much of the site lies in a mapped hazard area (e.g. sea-level rise).

import { z } from 'zod';
import { ComparisonSchema } from '@/lib/config';
import { compare } from '@/lib/compliance';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { overlapShare, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const HazardExposureParams = z.strictObject({
  /** Bands over the share of the site (%) inside hazard features. */
  overlapPctBands: BandsSchema,
  /** Which features count as hazardous. Absent: every feature of the layer. */
  where: ComparisonSchema.optional(),
});

export const hazardExposure = defineEvaluator({
  reads: 'layer',
  params: HazardExposureParams,
  evaluate(params, layer, { context }) {
    const { where } = params;
    const share = overlapShare(layer, context.areaM2, where ? (f) => compare(where, f.attributes[where.attribute]) : () => true);
    if (share === null) return insufficient([msg(layer.features ? K.siteAreaUnknown : K.layerNoFeatures, { layer: layer.layerId })]);
    return decide(
      params.overlapPctBands,
      share,
      [msg(K.hazardShare, { layer: layer.layerId, ...rangeParams(share.range) })],
      where ? { layer: layer.layerId, attribute: where.attribute } : null,
    );
  },
});
