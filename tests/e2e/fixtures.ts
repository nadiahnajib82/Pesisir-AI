// Playwright fixtures (T-17). With VERCEL_AUTOMATION_BYPASS_SECRET set, requests to the site under
// test carry Vercel's protection-bypass header; requests to any other host never see the secret.
import { test as base } from '@playwright/test';

export const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    if (secret && baseURL) {
      const origin = new URL(baseURL).origin;
      await page.route((url) => url.origin === origin, (route) =>
        route.continue({ headers: { ...route.request().headers(), 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } }),
      );
    }
    await provide(page);
  },
});

export { expect } from '@playwright/test';
