// Demo seed (T-5): loads every demo dataset in ./demo through the import pipeline (T-4),
// so the demo data is checked, reprojected and sealed exactly like a real import.
// The command is scripts/db-seed-demo.ts (`npm run db:seed`); tests call `seedDemo` directly.
//
// Idempotent: a dataset version that already exists is left alone (versions are immutable,
// so an existing one is already sealed and complete).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pointsAtProduction } from '../../lib/geo/queries/target';
import { ImportError, runImport, type ImportReport, type Queryable } from '../import';
import { parseManifest } from '../import/manifest';

export const DEMO_DIR = join(import.meta.dirname, 'demo');

/**
 * Why the demo seed must not run against `url`, or `null` if it may. Demo data never goes
 * into production: not on a Vercel production build, and not when DATABASE_URL is the
 * production endpoint named by PRODUCTION_DATABASE_HOST (e.g. a local run by mistake).
 */
export function demoSeedSkipReason(url: string, env: { VERCEL_ENV?: string; PRODUCTION_DATABASE_HOST?: string }): string | null {
  if (env.VERCEL_ENV === 'production') return 'production build — demo seed skipped.';
  if (pointsAtProduction(url, { PRODUCTION_DATABASE_HOST: env.PRODUCTION_DATABASE_HOST })) {
    return 'DATABASE_URL is the production database — demo seed skipped.';
  }
  return null;
}

export interface DemoManifest {
  /** Absolute path of the manifest file. */
  path: string;
  id: string;
  version: string;
  table: string;
}

/** Every `*.manifest.json` in the demo folder, validated, in file-name order. */
export function demoManifests(dir = DEMO_DIR): DemoManifest[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.manifest.json'))
    .sort()
    .map((name) => {
      const path = join(dir, name);
      const m = parseManifest(JSON.parse(readFileSync(path, 'utf8')), path);
      // Belt and braces: the seed only ever loads data flagged as demo and draft.
      if (!m.dataset.isDemo || m.dataset.status !== 'draft') {
        throw new ImportError(`${name}: demo seed datasets must have isDemo true and status "draft".`);
      }
      return { path, id: m.dataset.id, version: m.dataset.version, table: m.target.table };
    });
}

/**
 * Compares the demo datasets with the pins in data/active.json. A pin without a demo
 * dataset would leave previews without that layer; a demo dataset at another version
 * would be seeded but never read.
 */
export function pinProblems(manifests: readonly DemoManifest[], pins: Readonly<Record<string, string>>): string[] {
  const problems: string[] = [];
  const byId = new Map(manifests.map((m) => [m.id, m]));
  for (const [id, version] of Object.entries(pins)) {
    const m = byId.get(id);
    if (!m) problems.push(`${id}@${version} is pinned in data/active.json but has no demo dataset in scripts/seed/demo.`);
    else if (m.version !== version) problems.push(`${id}: the demo dataset is version ${m.version} but data/active.json pins ${version}.`);
  }
  for (const m of manifests) {
    if (!Object.hasOwn(pins, m.id)) problems.push(`${m.id}@${m.version} is a demo dataset but is not pinned in data/active.json.`);
  }
  return problems;
}

export interface SeedResult {
  loaded: ImportReport[];
  /** Versions that were already in the database. */
  skipped: { id: string; version: string }[];
}

export async function seedDemo(
  db: Queryable,
  options: { manifests?: readonly DemoManifest[]; log?: (line: string) => void } = {},
): Promise<SeedResult> {
  const log = options.log ?? (() => undefined);
  const result: SeedResult = { loaded: [], skipped: [] };
  for (const m of options.manifests ?? demoManifests()) {
    const existing = await db.query('SELECT 1 FROM datasets WHERE id = $1 AND version = $2', [m.id, m.version]);
    if (existing.rows.length) {
      result.skipped.push({ id: m.id, version: m.version });
      log(`${m.id}@${m.version} already present.`);
      continue;
    }
    const report = await runImport(db, m.path);
    result.loaded.push(report);
    log(`loaded ${m.id}@${m.version} → ${report.table}, features: ${report.featureCount}.`);
    for (const w of report.warnings) log(`  warning: ${w}`);
  }
  return result;
}
