// Map colours and starting view (T-17). Pure presentation constants: no class boundary,
// threshold or score lives here. The overview map colours a UPZP by the class level the
// server sends (from the verified methodology), and shows every other UPZP as unclassified.

/** Peninsular and East Malaysia, for the national overview. */
export const MALAYSIA_VIEW = { center: [109.5, 4.2] as [number, number], zoom: 4.6 };

export const SEA_COLOUR = '#CFE6F2';

/** Sequential blues for class levels 1–5 (light = level 1). Used only for verified classes. */
export const CLASS_COLOURS: Record<number, string> = {
  1: '#DCEBF5',
  2: '#A9CDE6',
  3: '#5E9FCC',
  4: '#2A6FA8',
  5: '#0B3B6E',
};

/** Neutral fill for UPZPs whose value cannot be classified yet (draft method). */
export const UNCLASSIFIED_COLOUR = '#C9CFD6';

export const SITE_COLOUR = '#0F7C7E';
export const POINT_COLOUR = '#0B3B5C';

const LAYER_COLOURS: Record<string, string> = {
  erosion: '#C2410C',
  'setback-zone': '#E07A3F',
  'land-use-zoning': '#7A8C3A',
  'sensitive-ecosystems': '#3F8F4E',
  'pilot-area': '#0F7C7E',
  upzp: '#0B5CAD',
  'admin-boundaries': '#56687A',
};

const FALLBACK = ['#8E5BB5', '#B5487A', '#4E7FA8', '#A8874E'];

/** A stable colour for a map layer id. */
export function layerColour(layerId: string): string {
  const known = LAYER_COLOURS[layerId];
  if (known) return known;
  let h = 0;
  for (const ch of layerId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length]!;
}

/** Fill colour for an overview feature: by verified class level, else unclassified. */
export function overviewColour(level: number | null | undefined): string {
  return (level != null && CLASS_COLOURS[level]) || UNCLASSIFIED_COLOUR;
}
