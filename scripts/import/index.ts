// The import pipeline end to end (T-4): manifest → source → checks → database.
// The command-line entry point is scripts/db-import.ts; tests call `runImport` directly.

import { readFileSync } from 'node:fs';

import { ImportError, parseManifest } from './manifest';
import { checkAgainstSource, mapFeatures, usedByWarnings } from './map';
import { loadDataset, type ImportReport, type Queryable } from './load';
import { readSource } from './read';

export { ImportError } from './manifest';
export type { ImportReport, Queryable } from './load';

export interface RunOptions {
  dryRun?: boolean;
}

export async function runImport(db: Queryable, manifestPath: string, options: RunOptions = {}): Promise<ImportReport> {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    throw new ImportError(`Cannot read the manifest ${manifestPath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const manifest = parseManifest(raw, manifestPath);
  const source = await readSource(manifest, manifestPath);
  const warnings = [...checkAgainstSource(manifest, source), ...usedByWarnings(manifest)];
  const features = mapFeatures(manifest, source);
  return loadDataset(db, manifest, features, { dryRun: options.dryRun, warnings, prj: source.prj });
}

/** Human-readable summary of a report, printed by the command. */
export function formatReport(r: ImportReport): string {
  const lines = [
    `${r.dryRun ? 'DRY RUN (nothing saved): ' : ''}${r.dataset.id}@${r.dataset.version} → ${r.table}`,
    `  features: ${r.featureCount}, reprojected from ${r.sourceCrs} to EPSG:4326`,
    `  extent: ${r.bbox ? r.bbox.map((v) => v.toFixed(5)).join(', ') : '—'}`,
    `  geometries repaired: ${r.fixed.length}`,
    ...r.fixed.map((f) => `    - feature ${f.index}: ${f.reason}${f.areaChangePct !== undefined ? ` (area ${f.areaChangePct >= 0 ? '+' : ''}${f.areaChangePct}%)` : ''}`),
    ...(r.warnings.length ? ['  warnings:', ...r.warnings.map((w) => `    - ${w}`)] : []),
  ];
  if (r.sealed) {
    lines.push(
      `  sealed: this version can no longer change.`,
      `  Not live yet: add "${r.dataset.id}": "${r.dataset.version}" to data/active.json in a reviewed pull request.`,
    );
  }
  return lines.join('\n');
}
