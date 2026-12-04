# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: journey.spec.ts >> select site → draw polygon → run → results → report
- Location: tests/e2e/journey.spec.ts:27:1

# Error details

```
Error: expect(locator).not.toHaveValue(expected) failed

Locator:  getByLabel('State')
Expected: not ""
Received: ""
Timeout:  20000ms

Call log:
  - Expect "not toHaveValue" getByLabel('State') with timeout 20000ms
  - waiting for getByLabel('State')
    2 × locator resolved to <select aria-busy="true">…</select>
      - unexpected value ""
    41 × locator resolved to <select aria-busy="false">…</select>
       - unexpected value ""

```

```yaml
- combobox "State":
  - option "Choose a state" [selected]
```

# Test source

```ts
  1  | // The core journey (T-17): select a site → draw a polygon → run → view results → open the report.
  2  | // Runs against a deployed site with the demo seed (a Vercel preview) or a local `next start`.
  3  | import { expect, test, type Page } from '@playwright/test';
  4  | 
  5  | /** Demo Site A's point (scripts/seed/demo/demo-site-a.json), inside the demo pilot area. */
  6  | const SITE_A = { lat: '6.498642', lon: '105.0045204' };
  7  | 
  8  | /** Draws a small square around the middle of the map and finishes it with the toolbar. */
  9  | async function drawSquare(page: Page) {
  10 |   const map = page.getByRole('region', { name: /Draw|Lukis/ }).first();
  11 |   await expect(map).toBeVisible();
  12 |   // Wait until MapLibre has drawn (the canvas exists and the map has settled).
  13 |   const canvas = map.locator('canvas');
  14 |   await expect(canvas).toBeVisible();
  15 |   const box = (await canvas.boundingBox())!;
  16 |   const cx = box.x + box.width / 2;
  17 |   const cy = box.y + box.height / 2;
  18 |   await page.getByRole('button', { name: 'Draw site' }).click();
  19 |   // About 15 px from the centre: ~140 m at the fitted zoom, a few hectares.
  20 |   for (const [dx, dy] of [[-15, -15], [15, -15], [15, 15], [-15, 15]]) {
  21 |     await page.mouse.click(cx + dx, cy + dy);
  22 |     await page.waitForTimeout(150);
  23 |   }
  24 |   await page.getByRole('button', { name: 'Finish' }).click();
  25 | }
  26 | 
  27 | test('select site → draw polygon → run → results → report', async ({ page }) => {
  28 |   await page.goto('/en');
  29 | 
  30 |   // 1. Select the site: the only demo state is chosen for us; choose the district and the point.
  31 |   const state = page.getByLabel('State');
> 32 |   await expect(state).not.toHaveValue('');
     |                           ^ Error: expect(locator).not.toHaveValue(expected) failed
  33 |   await page.getByLabel('District').selectOption({ label: 'Daerah Demo Timur' });
  34 |   await page.getByLabel('Latitude').fill(SITE_A.lat);
  35 |   await page.getByLabel('Longitude').fill(SITE_A.lon);
  36 |   await page.getByRole('button', { name: /Development suitability/ }).click();
  37 | 
  38 |   // 2. Draw the polygon on the site form, which zooms to the point.
  39 |   await expect(page).toHaveURL(/\/en\/suitability\?a=/);
  40 |   await drawSquare(page);
  41 |   await expect(page.getByText(/^\d[\d,.]* ha$/).first()).toBeVisible();
  42 |   await page.getByLabel('Tourism').check({ force: true });
  43 |   await page.getByLabel(/Coastal engineering works/).check();
  44 | 
  45 |   // 3. Run.
  46 |   await page.getByRole('button', { name: 'Run assessment' }).click();
  47 | 
  48 |   // 4. Results: figures from the engine, every tab on the same result.
  49 |   await expect(page).toHaveURL(/\/en\/results\?a=/, { timeout: 45_000 });
  50 |   await expect(page.getByText('Overall screening outcome')).toBeVisible();
  51 |   await expect(page.getByText('Development Suitability Index')).toBeVisible();
  52 |   const dsi = await page.locator('[data-fact="dsi-value"]').innerText();
  53 |   const query = new URL(page.url()).search;
  54 |   await page.getByRole('link', { name: 'DSI scorecard' }).click();
  55 |   await expect(page).toHaveURL(new RegExp(`/en/results/scorecard\\${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  56 |   await expect(page.locator('tbody tr').first()).toBeVisible();
  57 | 
  58 |   // Switching to Bahasa Melayu keeps the page and the result, without running it again.
  59 |   let reran = false;
  60 |   page.on('request', (r) => {
  61 |     if (r.url().includes('/api/assess')) reran = true;
  62 |   });
  63 |   await page.getByRole('link', { name: /Switch to Bahasa Melayu|BM/ }).click();
  64 |   await expect(page).toHaveURL(/\/ms\/results\/scorecard\?a=/);
  65 |   await expect(page.getByText('Kad skor DSI').first()).toBeVisible();
  66 |   expect(reran).toBe(false);
  67 |   await page.getByRole('link', { name: /Tukar ke English|EN/ }).click();
  68 |   await expect(page).toHaveURL(/\/en\/results\/scorecard\?a=/);
  69 | 
  70 |   // 5. Open the report: the same result, with the demo banner and the statement.
  71 |   await page.getByRole('link', { name: 'Print / save PDF' }).click();
  72 |   await expect(page).toHaveURL(/\/en\/report\?a=/);
  73 |   const sheet = page.getByRole('article', { name: 'Coastal Development Assessment' });
  74 |   await expect(sheet).toBeVisible();
  75 |   await expect(sheet.locator('[data-fact="dsi-value"]')).toHaveText(dsi);
  76 |   await expect(sheet.locator('thead [role=note]')).toContainText('DEMO');
  77 |   await expect(sheet.getByText(/does not grant planning approval/)).toBeVisible();
  78 |   // The map is captured as an image for printing.
  79 |   await expect(page.getByTestId('report-map-image')).toBeAttached({ timeout: 30_000 });
  80 |   expect(reran).toBe(false);
  81 | });
  82 | 
```