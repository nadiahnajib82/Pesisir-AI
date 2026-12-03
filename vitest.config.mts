import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit, config and reference tests run in Node: engines are pure TypeScript.
// Component tests (jsdom) and Playwright end-to-end tests are added in T-17.
// Database integration tests live in tests/db and run with `npm run test:db` (T-2).
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { 'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/{unit,config,reference}/**/*.test.ts'],
    typecheck: {
      enabled: true,
      include: ['tests/**/*.test-d.ts'],
      tsconfig: './tsconfig.vitest.json',
    },
  },
});
