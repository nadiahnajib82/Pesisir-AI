// Formula registry (T-9): only the recorded physical formula, held as draft; every id in
// the methodology files resolves.
import { describe, expect, it } from 'vitest';
import { FORMULA_REGISTRY, PHYSICAL_RFZPPN2 } from '@/lib/cvi';
import { parseConfigFile, parseConfigPath } from '@/lib/config';
import { CONFIG_FILES } from '@/lib/config/files';

describe('cvi.physical.rfzppn2', () => {
  it('computes sqrt(product(fi) / n)', () => {
    const r = PHYSICAL_RFZPPN2.evaluate([5, 4, 3]);
    expect(r.value).toBeCloseTo(Math.sqrt(20), 12);
    expect(r.expression).toBe('√((5 × 4 × 3) ÷ 3)');
  });

  it('has no result for no parameters or a negative product', () => {
    expect(PHYSICAL_RFZPPN2.evaluate([]).value).toBeNull();
    expect(PHYSICAL_RFZPPN2.evaluate([-1, 2]).value).toBeNull();
  });

  it('is registered as draft until checked against RFZPPN-2', () => {
    expect(PHYSICAL_RFZPPN2.status).toBe('draft');
    expect(PHYSICAL_RFZPPN2.component).toBe('CVIp');
  });
});

describe('FORMULA_REGISTRY', () => {
  it('holds only the physical formula: no CVIb, CVIs or combined formula is inferred', () => {
    expect(Object.keys(FORMULA_REGISTRY)).toEqual(['cvi.physical.rfzppn2']);
    expect(Object.values(FORMULA_REGISTRY).map((f) => f.component)).toEqual(['CVIp']);
  });

  it('keys each formula by its own id', () => {
    for (const [id, f] of Object.entries(FORMULA_REGISTRY)) expect(f.id).toBe(id);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(FORMULA_REGISTRY)).toBe(true);
  });

  const methodologies = Object.entries(CONFIG_FILES).filter(([path]) => parseConfigPath(path)?.kind === 'methodology');

  it.each(methodologies)('resolves every formula id in %s to a formula for the same component', (path, raw) => {
    const { config } = parseConfigFile('methodology', raw, path);
    for (const c of config.components) {
      if (c.formulaId === null) continue;
      const f = FORMULA_REGISTRY[c.formulaId];
      expect(f, `${path}: ${c.component} → ${c.formulaId}`).toBeDefined();
      expect(f!.component).toBe(c.component);
    }
  });
});
