// Polygon drawing state for the map (T-17): draw, edit, clear. Pure: no React, no MapLibre.
// The map component turns clicks and drags into these actions and renders the state.

import type { LonLat, SitePolygon } from '@/types';

export type DrawMode = 'idle' | 'drawing' | 'editing';

export interface DrawState {
  mode: DrawMode;
  /** Corners in order, without repeating the first one at the end. */
  vertices: LonLat[];
  /** True once the shape has been finished (three or more corners). */
  closed: boolean;
}

export type DrawAction =
  | { type: 'start' }
  | { type: 'add'; at: LonLat }
  | { type: 'undo' }
  | { type: 'finish' }
  | { type: 'cancel' }
  | { type: 'edit' }
  | { type: 'move'; index: number; to: LonLat }
  | { type: 'done' }
  | { type: 'clear' }
  /** Put an existing single-ring polygon (a chosen lot, an upload, a share link) in, ready to edit. */
  | { type: 'load'; site: SitePolygon };

/** A polygon needs at least three distinct corners. */
export const MIN_CORNERS = 3;

export const initialDraw: DrawState = { mode: 'idle', vertices: [], closed: false };

const same = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1];

export function drawReducer(state: DrawState, action: DrawAction): DrawState {
  switch (action.type) {
    case 'start':
      return { mode: 'drawing', vertices: [], closed: false };
    case 'add': {
      if (state.mode !== 'drawing') return state;
      const last = state.vertices.at(-1);
      if (last && same(last, action.at)) return state;
      return { ...state, vertices: [...state.vertices, action.at] };
    }
    case 'undo':
      return state.mode === 'drawing' ? { ...state, vertices: state.vertices.slice(0, -1) } : state;
    case 'finish':
      return state.mode === 'drawing' && state.vertices.length >= MIN_CORNERS ? { ...state, mode: 'idle', closed: true } : state;
    case 'cancel':
      if (state.mode === 'drawing') return initialDraw;
      if (state.mode === 'editing') return { ...state, mode: 'idle' };
      return state;
    case 'edit':
      return state.closed ? { ...state, mode: 'editing' } : state;
    case 'move': {
      if (state.mode !== 'editing' || action.index < 0 || action.index >= state.vertices.length) return state;
      const vertices = state.vertices.slice();
      vertices[action.index] = action.to;
      return { ...state, vertices };
    }
    case 'done':
      return state.mode === 'editing' ? { ...state, mode: 'idle' } : state;
    case 'clear':
      return initialDraw;
    case 'load': {
      const vertices = editableRing(action.site);
      return vertices ? { mode: 'idle', vertices, closed: true } : state;
    }
  }
}

/** The finished site as a GeoJSON polygon (ring closed), or null while drawing or empty. */
export function sitePolygon(state: DrawState): SitePolygon | null {
  if (!state.closed || state.vertices.length < MIN_CORNERS) return null;
  return { type: 'Polygon', coordinates: [[...state.vertices, state.vertices[0]!]] };
}

/** A polygon to preview while drawing (closed through the first corner), or null below three corners. */
export function previewPolygon(state: DrawState): SitePolygon | null {
  if (state.vertices.length < MIN_CORNERS) return null;
  return { type: 'Polygon', coordinates: [[...state.vertices, state.vertices[0]!]] };
}

/**
 * The corners of a polygon the drawing tool can edit: one ring (no holes), without its closing
 * corner. Null for a polygon with holes, which is shown as it is instead of being changed.
 */
export function editableRing(site: SitePolygon): LonLat[] | null {
  if (site.coordinates.length !== 1) return null;
  const ring = site.coordinates[0]!;
  const open = ring.length > 1 && same(ring[0]!, ring.at(-1)!) ? ring.slice(0, -1) : ring.slice();
  return open.length >= MIN_CORNERS ? open : null;
}
