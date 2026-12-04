// AI spend limits from the environment (T-20): defaults, ceilings, and failing closed.
import { describe, expect, it } from 'vitest';

import { AI_LIMIT_CEILINGS, AI_LIMIT_DEFAULTS, MIN_SALT_CHARS, readAiLimits } from '@/lib/ai/limits';

const SALT = 'a-long-random-test-salt';
const KEY = { AI_PROVIDER_API_KEY: 'test-key', AI_USAGE_SALT: SALT };

describe('readAiLimits', () => {
  it('is off without a provider key', () => {
    expect(readAiLimits({}).enabled).toBe(false);
    expect(readAiLimits({ AI_PROVIDER_API_KEY: '  ', AI_USAGE_SALT: SALT }).enabled).toBe(false);
  });

  it('is off without a long enough IP salt, so stored hashes cannot be reversed', () => {
    expect(readAiLimits({ AI_PROVIDER_API_KEY: 'k' }).enabled).toBe(false);
    expect(readAiLimits({ AI_PROVIDER_API_KEY: 'k', AI_USAGE_SALT: 'x'.repeat(MIN_SALT_CHARS - 1) }).enabled).toBe(false);
    expect(readAiLimits({ AI_PROVIDER_API_KEY: 'k', AI_USAGE_SALT: 'x'.repeat(MIN_SALT_CHARS) }).enabled).toBe(true);
  });

  it('uses the defaults when only the key is set', () => {
    expect(readAiLimits(KEY)).toEqual({ ...AI_LIMIT_DEFAULTS, ipSalt: SALT, enabled: true });
  });

  it('reads whole-number settings', () => {
    const l = readAiLimits({ ...KEY, AI_DAILY_CAP: '50', AI_PER_IP_DAILY_LIMIT: '5', AI_TIMEOUT_MS: '4000', AI_MAX_OUTPUT_TOKENS: '300' });
    expect(l).toEqual({ enabled: true, dailyCap: 50, perIpDailyLimit: 5, timeoutMs: 4000, maxOutputTokens: 300, ipSalt: SALT });
  });

  it('turns AI off when a cap is 0, malformed or above its ceiling, rather than lifting it', () => {
    for (const AI_DAILY_CAP of ['0', 'lots', '-5', '1e9', '12.5', String(AI_LIMIT_CEILINGS.dailyCap + 1)]) {
      expect(readAiLimits({ ...KEY, AI_DAILY_CAP }).enabled, AI_DAILY_CAP).toBe(false);
    }
    expect(readAiLimits({ ...KEY, AI_PER_IP_DAILY_LIMIT: '0' }).enabled).toBe(false);
    expect(readAiLimits({ ...KEY, AI_PER_IP_DAILY_LIMIT: String(AI_LIMIT_CEILINGS.perIpDailyLimit + 1) }).enabled).toBe(false);
  });

  it('keeps a bounded timeout and answer size even when those settings are broken', () => {
    const l = readAiLimits({ ...KEY, AI_TIMEOUT_MS: '0', AI_MAX_OUTPUT_TOKENS: '999999' });
    expect(l.timeoutMs).toBe(AI_LIMIT_DEFAULTS.timeoutMs);
    expect(l.maxOutputTokens).toBe(AI_LIMIT_DEFAULTS.maxOutputTokens);
  });
});
