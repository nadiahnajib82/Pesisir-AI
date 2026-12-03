// Test fixtures only. Every score and boundary here is made up to exercise the engine;
// none is a methodology value and nothing in lib/ or data/ uses them.

import type { CviEngineConfig, CviFormula, FormulaRegistry } from '@/lib/cvi';
import { PHYSICAL_RFZPPN2 } from '@/lib/cvi';
import type { DatasetRef, FeatureFinding, LayerFinding, SiteContext, UpzpUnit } from '@/types';

type Component = CviEngineConfig['components'][number];
type Parameter = Component['parameters'][number];

export const text = (en: string) => ({ en, ms: `${en} (BM)` });

export function categories(id: string, sourceLayer: string | undefined, attribute: string, map: Record<string, number>): Parameter {
  const p: Parameter = {
    id,
    name: text(id),
    scoring: {
      kind: 'categories',
      attribute,
      categories: Object.entries(map).map(([value, score]) => ({ value, label: text(value), score })),
    },
  };
  if (sourceLayer !== undefined) p.sourceLayer = sourceLayer;
  return p;
}

export function ranges(id: string, sourceLayer: string, attribute: string, rows: [number | null, number | null, number][]): Parameter {
  return {
    id,
    name: text(id),
    sourceLayer,
    scoring: {
      kind: 'ranges',
      attribute,
      ranges: rows.map(([min, max, score]) => ({ min, max, label: text(`${min}-${max}`), score })),
    },
  };
}

export const PHYSICAL_PARAMS: Parameter[] = [
  categories('erosion', 'erosion', 'erosion_class', { critical: 5, significant: 3, acceptable: 1 }),
  categories('geology', 'geology', 'lithology', { alluvium: 4, igneous: 1 }),
  ranges('sea_level_rise', 'sea-level-rise', 'rise_m', [[null, 0.3, 1], [0.3, 0.6, 3], [0.6, null, 5]]),
];

export function component(
  id: Component['component'],
  parameters: Parameter[],
  formulaId: string | null,
  formulaStatus: Component['formulaStatus'] = 'draft',
): Component {
  return { component: id, name: text(id), formulaId, formulaStatus, parameters };
}

/** Five made-up classes over [1, 6). */
export function classification(status: 'draft' | 'verified'): NonNullable<CviEngineConfig['classification']> {
  return {
    status,
    classes: [1, 2, 3, 4, 5].map((level) => ({
      level,
      label: text(`class ${level}`),
      min: level === 1 ? null : level,
      max: level === 5 ? null : level + 1,
    })),
  };
}

export function method(over: Partial<CviEngineConfig> = {}): CviEngineConfig {
  return {
    version: '9.9.9',
    status: 'draft',
    publishedNcvi: { layerId: 'upzp', attribute: 'ncvi_value', reference: { document: 'Test publication' } },
    components: [
      component('CVIp', PHYSICAL_PARAMS, PHYSICAL_RFZPPN2.id, 'verified'),
      component('CVIb', [categories('mangrove', 'sensitive-ecosystems', 'ecosystem', { mangrove: 4 })], null),
      component('CVIs', [], null),
    ],
    classification: null,
    ...over,
  };
}

/** The real physical formula, but marked verified, to exercise the "runs" path. */
export const VERIFIED_PHYSICAL: CviFormula = { ...PHYSICAL_RFZPPN2, status: 'verified' };
export const VERIFIED_REGISTRY: FormulaRegistry = { [VERIFIED_PHYSICAL.id]: VERIFIED_PHYSICAL };

const ds: DatasetRef = { id: 'test-layer', version: '1.0', status: 'draft', isDemo: true };

export function hit(layerId: string, attributes: Record<string, unknown>, features?: FeatureFinding[]): LayerFinding {
  return {
    layerId,
    status: 'intersects',
    dataset: ds,
    overlayOp: 'intersects',
    detail: { searchRadiusM: 0, attributes },
    features: features ?? [{ featureId: 1, intersects: true, distanceM: 0, attributes }],
  };
}

export const clear = (layerId: string): LayerFinding => ({ layerId, status: 'clear', dataset: ds, overlayOp: 'intersects', detail: { searchRadiusM: 0 }, features: [] });
export const unavailable = (layerId: string): LayerFinding => ({ layerId, status: 'unavailable', reason: { key: 'geo.layer.not_loaded' } });

export const FULL_LAYERS: LayerFinding[] = [
  hit('erosion', { erosion_class: 'critical' }),
  hit('geology', { lithology: 'alluvium' }),
  hit('sea-level-rise', { rise_m: 0.45 }),
  hit('sensitive-ecosystems', { ecosystem: 'mangrove' }),
];

export function upzp(over: Partial<UpzpUnit> = {}): UpzpUnit {
  return {
    code: 'TEST-UPZP-1',
    name: 'Test UPZP',
    ncvi: { value: 3.2, reference: 'Test publication, table 1' },
    dataset: { id: 'upzp', version: '1.0', status: 'verified', isDemo: false },
    ...over,
  };
}

export function context(over: Partial<SiteContext> = {}): Pick<SiteContext, 'layers' | 'upzp' | 'spatialUnit'> {
  const u = over.upzp === undefined && !('upzp' in over) ? upzp() : over.upzp;
  return {
    layers: over.layers ?? FULL_LAYERS,
    spatialUnit: over.spatialUnit ?? (u ? { scale: 'upzp', id: u.code } : { scale: 'site' }),
    ...(u ? { upzp: u } : {}),
  };
}
