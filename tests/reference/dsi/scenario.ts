// Format of a DSI reference scenario (T-10). Verified cases come from the validation
// register (T-21); see tests/reference/README.md.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  DsiBandsSchema,
  DsiCriterionSchema,
  IsoDateSchema,
  ItemIdSchema,
  SourceDocumentSchema,
  BANDED_OUTCOMES,
} from '@/lib/config';

const TRI = ['yes', 'no', 'unknown'] as const;
const OUTCOMES = ['meets', 'conditional', 'does_not_meet', 'insufficient_information', 'not_applicable'] as const;
const nonNegInt = z.number().int().nonnegative();

export const DsiReferenceScenarioSchema = z
  .strictObject({
    id: ItemIdSchema,
    title: z.string().trim().min(1),
    /** `example` cases only test the harness itself; `verified` cases come from T-21. */
    status: z.enum(['example', 'verified']),
    /** Where the expected figures come from, and who checked them. Required when verified. */
    source: SourceDocumentSchema.nullable(),
    reviewer: z.string().trim().min(1).nullable(),
    reviewedOn: IsoDateSchema.nullable(),
    notes: z.array(z.string().trim().min(1)).optional(),
    /** The DSI configuration the case was worked out with. */
    criteria: z.array(DsiCriterionSchema).min(1),
    bands: DsiBandsSchema.nullable(),
    evaluations: z.array(
      z.strictObject({ criterionId: ItemIdSchema, applicability: z.enum(TRI), outcome: z.enum(OUTCOMES) }),
    ),
    expected: z.strictObject({
      value: z.discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('score'),
          dsiPct: z.number().finite(),
          coveragePct: z.number().finite(),
          preliminary: z.boolean(),
        }),
        z.strictObject({ kind: z.literal('insufficient_information') }),
        z.strictObject({ kind: z.literal('no_applicable_criteria') }),
      ]),
      /** Decimal places the published figures are rounded to. Defaults to 1. */
      decimals: z.number().int().min(0).max(6).optional(),
      counts: z
        .strictObject({ assessed: nonNegInt, unknown: nonNegInt, notApplicable: nonNegInt, unknownApplicability: nonNegInt })
        .optional(),
      /** Expected class, or `null` for none. Omit to leave unchecked. */
      classOutcome: z.enum(BANDED_OUTCOMES).nullable().optional(),
    }),
  })
  .superRefine((s, ctx) => {
    if (s.status === 'verified') {
      for (const field of ['source', 'reviewer', 'reviewedOn'] as const) {
        if (s[field] === null) ctx.addIssue({ code: 'custom', message: `a verified scenario must give ${field}`, path: [field] });
      }
    }
  });
export type DsiReferenceScenario = z.infer<typeof DsiReferenceScenarioSchema>;

export interface LoadedScenario {
  file: string;
  scenario: DsiReferenceScenario;
}

/** Reads every `*.json` scenario in `dir` (missing folder = none), failing loudly on a bad file. */
export function loadScenarios(dir: string): LoadedScenario[] {
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json')).sort();
  } catch {
    return [];
  }
  return names.map((name) => {
    const file = join(dir, name);
    const parsed = DsiReferenceScenarioSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (!parsed.success) throw new Error(`Invalid reference scenario ${file}:\n${z.prettifyError(parsed.error)}`);
    return { file, scenario: parsed.data };
  });
}
