// Building blocks shared by every config schema (ARCHITECTURE.md §9; T-3).
//
// Nothing in this folder holds a methodology value. Weights, bands, thresholds, scoring
// tables and formulas come only from the versioned JSON files in data/, which these
// schemas validate.

import { z } from 'zod';
import type { Msg } from '@/types';

/** Every config file is either a draft or verified for operational use (§9.3). */
export const VerificationStatusSchema = z.enum(['draft', 'verified']);

/** Config file versions are semantic versions, e.g. `0.1.0` or `1.0.0-rc.1`. */
export const ConfigVersionSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'must be a version like 0.1.0');

/**
 * Dataset versions as T-2 stores them (`datasets.version`), e.g. `2026.1` or `0.0.0-demo`.
 * Kept looser than config versions because custodians publish their own numbering.
 */
export const DatasetVersionSchema = z
  .string()
  .regex(/^[0-9A-Za-z][0-9A-Za-z._+-]*$/, 'must be a dataset version like 2026.1');

/** Lower-case ids with dashes, e.g. `setback-zone`. Used for datasets and layers. */
export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lower-case letters, digits and dashes');

/** Ids inside a config file (criteria, parameters, rules, items), e.g. `R-01`, `coastal_setback`. */
export const ItemIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*$/, 'must be letters and digits joined by . _ or -');

/** Dotted registry ids for code chosen by config, e.g. `cvi.physical.rfzppn2`. */
export const RegistryIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, 'must be a lower-case dotted id like cvi.physical.rfzppn2');

const nonBlank = z.string().trim().min(1, 'must not be empty');

/**
 * User-facing wording kept in the config file itself, in English and Bahasa Melayu, so a
 * reviewer sees both next to the rule or criterion and each version keeps its own wording.
 */
export const LocalizedTextSchema = z.strictObject({ en: nonBlank, ms: nonBlank });
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

/**
 * Message key used for wording that comes from config rather than from messages/*.json.
 * The interface renders it by picking `params.en` or `params.ms` for the active locale.
 */
export const CONFIG_TEXT_KEY = 'config.text';

/** Turn config wording into the `Msg` engines return (they never return plain strings). */
export function configText(text: LocalizedText): Msg {
  return { key: CONFIG_TEXT_KEY, params: { en: text.en, ms: text.ms } };
}

/** A document the config relies on. Never invented: unknown fields are left out. */
export const SourceDocumentSchema = z.strictObject({
  document: nonBlank,
  section: nonBlank.optional(),
  url: z.url().optional(),
  version: nonBlank.optional(),
});

/** ISO calendar date, e.g. `2027-03-31`. */
export const IsoDateSchema = z.iso.date();

/** Fields every versioned config file carries (§9.2). */
export function versionedFileShape<Id extends string>(id: Id) {
  return {
    id: z.literal(id),
    version: ConfigVersionSchema,
    status: VerificationStatusSchema,
    title: LocalizedTextSchema,
    /** Plain notes for reviewers (why a value is a placeholder, what is still open). Never shown as results. */
    notes: z.array(nonBlank).optional(),
  };
}

/** Adds an issue for every id that appears more than once. */
export function checkUniqueIds(
  items: readonly { id: string }[],
  ctx: z.RefinementCtx,
  path: (string | number)[],
): void {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      ctx.addIssue({ code: 'custom', message: `duplicate id "${item.id}"`, path: [...path, index, 'id'] });
    }
    seen.add(item.id);
  });
}
