// dsi.land_use_compatibility (T-11): does the zoning on the site permit the development type?

import { z } from 'zod';
import { msg } from '@/lib/i18n/msg';
import { BandsSchema } from './bands';
import { decide } from './decide';
import { defineEvaluator, insufficient } from './define';
import { listValues, overlapShare, rangeParams } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const LandUseCompatibilityParams = z.strictObject({
  /** Zone attribute listing the development types the zone permits (see the dataset's attributeMap). */
  permittedAttribute: z.string().min(1),
  /** Separator between the listed types, e.g. ";". */
  separator: z.string().min(1),
  /** Bands over the share of the site (%) in zones that do not permit the development type. */
  nonPermittedPctBands: BandsSchema,
});

export const landUseCompatibility = defineEvaluator({
  reads: 'layer',
  params: LandUseCompatibilityParams,
  evaluate(params, layer, { context }) {
    const type = context.input.developmentType;
    if (type === undefined) return insufficient([msg(K.landUseNoDevelopmentType)]);
    if (layer.features !== undefined && !layer.features.some((f) => f.intersects)) {
      return insufficient([msg(K.landUseNoZone, { layer: layer.layerId })]);
    }
    // Only zoned parts of the site are counted: a part covered by no zone is ignored, not
    // read as non-permitted. Comparing the zones' summed overlap with the site area would
    // turn rounding gaps into "unknown" and make `meets` unreachable. Open for T-21.
    const share = overlapShare(layer, context.areaM2, (f) => {
      const permitted = listValues(f.attributes[params.permittedAttribute], params.separator);
      return permitted === null ? null : !permitted.includes(type);
    });
    if (share === null) return insufficient([msg(layer.features ? K.siteAreaUnknown : K.layerNoFeatures, { layer: layer.layerId })]);
    return decide(
      params.nonPermittedPctBands,
      share,
      [msg(K.landUseNonPermittedShare, { layer: layer.layerId, developmentType: type, ...rangeParams(share.range) })],
      { layer: layer.layerId, attribute: params.permittedAttribute },
    );
  },
});
