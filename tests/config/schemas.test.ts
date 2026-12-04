// Malformed config must be rejected (T-3). The numbers below are test fixtures only; they
// are not methodology values and nothing in lib/ uses them.
import { describe, expect, it } from 'vitest';
import {
  ActiveSchema,
  CONFIG_TEXT_KEY,
  ConfigError,
  configText,
  CviMethodologySchema,
  DsiConfigSchema,
  MatrixSchema,
  OpenItemsSchema,
  parseActiveConfig,
  parseConfigFile,
  RuleSetSchema,
} from '@/lib/config';

const text = { en: 'Test', ms: 'Ujian' };
const head = (id: string, version = '9.9.9') => ({ id, version, status: 'draft', title: text });

const criterion = (id: string, weight: number) => ({
  id,
  name: text,
  category: 'pesisirai',
  evaluator: 'test.evaluator',
  weight,
});
const dsi = (criteria: unknown[], bands: unknown = null) => ({ ...head('dsi-criteria'), criteria, bands });

const rule = (overrides: Record<string, unknown> = {}) => ({
  id: 'R-T1',
  title: text,
  jurisdiction: { level: 'national' },
  developmentTypes: ['residential'],
  triggers: [{ kind: 'layer', layer: 'test-layer', op: 'intersects' }],
  triggerLabel: text,
  requiredDocuments: [{ id: 'doc-1', title: text, agency: 'Test agency' }],
  agencies: ['Test agency'],
  severity: 'advisory',
  source: { document: 'Test document', version: 'test' },
  version: '0.0.1',
  status: 'draft',
  ...overrides,
});
const ruleSet = (rules: unknown[], status = 'draft') => ({ ...head('rules'), status, rules });

const fiveClasses = [
  { level: 1, label: text, min: null, max: 1 },
  { level: 2, label: text, min: 1, max: 2 },
  { level: 3, label: text, min: 2, max: 3 },
  { level: 4, label: text, min: 3, max: 4 },
  { level: 5, label: text, min: 4, max: null },
];
const methodology = (overrides: Record<string, unknown> = {}) => ({
  ...head('cvi-methodology'),
  references: [],
  publishedNcvi: null,
  components: [
    {
      component: 'CVIp',
      name: text,
      formulaId: 'cvi.test',
      formulaStatus: 'draft',
      parameters: [
        {
          id: 'p1',
          name: text,
          sourceLayer: 'test-layer',
          scoring: { kind: 'ranges', attribute: 'a', ranges: [{ min: null, max: 1, label: text, score: 1 }, { min: 1, max: null, label: text, score: 2 }] },
        },
      ],
    },
  ],
  classification: { status: 'draft', classes: fiveClasses },
  ...overrides,
});

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  expect(schema.safeParse(value).success).toBe(true);
const bad = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  expect(schema.safeParse(value).success).toBe(false);

describe('shared rules for every config file', () => {
  it('requires status draft or verified', () => {
    const { status: _status, ...noStatus } = dsi([]);
    void _status;
    bad(DsiConfigSchema, noStatus);
    bad(DsiConfigSchema, { ...dsi([]), status: 'approved' });
  });

  it('requires user-facing text in both English and Bahasa Melayu', () => {
    bad(DsiConfigSchema, { ...dsi([]), title: { en: 'Only English' } });
    bad(DsiConfigSchema, dsi([{ ...criterion('c1', 1), name: { en: 'x', ms: ' ' } }]));
    bad(DsiConfigSchema, dsi([{ ...criterion('c1', 1), name: 'plain string' }]));
  });

  it('rejects unknown fields, so a typo cannot be silently ignored', () => {
    bad(DsiConfigSchema, { ...dsi([]), wieghts: [] });
    bad(DsiConfigSchema, dsi([{ ...criterion('c1', 1), wieght: 2 }]));
  });

  it('rejects a bad version', () => {
    bad(DsiConfigSchema, { ...dsi([]), version: 'v1' });
  });

  it('turns config wording into a Msg', () => {
    expect(configText(text)).toEqual({ key: CONFIG_TEXT_KEY, params: { en: 'Test', ms: 'Ujian' } });
  });
});

describe('DsiConfigSchema', () => {
  it('accepts a well-formed file, including an empty placeholder', () => {
    ok(DsiConfigSchema, dsi([criterion('c1', 60), criterion('c2', 40)]));
    ok(DsiConfigSchema, dsi([]));
  });

  it('rejects negative weights', () => {
    bad(DsiConfigSchema, dsi([criterion('c1', -5)]));
    expect(() => parseConfigFile('dsiConfig', dsi([criterion('c1', -5)]), 'dsi/criteria-9.9.9.json')).toThrow(/must not be negative/);
  });

  it('rejects duplicate criterion ids and unknown categories', () => {
    bad(DsiConfigSchema, dsi([criterion('c1', 50), criterion('c1', 50)]));
    bad(DsiConfigSchema, dsi([{ ...criterion('c1', 1), category: 'opinion' }]));
  });

  it('rejects overlapping or unordered bands', () => {
    const band = (min: number | null, max: number | null, outcome: string) => ({ min, max, outcome });
    const bands = (list: unknown[]) => ({ status: 'draft', bands: list, minimumCoveragePct: null });
    ok(DsiConfigSchema, dsi([], bands([band(null, 1, 'significant_constraints'), band(1, null, 'potentially_suitable')])));
    bad(DsiConfigSchema, dsi([], bands([band(null, 2, 'significant_constraints'), band(1, null, 'potentially_suitable')])));
    bad(DsiConfigSchema, dsi([], bands([band(1, null, 'potentially_suitable'), band(null, 1, 'significant_constraints')])));
    bad(DsiConfigSchema, dsi([], bands([band(null, null, 'prohibited_under_applicable_criteria')])));
  });

  it('warns, without failing, when weights do not total 100', () => {
    const off = parseConfigFile('dsiConfig', dsi([criterion('c1', 60), criterion('c2', 30)]), 'dsi/criteria-9.9.9.json');
    expect(off.warnings).toEqual([
      { key: 'config.dsi.weights_total', params: { file: 'dsi/criteria-9.9.9.json', total: 90, expected: 100 } },
    ]);
    const exact = parseConfigFile('dsiConfig', dsi([criterion('c1', 60), criterion('c2', 40)]), 'dsi/criteria-9.9.9.json');
    expect(exact.warnings).toEqual([]);
  });
});

describe('RuleSetSchema', () => {
  it('accepts a well-formed rule set', () => {
    ok(RuleSetSchema, ruleSet([rule()]));
    ok(RuleSetSchema, ruleSet([rule({ triggers: [{ kind: 'layer', layer: 'x', op: 'distance', distanceM: 10, where: { attribute: 'c', op: 'gte', value: 3 } }] })]));
  });

  it('requires every rule to cite a source document with a version', () => {
    const { source: _s, ...noSource } = rule();
    void _s;
    bad(RuleSetSchema, ruleSet([noSource]));
    bad(RuleSetSchema, ruleSet([rule({ source: { document: '', version: 'x' } })]));
    bad(RuleSetSchema, ruleSet([rule({ source: { document: 'Doc' } })]));
    bad(RuleSetSchema, ruleSet([rule({ source: { document: 'Doc', version: 'x', url: 'not a url' } })]));
  });

  it('requires per-rule status, a known severity and known development types', () => {
    bad(RuleSetSchema, ruleSet([rule({ status: undefined })]));
    bad(RuleSetSchema, ruleSet([rule({ severity: 'banned' })]));
    bad(RuleSetSchema, ruleSet([rule({ developmentTypes: ['casino'] })]));
    bad(RuleSetSchema, ruleSet([rule({ developmentTypes: [] })]));
  });

  it('requires typed triggers; distance needs distanceM', () => {
    bad(RuleSetSchema, ruleSet([rule({ triggers: [] })]));
    bad(RuleSetSchema, ruleSet([rule({ triggers: [{ kind: 'layer', layer: 'x', op: 'distance' }] })]));
    bad(RuleSetSchema, ruleSet([rule({ triggers: [{ kind: 'layer', layer: 'x', op: 'intersects', distanceM: 5 }] })]));
    bad(RuleSetSchema, ruleSet([rule({ triggers: [{ kind: 'weather', value: 'rain' }] })]));
  });

  it('rejects duplicate rule ids, reversed effective dates and draft rules in a verified set', () => {
    bad(RuleSetSchema, ruleSet([rule(), rule()]));
    bad(RuleSetSchema, ruleSet([rule({ effective: { from: '2027-01-01', to: '2026-01-01' } })]));
    bad(RuleSetSchema, ruleSet([rule()], 'verified'));
    ok(RuleSetSchema, ruleSet([rule({ status: 'verified' })], 'verified'));
  });
});

describe('CviMethodologySchema', () => {
  it('accepts a well-formed methodology and an empty placeholder', () => {
    ok(CviMethodologySchema, methodology());
    ok(CviMethodologySchema, methodology({ components: [], classification: null }));
  });

  it('requires exactly five ordered, non-overlapping classes', () => {
    bad(CviMethodologySchema, methodology({ classification: { status: 'draft', classes: fiveClasses.slice(0, 4) } }));
    bad(CviMethodologySchema, methodology({ classification: { status: 'draft', classes: [fiveClasses[1], fiveClasses[0], ...fiveClasses.slice(2)] } }));
    const overlapping = fiveClasses.map((c, i) => (i === 2 ? { ...c, min: 1.5 } : c));
    bad(CviMethodologySchema, methodology({ classification: { status: 'draft', classes: overlapping } }));
  });

  it('does not allow a verified component without a formula', () => {
    const [component] = methodology().components;
    bad(CviMethodologySchema, methodology({ components: [{ ...component, formulaId: null, formulaStatus: 'verified' }] }));
  });

  it('rejects duplicate components and duplicate scoring categories', () => {
    const [component] = methodology().components;
    bad(CviMethodologySchema, methodology({ components: [component, component] }));
    const categories = { kind: 'categories', attribute: 'a', categories: [{ value: 'x', label: text, score: 1 }, { value: 'x', label: text, score: 2 }] };
    bad(CviMethodologySchema, methodology({ components: [{ ...component, parameters: [{ ...component.parameters[0], scoring: categories }] }] }));
  });
});

describe('MatrixSchema and OpenItemsSchema', () => {
  const raisedBy = { criteria: [{ id: 'coastal_setback', outcomes: ['does_not_meet'] }], rules: [{ id: 'R-01', statuses: ['triggered'] }] };
  const row = { issue: 'setback_conflict', action: text, referral: 'PBT / JPS', raisedBy };
  const matrix = (rows: unknown[]) => ({ ...head('issue-actions'), rows });

  it('accepts known issue types once each', () => {
    ok(MatrixSchema, matrix([row]));
    bad(MatrixSchema, matrix([row, row]));
    bad(MatrixSchema, matrix([{ ...row, issue: 'noise' }]));
  });

  it('requires each row to say what raises it (T-13)', () => {
    bad(MatrixSchema, matrix([{ issue: 'setback_conflict', action: text, referral: 'PBT / JPS' }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { criteria: [], rules: [] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: {} }]));
    ok(MatrixSchema, matrix([{ ...row, raisedBy: { criteria: [{ outcomes: ['insufficient_information'] }] } }]));
    ok(MatrixSchema, matrix([{ ...row, raisedBy: { rules: [{ statuses: ['unresolved'] }] } }]));
  });

  it('rejects selectors that could never match or would match everything', () => {
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { criteria: [{ id: 'coastal_setback', outcomes: [] }] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { criteria: [{ id: 'coastal_setback' }] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { criteria: [{ outcomes: ['noise'] }] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { rules: [{ id: 'R-01' }] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { rules: [{ id: 'R-01', statuses: ['not_triggered'] }] } }]));
    bad(MatrixSchema, matrix([{ ...row, raisedBy: { rules: [{ restrictions: ['noise'] }] } }]));
  });

  it('lets a verified prohibition be raised only by a verified_prohibition restriction', () => {
    const prohibition = (raised: unknown) => matrix([{ ...row, issue: 'verified_prohibition', raisedBy: raised }]);
    ok(MatrixSchema, prohibition({ rules: [{ restrictions: ['verified_prohibition'] }] }));
    ok(MatrixSchema, prohibition({ rules: [{ id: 'R-03', restrictions: ['verified_prohibition'] }] }));
    bad(MatrixSchema, prohibition({ rules: [{ statuses: ['triggered'] }] }));
    bad(MatrixSchema, prohibition({ rules: [{ restrictions: ['verified_prohibition'], statuses: ['triggered'] }] }));
    bad(MatrixSchema, prohibition({ rules: [{ restrictions: ['verified_prohibition', 'potential_restriction_unverified'] }] }));
    bad(MatrixSchema, prohibition({ criteria: [{ outcomes: ['does_not_meet'] }], rules: [{ restrictions: ['verified_prohibition'] }] }));
  });

  it('requires resolvedBy exactly when an item is resolved', () => {
    const item = { id: 'i1', title: text, holds: 'data/dsi/', state: 'open', owner: null, agency: null, targetDate: null, resolvedBy: null };
    const file = (items: unknown[]) => ({ id: 'open-items', status: 'draft', updated: '2026-12-02', items });
    ok(OpenItemsSchema, file([item]));
    bad(OpenItemsSchema, file([{ ...item, state: 'resolved' }]));
    ok(OpenItemsSchema, file([{ ...item, state: 'resolved', resolvedBy: { id: 'dsi-criteria', version: '1.0.0' } }]));
    bad(OpenItemsSchema, file([{ ...item, targetDate: 'soon' }]));
  });
});

describe('active.json and file loading', () => {
  const files = {
    'cvi/methodology-9.9.9.json': methodology(),
    'dsi/criteria-9.9.9.json': dsi([criterion('c1', 100)]),
    'rules/rules-9.9.9.json': ruleSet([rule()]),
    'matrix/issue-actions-9.9.9.json': { ...head('issue-actions'), rows: [] },
  };
  const active = { methodology: '9.9.9', dsiConfig: '9.9.9', rules: '9.9.9', matrix: '9.9.9', datasets: { 'demo-setback-zone': '0.0.0-demo' } };

  it('loads every pinned file with its VersionRef', () => {
    const config = parseActiveConfig(active, files);
    expect(config.rules.ref).toEqual({ id: 'rules', version: '9.9.9', status: 'draft' });
    expect(config.dsiConfig.ref).toEqual({ id: 'dsi-criteria', version: '9.9.9', status: 'draft' });
    expect(config.datasets).toEqual({ 'demo-setback-zone': '0.0.0-demo' });
    expect(config.isDraft).toBe(true);
    expect(config.warnings).toEqual([]);
  });

  it('fails when a pinned version has no file', () => {
    expect(() => parseActiveConfig({ ...active, rules: '1.2.3' }, files)).toThrow(ConfigError);
    expect(() => parseActiveConfig({ ...active, rules: '1.2.3' }, files)).toThrow(/rules-1\.2\.3\.json/);
  });

  it('fails when a pinned file is malformed', () => {
    const broken = { ...files, 'dsi/criteria-9.9.9.json': dsi([criterion('c1', -1)]) };
    expect(() => parseActiveConfig(active, broken)).toThrow(ConfigError);
  });

  it('fails when a file claims a different version from its file name', () => {
    expect(() => parseConfigFile('rules', ruleSet([]), 'rules/rules-1.0.0.json')).toThrow(/file name must be rules\/rules-9\.9\.9\.json/);
    expect(() => parseConfigFile('rules', ruleSet([]), 'dsi/criteria-9.9.9.json')).toThrow(ConfigError);
  });

  it('rejects malformed active.json', () => {
    bad(ActiveSchema, { ...active, datasets: { 'Bad Id': '1' } });
    bad(ActiveSchema, { ...active, datasets: { 'demo-setback-zone': '' } });
    bad(ActiveSchema, { ...active, dsiConfig: undefined });
    bad(ActiveSchema, { ...active, extra: true });
    expect(() => parseActiveConfig({ ...active, datasets: [] }, files)).toThrow(ConfigError);
  });
});
