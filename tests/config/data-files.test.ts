// Runs every file in data/ through its schema (T-3). A malformed or unregistered config
// file fails this test, and so fails CI.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadActiveConfig,
  loadOpenItems,
  parseActiveConfig,
  parseConfigFile,
  parseConfigPath,
  parseOpenItems,
} from '@/lib/config';
import { CONFIG_FILES as REGISTERED } from '@/lib/config/files';

const DATA_DIR = join(process.cwd(), 'data');

function jsonFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return jsonFiles(full);
    return entry.name.endsWith('.json') ? [relative(DATA_DIR, full).split(sep).join('/')] : [];
  });
}

const onDisk = jsonFiles(DATA_DIR).sort();
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(DATA_DIR, path), 'utf8'));

describe('every JSON file in data/', () => {
  it('finds the files', () => {
    expect(onDisk).toContain('active.json');
    expect(onDisk).toContain('open-items.json');
  });

  it.each(onDisk)('%s passes its schema', (path) => {
    const raw = readJson(path);
    if (path === 'active.json') {
      expect(() => parseActiveConfig(raw, REGISTERED)).not.toThrow();
      return;
    }
    if (path === 'open-items.json') {
      expect(() => parseOpenItems(raw)).not.toThrow();
      return;
    }
    const kind = parseConfigPath(path)?.kind;
    if (!kind) throw new Error(`data/${path} has no schema. Add it to lib/config or move it out of data/.`);
    expect(() => parseConfigFile(kind, raw, path)).not.toThrow();
  });

  it('every versioned config file is registered in lib/config/files.ts, and nothing else', () => {
    const versioned = onDisk.filter((p) => parseConfigPath(p) !== undefined);
    expect(Object.keys(REGISTERED).sort()).toEqual(versioned);
  });

  it('the registered contents match the files on disk', () => {
    for (const [path, contents] of Object.entries(REGISTERED)) {
      expect(contents, path).toEqual(readJson(path));
    }
  });
});

describe('validation register in data/open-items.json (T-21)', () => {
  const register = loadOpenItems();

  it('lists the items', () => {
    expect(register.items.length).toBeGreaterThan(0);
  });

  it.each(register.items.map((i) => [i.id, i] as const))('%s has an owner, an agency and a target date', (_id, item) => {
    expect(item.owner).not.toBeNull();
    expect(item.agency).not.toBeNull();
    expect(item.targetDate).not.toBeNull();
  });
});

describe('live config pinned by data/active.json', () => {
  const config = loadActiveConfig();

  it('returns the version and status of each file, ready for Provenance', () => {
    for (const loaded of [config.methodology, config.dsiConfig, config.rules, config.matrix]) {
      expect(loaded.ref).toEqual({ id: loaded.config.id, version: loaded.config.version, status: loaded.config.status });
    }
  });

  it('exposes the dataset pins in the shape T-2 queries expect', () => {
    expect(config.datasets).toEqual((readJson('active.json') as { datasets: unknown }).datasets);
    for (const [id, version] of Object.entries(config.datasets)) {
      expect(typeof id).toBe('string');
      expect(typeof version).toBe('string');
    }
    expect(Object.isFrozen(config.datasets)).toBe(true);
  });

  it('is marked draft while any pinned file is a draft', () => {
    const anyDraft = [config.methodology, config.dsiConfig, config.rules, config.matrix].some((l) => l.ref.status === 'draft');
    expect(config.isDraft).toBe(anyDraft);
  });

  it('names in the matrix only criteria and rules that the pinned DSI config and rule set hold (T-13)', () => {
    const criteria = new Set(config.dsiConfig.config.criteria.map((c) => c.id));
    const rules = new Set(config.rules.config.rules.map((r) => r.id));
    for (const row of config.matrix.config.rows) {
      for (const s of row.raisedBy.criteria) if (s.id !== undefined) expect(criteria.has(s.id), `${row.issue}: ${s.id}`).toBe(true);
      for (const s of row.raisedBy.rules) if (s.id !== undefined) expect(rules.has(s.id), `${row.issue}: ${s.id}`).toBe(true);
    }
  });

  it('loads the validation register', () => {
    expect(loadOpenItems().items.length).toBeGreaterThan(0);
  });
});
