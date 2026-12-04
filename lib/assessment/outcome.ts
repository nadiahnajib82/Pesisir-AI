// Overall screening outcome by explicit precedence (ARCHITECTURE.md §8.5, ADR-06; T-14). Pure.
//
//   1. a verified, applicable prohibition        → prohibited_under_applicable_criteria
//   2. site not in coverage, DSI insufficient, or a mandatory check unresolved
//                                                → insufficient_information
//   3. a validated score-to-class mapping        → the class from config
//   4. otherwise                                 → no class (value null): numeric DSI only
//
// The DSI itself is never hidden: the result keeps it next to the outcome in every case.

import { BANDED_OUTCOMES } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { SCREENING_OUTCOME_KEY_PREFIX } from '@/lib/suitability';
import type { ComplianceResult, DsiResult, OverallOutcome, ScreeningOutcome, SiteContext } from '@/types';

/** The class a validated band gave, read back from the DSI's class label. `null` if none. */
export function bandedOutcome(dsi: Pick<DsiResult, 'classLabel'>): ScreeningOutcome | null {
  const key = dsi.classLabel?.key;
  const prefix = `${SCREENING_OUTCOME_KEY_PREFIX}.`;
  if (!key?.startsWith(prefix)) return null;
  const outcome = key.slice(prefix.length);
  return (BANDED_OUTCOMES as readonly string[]).includes(outcome) ? (outcome as ScreeningOutcome) : null;
}

export function deriveOutcome(
  dsi: Pick<DsiResult, 'value' | 'classLabel'>,
  compliance: Pick<ComplianceResult, 'verifiedProhibition' | 'unresolvedMandatory'>,
  context: Pick<SiteContext, 'inSupportedArea'>,
): OverallOutcome {
  // 1. A verified prohibition wins, however high the DSI. Draft rules never land here (T-12).
  const prohibition = compliance.verifiedProhibition;
  if (prohibition) {
    return {
      value: 'prohibited_under_applicable_criteria',
      reason: msg('assessment.outcome.verified_prohibition', { rule: prohibition.ruleId }),
      overriddenBy: prohibition.ruleId,
    };
  }

  // 2. Outside the supported area, or coverage unknown: no class can be given.
  if (context.inSupportedArea === 'no') {
    return { value: 'insufficient_information', reason: msg('assessment.outcome.outside_supported_area') };
  }
  if (context.inSupportedArea === 'unknown') {
    return { value: 'insufficient_information', reason: msg('assessment.outcome.coverage_unknown') };
  }
  if (dsi.value.kind === 'insufficient_information') {
    return { value: 'insufficient_information', reason: msg('assessment.outcome.dsi_insufficient') };
  }
  if (dsi.value.kind === 'no_applicable_criteria') {
    return { value: null, reason: msg('assessment.outcome.no_applicable_criteria') };
  }
  // Unknown mandatory checks prevent a definitive suitability outcome (brief: override tests).
  if (compliance.unresolvedMandatory.length > 0) {
    return {
      value: 'insufficient_information',
      reason: msg('assessment.outcome.unresolved_mandatory', { count: compliance.unresolvedMandatory.length }),
    };
  }

  // 3. A class only from verified bands in config (lib/suitability `classify`).
  const banded = bandedOutcome(dsi);
  if (banded) return { value: banded, reason: msg('assessment.outcome.validated_mapping') };

  // 4. No validated mapping: the numeric, preliminary DSI and the rule findings only.
  return { value: null, reason: msg('assessment.outcome.no_validated_mapping') };
}
