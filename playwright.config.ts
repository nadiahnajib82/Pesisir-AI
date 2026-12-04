// Playwright end-to-end tests (T-17): the core journey on a running site.
//
//   E2E_BASE_URL=https://<preview>.vercel.app npm run test:e2e   # a Vercel preview
//   npm run build && npm start & npm run test:e2e                # local, http://localhost:3000
//
// A preview behind Vercel Deployment Protection needs VERCEL_AUTOMATION_BYPASS_SECRET (Project →
// Settings → Deployment Protection → Protection Bypass for Automation); it is sent as a header.
// E2E_CHROME_PATH runs an installed Chrome instead of Playwright's own download.
import { defineConfig, devices } from '@playwright/test';

const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    extraHTTPHeaders: bypass ? { 'x-vercel-protection-bypass': bypass, 'x-vercel-set-bypass-cookie': 'true' } : undefined,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // MapLibre needs WebGL: software rendering works headless.
        launchOptions: { executablePath: process.env.E2E_CHROME_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
  ],
});
