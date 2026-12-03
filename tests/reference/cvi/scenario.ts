// Format of a CVI / NCVI reference scenario (T-9). Verified cases come from the validation
// register (T-21); see tests/reference/README.md.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  ConfigVersionSchema,
  CviClassificationSchema,
  CviComponentSchema,
  CviMethodologySchema,
  IsoDateSchema,
  ItemIdSchema,
  SlugSchema,
  SourceDocumentSchema,
  VerificationStatusSchema,
  VULNERABILITY_COMPONENTS,
} from '@/lib/config';
import type { CviEngineConfig } from '@/lib/cvi';
import type { LayerFinding, SiteContext } from '@/types';

const finite = z.number().finite();
const level = z.number().int().min(1).max(5);

const ExpectedValue = z.strictObject({
  index: finite.nullable(),
  /** Expected class level 1–5, or `null` for unclassified. */
  classLevel: level.nullable(),
});

export const CviReferenceScenarioSchema = z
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
    /** The methodology the case was worked out with, in the shape of data/cvi/methodology-<v>.json. */
    methodology: z.strictObject({
      version: ConfigVersionSchema,
      status: VerificationStatusSchema,
      publishedNcvi: CviMethodologySchema.shape.publishedNcvi,
      components: z.array(CviComponentSchema),
      classification: CviClassificationSchema.nullable(),
    }),
    /** What the pinned data says about the site. */
    site: z.strictObject({
      /** Layer id → what the overlay found. `attributes` are those of the feature at the site. */
      layers: z.record(
        SlugSchema,
        z.discriminatedUnion('status', [
          z.strictObject({ status: z.literal('intersects'), attributes: z.record(z.string(), z.unknown()) }),
          z.strictObject({ status: z.literal('clear') }),
          z.strictObject({ status: z.literal('unavailable') }),
        ]),
      ),
      upzp: z
        .strictObject({
          code: z.string().trim().min(1),
          datasetId: SlugSchema,
          ncvi: z.strictObject({ value: finite, reference: z.string().trim().min(1) }).nullable(),
        })
        .nullable(),
    }),
    expected: z
      .strictObject({
        /** Published path. Omit to leave unchecked. */
        published: ExpectedValue.optional(),
        /** Calculated path. Omit to leave unchecked. */
        calculated: ExpectedValue.extend({
          components: z.array(
            z.strictObject({
              component: z.enum(VULNERABILITY_COMPONENTS),
              value: finite.nullable(),
              /** Parameter id → expected score (`null` = missing). */
              parameters: z.record(ItemIdSchema, finite.nullable()),
              missing: z.array(ItemIdSchema),
            }),
          ),
        }).optional(),
        /** Decimal places the published figures are rounded to. Defaults to 2. */
        decimals: z.number().int().min(0).max(6).optional(),
      })
      .refine((e) => e.published !== undefined || e.calculated !== undefined, 'expect at least one path'),
  })
  .superRefine((s, ctx) => {
    if (s.status === 'verified') {
      for (const field of ['source', 'reviewer', 'reviewedOn'] as const) {
        if (s[field] === null) ctx.addIssue({ code: 'custom', message: `a verified scenario must give ${field}`, path: [field] });
      }
    }
  });
export type CviReferenceScenario = z.infer<typeof CviReferenceScenarioSchema>;

export interface LoadedScenario {
  file: string;
  scenario: CviReferenceScenario;
}

/** The engine inputs a scenario describes. */
export function engineInputs(s: CviReferenceScenario): {
  method: CviEngineConfig;
  context: Pick<SiteContext, 'layers' | 'upzp' | 'spatialUnit'>;
} {
  const layers: LayerFinding[] = Object.entries(s.site.layers).map(([layerId, l]): LayerFinding => {
    if (l.status === 'unavailable') return { layerId, status: 'unavailable' };
    if (l.status === 'clear') return { layerId, status: 'clear', detail: { searchRadiusM: 0 }, features: [] };
    return {
      layerId,
      status: 'intersects',
      detail: { searchRadiusM: 0, attributes: l.attributes },
      features: [{ featureId: 1, intersects: true, distanceM: 0, attributes: l.attributes }],
    };
  });
  const u = s.site.upzp;
  const context: Pick<SiteContext, 'layers' | 'upzp' | 'spatialUnit'> = {
    layers,
    spatialUnit: u ? { scale: 'upzp', id: u.code } : { scale: 'site' },
  };
  if (u) {
    const status = s.status === 'verified' ? 'verified' : 'draft';
    context.upzp = { code: u.code, name: u.code, ncvi: u.ncvi, dataset: { id: u.datasetId, version: 'reference', status, isDemo: false } };
  }
  return { method: s.methodology, context };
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
    const parsed = CviReferenceScenarioSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (!parsed.success) throw new Error(`Invalid reference scenario ${file}:\n${z.prettifyError(parsed.error)}`);
    return { file, scenario: parsed.data };
  });
}
