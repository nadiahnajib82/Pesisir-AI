// Every versioned config file in data/, imported statically so it ships with the build on
// both server and client without file-system reads (§13: static data ships with the build).
//
// Adding a version: put the file in data/<dir>/, add one import and one entry below, then
// point data/active.json at it. tests/config/data-files.test.ts fails if a file in data/ is
// missing here, so a new file can never skip validation.

import active from '@/data/active.json';
import openItems from '@/data/open-items.json';
import cviMethodology_0_0_0 from '@/data/cvi/methodology-0.0.0.json';
import dsiCriteria_0_0_0 from '@/data/dsi/criteria-0.0.0.json';
import rules_0_0_0 from '@/data/rules/rules-0.0.0.json';
import issueActions_0_0_0 from '@/data/matrix/issue-actions-0.0.0.json';
import cviMethodology_0_1_0 from '@/data/cvi/methodology-0.1.0.json';
import dsiCriteria_0_1_0 from '@/data/dsi/criteria-0.1.0.json';
import rules_0_1_0 from '@/data/rules/rules-0.1.0.json';
import issueActions_0_1_0 from '@/data/matrix/issue-actions-0.1.0.json';

/** Contents of data/active.json, not yet validated. */
export const ACTIVE_FILE: unknown = active;

/** Contents of data/open-items.json, not yet validated. */
export const OPEN_ITEMS_FILE: unknown = openItems;

/** Versioned config files by path relative to data/, not yet validated. */
export const CONFIG_FILES: Readonly<Record<string, unknown>> = {
  'cvi/methodology-0.0.0.json': cviMethodology_0_0_0,
  'dsi/criteria-0.0.0.json': dsiCriteria_0_0_0,
  'rules/rules-0.0.0.json': rules_0_0_0,
  'matrix/issue-actions-0.0.0.json': issueActions_0_0_0,
  // Draft demo config (T-5), reproducing the mockup's Demo Site A. Not validated.
  'cvi/methodology-0.1.0.json': cviMethodology_0_1_0,
  'dsi/criteria-0.1.0.json': dsiCriteria_0_1_0,
  'rules/rules-0.1.0.json': rules_0_1_0,
  'matrix/issue-actions-0.1.0.json': issueActions_0_1_0,
};
