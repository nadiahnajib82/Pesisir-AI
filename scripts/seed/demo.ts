// Placeholder demo dataset for preview branches (T-2). NOT real data: one made-up polygon
// off the Terengganu coast, flagged `is_demo` and `draft` so the demo banner appears.
// Replaced by the T-5 demo data set.

export interface SeedFeature {
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  attributes: Record<string, unknown>;
}

export interface SeedDataset {
  id: string;
  version: string;
  title: string;
  custodian: string;
  coverage: string;
  sourceCrs: string;
  scale: string;
  licence: string;
  limitations: string[];
  layerId: string;
  overlayOp: 'intersects' | 'within' | 'distance' | 'contains';
  usedBy: { cviParameters: string[]; dsiCriteria: string[]; ruleTriggers: string[] };
  attributeMap: { attribute: string; meaning: string; unit?: string }[];
  features: SeedFeature[];
}

export const DEMO_DATASETS: SeedDataset[] = [
  {
    id: 'demo-setback-zone',
    version: '0.0.0-demo',
    title: 'DEMO — placeholder coastal setback zone (not real data)',
    custodian: 'PesisirAI demo',
    coverage: 'Demo only',
    sourceCrs: 'EPSG:4326',
    scale: 'TBC',
    licence: 'TBC',
    limitations: ['Made-up geometry for preview deployments. Do not use for planning.'],
    layerId: 'demo-setback-zone',
    overlayOp: 'intersects',
    usedBy: { cviParameters: [], dsiCriteria: [], ruleTriggers: [] },
    attributeMap: [{ attribute: 'zone', meaning: 'Demo zone label' }],
    features: [
      {
        geometry: {
          type: 'Polygon',
          coordinates: [[[103.13, 5.32], [103.15, 5.32], [103.15, 5.34], [103.13, 5.34], [103.13, 5.32]]],
        },
        attributes: { zone: 'demo' },
      },
    ],
  },
];
