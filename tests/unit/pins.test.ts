import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { pinnedLayerFeaturesQuery, pinnedRowsFilter } from '@/lib/geo/queries/features';
import { pinList, pinnedVersion } from '@/lib/geo/queries/pins';

const dialect = new PgDialect();

describe('dataset pins', () => {
  it('returns the pinned version, or undefined when not pinned', () => {
    const pins = { 'setback-zone': '2026.1' };
    expect(pinnedVersion(pins, 'setback-zone')).toBe('2026.1');
    expect(pinnedVersion(pins, 'geology')).toBeUndefined();
    expect(pinnedVersion(pins, 'toString')).toBeUndefined();
  });

  it('lists pins in a stable order', () => {
    expect(pinList({ b: '2', a: '1' })).toEqual([
      { datasetId: 'a', version: '1' },
      { datasetId: 'b', version: '2' },
    ]);
  });
});

describe('pinned queries', () => {
  it('filters rows by the pinned, sealed version', () => {
    const q = dialect.sqlToQuery(pinnedLayerFeaturesQuery('setback-zone', { 'setback-zone': '2026.1', other: '1.0' }));
    expect(q.sql).toMatch(/\("f"\.dataset_id, "f"\.dataset_version\) IN/);
    expect(q.sql).toContain('d.sealed_at IS NOT NULL');
    expect(q.sql).toContain('ORDER BY f.id');
    expect(q.params).toEqual(['setback-zone', 'other', '1.0', 'setback-zone', '2026.1']);
  });

  it('matches nothing when nothing is pinned (missing stays missing)', () => {
    expect(dialect.sqlToQuery(pinnedRowsFilter('f', {})).sql).toBe('false');
  });
});
