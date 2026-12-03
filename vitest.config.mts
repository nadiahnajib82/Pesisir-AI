import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit, config and reference tests run in Node: engines are pure TypeScript.
// Component tests (tests/components, jsdom via a per-file `@vitest-environment` comment) were
// added in T-17 part 1; Playwright end-to-end tests come with T-17 part 3.
// Database integration tests live in tests/db and run with `npm run test:db` (T-2).
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { 'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/{unit,config,reference}/**/*.test.ts', 'tests/components/**/*.test.tsx'],
    typecheck: {
      enabled: true,
      include: ['tests/**/*.test-d.ts'],
      tsconfig: './tsconfig.vitest.json',
    },
  },
});
