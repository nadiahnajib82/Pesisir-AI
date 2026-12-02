// Module 2: statutory compliance screening (ARCHITECTURE.md §7, §8.4; brief §9–10; T-12).

import type { Msg, VerificationStatus } from './shared';

export type Severity = 'advisory' | 'conditional' | 'prohibited';

/** A rule whose trigger depends on unavailable data is `unresolved`, not `not_triggered`. */
export type RuleStatus = 'triggered' | 'not_triggered' | 'unresolved';

export interface RuleSource {
  document: string;
  section?: string;
  url?: string;
  version: string;
}

export interface RuleFinding {
  ruleId: string;
  title: Msg;
  severity: Severity;
  status: RuleStatus;
  verification: VerificationStatus;
  source: RuleSource;
  authority: string[];
}

export interface ComplianceResult {
  findings: RuleFinding[];
  /** Only a verified, triggered, prohibited rule. Draft prohibitions never land here. */
  verifiedProhibition: RuleFinding | null;
  unresolvedMandatory: RuleFinding[];
}
