// Message keys produced by the DSI criterion evaluators (T-11). Rendered by
// messages/{en,ms}.json (T-17). Evaluators return these keys with values, never English text.
//
// Shared params: `layer` is a layer id; `min` and `max` bound a measured value that unknown
// data leaves uncertain (equal when it is known; `max` absent when there is no upper limit);
// `outcome` is a CriterionOutcome.

export const DSI_EVALUATOR_MESSAGE_KEYS = {
  // ---- any criterion ----
  /** The layer's dataset is unavailable (not loaded, not pinned, empty, outside coverage). params: layer. Followed by lib/geo's own reason when it gave one. */
  layerUnavailable: 'dsi.evidence.layer.unavailable',
  /** The SiteContext has no finding for the layer: it was not requested. params: layer. */
  layerNotInContext: 'dsi.evidence.layer.not_in_context',
  /** The layer finding has no feature list to measure. params: layer. */
  layerNoFeatures: 'dsi.evidence.layer.no_features',
  /** Needs the site's area, which only a site polygon has. params: layer. */
  siteAreaUnknown: 'dsi.evidence.site.area_unknown',
  /** Features whose attribute is not assigned could change the outcome. params: layer, attribute, count. */
  attributeUnknown: 'dsi.evidence.layer.attribute_unknown',
  /** The criterion only applies to some development types and none was given. params: appliesTo (comma-separated). */
  developmentTypeUnknown: 'dsi.evidence.development_type.unknown',
  /** The criterion does not apply to this development type. params: developmentType, appliesTo (comma-separated). */
  developmentTypeNotCovered: 'dsi.evidence.development_type.not_covered',

  // ---- coastal vulnerability (reuses Module 1) ----
  /** The Module 1 index. params: index, source (published | calculated), outcome. */
  vulnerabilityIndex: 'dsi.evidence.vulnerability.index',
  /** Module 1 gave no index, so there is nothing to compare. params: source. */
  vulnerabilityNoIndex: 'dsi.evidence.vulnerability.no_index',
  /** The index applies to the whole UPZP, not to the lot. params: upzp. */
  vulnerabilityUpzpScale: 'dsi.evidence.vulnerability.upzp_scale',

  // ---- coastal setback ----
  /** Share of the site inside the setback zone, %. params: layer, min, max. */
  setbackShare: 'dsi.evidence.setback.share',

  // ---- land-use compatibility ----
  /** Share of the site in zones that do not permit the development type, %. params: layer, developmentType, min, max. */
  landUseNonPermittedShare: 'dsi.evidence.land_use.non_permitted_share',
  /** No zone covers the site, so compatibility is unknown. params: layer. */
  landUseNoZone: 'dsi.evidence.land_use.no_zone',
  /** No development type was given to check against the zoning. */
  landUseNoDevelopmentType: 'dsi.evidence.land_use.no_development_type',

  // ---- environmental sensitivity ----
  /** Distance to the nearest sensitive area, m. params: layer, min, max. */
  environmentNearest: 'dsi.evidence.environment.nearest',
  /** No sensitive area within the searched distance. params: layer, radiusM. */
  environmentNoneWithin: 'dsi.evidence.environment.none_within',

  // ---- hazard exposure ----
  /** Share of the site inside the hazard area, %. params: layer, min, max. */
  hazardShare: 'dsi.evidence.hazard.share',

  // ---- biodiversity ----
  /** Distance to the nearest protected or high-value habitat, m. params: layer, attribute, min, max. */
  biodiversityNearest: 'dsi.evidence.biodiversity.nearest',
  /** No protected or high-value habitat within the searched distance. params: layer, attribute, radiusM. */
  biodiversityNoneWithin: 'dsi.evidence.biodiversity.none_within',

  // ---- development activities ----
  /** One selected activity and what it means for the criterion. params: activity, outcome. */
  activitySelected: 'dsi.evidence.activities.selected',
  /** A selected activity the config does not list, so its effect is unknown. params: activity. */
  activityUnlisted: 'dsi.evidence.activities.unlisted',
  /** No activities were selected. */
  activitiesNone: 'dsi.evidence.activities.none',
  /** The development form's activities were not given. */
  activitiesUnknown: 'dsi.evidence.activities.unknown',

  // ---- geological stability ----
  /** One geology unit on the site and its class. params: layer, attribute, value, outcome. */
  geologyClass: 'dsi.evidence.geology.class',
  /** A geology unit on the site has a class the config does not list. params: layer, attribute, value. */
  geologyClassUnlisted: 'dsi.evidence.geology.class_unlisted',
  /** No geology unit covers the site. params: layer. */
  geologyNotMapped: 'dsi.evidence.geology.not_mapped',

  // ---- aquaculture zone fit ----
  /** Share of the site in zones that permit aquaculture, %. params: layer, use, min, max. */
  aquacultureZoneShare: 'dsi.evidence.aquaculture.zone_share',
} as const;
