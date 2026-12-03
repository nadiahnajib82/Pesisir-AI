// Statutory compliance screening (ARCHITECTURE.md §8.4; brief §9–10; T-12).
// Pure: no database, network, clock or randomness. Rules come only from the pinned rule set
// passed in; no rule value is written here.
//
// Independence: this engine reads the rules and the SiteContext only. It never reads the
// DSI or the vulnerability result, so high vulnerability alone can never create a prohibition.

import type { ComplianceResult, RestrictionLevel, RuleFinding, RuleStatus, SiteContext } from '@/types';
import { configText, type Rule, type RuleSet } from '@/lib/config';
import { all, checkDevelopmentType, checkJurisdiction, checkTrigger, type Check } from './triggers';

/** Only the part of the rule set the screening reads. */
export type ScreeningRules = Pick<RuleSet, 'rules'>;

function statusOf(checks: readonly Check[]): RuleStatus {
  const v = all(checks.map((c) => c.value));
  return v === true ? 'triggered' : v === false ? 'not_triggered' : 'unresolved';
}

/**
 * How a prohibited rule must be shown. Only verified + triggered is definitive; a draft rule is
 * at most a potential restriction, whatever its status (brief §17).
 */
export function restrictionOf(rule: Pick<Rule, 'severity' | 'status'>, status: RuleStatus): RestrictionLevel | null {
  if (rule.severity !== 'prohibited' || status === 'not_triggered') return null;
  if (rule.status !== 'verified') return 'potential_restriction_unverified';
  return status === 'triggered' ? 'verified_prohibition' : 'potential_restriction_unresolved';
}

/**
 * Screen one rule. A rule is triggered when its jurisdiction, development types and every
 * trigger match; not triggered when any of them is false; otherwise unresolved.
 */
export function screenRule(rule: Rule, context: SiteContext): RuleFinding {
  const checks: Check[] = [
    checkJurisdiction(rule, context.input),
    checkDevelopmentType(rule, context.input),
    ...rule.triggers.map((t) => checkTrigger(t, context)),
  ];
  const status = statusOf(checks);
  const { document, section, url, version } = rule.source;

  return {
    ruleId: rule.id,
    title: configText(rule.title),
    description: configText(rule.triggerLabel),
    severity: rule.severity,
    status,
    verification: rule.status,
    restriction: restrictionOf(rule, status),
    source: { document, ...(section ? { section } : {}), ...(url ? { url } : {}), version },
    authority: [...rule.agencies],
    evidence: checks.map((c) => c.evidence),
  };
}

/** Screen every rule in the pinned rule set against the site, in rule-set order. */
export function screenCompliance(ruleSet: ScreeningRules, context: SiteContext): ComplianceResult {
  const findings = ruleSet.rules.map((r) => screenRule(r, context));
  return {
    findings,
    verifiedProhibition: findings.find((f) => f.restriction === 'verified_prohibition') ?? null,
    potentialRestrictions: findings.filter(
      (f) => f.restriction === 'potential_restriction_unverified' || f.restriction === 'potential_restriction_unresolved',
    ),
    unresolvedMandatory: findings.filter(
      (f) => f.status === 'unresolved' && f.verification === 'verified' && f.severity !== 'advisory',
    ),
  };
}
