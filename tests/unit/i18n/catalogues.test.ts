// messages/en.json and messages/ms.json (T-17): same keys, same placeholders, and every
// message key the engines, the geo layer and the API routes produce has wording in both languages.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import ms from '@/messages/ms.json';
import { COMPLIANCE_MESSAGE_KEYS } from '@/lib/compliance/triggers';
import { BANDED_OUTCOMES, MATRIX_ISSUE_TYPES, VULNERABILITY_COMPONENTS, loadActiveConfig } from '@/lib/config';
import { CHECKLIST_GROUPS, CHECKLIST_GROUP_KEY_PREFIX } from '@/lib/checklist';
import { MATRIX_ISSUE_KEY_PREFIX } from '@/lib/matrix';
import { CVI_MESSAGE_KEYS, PARAMETER_MISSING_REASONS } from '@/lib/cvi';
import { flattenMessages, placeholders } from '@/lib/i18n/format';
import { DSI_MESSAGE_KEYS, SCREENING_OUTCOME_KEY_PREFIX } from '@/lib/suitability';
import { DEVELOPMENT_TYPES } from '@/types';

const EN = flattenMessages(en);
const MS = flattenMessages(ms);

/** Every literal key passed to msg('…') in lib/, and every value of a *_MESSAGE_KEYS table. */
function engineKeysInSource(): string[] {
  const keys = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      // lib/security builds HTTP headers ({ key: 'Content-Security-Policy', … }), not messages.
      if (path === join(process.cwd(), 'lib', 'security')) continue;
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.ts')) {
        const text = readFileSync(path, 'utf8');
        for (const m of text.matchAll(/msg\(\s*'([a-z0-9_.-]+)'/gi)) keys.add(m[1]!);
        for (const m of text.matchAll(/\{\s*key:\s*'([a-z0-9_.-]+)'/gi)) keys.add(m[1]!);
        for (const m of text.matchAll(/new UploadError\(\s*'([a-z0-9_.-]+)'/gi)) keys.add(m[1]!);
      }
    }
  };
  walk(join(process.cwd(), 'lib'));
  walk(join(process.cwd(), 'app', 'api'));
  for (const table of [CVI_MESSAGE_KEYS, COMPLIANCE_MESSAGE_KEYS, DSI_MESSAGE_KEYS]) for (const k of Object.values(table)) keys.add(k);
  return [...keys];
}

describe('message catalogues', () => {
  it('have the same keys in English and Bahasa Melayu', () => {
    expect(Object.keys(MS).sort()).toEqual(Object.keys(EN).sort());
  });

  it('use the same placeholders in both languages', () => {
    for (const key of Object.keys(EN)) {
      expect(placeholders(MS[key] ?? '').sort(), key).toEqual(placeholders(EN[key]!).sort());
    }
  });

  it('have no empty strings', () => {
    for (const [key, v] of [...Object.entries(EN), ...Object.entries(MS)]) expect(v.trim(), key).not.toBe('');
  });

  it('cover every message key produced by the engines and the geo layer', () => {
    const missing = engineKeysInSource().filter((k) => EN[k] === undefined && k !== 'config.text');
    expect(missing).toEqual([]);
  });

  it('name every value a prefixed placeholder can take', () => {
    const config = loadActiveConfig();
    const ruleActivities = config.rules.config.rules.flatMap((r) => r.triggers.flatMap((t) => (t.kind === 'activity' ? [t.activity] : [])));
    const ruleLayers = config.rules.config.rules.flatMap((r) => r.triggers.flatMap((t) => (t.kind === 'layer' ? [t.layer] : [])));
    const expected = [
      ...Object.values(PARAMETER_MISSING_REASONS).map((r) => `cvi.reason.${r}`),
      ...VULNERABILITY_COMPONENTS.map((c) => `cvi.component.${c}`),
      ...DEVELOPMENT_TYPES.map((d) => `development_type.${d}`),
      ...ruleActivities.map((a) => `activity.${a}`),
      ...[...ruleLayers, ...Object.keys(config.datasets)].map((l) => `layer.${l}`),
      ...['intersects', 'within', 'distance', 'contains'].map((o) => `overlay_op.${o}`),
      ...['national', 'state', 'district'].flatMap((l) => [`compliance.jurisdiction_scope.${l}`, `compliance.jurisdiction_level.${l}`]),
      ...[...BANDED_OUTCOMES, 'prohibited_under_applicable_criteria', 'insufficient_information'].map((o) => `${SCREENING_OUTCOME_KEY_PREFIX}.${o}`),
      ...['verified_prohibition', 'potential_restriction_unverified', 'potential_restriction_unresolved'].map((r) => `compliance.restriction.${r}`),
      ...['triggered', 'not_triggered', 'unresolved'].map((s) => `compliance.status.${s}`),
      ...['meets', 'conditional', 'does_not_meet', 'insufficient_information', 'not_applicable'].map((o) => `dsi.outcome.${o}`),
      ...CHECKLIST_GROUPS.map((g) => `${CHECKLIST_GROUP_KEY_PREFIX}.${g}`),
      ...MATRIX_ISSUE_TYPES.map((i) => `${MATRIX_ISSUE_KEY_PREFIX}.${i}`),
    ];
    expect(expected.filter((k) => EN[k] === undefined)).toEqual([]);
  });

  it('labels the potential restriction as unverified, as T-12 asks', () => {
    expect(EN['compliance.restriction.potential_restriction_unverified']).toBe('Potential restriction — unverified');
  });

  it('says what a lookup prefix points at, for every prefixed placeholder', () => {
    for (const template of Object.values(EN)) {
      for (const p of placeholders(template)) {
        const prefix = p.split('|')[1];
        if (prefix) expect(Object.keys(EN).some((k) => k.startsWith(`${prefix}.`)), p).toBe(true);
      }
    }
  });
});
