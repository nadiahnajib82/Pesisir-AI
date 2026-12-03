// Calculated CVI path (ARCHITECTURE.md §8.2; brief §6; T-9). Pure: no database, network,
// clock or randomness. Parameters, scoring tables, formula ids and class boundaries come
// only from the methodology passed in; formulas only from the registry by id.
//
// The calculated result reads layers at the site, so its spatial unit is always `site`:
// it can never be mistaken for the UPZP's published NCVI (lib/ncvi).

import type {
  CalcStep,
  Msg,
  SiteContext,
  VulnerabilityComponent,
  VulnerabilityComponentId,
  VulnerabilityParameter,
  VulnerabilityResult,
} from '@/types';
import type { CviMethodology } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { classifyVulnerability } from './classify';
import { FORMULA_REGISTRY, type FormulaRegistry } from './formulas';
import { CVI_MESSAGE_KEYS as K } from './messages';
import { scoreParameter } from './parameters';

/** The parts of the methodology file Module 1 reads. */
export type CviEngineConfig = Pick<CviMethodology, 'version' | 'status' | 'components' | 'classification' | 'publishedNcvi'>;

export interface CviOptions {
  /** Formula registry to look ids up in. Defaults to {@link FORMULA_REGISTRY}; tests may pass their own. */
  formulas?: FormulaRegistry;
}

/** One component's result with the messages and steps that explain it. */
export interface ComponentCalculation {
  component: VulnerabilityComponent;
  contributingFactors: Msg[];
  limitations: Msg[];
  breakdown: CalcStep[];
}

const NONE = '—';

function formatRaw(v: unknown): string {
  if (v === null || v === undefined) return '∅';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
}

function calcComponent(
  id: VulnerabilityComponentId,
  method: Pick<CviEngineConfig, 'components'>,
  context: Pick<SiteContext, 'layers'>,
  options: CviOptions = {},
): ComponentCalculation {
  const registry = options.formulas ?? FORMULA_REGISTRY;
  const config = method.components.find((c) => c.component === id);
  const limitations: Msg[] = [];
  const contributingFactors: Msg[] = [];
  const breakdown: CalcStep[] = [];

  if (!config) {
    limitations.push(msg(K.componentNotConfigured, { component: id }));
    breakdown.push({ label: msg(K.stepFormula, { component: id, formulaId: '' }), expression: NONE, value: null });
    return { component: { component: id, value: null, parameters: [], missing: [] }, contributingFactors, limitations, breakdown };
  }

  const parameters: VulnerabilityParameter[] = [];
  const missing: string[] = [];
  const scores: number[] = [];

  for (const p of config.parameters) {
    const result = scoreParameter(p, context);
    const entry: VulnerabilityParameter = { id: p.id, score: result.kind === 'scored' ? result.score : null };
    if (p.sourceLayer !== undefined) entry.sourceLayer = p.sourceLayer;
    parameters.push(entry);

    const label = msg(K.stepParameter, { component: id, parameterId: p.id });
    if (result.kind === 'scored') {
      scores.push(result.score);
      contributingFactors.push(
        msg(K.factorParameter, {
          component: id,
          parameterId: p.id,
          score: result.score,
          en: p.name.en,
          ms: p.name.ms,
          valueEn: result.matched.en,
          valueMs: result.matched.ms,
        }),
      );
      breakdown.push({ label, expression: `${p.scoring.attribute} = ${formatRaw(result.value)}`, value: result.score });
    } else {
      missing.push(p.id);
      limitations.push(msg(K.parameterMissing, { component: id, parameterId: p.id, reason: result.reason, en: p.name.en, ms: p.name.ms }));
      breakdown.push({ label, expression: `${p.scoring.attribute} = ${formatRaw(result.value)}`, value: null });
    }
  }

  // Decide whether the formula may run. Every reason it may not is reported, not just the first.
  const formulaId = config.formulaId;
  const formula = formulaId === null ? undefined : registry[formulaId];
  let blocked = false;
  const block = (m: Msg) => {
    blocked = true;
    limitations.push(m);
  };

  if (config.parameters.length === 0) block(msg(K.componentNoParameters, { component: id }));
  if (formulaId === null) {
    block(msg(K.formulaNotDefined, { component: id }));
  } else if (!formula) {
    block(msg(K.formulaUnknown, { component: id, formulaId }));
  } else {
    if (formula.component !== id) block(msg(K.formulaWrongComponent, { component: id, formulaId, formulaComponent: formula.component }));
    if (config.formulaStatus !== 'verified') block(msg(K.formulaDraftInConfig, { component: id, formulaId }));
    if (formula.status !== 'verified') block(msg(K.formulaNotVerifiedInCode, { component: id, formulaId }));
  }
  // No verified method defines a rule for partial inputs yet, so any missing parameter blocks it.
  if (missing.length > 0) block(msg(K.componentIncomplete, { component: id, missing: missing.length }));

  let value: number | null = null;
  const stepLabel = msg(K.stepFormula, { component: id, formulaId: formulaId ?? '' });
  if (!blocked && formula && formulaId !== null) {
    const evaluated = formula.evaluate(scores);
    value = evaluated.value;
    if (value === null) limitations.push(msg(K.formulaNoResult, { component: id, formulaId }));
    breakdown.push({ label: stepLabel, expression: evaluated.expression, value });
  } else {
    breakdown.push({ label: stepLabel, expression: formula?.symbolic ?? NONE, value: null });
  }

  return { component: { component: id, value, parameters, missing }, contributingFactors, limitations, breakdown };
}

/** Physical vulnerability (CVIp), from the methodology's CVIp parameters and formula id. */
export const calcCVIp = (method: Pick<CviEngineConfig, 'components'>, context: Pick<SiteContext, 'layers'>, options?: CviOptions) =>
  calcComponent('CVIp', method, context, options);

/** Biodiversity vulnerability (CVIb). No formula is defined yet, so its value stays `null`. */
export const calcCVIb = (method: Pick<CviEngineConfig, 'components'>, context: Pick<SiteContext, 'layers'>, options?: CviOptions) =>
  calcComponent('CVIb', method, context, options);

/** Socio-economic vulnerability (CVIs). No formula is defined yet, so its value stays `null`. */
export const calcCVIs = (method: Pick<CviEngineConfig, 'components'>, context: Pick<SiteContext, 'layers'>, options?: CviOptions) =>
  calcComponent('CVIs', method, context, options);

/** The class step for a breakdown: the class level, or `null` when unclassified. */
export function classStep(classification: CviEngineConfig['classification'], index: number | null): CalcStep {
  const cls = classifyVulnerability(classification, index);
  return { label: msg(K.stepClass), expression: index === null ? NONE : String(index), value: cls?.level ?? null };
}

/**
 * Calculates the three components at site scale. The combined index stays `null`: the
 * methodology defines no combined formula, and none is inferred (brief §6).
 */
export function calculateCvi(method: CviEngineConfig, context: Pick<SiteContext, 'layers'>, options?: CviOptions): VulnerabilityResult {
  const parts = [calcCVIp(method, context, options), calcCVIb(method, context, options), calcCVIs(method, context, options)];
  const index: number | null = null;
  const cls = classifyVulnerability(method.classification, index);

  const limitations: Msg[] = [msg(K.siteScale)];
  if (method.status !== 'verified') limitations.push(msg(K.draftMethod, { version: method.version }));
  for (const p of parts) limitations.push(...p.limitations);
  limitations.push(msg(K.noCombinedFormula));
  if (cls === null) limitations.push(msg(K.unclassified));

  return {
    source: 'calculated',
    spatialUnit: { scale: 'site' },
    components: parts.map((p) => p.component),
    index,
    classLabel: cls?.label ?? null,
    contributingFactors: parts.flatMap((p) => p.contributingFactors),
    limitations,
    breakdown: [
      ...parts.flatMap((p) => p.breakdown),
      { label: msg(K.stepIndex), expression: NONE, value: index },
      classStep(method.classification, index),
    ],
  };
}
