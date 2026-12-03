import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Database integration tests (T-2). They need DATABASE_URL pointing at a disposable Neon
// branch with migrations applied — never production. Run: npm run test:db
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { 'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
