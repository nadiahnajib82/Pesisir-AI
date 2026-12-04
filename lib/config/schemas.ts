// Zod schemas for every versioned file in data/ (ARCHITECTURE.md §9.2; T-3).
//
// The schemas fix the *shape* of the methodology, never its values: no weight, band,
// threshold, scoring table or formula is written here. Lists may be empty, so a draft
// placeholder file is valid until the real values are agreed (T-21).

import { z } from 'zod';
import {
  DEVELOPMENT_TYPES,
  type CriterionCategory,
  type CriterionOutcome,
  type MatrixIssueType,
  type RestrictionLevel,
  type RuleStatus,
  type ScreeningOutcome,
  type Severity,
  type VulnerabilityComponentId,
} from '@/types';
import {
  ConfigVersionSchema,
  DatasetVersionSchema,
  IsoDateSchema,
  ItemIdSchema,
  LocalizedTextSchema,
  RegistryIdSchema,
  SlugSchema,
  SourceDocumentSchema,
  VerificationStatusSchema,
  checkUniqueIds,
  versionedFileShape,
} from './common';

// ---------- enums kept in step with types/ (checked in tests/config/schema-types.test-d.ts) ----------

export const VULNERABILITY_COMPONENTS = ['CVIp', 'CVIb', 'CVIs'] as const satisfies readonly VulnerabilityComponentId[];
export const CRITERION_CATEGORIES = [
  'statutory',
  'policy',
  'guideline',
  'professional',
  'pesisirai',
] as const satisfies readonly CriterionCategory[];
export const SEVERITIES = ['advisory', 'conditional', 'prohibited'] as const satisfies readonly Severity[];
export const MATRIX_ISSUE_TYPES = [
  'setback_conflict',
  'erosion_exposure',
  'ecosystem_overlap',
  'land_use_incompatibility',
  'geological_instability',
  'missing_information',
  'verified_prohibition',
] as const satisfies readonly MatrixIssueType[];
export const CRITERION_OUTCOMES = [
  'meets',
  'conditional',
  'does_not_meet',
  'insufficient_information',
  'not_applicable',
] as const satisfies readonly CriterionOutcome[];
export const RULE_STATUSES = ['triggered', 'not_triggered', 'unresolved'] as const satisfies readonly RuleStatus[];
export const RESTRICTION_LEVELS = [
  'verified_prohibition',
  'potential_restriction_unverified',
  'potential_restriction_unresolved',
] as const satisfies readonly RestrictionLevel[];
/** Screening classes a validated DSI band may map to (prohibited and insufficient are never bands). */
export const BANDED_OUTCOMES = [
  'potentially_suitable',
  'conditionally_suitable',
  'significant_constraints',
] as const satisfies readonly ScreeningOutcome[];

/** Overlay operations, matching T-2's `overlay_op` enum. */
export const OVERLAY_OPS = ['intersects', 'within', 'distance', 'contains'] as const;

// ---------- helpers ----------

const finite = z.number().finite();

/** A half-open numeric interval [min, max). Either end may be open (null). */
const IntervalShape = { min: finite.nullable(), max: finite.nullable() };

/** Intervals must each have min < max and be sorted without overlapping. */
function checkIntervals(
  items: readonly { min: number | null; max: number | null }[],
  ctx: z.RefinementCtx,
  path: (string | number)[],
): void {
  items.forEach((item, i) => {
    if (item.min !== null && item.max !== null && item.min >= item.max) {
      ctx.addIssue({ code: 'custom', message: 'min must be below max', path: [...path, i] });
    }
    const prev = items[i - 1];
    if (!prev) return;
    if (prev.max === null || item.min === null || item.min < prev.max) {
      ctx.addIssue({ code: 'custom', message: 'intervals must be in ascending order and must not overlap', path: [...path, i] });
    }
  });
}

// ---------- CVI methodology: data/cvi/methodology-<v>.json ----------

/** How a parameter's raw value becomes a score. Every number here comes from the methodology. */
export const ScoringTableSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('categories'),
      attribute: z.string().min(1),
      categories: z.array(
        z.strictObject({ value: z.union([z.string().min(1), finite]), label: LocalizedTextSchema, score: finite }),
      ),
    }),
    z.strictObject({
      kind: z.literal('ranges'),
      attribute: z.string().min(1),
      unit: z.string().min(1).optional(),
      ranges: z.array(z.strictObject({ ...IntervalShape, label: LocalizedTextSchema, score: finite })),
    }),
  ])
  .superRefine((table, ctx) => {
    if (table.kind === 'ranges') checkIntervals(table.ranges, ctx, ['ranges']);
    if (table.kind === 'categories') {
      const seen = new Set<string>();
      table.categories.forEach((c, i) => {
        const key = String(c.value);
        if (seen.has(key)) ctx.addIssue({ code: 'custom', message: `duplicate category "${key}"`, path: ['categories', i, 'value'] });
        seen.add(key);
      });
    }
  });

export const CviParameterSchema = z.strictObject({
  id: ItemIdSchema,
  name: LocalizedTextSchema,
  /** Layer id (T-2 `datasets.layer_id`) the value is read from. */
  sourceLayer: SlugSchema.optional(),
  scoring: ScoringTableSchema,
});

export const CviComponentSchema = z
  .strictObject({
    component: z.enum(VULNERABILITY_COMPONENTS),
    name: LocalizedTextSchema,
    /** Formula registry id (T-9). `null` until the methodology defines one. */
    formulaId: RegistryIdSchema.nullable(),
    /** A formula only runs when this is `verified` (ADR-04). */
    formulaStatus: VerificationStatusSchema,
    parameters: z.array(CviParameterSchema),
  })
  .superRefine((c, ctx) => {
    checkUniqueIds(c.parameters, ctx, ['parameters']);
    if (c.formulaId === null && c.formulaStatus === 'verified') {
      ctx.addIssue({ code: 'custom', message: 'a component without a formula cannot be verified', path: ['formulaStatus'] });
    }
  });

/**
 * Five-level vulnerability classes. The count of five is fixed by brief §6 ("five-level
 * classification"); the labels and every boundary come only from the methodology file.
 */
export const CviClassificationSchema = z
  .strictObject({
    status: VerificationStatusSchema,
    classes: z
      .array(z.strictObject({ level: z.number().int().min(1).max(5), label: LocalizedTextSchema, ...IntervalShape }))
      .length(5, 'the methodology uses exactly five classes'),
  })
  .superRefine((c, ctx) => {
    c.classes.forEach((cls, i) => {
      if (cls.level !== i + 1) ctx.addIssue({ code: 'custom', message: 'levels must run 1 to 5 in order', path: ['classes', i, 'level'] });
    });
    checkIntervals(c.classes, ctx, ['classes']);
  });

export const CviMethodologySchema = z
  .strictObject({
    ...versionedFileShape('cvi-methodology'),
    references: z.array(SourceDocumentSchema),
    /** Where published NCVI values come from (T-9 published path). `null` if not configured. */
    publishedNcvi: z
      .strictObject({ layerId: SlugSchema, attribute: z.string().min(1), reference: SourceDocumentSchema })
      .nullable(),
    components: z.array(CviComponentSchema),
    /** `null` until boundaries are agreed: results stay unclassified. */
    classification: CviClassificationSchema.nullable(),
  })
  .superRefine((m, ctx) => {
    const seen = new Set<string>();
    m.components.forEach((c, i) => {
      if (seen.has(c.component)) ctx.addIssue({ code: 'custom', message: `duplicate component "${c.component}"`, path: ['components', i] });
      seen.add(c.component);
    });
  });
export type CviMethodology = z.infer<typeof CviMethodologySchema>;

// ---------- DSI configuration: data/dsi/criteria-<v>.json ----------

export const DsiCriterionSchema = z.strictObject({
  id: ItemIdSchema,
  name: LocalizedTextSchema,
  category: z.enum(CRITERION_CATEGORIES),
  /** Evaluator id in lib/suitability/evaluators (T-11). */
  evaluator: RegistryIdSchema,
  /** Negative weights are a config error (brief §8). */
  weight: finite.nonnegative('weights must not be negative'),
  reviewingAgency: z.string().trim().min(1).optional(),
  recommendedAction: LocalizedTextSchema.optional(),
  /** Layer ids the evaluator reads; unavailable layers make the outcome `insufficient_information`. */
  layers: z.array(SlugSchema).optional(),
  /**
   * Development types the criterion applies to (T-11). Absent: it applies to every type.
   * Another type makes it `not_applicable`; no type given makes its applicability unknown.
   */
  appliesTo: z.array(z.enum(DEVELOPMENT_TYPES)).min(1).optional(),
  /**
   * The evaluator's thresholds, classes and attribute names (T-11). Each evaluator in
   * lib/suitability/evaluators validates its own shape; an invalid value is a config error.
   */
  params: z.record(z.string(), z.unknown()).optional(),
});

/** Score-to-class bands for DSI %. Absent until validated; never invented (brief §8). */
export const DsiBandsSchema = z
  .strictObject({
    status: VerificationStatusSchema,
    bands: z.array(z.strictObject({ ...IntervalShape, outcome: z.enum(BANDED_OUTCOMES) })).min(1),
    /** Minimum coverage % below which no class is given. `null` until a policy is agreed. */
    minimumCoveragePct: finite.min(0).max(100).nullable(),
  })
  .superRefine((b, ctx) => checkIntervals(b.bands, ctx, ['bands']));

export const DsiConfigSchema = z
  .strictObject({
    ...versionedFileShape('dsi-criteria'),
    criteria: z.array(DsiCriterionSchema),
    bands: DsiBandsSchema.nullable(),
  })
  .superRefine((c, ctx) => checkUniqueIds(c.criteria, ctx, ['criteria']));
export type DsiConfig = z.infer<typeof DsiConfigSchema>;

// ---------- Rules: data/rules/rules-<v>.json ----------

/** An attribute comparison, shared by rule triggers and DSI evaluator params (T-11). */
export const ComparisonSchema = z.discriminatedUnion('op', [
  z.strictObject({ attribute: z.string().min(1), op: z.enum(['eq', 'ne']), value: z.union([z.string(), finite, z.boolean()]) }),
  z.strictObject({ attribute: z.string().min(1), op: z.literal('in'), value: z.array(z.union([z.string(), finite])).min(1) }),
  z.strictObject({ attribute: z.string().min(1), op: z.enum(['gt', 'gte', 'lt', 'lte']), value: finite }),
]);

/** A typed condition evaluated against `SiteContext` and the development inputs (§8.4). */
export const RuleTriggerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('layer'),
    layer: SlugSchema,
    op: z.enum(OVERLAY_OPS),
    /** Required for `distance`: the distance itself is a rule value, so it lives here. */
    distanceM: finite.positive().optional(),
    where: ComparisonSchema.optional(),
  }).refine((t) => (t.op === 'distance') === (t.distanceM !== undefined), {
    message: 'distanceM is required for op "distance" and only allowed there',
    path: ['distanceM'],
  }),
  z.strictObject({ kind: z.literal('activity'), activity: ItemIdSchema }),
]);

const JurisdictionSchema = z.discriminatedUnion('level', [
  z.strictObject({ level: z.literal('national') }),
  z.strictObject({ level: z.literal('state'), states: z.array(z.string().trim().min(1)).min(1) }),
  z.strictObject({ level: z.literal('district'), state: z.string().trim().min(1), districts: z.array(z.string().trim().min(1)).min(1) }),
]);

export const RuleSchema = z
  .strictObject({
    id: ItemIdSchema,
    title: LocalizedTextSchema,
    jurisdiction: JurisdictionSchema,
    developmentTypes: z.array(z.enum(DEVELOPMENT_TYPES)).min(1),
    /** All must match for the rule to trigger. */
    triggers: z.array(RuleTriggerSchema).min(1),
    /** What triggered the item, shown on the checklist (e.g. "coastal engineering works"). */
    triggerLabel: LocalizedTextSchema,
    requiredDocuments: z.array(z.strictObject({ id: ItemIdSchema, title: LocalizedTextSchema, agency: z.string().trim().min(1) })),
    agencies: z.array(z.string().trim().min(1)).min(1),
    severity: z.enum(SEVERITIES),
    /** Every rule must cite its source document (brief §10). */
    source: SourceDocumentSchema.extend({ version: z.string().trim().min(1) }),
    version: ConfigVersionSchema,
    effective: z.strictObject({ from: IsoDateSchema.nullable(), to: IsoDateSchema.nullable() }).optional(),
    status: VerificationStatusSchema,
  })
  .superRefine((r, ctx) => {
    checkUniqueIds(r.requiredDocuments, ctx, ['requiredDocuments']);
    const { from, to } = r.effective ?? { from: null, to: null };
    if (from && to && from > to) ctx.addIssue({ code: 'custom', message: 'effective.from must not be after effective.to', path: ['effective'] });
  });
export type Rule = z.infer<typeof RuleSchema>;

export const RuleSetSchema = z
  .strictObject({
    ...versionedFileShape('rules'),
    rules: z.array(RuleSchema),
  })
  .superRefine((s, ctx) => {
    checkUniqueIds(s.rules, ctx, ['rules']);
    // A file marked verified must not hide draft rules (§9.3: draft stays labelled).
    if (s.status === 'verified') {
      s.rules.forEach((r, i) => {
        if (r.status === 'draft') ctx.addIssue({ code: 'custom', message: 'a verified rule set cannot contain draft rules', path: ['rules', i, 'status'] });
      });
    }
  });
export type RuleSet = z.infer<typeof RuleSetSchema>;

// ---------- Decision matrix: data/matrix/issue-actions-<v>.json ----------

/**
 * Which DSI criterion results raise an issue (T-13). Without `id` it matches every criterion,
 * e.g. any `insufficient_information` raises missing information.
 */
export const MatrixCriterionSelectorSchema = z.strictObject({
  id: ItemIdSchema.optional(),
  outcomes: z.array(z.enum(CRITERION_OUTCOMES)).min(1),
});

/**
 * Which compliance findings raise an issue (T-13). Without `id` it matches every rule. A rule
 * that was not triggered never raises an issue, so `not_triggered` is not allowed here.
 */
export const MatrixRuleSelectorSchema = z
  .strictObject({
    id: ItemIdSchema.optional(),
    statuses: z.array(z.enum(['triggered', 'unresolved'])).min(1).optional(),
    restrictions: z.array(z.enum(RESTRICTION_LEVELS)).min(1).optional(),
  })
  .refine((s) => s.statuses !== undefined || s.restrictions !== undefined, {
    message: 'a rule selector needs statuses or restrictions',
  });

export const MatrixRowSchema = z
  .strictObject({
    issue: z.enum(MATRIX_ISSUE_TYPES),
    action: LocalizedTextSchema,
    /** Indicative referral, e.g. `PBT / JPS`. */
    referral: z.string().trim().min(1),
    /** The criterion results and rule findings that raise this issue. The engine holds no mapping. */
    raisedBy: z.strictObject({
      criteria: z.array(MatrixCriterionSelectorSchema).default([]),
      rules: z.array(MatrixRuleSelectorSchema).default([]),
    }),
  })
  .superRefine((row, ctx) => {
    const { criteria, rules } = row.raisedBy;
    if (criteria.length + rules.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'an issue must be raised by at least one criterion or rule selector', path: ['raisedBy'] });
    }
    // Only a verified, triggered, prohibited rule is a definitive prohibition (§8.4).
    if (row.issue === 'verified_prohibition') {
      if (criteria.length > 0) {
        ctx.addIssue({ code: 'custom', message: 'a verified prohibition is raised by rules only', path: ['raisedBy', 'criteria'] });
      }
      rules.forEach((r, i) => {
        if (r.statuses !== undefined || r.restrictions?.some((x) => x !== 'verified_prohibition') !== false) {
          ctx.addIssue({
            code: 'custom',
            message: 'a verified prohibition is raised only by restrictions ["verified_prohibition"]',
            path: ['raisedBy', 'rules', i],
          });
        }
      });
    }
  });

export const MatrixSchema = z
  .strictObject({
    ...versionedFileShape('issue-actions'),
    rows: z.array(MatrixRowSchema),
  })
  .superRefine((m, ctx) => {
    const seen = new Set<string>();
    m.rows.forEach((row, i) => {
      if (seen.has(row.issue)) ctx.addIssue({ code: 'custom', message: `duplicate issue "${row.issue}"`, path: ['rows', i, 'issue'] });
      seen.add(row.issue);
    });
  });
export type Matrix = z.infer<typeof MatrixSchema>;

// ---------- Validation register: data/open-items.json ----------

export const OpenItemsSchema = z
  .strictObject({
    id: z.literal('open-items'),
    status: VerificationStatusSchema,
    /** Date the register was last reviewed. */
    updated: IsoDateSchema,
    items: z.array(
      z
        .strictObject({
          id: ItemIdSchema,
          title: LocalizedTextSchema,
          /** Config file or dataset that will hold the answer, e.g. `data/cvi/`. */
          holds: z.string().trim().min(1),
          state: z.enum(['open', 'in_progress', 'resolved']),
          /** `null` until assigned (T-21). */
          owner: z.string().trim().min(1).nullable(),
          agency: z.string().trim().min(1).nullable(),
          targetDate: IsoDateSchema.nullable(),
          /** The verified config or dataset version that resolved the item. */
          resolvedBy: z.strictObject({ id: z.string().min(1), version: z.string().min(1) }).nullable(),
        })
        .refine((item) => (item.state === 'resolved') === (item.resolvedBy !== null), {
          message: 'resolvedBy is required when an item is resolved, and only then',
          path: ['resolvedBy'],
        }),
    ),
  })
  .superRefine((o, ctx) => checkUniqueIds(o.items, ctx, ['items']));
export type OpenItems = z.infer<typeof OpenItemsSchema>;

// ---------- Active versions: data/active.json ----------

/**
 * Pins the live version of each config file and of each dataset id. `datasets` has exactly
 * the shape of T-2's `DatasetPins` (lib/geo/queries/pins.ts): dataset id → pinned version.
 *
 * active.json has no `status` of its own: what it pins decides whether results are draft.
 */
export const ActiveSchema = z.strictObject({
  methodology: ConfigVersionSchema,
  dsiConfig: ConfigVersionSchema,
  rules: ConfigVersionSchema,
  matrix: ConfigVersionSchema,
  datasets: z.record(SlugSchema, DatasetVersionSchema),
});
export type Active = z.infer<typeof ActiveSchema>;
