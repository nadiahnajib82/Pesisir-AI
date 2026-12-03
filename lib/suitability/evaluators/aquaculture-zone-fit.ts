// dsi.aquaculture_zone_fit (T-11): how much of the site lies in zones that permit aquaculture.
// Normally limited to aquaculture proposals with the criterion's `appliesTo`.

import { z } from 'zod';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { listValues, overlapShare, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const AquacultureZoneFitParams = z.strictObject({
  /** Zone attribute listing the uses the zone permits (see the dataset's attributeMap). */
  permittedAttribute: z.string().min(1),
  /** Separator between the listed uses, e.g. ";". */
  separator: z.string().min(1),
  /** The listed use that marks an aquaculture zone. */
  use: z.string().trim().min(1),
  /** Bands over the share of the site (%) inside such zones. */
  zonePctBands: BandsSchema,
});

export const aquacultureZoneFit = defineEvaluator({
  reads: 'layer',
  params: AquacultureZoneFitParams,
  evaluate(params, layer, { context }) {
    const use = params.use.toLowerCase();
    const share = overlapShare(layer, context.areaM2, (f) => {
      const permitted = listValues(f.attributes[params.permittedAttribute], params.separator);
      return permitted === null ? null : permitted.includes(use);
    });
    if (share === null) return insufficient([msg(layer.features ? K.siteAreaUnknown : K.layerNoFeatures, { layer: layer.layerId })]);
    return decide(
      params.zonePctBands,
      share,
      [msg(K.aquacultureZoneShare, { layer: layer.layerId, use: params.use, ...rangeParams(share.range) })],
      { layer: layer.layerId, attribute: params.permittedAttribute },
    );
  },
});
