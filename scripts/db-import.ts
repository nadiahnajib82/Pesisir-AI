// Imports one dataset version into Neon (T-4). See docs/data-import.md.
//
//   npm run db:import -- path/to/manifest.json [--dry-run] [--report report.json] [--production]
//
// - Each run creates a new, sealed (immutable) dataset version, or fails and writes nothing.
// - Nothing goes live until data/active.json pins the version in a reviewed pull request.
// - Writing to the production database needs --production, so a stray DATABASE_URL in a
//   shell cannot load test data into production by accident.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { Client } from 'pg';

import { pointsAtProduction } from '../lib/geo/queries/target';
import { scriptDatabaseUrl } from './db-env';
import { ImportError, formatReport, runImport } from './import';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'dry-run': { type: 'boolean', default: false },
      report: { type: 'string' },
      production: { type: 'boolean', default: false },
    },
  });
  if (positionals.length !== 1) {
    throw new ImportError('Usage: npm run db:import -- <manifest.json> [--dry-run] [--report out.json] [--production]');
  }
  const url = scriptDatabaseUrl();
  if (!url) throw new ImportError('DATABASE_URL is not set. See .env.example.');
  const isProduction = pointsAtProduction(url, { PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST });
  if (isProduction && !values.production && !values['dry-run']) {
    throw new ImportError('DATABASE_URL is the production database. Re-run with --production if that is intended.');
  }

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const report = await runImport(client, resolve(positionals[0]), { dryRun: values['dry-run'] });
    console.log(formatReport(report));
    if (values.report) writeFileSync(values.report, `${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  // ImportError messages are written for the person running the import; others are bugs.
  console.error(err instanceof ImportError ? `db:import: ${err.message}` : `db:import failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
