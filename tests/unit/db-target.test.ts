import { describe, expect, it } from 'vitest';

import { DatabaseConfigError, databaseHost, resolveDatabaseUrl } from '@/lib/geo/queries/target';

const PROD = 'postgresql://u:secret@ep-prod-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const PREVIEW = 'postgresql://u:secret@ep-preview-456-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const PROD_HOST = 'ep-prod-123.ap-southeast-1.aws.neon.tech';

describe('resolveDatabaseUrl', () => {
  it('requires DATABASE_URL', () => {
    expect(() => resolveDatabaseUrl({})).toThrow(DatabaseConfigError);
    expect(() => resolveDatabaseUrl({ DATABASE_URL: '  ' })).toThrow(/not set/);
  });

  it('rejects anything that is not a postgres URL', () => {
    expect(() => resolveDatabaseUrl({ DATABASE_URL: 'https://example.com' })).toThrow(/postgres/);
    expect(() => resolveDatabaseUrl({ DATABASE_URL: 'not a url' })).toThrow(/valid URL/);
  });

  it('uses the URL as-is in production, development and locally', () => {
    expect(resolveDatabaseUrl({ DATABASE_URL: PROD, VERCEL_ENV: 'production', PRODUCTION_DATABASE_HOST: PROD_HOST })).toBe(PROD);
    expect(resolveDatabaseUrl({ DATABASE_URL: PREVIEW, VERCEL_ENV: 'development' })).toBe(PREVIEW);
    expect(resolveDatabaseUrl({ DATABASE_URL: PREVIEW })).toBe(PREVIEW);
  });

  it('lets a preview use its own branch', () => {
    expect(resolveDatabaseUrl({ DATABASE_URL: PREVIEW, VERCEL_ENV: 'preview', PRODUCTION_DATABASE_HOST: PROD_HOST })).toBe(PREVIEW);
  });

  it('refuses a preview that points at production, pooled or direct', () => {
    expect(() => resolveDatabaseUrl({ DATABASE_URL: PROD, VERCEL_ENV: 'preview', PRODUCTION_DATABASE_HOST: PROD_HOST })).toThrow(/production database/);
    const direct = PROD.replace('-pooler', '');
    expect(() => resolveDatabaseUrl({ DATABASE_URL: direct, VERCEL_ENV: 'preview', PRODUCTION_DATABASE_HOST: PROD_HOST.toUpperCase() })).toThrow(/production database/);
  });

  it('fails closed when a preview cannot tell which host is production', () => {
    expect(() => resolveDatabaseUrl({ DATABASE_URL: PREVIEW, VERCEL_ENV: 'preview' })).toThrow(/PRODUCTION_DATABASE_HOST/);
  });

  it('never puts the connection string in error messages', () => {
    try {
      resolveDatabaseUrl({ DATABASE_URL: PROD, VERCEL_ENV: 'preview', PRODUCTION_DATABASE_HOST: PROD_HOST });
    } catch (err) {
      expect(String(err)).not.toContain('secret');
      expect(String(err)).not.toContain('neon.tech');
    }
  });

  it('extracts the host', () => {
    expect(databaseHost(PREVIEW)).toBe('ep-preview-456-pooler.ap-southeast-1.aws.neon.tech');
  });
});
