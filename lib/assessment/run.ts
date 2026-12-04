// The orchestrator: one AssessmentResult from a SiteContext and the loaded config
// (ARCHITECTURE.md §6, §8.5; T-14). Pure: no database, network or clock. The route handler
// loads the config and the SiteContext, and passes the time in as `assessedAt`.

import { createHash } from 'node:crypto';

import { buildChecklist } from '@/lib/checklist';
import { screenCompliance } from '@/lib/compliance';
import type { ActiveConfig } from '@/lib/config';
import { buildMatrix } from '@/lib/matrix';
import { assessSuitability } from '@/lib/suitability';
import type { AssessmentInput, AssessmentResult, Provenance, SiteContext, VersionRef } from '@/types';
import { canonicalInput, stableStringify } from './input';
import { deriveOutcome } from './outcome';
import { assessVulnerability } from './vulnerability';

/** The parts of the active config an assessment depends on. */
export type AssessmentConfig = Pick<ActiveConfig, 'methodology' | 'dsiConfig' | 'rules' | 'matrix' | 'datasets' | 'isDraft'>;

/** Bump when the shape of a result changes, so old ids never match new results. */
export const RESULT_ID_VERSION = 1;

/** Module 2 runs when the input has a site polygon and a development type. */
export const isModule2 = (input: AssessmentInput): boolean => input.site !== undefined && input.developmentType !== undefined;

/**
 * Hash of the canonical inputs and every pinned version (config files and all dataset pins).
 * Same inputs + same pins → same id; `notes` and `assessedAt` never change it.
 */
export function assessmentId(input: AssessmentInput, config: AssessmentConfig): string {
  const ref = (r: VersionRef) => ({ id: r.id, version: r.version, status: r.status });
  const payload = stableStringify({
    v: RESULT_ID_VERSION,
    input: canonicalInput(input),
    config: {
      methodology: ref(config.methodology.ref),
      dsiConfig: ref(config.dsiConfig.ref),
      rules: ref(config.rules.ref),
      matrix: ref(config.matrix.ref),
    },
    datasets: config.datasets,
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

export interface RunAssessmentArgs {
  context: SiteContext;
  config: AssessmentConfig;
  /** ISO 8601 date-time from the route handler. Not part of the id. */
  assessedAt: string;
}

export function runAssessment({ context, config, assessedAt }: RunAssessmentArgs): AssessmentResult {
  const { input } = context;
  const vulnerability = assessVulnerability(config.methodology.config, context);
  const module2 = isModule2(input);

  const result: AssessmentResult = {
    id: assessmentId(input, config),
    context,
    vulnerability,
    checklist: [],
    matrix: [],
    provenance: provenance(context, config, assessedAt, module2),
  };

  if (module2) {
    const dsi = assessSuitability(config.dsiConfig.config, { context, vulnerability });
    const compliance = screenCompliance(config.rules.config, context);
    result.dsi = dsi;
    result.compliance = compliance;
    result.outcome = deriveOutcome(dsi, compliance, context);
    result.checklist = buildChecklist(config.rules.config, compliance);
    result.matrix = buildMatrix(config.matrix.config, { dsi, compliance });
  }
  return result;
}

/** Every version the result depends on. `isDemo` if any of them is draft or demo (P9). */
export function provenance(context: SiteContext, config: AssessmentConfig, assessedAt: string, module2: boolean): Provenance {
  const datasets = [...context.datasets].sort((a, b) => a.id.localeCompare(b.id) || a.version.localeCompare(b.version));
  const out: Provenance = { datasets, methodology: config.methodology.ref, assessedAt, isDemo: false };
  if (module2) {
    out.dsiConfig = config.dsiConfig.ref;
    out.rules = config.rules.ref;
    out.matrix = config.matrix.ref;
  }
  const refs = [out.methodology, out.dsiConfig, out.rules, out.matrix].filter((r): r is VersionRef => r !== undefined);
  out.isDemo =
    config.isDraft ||
    refs.some((r) => r.status !== 'verified') ||
    datasets.some((d) => d.isDemo || d.status !== 'verified');
  return out;
}
