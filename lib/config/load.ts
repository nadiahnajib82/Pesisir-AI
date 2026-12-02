// Loaders for the versioned config in data/ (ARCHITECTURE.md §9; T-3).
//
// Each loader validates a file against its schema and returns the typed config together
// with the `VersionRef` that goes into `Provenance`. The loaders are pure: file contents
// are passed in (by default the statically imported files in ./files.ts), so tests can
// feed in broken files and nothing here reads the disk, network or clock.

import type { z } from 'zod';
import type { Msg, VersionRef } from '@/types';
import { msg } from '@/lib/i18n/msg';
import { ACTIVE_FILE, CONFIG_FILES, OPEN_ITEMS_FILE } from './files';
import {
  ActiveSchema,
  CviMethodologySchema,
  DsiConfigSchema,
  MatrixSchema,
  OpenItemsSchema,
  RuleSetSchema,
  type DsiConfig,
  type OpenItems,
} from './schemas';

/**
 * Dataset id → pinned version. Same shape as T-2's `DatasetPins` (lib/geo/queries/pins.ts),
 * so route handlers pass `config.datasets` straight into the spatial queries.
 */
export type DatasetPins = Readonly<Record<string, string>>;

/**
 * Brief §8: the full configured criterion set should total 100%. This is the percentage
 * scale itself, not a methodology value; the weights come from the DSI config.
 */
export const DSI_WEIGHT_TOTAL = 100;
const WEIGHT_TOLERANCE = 1e-9;

/** Where each kind of versioned file lives, and the schema that validates it. */
export const CONFIG_KINDS = {
  methodology: { dir: 'cvi', prefix: 'methodology', schema: CviMethodologySchema },
  dsiConfig: { dir: 'dsi', prefix: 'criteria', schema: DsiConfigSchema },
  rules: { dir: 'rules', prefix: 'rules', schema: RuleSetSchema },
  matrix: { dir: 'matrix', prefix: 'issue-actions', schema: MatrixSchema },
} as const;

export type ConfigKind = keyof typeof CONFIG_KINDS;
export type ConfigOf<K extends ConfigKind> = z.infer<(typeof CONFIG_KINDS)[K]['schema']>;

/** A validated config file plus everything needed to cite it. */
export interface Loaded<T> {
  config: T;
  /** Goes into `Provenance` (methodology, dsiConfig, rules, matrix). */
  ref: VersionRef;
  /** Path relative to data/, e.g. `dsi/criteria-0.1.0.json`. */
  path: string;
  /** Problems that do not stop loading, e.g. weights not totalling 100. */
  warnings: Msg[];
}

/** Everything pinned by data/active.json, validated. */
export interface ActiveConfig {
  methodology: Loaded<ConfigOf<'methodology'>>;
  dsiConfig: Loaded<ConfigOf<'dsiConfig'>>;
  rules: Loaded<ConfigOf<'rules'>>;
  matrix: Loaded<ConfigOf<'matrix'>>;
  /** Pass to every spatial query in lib/geo/queries (T-2). */
  datasets: DatasetPins;
  /** True if any pinned config file is a draft (§9.3). Datasets add their own `isDemo`. */
  isDraft: boolean;
  /** All warnings from the files above. */
  warnings: Msg[];
}

/** A config file is missing or does not match its schema. Fails the build and CI. */
export class ConfigError extends Error {
  readonly path: string;
  readonly problems: string[];

  constructor(path: string, problems: string[]) {
    super(`Invalid config data/${path}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
    this.path = path;
    this.problems = problems;
  }
}

/** Path relative to data/ of one version of a config file, e.g. `dsi/criteria-0.1.0.json`. */
export function configPath(kind: ConfigKind, version: string): string {
  const { dir, prefix } = CONFIG_KINDS[kind];
  return `${dir}/${prefix}-${version}.json`;
}

/** Which kind and version a path belongs to, or `undefined` if it is not a versioned config file. */
export function parseConfigPath(path: string): { kind: ConfigKind; version: string } | undefined {
  for (const kind of Object.keys(CONFIG_KINDS) as ConfigKind[]) {
    const { dir, prefix } = CONFIG_KINDS[kind];
    const start = `${dir}/${prefix}-`;
    if (path.startsWith(start) && path.endsWith('.json')) {
      return { kind, version: path.slice(start.length, -'.json'.length) };
    }
  }
  return undefined;
}

function validate<S extends z.ZodType>(schema: S, raw: unknown, path: string): z.infer<S> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ConfigError(
      path,
      result.error.issues.map((issue) => `${issue.path.length ? issue.path.join('.') : '(file)'}: ${issue.message}`),
    );
  }
  return result.data;
}

/** Warn (do not fail) when the full DSI criterion set does not total 100 (brief §8, §8.3). */
export function dsiWarnings(config: DsiConfig, path: string): Msg[] {
  const total = config.criteria.reduce((sum, c) => sum + c.weight, 0);
  if (Math.abs(total - DSI_WEIGHT_TOTAL) <= WEIGHT_TOLERANCE) return [];
  return [msg('config.dsi.weights_total', { file: path, total, expected: DSI_WEIGHT_TOTAL })];
}

/**
 * Validate one versioned config file. The file's own `version` must match the version in
 * its file name, so a copied file cannot silently claim to be another version.
 */
export function parseConfigFile<K extends ConfigKind>(kind: K, raw: unknown, path: string): Loaded<ConfigOf<K>> {
  const config = validate(CONFIG_KINDS[kind].schema, raw, path) as ConfigOf<K>;
  const fromPath = parseConfigPath(path);
  if (!fromPath || fromPath.kind !== kind || fromPath.version !== config.version) {
    throw new ConfigError(path, [
      `file name must be ${configPath(kind, config.version)} for a ${kind} file with version "${config.version}"`,
    ]);
  }
  const warnings = kind === 'dsiConfig' ? dsiWarnings(config as DsiConfig, path) : [];
  return { config, ref: { id: config.id, version: config.version, status: config.status }, path, warnings };
}

function loadPinned<K extends ConfigKind>(
  kind: K,
  version: string,
  files: Readonly<Record<string, unknown>>,
): Loaded<ConfigOf<K>> {
  const path = configPath(kind, version);
  if (!Object.hasOwn(files, path)) {
    throw new ConfigError('active.json', [`${kind}: pinned version "${version}" has no file data/${path}`]);
  }
  return parseConfigFile(kind, files[path], path);
}

/** Validate data/active.json and every config file it pins. Throws `ConfigError` on any problem. */
export function parseActiveConfig(
  activeRaw: unknown,
  files: Readonly<Record<string, unknown>>,
): ActiveConfig {
  const active = validate(ActiveSchema, activeRaw, 'active.json');
  const methodology = loadPinned('methodology', active.methodology, files);
  const dsiConfig = loadPinned('dsiConfig', active.dsiConfig, files);
  const rules = loadPinned('rules', active.rules, files);
  const matrix = loadPinned('matrix', active.matrix, files);
  const loaded = [methodology, dsiConfig, rules, matrix];
  return {
    methodology,
    dsiConfig,
    rules,
    matrix,
    datasets: Object.freeze({ ...active.datasets }),
    isDraft: loaded.some((l) => l.ref.status === 'draft'),
    warnings: loaded.flatMap((l) => l.warnings),
  };
}

/** Validate data/open-items.json, the validation register shown on /data (T-15, T-21). */
export function parseOpenItems(raw: unknown): OpenItems {
  return validate(OpenItemsSchema, raw, 'open-items.json');
}

let activeCache: ActiveConfig | undefined;

/** The live config pinned by data/active.json. Validated once, then reused. */
export function loadActiveConfig(): ActiveConfig {
  activeCache ??= parseActiveConfig(ACTIVE_FILE, CONFIG_FILES);
  return activeCache;
}

/** The validation register in data/open-items.json. */
export function loadOpenItems(): OpenItems {
  return parseOpenItems(OPEN_ITEMS_FILE);
}
