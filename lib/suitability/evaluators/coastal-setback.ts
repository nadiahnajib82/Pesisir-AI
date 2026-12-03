// dsi.coastal_setback (T-11): how much of the site lies inside the coastal setback zone.

import { z } from 'zod';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { overlapShare, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const CoastalSetbackParams = z.strictObject({
  /** Bands over the share of the site (%) inside setback-zone features. 0 means the site stays clear of the zone. */
  overlapPctBands: BandsSchema,
});

export const coastalSetback = defineEvaluator({
  reads: 'layer',
  params: CoastalSetbackParams,
  evaluate(params, layer, { context }) {
    const share = overlapShare(layer, context.areaM2, () => true);
    if (share === null) return insufficient([msg(layer.features ? K.siteAreaUnknown : K.layerNoFeatures, { layer: layer.layerId })]);
    return decide(params.overlapPctBands, share, [msg(K.setbackShare, { layer: layer.layerId, ...rangeParams(share.range) })], null);
  },
});
