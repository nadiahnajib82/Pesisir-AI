// The assembled result shown on screen and in the report (ARCHITECTURE.md §7, §8.5; T-14).

import type { ChecklistItem, MatrixRow } from './checklist';
import type { ComplianceResult } from './compliance';
import type { SiteContext } from './geo';
import type { Msg, Provenance } from './shared';
import type { DsiResult } from './suitability';
import type { VulnerabilityResult } from './vulnerability';

export type ScreeningOutcome =
  | 'potentially_suitable'
  | 'conditionally_suitable'
  | 'significant_constraints'
  | 'prohibited_under_applicable_criteria'
  | 'insufficient_information';

export interface OverallOutcome {
  /** `null` when no validated score-to-class mapping exists: show numeric DSI only. */
  value: ScreeningOutcome | null;
  reason: Msg;
  /** Rule id of the verified prohibition that took precedence, if any. */
  overriddenBy?: string;
}

export interface AssessmentResult {
  /** Hash of inputs + all pinned versions. */
  id: string;
  context: SiteContext;
  vulnerability: VulnerabilityResult;
  dsi?: DsiResult;
  compliance?: ComplianceResult;
  outcome?: OverallOutcome;
  checklist: ChecklistItem[];
  matrix: MatrixRow[];
  provenance: Provenance;
}
