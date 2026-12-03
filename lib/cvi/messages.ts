// Message keys produced by Module 1 (lib/cvi and lib/ncvi). Rendered by messages/{en,ms}.json
// (T-17). Engines return these keys with values, never English text.

export const CVI_MESSAGE_KEYS = {
  // ---- calculated path: parameters ----
  /** A parameter could not be scored. params: component, parameterId, reason (one of PARAMETER_MISSING_REASONS), en, ms. */
  parameterMissing: 'cvi.limitation.parameter_missing',
  /** A parameter scored from site data. params: component, parameterId, score, en, ms (parameter name), valueEn, valueMs (matched category or range). */
  factorParameter: 'cvi.factor.parameter',

  // ---- calculated path: components ----
  /** The methodology lists no such component. params: component. */
  componentNotConfigured: 'cvi.limitation.component_not_configured',
  /** The component lists no parameters. params: component. */
  componentNoParameters: 'cvi.limitation.component_no_parameters',
  /** The methodology defines no formula for the component. params: component. */
  formulaNotDefined: 'cvi.limitation.formula_not_defined',
  /** The configured formula id is not in the registry. params: component, formulaId. */
  formulaUnknown: 'cvi.limitation.formula_unknown',
  /** The configured formula belongs to another component. params: component, formulaId, formulaComponent. */
  formulaWrongComponent: 'cvi.limitation.formula_wrong_component',
  /** The methodology marks the formula draft, so it does not run. params: component, formulaId. */
  formulaDraftInConfig: 'cvi.limitation.formula_draft',
  /** The registered implementation is not yet verified against its source, so it does not run. params: component, formulaId. */
  formulaNotVerifiedInCode: 'cvi.limitation.formula_not_verified',
  /** At least one parameter is missing and no verified rule for partial inputs exists. params: component, missing (count). */
  componentIncomplete: 'cvi.limitation.component_incomplete',
  /** The formula has no defined result for these scores. params: component, formulaId. */
  formulaNoResult: 'cvi.limitation.formula_no_result',

  // ---- calculated path: result ----
  /** The methodology defines no combined index formula, so the calculated index stays null. */
  noCombinedFormula: 'cvi.limitation.no_combined_formula',
  /** The methodology file is a draft. params: version. */
  draftMethod: 'cvi.limitation.draft_method',
  /** No verified class boundaries: the value is shown unclassified (draft method). */
  unclassified: 'cvi.limitation.unclassified',
  /** The calculated result reads layers at the site, not at UPZP scale. */
  siteScale: 'cvi.limitation.site_scale',

  // ---- breakdown step labels ----
  /** params: component, parameterId */
  stepParameter: 'cvi.step.parameter',
  /** params: component, formulaId (empty when none) */
  stepFormula: 'cvi.step.formula',
  stepIndex: 'cvi.step.index',
  /** params: upzp, document */
  stepPublished: 'ncvi.step.published',
  stepClass: 'cvi.step.class',

  // ---- published path ----
  /** Published NCVI is for the whole UPZP, never a lot-level result. params: upzp. */
  ncviUpzpScale: 'ncvi.limitation.upzp_scale',
  /** The methodology names no source for published NCVI. */
  ncviNotConfigured: 'ncvi.limitation.not_configured',
  /** The site is not inside any UPZP in the pinned data. */
  ncviNoUpzp: 'ncvi.limitation.no_upzp',
  /** The UPZP has no published NCVI. params: upzp. */
  ncviNotPublished: 'ncvi.limitation.not_published',
  /** The UPZP comes from a different dataset than the methodology names. params: upzp, datasetId, expected. */
  ncviSourceMismatch: 'ncvi.limitation.source_mismatch',
  /** The UPZP dataset is demo data. params: datasetId, version. */
  ncviDemoData: 'ncvi.limitation.demo_data',
  /** The UPZP dataset is not verified. params: datasetId, version. */
  ncviUnverifiedData: 'ncvi.limitation.unverified_data',
} as const;

/** Why a parameter has no score. Sent as `params.reason` with `parameterMissing`. */
export const PARAMETER_MISSING_REASONS = {
  /** The methodology names no layer to read the parameter from. */
  noSourceLayer: 'no_source_layer',
  /** The layer was not requested for this site, so the context holds no finding for it. */
  layerNotRequested: 'layer_not_requested',
  /** The layer is unavailable (not loaded, not pinned, empty, or coverage unknown). */
  layerUnavailable: 'layer_unavailable',
  /** The layer has no matching feature at the site: no value, not a score of 0. */
  noFeatureAtSite: 'no_feature_at_site',
  /** The matching feature has no value for the scored attribute. */
  attributeMissing: 'attribute_missing',
  /** The value is not in the parameter's scoring table. */
  unscoredValue: 'unscored_value',
  /** Features at the site carry different values and the method defines no rule to combine them. */
  conflictingValues: 'conflicting_values',
} as const;
export type ParameterMissingReason = (typeof PARAMETER_MISSING_REASONS)[keyof typeof PARAMETER_MISSING_REASONS];
