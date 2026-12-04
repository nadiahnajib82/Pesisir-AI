// Proves the purity rules in eslint.config.mjs actually fire (T-1 acceptance criterion).
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: process.cwd() });
});

async function ruleIds(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? 'fatal');
}

describe('engine purity lint rules', () => {
  it('rejects React in an engine folder', async () => {
    expect(await ruleIds('lib/cvi/engine.ts', "import { useState } from 'react';\nexport const x = useState;\n"))
      .toContain('no-restricted-imports');
  });

  it('rejects a database client in an engine folder', async () => {
    expect(await ruleIds('lib/compliance/engine.ts', "import { neon } from '@neondatabase/serverless';\nexport const x = neon;\n"))
      .toContain('no-restricted-imports');
    expect(await ruleIds('lib/suitability/engine.ts', "import { drizzle } from 'drizzle-orm/neon-http';\nexport const x = drizzle;\n"))
      .toContain('no-restricted-imports');
  });

  it('rejects clock, randomness and network calls in an engine folder', async () => {
    expect(await ruleIds('lib/assessment/run.ts', 'export const t = Date.now();\n')).toContain('no-restricted-properties');
    expect(await ruleIds('lib/assessment/run.ts', 'export const t = new Date();\n')).toContain('no-restricted-syntax');
    expect(await ruleIds('lib/matrix/run.ts', 'export const r = Math.random();\n')).toContain('no-restricted-properties');
    expect(await ruleIds('lib/geo/context.ts', "export const p = fetch('https://example.com');\n")).toContain('no-restricted-globals');
    expect(await ruleIds('lib/geo/context.ts', "export const p = globalThis.fetch('https://example.com');\n")).toContain('no-restricted-properties');
    expect(await ruleIds('lib/cvi/run.ts', 'export const r = crypto.getRandomValues(new Uint8Array(4));\n')).toContain('no-restricted-properties');
  });

  it('rejects spawning processes or threads in an engine folder', async () => {
    expect(await ruleIds('lib/ncvi/run.ts', "import { exec } from 'node:child_process';\nexport const x = exec;\n")).toContain('no-restricted-imports');
    expect(await ruleIds('lib/ncvi/run.ts', "import { Worker } from 'node:worker_threads';\nexport const x = Worker;\n")).toContain('no-restricted-imports');
  });

  it('rejects React anywhere in lib/ and types/', async () => {
    expect(await ruleIds('lib/i18n/x.ts', "import React from 'react';\nexport const x = React;\n")).toContain('no-restricted-imports');
    expect(await ruleIds('types/x.ts', "import type { ReactNode } from 'react';\nexport type X = ReactNode;\n")).toContain('no-restricted-imports');
  });

  it('allows a database client in lib/geo/queries (server-only data access)', async () => {
    expect(await ruleIds('lib/geo/queries/layers.ts', "import { neon } from '@neondatabase/serverless';\nexport const x = neon;\n"))
      .not.toContain('no-restricted-imports');
  });

  it('allows a deterministic engine', async () => {
    expect(await ruleIds('lib/suitability/dsi.ts', 'export const pct = (a: number, b: number): number => (100 * a) / b;\n')).toEqual([]);
  });

  it('rejects explicit any', async () => {
    expect(await ruleIds('lib/i18n/y.ts', 'export const v: any = 1;\n')).toContain('@typescript-eslint/no-explicit-any');
  });
});

describe('AI explanation purity (T-16)', () => {
  it('keeps templates, payload and output check pure', async () => {
    expect(await ruleIds('lib/ai/check.ts', "export const p = fetch('https://example.com');\n")).toContain('no-restricted-globals');
    expect(await ruleIds('lib/ai/fallback.ts', 'export const k = process.env.AI_PROVIDER_API_KEY;\n')).toContain('no-restricted-globals');
  });

  it('allows the network call and the key only in the provider module', async () => {
    expect(await ruleIds('lib/ai/provider.ts', "export const p = () => fetch('https://example.com', { headers: { k: process.env.K ?? '' } });\n"))
      .not.toContain('no-restricted-globals');
  });
});

describe('server-only database access (T-2)', () => {
  it('rejects database clients and queries in interface components', async () => {
    expect(await ruleIds('components/Map.tsx', "import { getDb } from '@/lib/geo/queries/db';\nexport const x = getDb;\n"))
      .toContain('no-restricted-imports');
    expect(await ruleIds('components/Map.tsx', "import { neon } from '@neondatabase/serverless';\nexport const x = neon;\n"))
      .toContain('no-restricted-imports');
  });

  it('allows database clients in lib/geo/queries', async () => {
    expect(await ruleIds('lib/geo/queries/extra.ts', "import { drizzle } from 'drizzle-orm/neon-http';\nexport const x = drizzle;\n"))
      .not.toContain('no-restricted-imports');
  });

  it('still rejects queries inside pure lib/geo code', async () => {
    expect(await ruleIds('lib/geo/context.ts', "import { getDb } from '@/lib/geo/queries/db';\nexport const x = getDb;\n"))
      .toContain('no-restricted-imports');
  });
});
