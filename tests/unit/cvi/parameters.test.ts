// Parameter scoring (T-9): every score from the scoring table, missing never 0.
import { describe, expect, it } from 'vitest';
import { PARAMETER_MISSING_REASONS as R, scoreParameter, scoreValue } from '@/lib/cvi';
import { categories, clear, hit, PHYSICAL_PARAMS, ranges, unavailable } from './fixtures';

const [erosion, , slr] = PHYSICAL_PARAMS as [typeof PHYSICAL_PARAMS[number], unknown, typeof PHYSICAL_PARAMS[number]];

describe('scoreParameter', () => {
  it('scores a category from the nearest matching feature', () => {
    const r = scoreParameter(erosion, { layers: [hit('erosion', { erosion_class: 'significant' })] });
    expect(r).toMatchObject({ kind: 'scored', score: 3, value: 'significant' });
  });

  it.each([
    ['no source layer', categories('x', undefined, 'a', { v: 1 }), [], R.noSourceLayer],
    ['layer not requested', erosion, [], R.layerNotRequested],
    ['layer unavailable', erosion, [unavailable('erosion')], R.layerUnavailable],
    ['layer clear (no feature at the site)', erosion, [clear('erosion')], R.noFeatureAtSite],
    ['attribute null', erosion, [hit('erosion', { erosion_class: null })], R.attributeMissing],
    ['attribute absent', erosion, [hit('erosion', {})], R.attributeMissing],
    ['value not in the table', erosion, [hit('erosion', { erosion_class: 'unknown-class' })], R.unscoredValue],
    ['non-scalar value', erosion, [hit('erosion', { erosion_class: { nested: true } })], R.unscoredValue],
  ] as const)('is missing, never 0, when %s', (_name, parameter, layers, reason) => {
    const r = scoreParameter(parameter, { layers: [...layers] });
    expect(r.kind).toBe('missing');
    if (r.kind === 'missing') expect(r.reason).toBe(reason);
    expect(r).not.toHaveProperty('score');
  });

  it('is missing when features at the site disagree and no combining rule exists', () => {
    const layer = hit('erosion', { erosion_class: 'critical' }, [
      { featureId: 1, intersects: true, distanceM: 0, attributes: { erosion_class: 'critical' } },
      { featureId: 2, intersects: true, distanceM: 0, attributes: { erosion_class: 'acceptable' } },
    ]);
    const r = scoreParameter(erosion, { layers: [layer] });
    expect(r).toMatchObject({ kind: 'missing', reason: R.conflictingValues, value: 'critical' });
  });

  it('ignores nearby features that do not touch the site, and null values, when checking for conflicts', () => {
    const layer = hit('erosion', { erosion_class: 'critical' }, [
      { featureId: 1, intersects: true, distanceM: 0, attributes: { erosion_class: 'critical' } },
      { featureId: 2, intersects: true, distanceM: 0, attributes: { erosion_class: null } },
      { featureId: 3, intersects: false, distanceM: 50, attributes: { erosion_class: 'acceptable' } },
    ]);
    expect(scoreParameter(erosion, { layers: [layer] })).toMatchObject({ kind: 'scored', score: 5 });
  });

  it('scores ranges as half-open intervals [min, max)', () => {
    const at = (rise_m: unknown) => scoreParameter(slr, { layers: [hit('sea-level-rise', { rise_m })] });
    expect(at(0.1)).toMatchObject({ score: 1 });
    expect(at(0.3)).toMatchObject({ score: 3 });
    expect(at(0.59)).toMatchObject({ score: 3 });
    expect(at(0.6)).toMatchObject({ score: 5 });
    expect(at('0.45')).toMatchObject({ score: 3 });
    expect(at('high')).toMatchObject({ kind: 'missing', reason: R.unscoredValue });
    expect(at('')).toMatchObject({ kind: 'missing', reason: R.unscoredValue });
  });

  it('does not score a value that no range covers', () => {
    const gap = ranges('g', 'l', 'v', [[0, 1, 2], [2, 3, 4]]);
    expect(scoreParameter(gap, { layers: [hit('l', { v: 1.5 })] })).toMatchObject({ kind: 'missing', reason: R.unscoredValue });
    expect(scoreParameter(gap, { layers: [hit('l', { v: -1 })] })).toMatchObject({ kind: 'missing', reason: R.unscoredValue });
  });
});

describe('scoreValue', () => {
  const numeric = {
    kind: 'categories' as const,
    attribute: 'code',
    categories: [{ value: 2, label: { en: 'two', ms: 'dua' }, score: 7 }],
  };

  it('matches numeric categories by number, string categories exactly', () => {
    expect(scoreValue(numeric, 2)?.score).toBe(7);
    expect(scoreValue(numeric, '2')?.score).toBe(7);
    expect(scoreValue(numeric, '')).toBeNull();
    expect(scoreValue(numeric, 3)).toBeNull();
    expect(scoreValue(erosion.scoring, 'Critical')).toBeNull();
    expect(scoreValue(erosion.scoring, 5)).toBeNull();
  });
});
