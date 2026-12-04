# End-to-end tests

The Playwright journey (T-17): select a site → draw a polygon → run → view results → open the
report, plus switching to Bahasa Melayu without re-running the assessment. Not run by `npm test`.

- **CI:** `.github/workflows/e2e.yml` runs it on every pull request against that commit's Vercel
  preview (which has the demo seed). Traces and screenshots are kept as the `playwright-report`
  artifact.
- **By hand, against a preview:** `E2E_BASE_URL=https://<preview>.vercel.app npm run test:e2e`
- **Locally:** the app talks to Neon over HTTP, so run `npm run build && npm start` with a Neon
  branch in `DATABASE_URL`, then `npm run test:e2e`. `E2E_CHROME_PATH` uses an installed Chrome
  instead of Playwright's download.

If Vercel Deployment Protection is turned on for previews, set `VERCEL_AUTOMATION_BYPASS_SECRET`
(a repository secret in CI); it is sent as the bypass header.
