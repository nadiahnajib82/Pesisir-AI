import { defineConfig } from 'vitest/config';

// Unit, config and reference tests run in Node: engines are pure TypeScript.
// Component tests (jsdom) and Playwright end-to-end tests are added in T-17.
export default defineConfig({
  resolve: { tsconfigPaths: true },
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
