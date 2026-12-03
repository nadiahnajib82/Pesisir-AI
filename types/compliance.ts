// Module 2: statutory compliance screening (ARCHITECTURE.md §7, §8.4; brief §9–10; T-12).

import type { Msg, VerificationStatus } from './shared';

export type Severity = 'advisory' | 'conditional' | 'prohibited';

/** A rule whose trigger depends on unavailable data is `unresolved`, not `not_triggered`. */
export type RuleStatus = 'triggered' | 'not_triggered' | 'unresolved';

/**
 * How a `prohibited` rule that was not ruled out must be shown (ARCHITECTURE.md §8.4):
 * - `verified_prohibition`: verified and triggered, the only definitive prohibition;
 * - `potential_restriction_unverified`: a draft rule, triggered or unresolved. Never definitive;
 * - `potential_restriction_unresolved`: a verified rule that could not be decided for lack of data.
 */
export type RestrictionLevel =
  | 'verified_prohibition'
  | 'potential_restriction_unverified'
  | 'potential_restriction_unresolved';

export interface RuleSource {
  document: string;
  section?: string;
  url?: string;
  version: string;
}

export interface RuleFinding {
  ruleId: string;
  title: Msg;
  /** What the rule looks for, from the rule's `triggerLabel` (e.g. "mangrove within 500 m"). */
  description: Msg;
  severity: Severity;
  status: RuleStatus;
  verification: VerificationStatus;
  /** `null` unless the rule is `prohibited` and its status is not `not_triggered`. */
  restriction: RestrictionLevel | null;
  source: RuleSource;
  authority: string[];
  /** Why the rule has its status: one message per condition checked (jurisdiction, development type, triggers). */
  evidence: Msg[];
}

export interface ComplianceResult {
  findings: RuleFinding[];
  /** Only a verified, triggered, prohibited rule. Draft prohibitions never land here. */
  verifiedProhibition: RuleFinding | null;
  /** Prohibited rules that are not definitive but were not ruled out either (draft, or unresolved). */
  potentialRestrictions: RuleFinding[];
  /** Verified, non-advisory rules that could not be decided: mandatory once confirmed (§8.6). */
  unresolvedMandatory: RuleFinding[];
}
