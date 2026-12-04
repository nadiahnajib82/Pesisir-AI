// Map helpers (T-17): drawing state, instant area preview, bounds, colours.
import { describe, expect, it } from 'vitest';

import { polygonAreaM2, ringAreaM2 } from '@/lib/map/area';
import { boundsOf } from '@/lib/map/bounds';
import { drawReducer, editableRing, initialDraw, previewPolygon, sitePolygon, type DrawAction, type DrawState } from '@/lib/map/draw';
import { CLASS_COLOURS, layerColour, overviewColour, UNCLASSIFIED_COLOUR } from '@/lib/map/style';
import type { LonLat } from '@/types';

const run = (actions: DrawAction[], from: DrawState = initialDraw) => actions.reduce(drawReducer, from);
const add = (at: LonLat): DrawAction => ({ type: 'add', at });
const square: LonLat[] = [[105, 6.5], [105.001, 6.5], [105.001, 6.501], [105, 6.501]];

describe('drawReducer', () => {
  it('loads a single-ring polygon ready to edit, and gives it back unchanged (T-17)', () => {
    const site = { type: 'Polygon' as const, coordinates: [[[105, 6], [105.01, 6], [105.01, 6.01], [105, 6]] as [number, number][]] };
    const state = run([{ type: 'load', site }]);
    expect(state).toEqual({ mode: 'idle', closed: true, vertices: [[105, 6], [105.01, 6], [105.01, 6.01]] });
    expect(sitePolygon(state)).toEqual(site);
    expect(run([{ type: 'load', site }, { type: 'edit' }]).mode).toBe('editing');
  });

  it('leaves a polygon with holes out of the drawing tool (T-17)', () => {
    const outer: [number, number][] = [[105, 6], [105.02, 6], [105.02, 6.02], [105, 6]];
    const hole: [number, number][] = [[105.005, 6.005], [105.01, 6.005], [105.01, 6.01], [105.005, 6.005]];
    const withHole = { type: 'Polygon' as const, coordinates: [outer, hole] };
    expect(editableRing(withHole)).toBeNull();
    expect(run([{ type: 'load', site: withHole }])).toEqual(initialDraw);
  });

  it('draws, finishes and produces a closed polygon', () => {
    const s = run([{ type: 'start' }, ...square.map(add), { type: 'finish' }]);
    expect(s).toMatchObject({ mode: 'idle', closed: true });
    expect(sitePolygon(s)?.coordinates[0]).toEqual([...square, square[0]]);
  });

  it('will not finish with fewer than three corners', () => {
    const s = run([{ type: 'start' }, add(square[0]!), add(square[1]!), { type: 'finish' }]);
    expect(s.mode).toBe('drawing');
    expect(sitePolygon(s)).toBeNull();
    expect(previewPolygon(s)).toBeNull();
  });

  it('ignores a repeated corner and undoes the last one', () => {
    const s = run([{ type: 'start' }, add(square[0]!), add(square[0]!), add(square[1]!), { type: 'undo' }]);
    expect(s.vertices).toEqual([square[0]]);
  });

  it('previews while drawing but has no site until finished', () => {
    const s = run([{ type: 'start' }, ...square.slice(0, 3).map(add)]);
    expect(previewPolygon(s)).not.toBeNull();
    expect(sitePolygon(s)).toBeNull();
  });

  it('edits a corner, then clears', () => {
    const done = run([{ type: 'start' }, ...square.map(add), { type: 'finish' }]);
    const moved = run([{ type: 'edit' }, { type: 'move', index: 2, to: [105.002, 6.502] }, { type: 'done' }], done);
    expect(moved.vertices[2]).toEqual([105.002, 6.502]);
    expect(moved.mode).toBe('idle');
    expect(run([{ type: 'move', index: 0, to: [0, 0] }], done)).toBe(done);
    expect(run([{ type: 'clear' }], moved)).toEqual(initialDraw);
  });

  it('cancel discards an unfinished drawing but keeps a finished site', () => {
    expect(run([{ type: 'start' }, add(square[0]!), { type: 'cancel' }])).toEqual(initialDraw);
    const done = run([{ type: 'start' }, ...square.map(add), { type: 'finish' }, { type: 'edit' }, { type: 'cancel' }]);
    expect(done).toMatchObject({ mode: 'idle', closed: true });
  });
});

describe('area preview', () => {
  it('measures a small square near 6.5°N within 0.5% of the planar value', () => {
    const latM = 111_320 * 0.001;
    const lonM = 111_320 * Math.cos((6.5005 * Math.PI) / 180) * 0.001;
    const area = polygonAreaM2({ type: 'Polygon', coordinates: [[...square, square[0]!]] });
    expect(Math.abs(area - latM * lonM) / (latM * lonM)).toBeLessThan(0.005);
  });

  it('subtracts holes and treats a degenerate ring as zero', () => {
    const outer: LonLat[] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]];
    const hole: LonLat[] = [[0.002, 0.002], [0.004, 0.002], [0.004, 0.004], [0.002, 0.004], [0.002, 0.002]];
    const full = polygonAreaM2({ type: 'Polygon', coordinates: [outer] });
    expect(polygonAreaM2({ type: 'Polygon', coordinates: [outer, hole] })).toBeCloseTo(full - ringAreaM2(hole), 3);
    expect(ringAreaM2([[0, 0], [1, 1]])).toBe(0);
  });
});

describe('boundsOf', () => {
  it('spans nested coordinates and returns null when empty', () => {
    expect(boundsOf([{ type: 'Point', coordinates: [1, 2] }, { type: 'Polygon', coordinates: [[[0, 5], [3, -1], [0, 5]]] }])).toEqual([0, -1, 3, 5]);
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([null, { type: 'Point' }])).toBeNull();
  });
});

describe('colours', () => {
  it('colours only a verified class level; anything else is unclassified', () => {
    expect(overviewColour(3)).toBe(CLASS_COLOURS[3]);
    expect(overviewColour(null)).toBe(UNCLASSIFIED_COLOUR);
    expect(overviewColour(undefined)).toBe(UNCLASSIFIED_COLOUR);
    expect(overviewColour(9)).toBe(UNCLASSIFIED_COLOUR);
  });

  it('gives every layer a stable colour', () => {
    expect(layerColour('erosion')).toBe(layerColour('erosion'));
    expect(layerColour('some-new-layer')).toMatch(/^#[0-9A-F]{6}$/i);
  });
});
