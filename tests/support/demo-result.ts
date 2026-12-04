// A real AssessmentResult for Demo Site A, built without a database the way the T-14
// orchestrator tests build it (tests/unit/assessment/run.test.ts). Used by the T-16 tests.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runAssessment, type AssessmentConfig } from '@/lib/assessment';
import { loadActiveConfig } from '@/lib/config';
import { DEMO_DIR } from '@/scripts/seed/demo-seed';
import type { AssessmentInput, AssessmentResult, SiteContext } from '@/types';
import { factsToContext } from '../reference/demo-site-a/context';
import type { SiteFacts } from '../reference/demo-site-a/facts';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

export function demoSiteAResult(): AssessmentResult {
  const config: AssessmentConfig = loadActiveConfig();
  const facts = readJson(join(process.cwd(), 'tests/reference/demo-site-a/facts.json')) as SiteFacts;
  const raw = readJson(join(DEMO_DIR, 'demo-site-a.json')) as AssessmentInput & { $comment?: string };
  delete raw.$comment;
  const input: AssessmentInput = raw;
  const upzp = facts.site.upzp!;
  const context: SiteContext = {
    ...factsToContext(input, facts),
    upzp: {
      code: upzp.code,
      name: upzp.code,
      ncvi: { value: upzp.ncvi, reference: upzp.reference },
      dataset: { id: config.methodology.config.publishedNcvi!.layerId, version: config.datasets.upzp!, status: 'draft', isDemo: true },
    },
  };
  return runAssessment({ context, config, assessedAt: '2026-12-04T03:00:00.000Z' });
}
