// Five-level classification (T-9): labels only from verified boundaries in config.
import { describe, expect, it } from 'vitest';
import { classifyVulnerability } from '@/lib/cvi';
import { classification } from './fixtures';

describe('classifyVulnerability', () => {
  it('gives no class without a classification', () => {
    expect(classifyVulnerability(null, 3)).toBeNull();
  });

  it('gives no class while the boundaries are draft', () => {
    expect(classifyVulnerability(classification('draft'), 3)).toBeNull();
  });

  it('gives no class without a value', () => {
    expect(classifyVulnerability(classification('verified'), null)).toBeNull();
    expect(classifyVulnerability(classification('verified'), Number.NaN)).toBeNull();
  });

  it('classifies by half-open intervals with the config label', () => {
    const c = classification('verified');
    expect(classifyVulnerability(c, 0.5)).toEqual({ level: 1, label: { key: 'config.text', params: { en: 'class 1', ms: 'class 1 (BM)' } } });
    expect(classifyVulnerability(c, 2)?.level).toBe(2);
    expect(classifyVulnerability(c, 2.999)?.level).toBe(2);
    expect(classifyVulnerability(c, 3)?.level).toBe(3);
    expect(classifyVulnerability(c, 99)?.level).toBe(5);
  });

  it('gives no class for a value in a gap between configured classes', () => {
    const c = classification('verified');
    c.classes[0] = { ...c.classes[0]!, max: 1.5 };
    expect(classifyVulnerability(c, 1.7)).toBeNull();
  });
});
