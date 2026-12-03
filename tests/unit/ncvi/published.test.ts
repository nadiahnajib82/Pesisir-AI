// Published NCVI path (T-9): the UPZP's value, never a lot-level result.
import { describe, expect, it } from 'vitest';
import { publishedNcvi } from '@/lib/ncvi';
import { calculateCvi, CVI_MESSAGE_KEYS as K } from '@/lib/cvi';
import { loadActiveConfig } from '@/lib/config';
import type { Msg } from '@/types';
import { classification, context, method, upzp } from '../cvi/fixtures';

const keys = (ms: Msg[]) => ms.map((m) => m.key);

describe('publishedNcvi', () => {
  it('returns the UPZP value at UPZP scale with its publication reference', () => {
    const r = publishedNcvi(method(), context());
    expect(r.source).toBe('published');
    expect(r.spatialUnit).toEqual({ scale: 'upzp', id: 'TEST-UPZP-1' });
    expect(r.index).toBe(3.2);
    expect(r.publicationRef).toBe('Test publication, table 1');
    expect(r.components).toEqual([]);
    expect(r.contributingFactors).toEqual([]);
    expect(r.limitations[0]).toEqual({ key: K.ncviUpzpScale, params: { upzp: 'TEST-UPZP-1' } });
    expect(r.breakdown[0]).toEqual({
      label: { key: K.stepPublished, params: { upzp: 'TEST-UPZP-1', document: 'Test publication' } },
      expression: 'NCVI(TEST-UPZP-1)',
      value: 3.2,
    });
  });

  it('is always distinguishable from the site-scale calculated result', () => {
    const ctx = context();
    const pub = publishedNcvi(method(), ctx);
    const calc = calculateCvi(method(), ctx);
    expect([pub.source, pub.spatialUnit.scale]).toEqual(['published', 'upzp']);
    expect([calc.source, calc.spatialUnit.scale]).toEqual(['calculated', 'site']);
  });

  it('reports the UPZP at UPZP scale even when the context unit says otherwise', () => {
    const r = publishedNcvi(method(), context({ spatialUnit: { scale: 'site' } }));
    expect(r.spatialUnit).toEqual({ scale: 'upzp', id: 'TEST-UPZP-1' });
  });

  it.each([
    ['no published source is configured', method({ publishedNcvi: null }), context(), K.ncviNotConfigured],
    ['the site is in no UPZP', method(), context({ upzp: undefined }), K.ncviNoUpzp],
    ['the UPZP has no published value', method(), context({ upzp: upzp({ ncvi: null }) }), K.ncviNotPublished],
    [
      'the UPZP comes from another dataset',
      method(),
      context({ upzp: upzp({ dataset: { id: 'other', version: '1', status: 'verified', isDemo: false } }) }),
      K.ncviSourceMismatch,
    ],
  ] as const)('gives index null, never 0, when %s', (_name, m, ctx, key) => {
    const r = publishedNcvi(m, ctx);
    expect(r.index).toBeNull();
    expect(r.classLabel).toBeNull();
    expect(r).not.toHaveProperty('publicationRef');
    expect(keys(r.limitations)).toContain(key);
    expect(r.breakdown[0]!.value).toBeNull();
  });

  it('keeps the site scale when there is no UPZP', () => {
    const r = publishedNcvi(method(), context({ upzp: undefined }));
    expect(r.spatialUnit).toEqual({ scale: 'site' });
    expect(keys(r.limitations)).not.toContain(K.ncviUpzpScale);
  });

  it('flags demo and unverified data', () => {
    const ctx = context({ upzp: upzp({ dataset: { id: 'upzp', version: '0.1', status: 'draft', isDemo: true } }) });
    const r = publishedNcvi(method(), ctx);
    expect(r.limitations).toContainEqual({ key: K.ncviDemoData, params: { datasetId: 'upzp', version: '0.1' } });
    expect(r.limitations).toContainEqual({ key: K.ncviUnverifiedData, params: { datasetId: 'upzp', version: '0.1' } });
  });

  it('classifies only with verified boundaries', () => {
    expect(publishedNcvi(method({ classification: classification('draft') }), context()).classLabel).toBeNull();
    const r = publishedNcvi(method({ classification: classification('verified') }), context());
    expect(r.classLabel).toEqual({ key: 'config.text', params: { en: 'class 3', ms: 'class 3 (BM)' } });
    expect(r.breakdown.at(-1)).toMatchObject({ label: { key: K.stepClass }, value: 3 });
    expect(keys(r.limitations)).not.toContain(K.unclassified);
  });
});

describe('Demo Site A (active methodology 0.1.0)', () => {
  it('reads DEMO-UPZP-04 NCVI 2.84 at UPZP scale, unclassified', () => {
    const m = loadActiveConfig().methodology.config;
    const ctx = context({
      upzp: upzp({
        code: 'DEMO-UPZP-04',
        ncvi: { value: 2.84, reference: 'DEMO: illustrative value, not a published RFZPPN-2 figure' },
        dataset: { id: 'upzp', version: '0.1.0-demo', status: 'draft', isDemo: true },
      }),
    });
    const r = publishedNcvi(m, ctx);
    expect(r.index).toBe(2.84);
    expect(r.spatialUnit).toEqual({ scale: 'upzp', id: 'DEMO-UPZP-04' });
    expect(r.classLabel).toBeNull();
    expect(keys(r.limitations)).toEqual([K.ncviUpzpScale, K.ncviDemoData, K.ncviUnverifiedData, K.unclassified]);
  });
});
