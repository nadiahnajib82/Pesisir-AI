// Submission checklist and decision matrix (ARCHITECTURE.md §8.6; brief §9–10; T-13).
// §7 uses these types without defining them; they are defined here from §8.6 and the mockup.

import type { Msg, Tri, VerificationStatus } from './shared';

/**
 * - `required`: a verified rule for this jurisdiction applies.
 * - `conditional`: triggered by a draft rule, or applies under conditions.
 * - `to_confirm`: missing data or an unresolved rule. Never shown as "not required".
 */
export type ChecklistGroup = 'required' | 'conditional' | 'to_confirm';

export interface ChecklistItem {
  id: string;
  /** Required study or document, e.g. coastal engineering / hydraulic study. */
  title: Msg;
  group: ChecklistGroup;
  /** What triggered the item, e.g. coastal engineering works. */
  trigger: Msg;
  applicability: Tri;
  agency: string;
  source: {
    document: string;
    section?: string;
    url?: string;
  };
  verification: VerificationStatus;
  /** Every checklist item comes from a rule. */
  ruleId: string;
}

export type MatrixIssueType =
  | 'setback_conflict'
  | 'erosion_exposure'
  | 'ecosystem_overlap'
  | 'land_use_incompatibility'
  | 'geological_instability'
  | 'missing_information'
  | 'verified_prohibition';

export interface MatrixRow {
  issue: MatrixIssueType;
  action: Msg;
  /** Indicative referral agency, e.g. `PBT / JPS`. */
  referral: string;
  /** The criteria and rules that raised this issue. At least one is always present. */
  raisedBy: {
    criterionIds: string[];
    ruleIds: string[];
  };
}
