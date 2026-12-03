// Pure checks and mapping for the import pipeline (T-4): which source attributes go where,
// and whether the manifest's names match the source. No database or file access, so it is
// unit tested on its own (tests/unit/import-map.test.ts).

import { CONFIG_FILES } from '../../lib/config/files';
import { ImportError, type Field, type Manifest, type Target } from './manifest';
import type { SourceData, SourceFeature } from './read';

const ADMIN_LEVELS = ['state', 'district', 'upzp', 'pilot_mask'] as const;

/** Column values for one row of the target table (besides dataset id, version and geometry). */
export type RowValues = Record<string, string | number | null>;

export interface MappedFeature {
  index: number;
  geometry: SourceFeature['geometry'];
  /** Stored in `layer_features.attributes`: only the attributes named in `attributeMap`. */
  attributes: Record<string, unknown>;
  /** Columns of admin_areas / places / lots. Empty for layer_features. */
  columns: RowValues;
}

function list(lines: string[], max = 20): string {
  const shown = lines.slice(0, max).map((l) => `  - ${l}`);
  if (lines.length > max) shown.push(`  - … and ${lines.length - max} more`);
  return shown.join('\n');
}

function fieldName(f: Field | undefined): string | undefined {
  return typeof f === 'string' ? f : undefined;
}

function targetFields(target: Target): [column: string, field: Field | undefined, required: boolean][] {
  switch (target.table) {
    case 'layer_features':
      return [];
    case 'admin_areas':
      return [
        ['level', target.level, true],
        ['code', target.code, true],
        ['name', target.name, true],
        ['parent_code', target.parentCode, false],
        ['ncvi_value', target.ncviValue, false],
        ['ncvi_reference', target.ncviReference, false],
      ];
    case 'places':
      return [
        ['name', target.name, true],
        ['kind', target.kind, true],
        ['state', target.state, true],
        ['district', target.district, true],
      ];
    case 'lots':
      return [
        ['lot_no', target.lotNo, true],
        ['mukim', target.mukim, false],
        ['state', target.state, true],
        ['district', target.district, true],
      ];
  }
}

/**
 * Checks the manifest against the source before anything touches the database: every
 * attribute in `attributeMap` and every mapped field must exist, and a CRS the source itself
 * declares must agree with `sourceCrs`. Returns warnings; throws on errors.
 */
export function checkAgainstSource(manifest: Manifest, source: SourceData): string[] {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fields = new Set(source.fields);

  for (const a of manifest.dataset.attributeMap) {
    if (!fields.has(a.attribute)) errors.push(`attributeMap names "${a.attribute}", which is not an attribute of the source`);
  }
  for (const [column, field] of targetFields(manifest.target)) {
    const name = fieldName(field);
    if (name !== undefined && !fields.has(name)) errors.push(`target.${column} reads "${name}", which is not an attribute of the source`);
  }
  if (source.declaredCrs && source.declaredCrs !== manifest.dataset.sourceCrs) {
    errors.push(`the GeoJSON file declares ${source.declaredCrs} but the manifest says sourceCrs ${manifest.dataset.sourceCrs}`);
  }
  if (manifest.source.format === 'geojson' && !source.declaredCrs && manifest.dataset.sourceCrs !== 'EPSG:4326') {
    warnings.push(`GeoJSON is normally EPSG:4326, but the manifest says ${manifest.dataset.sourceCrs}; the bounds check will catch a wrong CRS`);
  }
  if (manifest.source.format === 'shapefile' && !source.prj) {
    warnings.push('the shapefile has no .prj, so sourceCrs cannot be cross-checked; the bounds check still applies');
  }
  if (errors.length) throw new ImportError(`The manifest does not match the source, nothing was imported:\n${list(errors)}`);
  return warnings;
}

/**
 * The geometry family the shapefile's `.prj` describes: `geographic` (GEOGCS, degrees) or
 * `projected` (PROJCS, metres), or undefined if it is not recognisable WKT.
 */
export function prjKind(prj: string): 'geographic' | 'projected' | undefined {
  const head = prj.trimStart().toUpperCase();
  if (/^(PROJCS|PROJCRS|PROJECTEDCRS)\[/.test(head)) return 'projected';
  if (/^(GEOGCS|GEOGCRS|GEOGRAPHICCRS)\[/.test(head)) return 'geographic';
  return undefined;
}

function valueOf(field: Field, attributes: Record<string, unknown>): unknown {
  return typeof field === 'string' ? attributes[field] : field.value;
}

function asText(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** Maps every feature to its target columns; throws listing every feature that cannot be stored. */
export function mapFeatures(manifest: Manifest, source: SourceData): MappedFeature[] {
  const problems: string[] = [];
  const keep = manifest.dataset.attributeMap.map((a) => a.attribute);
  const target = manifest.target;
  const adminCodes = new Map<string, number>();

  const mapped = source.features.map((f): MappedFeature => {
    const attributes: Record<string, unknown> = {};
    for (const name of keep) attributes[name] = f.attributes[name] ?? null;

    const columns: RowValues = {};
    for (const [column, field, required] of targetFields(target)) {
      if (field === undefined) {
        columns[column] = null;
        continue;
      }
      const text = asText(valueOf(field, f.attributes));
      if (text === null && required) {
        problems.push(`feature ${f.index}: ${column} is empty`);
      }
      columns[column] = text;
    }

    if (target.table === 'admin_areas') {
      const level = columns.level;
      if (level !== null && !(ADMIN_LEVELS as readonly string[]).includes(String(level))) {
        problems.push(`feature ${f.index}: level "${level}" must be one of ${ADMIN_LEVELS.join(', ')}`);
      }
      const ncvi = columns.ncvi_value;
      if (ncvi !== null) {
        const n = Number(ncvi);
        if (!Number.isFinite(n)) problems.push(`feature ${f.index}: ncviValue "${ncvi}" is not a number`);
        else columns.ncvi_value = n;
        if (level !== 'upzp') problems.push(`feature ${f.index}: only UPZPs carry a published NCVI value (level is "${level}")`);
        if (columns.ncvi_reference === null) problems.push(`feature ${f.index}: an NCVI value needs its ncviReference`);
      } else if (columns.ncvi_reference !== null) {
        problems.push(`feature ${f.index}: ncviReference given without an NCVI value`);
      }
      const key = `${level}/${columns.code}`;
      const first = adminCodes.get(key);
      if (first !== undefined) problems.push(`feature ${f.index}: ${level} code "${columns.code}" is already used by feature ${first}`);
      else adminCodes.set(key, f.index);
    }
    return { index: f.index, geometry: f.geometry, attributes: target.table === 'layer_features' ? attributes : {}, columns };
  });

  if (problems.length) throw new ImportError(`Some features cannot be stored in ${target.table}, nothing was imported:\n${list(problems)}`);
  return mapped;
}

/** Ids defined anywhere in data/ (any version), so usedBy can be checked for typos. */
export function knownConfigIds(files: Readonly<Record<string, unknown>> = CONFIG_FILES) {
  const ids = { cviParameters: new Set<string>(), dsiCriteria: new Set<string>(), ruleTriggers: new Set<string>() };
  type WithId = { id?: unknown };
  for (const [path, file] of Object.entries(files)) {
    const f = file as { components?: { parameters?: WithId[] }[]; criteria?: WithId[]; rules?: WithId[] };
    if (path.startsWith('cvi/')) f.components?.forEach((c) => c.parameters?.forEach((p) => ids.cviParameters.add(String(p.id))));
    if (path.startsWith('dsi/')) f.criteria?.forEach((c) => ids.dsiCriteria.add(String(c.id)));
    if (path.startsWith('rules/')) f.rules?.forEach((r) => ids.ruleTriggers.add(String(r.id)));
  }
  return ids;
}

/**
 * Warnings for `usedBy` ids that no config file in data/ defines. Not an error: the
 * config that uses a new layer is often added in the same pull request that pins it.
 */
export function usedByWarnings(manifest: Manifest, known = knownConfigIds()): string[] {
  const out: string[] = [];
  const u = manifest.dataset.usedBy;
  const check = (kind: keyof typeof u, label: string) => {
    for (const id of u[kind]) if (!known[kind].has(id)) out.push(`usedBy.${kind}: ${label} "${id}" is not defined in any config file in data/ yet`);
  };
  check('cviParameters', 'CVI parameter');
  check('dsiCriteria', 'DSI criterion');
  check('ruleTriggers', 'rule');
  return out;
}
