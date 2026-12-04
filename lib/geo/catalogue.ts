// The data & methodology catalogue shown on /data (brief §11; T-15). Pure.
//
// Built from three sources, none of them hard-coded here:
// - the pinned, sealed `datasets` rows (lib/geo/queries/datasets.ts);
// - the config versions pinned in data/active.json;
// - the validation register in data/open-items.json.
// Pinning a new dataset version or editing open-items.json therefore changes the catalogue
// without a code change. A layer the config reads but no pinned dataset provides is listed
// as not available, never dropped (ARCHITECTURE.md P3).

import type { Msg, VerificationStatus } from '@/types';
import { configText, type ActiveConfig, type OpenItems } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { resolveEvaluators } from '@/lib/suitability/evaluators';

/** File format a dataset version was imported from (T-4 manifest `source.format`). */
export type SourceFormat = 'shapefile' | 'geojson' | 'csv';

/** One pinned, sealed `datasets` row, as the query returns it. */
export interface PinnedDatasetRow {
  id: string;
  version: string;
  title: string;
  custodian: string;
  /** Null for versions imported before the format was recorded (shown as not recorded). */
  format: SourceFormat | null;
  /** ISO date, or null when the custodian gives none. */
  published: string | null;
  coverage: string;
  sourceCrs: string;
  scale: string;
  licence: string;
  limitations: string[];
  status: VerificationStatus;
  isDemo: boolean;
  /** Null for non-overlay datasets (admin areas, places, lots). */
  layerId: string | null;
}

/** A config entry that reads a layer: shown next to a missing layer so the gap is explained. */
export interface LayerUse {
  kind: 'cvi_parameter' | 'dsi_criterion' | 'rule';
  id: string;
  name: Msg;
}

export type NotAvailable =
  /** The pinned config reads this layer, but no pinned, sealed dataset provides it. */
  | { kind: 'layer'; layerId: string; usedBy: LayerUse[]; reason: Msg }
  /** data/active.json pins this version, but it is not imported and sealed in the database. */
  | { kind: 'pin'; datasetId: string; version: string; reason: Msg };

export interface ConfigSummary {
  id: string;
  version: string;
  status: VerificationStatus;
  title: Msg;
  /** Path relative to data/, e.g. `rules/rules-0.1.0.json`. */
  path: string;
  /** Counts for the card, e.g. "10 rules · 0 verified". */
  summary: Msg;
}

export interface OpenItemEntry {
  id: string;
  title: Msg;
  holds: string;
  state: OpenItems['items'][number]['state'];
  owner: string | null;
  agency: string | null;
  targetDate: string | null;
  resolvedBy: { id: string; version: string } | null;
}

export interface DataCatalogue {
  /** Every pinned, sealed dataset. Null when the database could not be read. */
  datasets: PinnedDatasetRow[] | null;
  /** What the config needs but cannot read. Null when the database could not be read. */
  notAvailable: NotAvailable[] | null;
  /** Set when the database could not be read; config and open items are still served. */
  datasetsError: Msg | null;
  config: { methodology: ConfigSummary; dsiConfig: ConfigSummary; rules: ConfigSummary };
  openItems: { status: VerificationStatus; updated: string; items: OpenItemEntry[] };
  /** Any pinned config file is a draft or any dataset is demo data (§9.3). */
  isDemo: boolean;
}

type CatalogueConfig = Pick<ActiveConfig, 'methodology' | 'dsiConfig' | 'rules' | 'datasets' | 'isDraft'>;

/** Every layer the pinned config reads, with what reads it, sorted by layer id. */
export function layerUses(config: Pick<ActiveConfig, 'methodology' | 'dsiConfig' | 'rules'>): Map<string, LayerUse[]> {
  const uses = new Map<string, LayerUse[]>();
  const add = (layerId: string, use: LayerUse) => {
    const list = uses.get(layerId) ?? [];
    if (!list.some((u) => u.kind === use.kind && u.id === use.id)) list.push(use);
    uses.set(layerId, list);
  };
  for (const comp of config.methodology.config.components) {
    for (const p of comp.parameters) {
      if (p.sourceLayer) add(p.sourceLayer, { kind: 'cvi_parameter', id: p.id, name: configText(p.name) });
    }
  }
  // Same layers lib/geo/requests.ts asks for: each criterion's `layers` plus those its evaluator params read.
  const criteria = config.dsiConfig.config.criteria;
  const evaluatorLayers = new Map(resolveEvaluators(config.dsiConfig.config).map((c) => [c.criterionId, c.layers.map((l) => l.layerId)]));
  for (const c of criteria) {
    for (const l of [...(c.layers ?? []), ...(evaluatorLayers.get(c.id) ?? [])]) {
      add(l, { kind: 'dsi_criterion', id: c.id, name: configText(c.name) });
    }
  }
  for (const r of config.rules.config.rules) {
    for (const t of r.triggers) if (t.kind === 'layer') add(t.layer, { kind: 'rule', id: r.id, name: configText(r.title) });
  }
  return new Map([...uses.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

function notAvailable(rows: readonly PinnedDatasetRow[], config: CatalogueConfig): NotAvailable[] {
  const loadedLayers = new Set(rows.map((r) => r.layerId).filter((l): l is string => l !== null));
  const missingLayers: NotAvailable[] = [...layerUses(config)]
    .filter(([layerId]) => !loadedLayers.has(layerId))
    .map(([layerId, usedBy]) => ({ kind: 'layer', layerId, usedBy, reason: msg('data.not_available.layer', { layer: layerId }) }));

  const sealed = new Set(rows.map((r) => `${r.id}@${r.version}`));
  const missingPins: NotAvailable[] = Object.keys(config.datasets)
    .sort()
    .filter((id) => !sealed.has(`${id}@${config.datasets[id]}`))
    .map((datasetId) => {
      const version = config.datasets[datasetId]!;
      return { kind: 'pin', datasetId, version, reason: msg('data.not_available.pin', { dataset: datasetId, version }) };
    });

  return [...missingLayers, ...missingPins];
}

function configSummaries(config: CatalogueConfig): DataCatalogue['config'] {
  const summary = <T extends { id: string; version: string; status: VerificationStatus; title: { en: string; ms: string } }>(
    loaded: { config: T; path: string },
    counts: Msg,
  ): ConfigSummary => ({
    id: loaded.config.id,
    version: loaded.config.version,
    status: loaded.config.status,
    title: configText(loaded.config.title),
    path: loaded.path,
    summary: counts,
  });

  const m = config.methodology.config;
  const d = config.dsiConfig.config;
  const r = config.rules.config;
  return {
    methodology: summary(
      config.methodology,
      msg('data.config.methodology_summary', {
        components: m.components.length,
        parameters: m.components.reduce((n, c) => n + c.parameters.length, 0),
        verified: m.components.filter((c) => c.formulaStatus === 'verified').length,
      }),
    ),
    dsiConfig: summary(
      config.dsiConfig,
      msg('data.config.dsi_summary', { count: d.criteria.length, bands: d.bands === null ? 'none' : d.bands.status }),
    ),
    rules: summary(
      config.rules,
      msg('data.config.rules_summary', { count: r.rules.length, verified: r.rules.filter((x) => x.status === 'verified').length }),
    ),
  };
}

/**
 * The /data catalogue. Pass `rows: null` when the database could not be read: datasets are
 * then unknown (not "none"), and config and open items are still returned.
 */
export function buildDataCatalogue(
  rows: readonly PinnedDatasetRow[] | null,
  config: CatalogueConfig,
  openItems: OpenItems,
): DataCatalogue {
  const datasets = rows === null ? null : [...rows].sort((a, b) => a.id.localeCompare(b.id));
  return {
    datasets,
    notAvailable: datasets === null ? null : notAvailable(datasets, config),
    datasetsError: datasets === null ? msg('data.datasets_unavailable') : null,
    config: configSummaries(config),
    openItems: {
      status: openItems.status,
      updated: openItems.updated,
      items: openItems.items.map((i) => ({
        id: i.id,
        title: configText(i.title),
        holds: i.holds,
        state: i.state,
        owner: i.owner,
        agency: i.agency,
        targetDate: i.targetDate,
        resolvedBy: i.resolvedBy,
      })),
    },
    isDemo: config.isDraft || (datasets ?? []).some((d) => d.isDemo),
  };
}
