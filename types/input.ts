// What the user asks to assess (ARCHITECTURE.md §7, brief §7).

export const DEVELOPMENT_TYPES = [
  'residential',
  'commercial',
  'industrial',
  'tourism',
  'infrastructure',
  'aquaculture',
  'reclamation',
] as const;

export type DevelopmentType = (typeof DEVELOPMENT_TYPES)[number];

/** A WGS84 position as [longitude, latitude]. */
export type LonLat = [number, number];

/** A single GeoJSON polygon in EPSG:4326: an outer ring, then optional holes. */
export interface SitePolygon {
  type: 'Polygon';
  coordinates: LonLat[][];
}

export interface AssessmentInput {
  state: string;
  district: string;
  /** Module 1 can start from a point alone (T-6). */
  point?: LonLat;
  /** Module 2 needs a site polygon. */
  site?: SitePolygon;
  developmentType?: DevelopmentType;
  /** Activity ids from the development form, e.g. `coastal_engineering_works`. */
  activities?: string[];
  /** Free text. Never stored with saved assessments (T-14). */
  notes?: string;
}
