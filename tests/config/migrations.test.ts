// Structural checks on the SQL migrations in drizzle/ (T-2).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = 'drizzle';
const journal = JSON.parse(readFileSync(join(DIR, 'meta/_journal.json'), 'utf8')) as { entries: { tag: string }[] };
const tags = journal.entries.map((e) => e.tag);
const allSql = tags.map((t) => readFileSync(join(DIR, `${t}.sql`), 'utf8')).join('\n');

describe('migrations', () => {
  it('enable postgis and pg_trgm before anything else', () => {
    const first = readFileSync(join(DIR, `${tags[0]}.sql`), 'utf8');
    expect(first).toMatch(/CREATE EXTENSION IF NOT EXISTS postgis/);
    expect(first).toMatch(/CREATE EXTENSION IF NOT EXISTS pg_trgm/);
  });

  it('each have a rollback script', () => {
    for (const tag of tags) expect(existsSync(join(DIR, 'down', `${tag}.sql`)), `drizzle/down/${tag}.sql`).toBe(true);
  });

  it('store every geometry in EPSG:4326 with a GiST index', () => {
    const tables = [...allSql.matchAll(/CREATE TABLE "(\w+)" \(([\s\S]*?)\n\);/g)];
    const geomColumns = tables.flatMap(([, table, body]) =>
      [...body.matchAll(/"(\w+)" geometry\((\w+), (\d+)\)/g)].map(([, column, , srid]) => ({ table, column, srid })),
    );
    expect(geomColumns.map((g) => g.table).sort()).toEqual(['admin_areas', 'layer_features', 'lots', 'places']);
    for (const { table, column, srid } of geomColumns) {
      expect(srid, `${table}.${column}`).toBe('4326');
      expect(allSql, `${table}.${column} GiST`).toMatch(new RegExp(`ON "${table}" USING gist \\("${column}"\\)`));
    }
  });

  it('tie every spatial row to a dataset version', () => {
    for (const table of ['layer_features', 'admin_areas', 'places', 'lots']) {
      expect(allSql).toMatch(new RegExp(`ALTER TABLE "${table}" ADD CONSTRAINT "\\w+" FOREIGN KEY \\("dataset_id","dataset_version"\\) REFERENCES "public"."datasets"\\("id","version"\\)`));
      expect(allSql, `${table} sealed trigger`).toMatch(new RegExp(`CREATE TRIGGER ${table}_sealed BEFORE INSERT OR UPDATE OR DELETE ON ${table}`));
    }
    expect(allSql).toMatch(/CREATE TRIGGER datasets_sealed BEFORE UPDATE OR DELETE ON datasets/);
    expect(allSql).toMatch(/CREATE TRIGGER datasets_one_dataset_per_layer BEFORE INSERT OR UPDATE OF layer_id, id ON datasets/);
  });

  it('never store free-text notes and always expire saved assessments', () => {
    const latestNotesCheck = [...allSql.matchAll(/ADD CONSTRAINT "assessments_no_notes" CHECK \((.*)\);/g)].at(-1)?.[1];
    expect(latestNotesCheck).toContain(`jsonb_path_exists("assessments"."inputs", 'strict $.**.notes')`);
    // Latest default wins: 100 days, agreed in T-19 (migration 0004).
    const defaults = [...allSql.matchAll(/"expires_at"[^\n]*?DEFAULT now\(\) \+ interval '(\d+) days'/g)].map((m) => m[1]);
    expect(defaults.at(-1)).toBe('100');
  });

  it('keep AI usage counters without raw IP addresses (T-20)', () => {
    expect(allSql).toMatch(/CREATE TABLE "ai_usage"/);
    expect(allSql).toContain(`CHECK ("ai_usage"."scope" ~ '^(global|ip:[0-9a-f]{64})$')`);
  });
});
