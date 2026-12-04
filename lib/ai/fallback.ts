// Deterministic explanation templates (ARCHITECTURE.md §10; T-16). Pure.
//
// Built from the finished AssessmentResult only, as translatable messages, so the explanation
// is complete without AI and follows the language the reader picked (messages/en.json,
// messages/ms.json). Unknown stays unknown: missing data is named as missing, never as a pass.

import { CONFIG_TEXT_KEY } from '@/lib/i18n/format';
import { msg } from '@/lib/i18n/msg';
import type { AssessmentResult, ChecklistGroup, CriterionOutcome, Msg } from '@/types';

export type FallbackSectionId = 'outcome' | 'vulnerability' | 'suitability' | 'compliance' | 'checklist' | 'actions' | 'notes';

export interface FallbackSection {
  id: FallbackSectionId;
  /** Sentences, rendered one after another as one paragraph. */
  lines: Msg[];
}

export interface FallbackExplanation {
  sections: FallbackSection[];
}

/** How many contributing factors, limitations or actions the short explanation lists. */
export const MAX_LISTED = 3;

/** Every message key the templates use (messages/en.json, messages/ms.json under `ai.fallback`). */
export const FALLBACK_MESSAGE_KEYS = {
  outcomeNotRun: 'ai.fallback.outcome.not_run',
  outcomeClass: 'ai.fallback.outcome.class',
  outcomeNoClass: 'ai.fallback.outcome.no_class',
  vulnerabilityUnknown: 'ai.fallback.vulnerability.unknown',
  vulnerabilityIndex: 'ai.fallback.vulnerability.index',
  vulnerabilityClass: 'ai.fallback.vulnerability.class',
  vulnerabilityUnclassified: 'ai.fallback.vulnerability.unclassified',
  vulnerabilityLimitations: 'ai.fallback.vulnerability.limitations',
  dsiScore: 'ai.fallback.dsi.score',
  dsiPreliminary: 'ai.fallback.dsi.preliminary',
  dsiInsufficient: 'ai.fallback.dsi.insufficient',
  dsiNoApplicable: 'ai.fallback.dsi.no_applicable',
  dsiMeets: 'ai.fallback.dsi.meets',
  dsiCriterion: 'ai.fallback.dsi.criterion',
  dsiCriterionUnnamed: 'ai.fallback.dsi.criterion_unnamed',
  dsiUnknownApplicability: 'ai.fallback.dsi.unknown_applicability',
  verifiedProhibition: 'ai.fallback.compliance.verified_prohibition',
  verifiedProhibitionUnnamed: 'ai.fallback.compliance.verified_prohibition_unnamed',
  noVerifiedProhibition: 'ai.fallback.compliance.no_verified_prohibition',
  potential: 'ai.fallback.compliance.potential',
  potentialUnnamed: 'ai.fallback.compliance.potential_unnamed',
  triggered: 'ai.fallback.compliance.triggered',
  triggeredUnnamed: 'ai.fallback.compliance.triggered_unnamed',
  unresolved: 'ai.fallback.compliance.unresolved',
  unresolvedMandatory: 'ai.fallback.compliance.unresolved_mandatory',
  checklistNone: 'ai.fallback.checklist.none',
  checklistCounts: 'ai.fallback.checklist.counts',
  requiredItem: 'ai.fallback.checklist.required_item',
  requiredItemUnnamed: 'ai.fallback.checklist.required_item_unnamed',
  action: 'ai.fallback.action.named',
  actionUnnamed: 'ai.fallback.action.unnamed',
  demo: 'ai.fallback.notes.demo',
  screeningOnly: 'ai.fallback.notes.screening_only',
} as const;

const K = FALLBACK_MESSAGE_KEYS;

/** Rounded the way the scorecard shows them, so template and AI text quote the same figures. */
export const roundPct = (v: number): number => Math.round(v * 10) / 10;
export const roundIndex = (v: number): number => Math.round(v * 100) / 100;

/**
 * Params that let a template show a config wording (criterion, rule, document or action name)
 * as `{name}` in the active language. Other messages are passed through as their own line.
 */
function nameParams(m: Msg): Record<string, string | number> | null {
  if (m.key !== CONFIG_TEXT_KEY || !m.params) return null;
  const { en, ms } = m.params;
  return en === undefined ? null : { en, ms: ms ?? en };
}

/** A sentence about a named thing: `{name}` filled from config wording, else the name on its own line first. */
function named(key: string, unnamedKey: string, name: Msg, params: Record<string, string | number> = {}): Msg[] {
  const p = nameParams(name);
  return p ? [msg(key, { ...params, ...p })] : [name, msg(unnamedKey, params)];
}

/** Criteria shown in the explanation, worst first. `meets` and `not_applicable` are counted, not listed. */
const LISTED_OUTCOMES: CriterionOutcome[] = ['does_not_meet', 'conditional', 'insufficient_information'];

function outcomeSection(r: AssessmentResult): FallbackSection {
  const lines: Msg[] = [];
  if (!r.outcome) lines.push(msg(K.outcomeNotRun));
  else {
    lines.push(r.outcome.value ? msg(K.outcomeClass, { outcome: r.outcome.value }) : msg(K.outcomeNoClass));
    lines.push(r.outcome.reason);
  }
  return { id: 'outcome', lines };
}

function vulnerabilitySection(r: AssessmentResult): FallbackSection {
  const v = r.vulnerability;
  const lines: Msg[] = [];
  if (v.index === null) lines.push(msg(K.vulnerabilityUnknown));
  else lines.push(msg(K.vulnerabilityIndex, { index: roundIndex(v.index), source: v.source }));
  if (v.index !== null) lines.push(v.classLabel ? msg(K.vulnerabilityClass) : msg(K.vulnerabilityUnclassified));
  if (v.classLabel) lines.push(v.classLabel);
  lines.push(...v.contributingFactors.slice(0, MAX_LISTED));
  if (v.limitations.length > 0) {
    lines.push(msg(K.vulnerabilityLimitations, { count: v.limitations.length }));
    lines.push(...v.limitations.slice(0, MAX_LISTED));
  }
  return { id: 'vulnerability', lines };
}

function suitabilitySection(r: AssessmentResult): FallbackSection | null {
  const d = r.dsi;
  if (!d) return null;
  const lines: Msg[] = [];
  if (d.value.kind === 'score') {
    lines.push(msg(K.dsiScore, { dsi: roundPct(d.value.dsiPct), coverage: roundPct(d.value.coveragePct) }));
    if (d.value.preliminary) lines.push(msg(K.dsiPreliminary));
  } else if (d.value.kind === 'insufficient_information') lines.push(msg(K.dsiInsufficient));
  else lines.push(msg(K.dsiNoApplicable));

  const meets = d.criteria.filter((c) => c.outcome === 'meets').length;
  if (meets > 0) lines.push(msg(K.dsiMeets, { count: meets }));
  for (const outcome of LISTED_OUTCOMES) {
    for (const c of d.criteria.filter((x) => x.outcome === outcome)) lines.push(...named(K.dsiCriterion, K.dsiCriterionUnnamed, c.name, { outcome }));
  }
  if (d.counts.unknownApplicability > 0) lines.push(msg(K.dsiUnknownApplicability, { count: d.counts.unknownApplicability }));
  return { id: 'suitability', lines };
}

function complianceSection(r: AssessmentResult): FallbackSection | null {
  const c = r.compliance;
  if (!c) return null;
  const lines: Msg[] = [];
  if (c.verifiedProhibition) lines.push(...named(K.verifiedProhibition, K.verifiedProhibitionUnnamed, c.verifiedProhibition.title));
  else lines.push(msg(K.noVerifiedProhibition));
  for (const f of c.potentialRestrictions) {
    if (f.restriction) lines.push(...named(K.potential, K.potentialUnnamed, f.title, { level: f.restriction }));
  }
  for (const f of c.findings.filter((x) => x.status === 'triggered' && x.restriction === null)) {
    lines.push(...named(K.triggered, K.triggeredUnnamed, f.title, { severity: f.severity }));
  }
  const unresolved = c.findings.filter((x) => x.status === 'unresolved').length;
  if (unresolved > 0) lines.push(msg(K.unresolved, { count: unresolved }));
  if (c.unresolvedMandatory.length > 0) lines.push(msg(K.unresolvedMandatory, { count: c.unresolvedMandatory.length }));
  return { id: 'compliance', lines };
}

function checklistSection(r: AssessmentResult): FallbackSection {
  const count = (g: ChecklistGroup): number => r.checklist.filter((i) => i.group === g).length;
  const lines: Msg[] = [];
  if (r.checklist.length === 0) lines.push(msg(K.checklistNone));
  else {
    lines.push(msg(K.checklistCounts, { required: count('required'), conditional: count('conditional'), to_confirm: count('to_confirm') }));
    for (const i of r.checklist.filter((x) => x.group === 'required')) lines.push(...named(K.requiredItem, K.requiredItemUnnamed, i.title, { agency: i.agency }));
  }
  return { id: 'checklist', lines };
}

function actionsSection(r: AssessmentResult): FallbackSection | null {
  if (r.matrix.length === 0) return null;
  const lines = r.matrix.slice(0, MAX_LISTED).flatMap((row) => named(K.action, K.actionUnnamed, row.action, { referral: row.referral }));
  return { id: 'actions', lines };
}

function notesSection(r: AssessmentResult): FallbackSection {
  const lines: Msg[] = [];
  if (r.provenance.isDemo) lines.push(msg(K.demo));
  lines.push(msg(K.screeningOnly));
  return { id: 'notes', lines };
}

/** The template explanation of a result. Always complete: needs no AI, network or key. */
export function buildFallback(result: AssessmentResult): FallbackExplanation {
  const sections = [
    outcomeSection(result),
    vulnerabilitySection(result),
    suitabilitySection(result),
    complianceSection(result),
    checklistSection(result),
    actionsSection(result),
    notesSection(result),
  ].filter((s): s is FallbackSection => s !== null && s.lines.length > 0);
  return { sections };
}

/**
 * The explanation as paragraphs of text, one per section, rendered with the active locale's
 * translator. A sentence without closing punctuation (a class label, an action) gets a full stop.
 */
export function renderFallback(fallback: FallbackExplanation, render: (m: Msg) => string): string[] {
  return fallback.sections.map((s) =>
    s.lines
      .map(render)
      .map((text) => text.trim())
      .filter((text) => text.length > 0)
      .map((text) => (/[.!?:;…]$/.test(text) ? text : `${text}.`))
      .join(' '),
  );
}
