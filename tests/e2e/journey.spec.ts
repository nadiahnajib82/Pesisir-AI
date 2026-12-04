// The core journey (T-17): select a site → draw a polygon → run → view results → open the report.
// Runs against a deployed site with the demo seed (a Vercel preview) or a local `next start`.
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

/** Demo Site A's point (scripts/seed/demo/demo-site-a.json), inside the demo pilot area. */
const SITE_A = { lat: '6.498642', lon: '105.0045204' };

/** Draws a small square around the middle of the map and finishes it with the toolbar. */
async function drawSquare(page: Page) {
  // MapLibre's canvas carries the map's label itself (role "region").
  const canvas = page.locator('canvas.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('aria-label', 'Map with drawing tools');
  // Let the map settle on the point before drawing.
  await page.waitForTimeout(1500);
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.getByRole('button', { name: 'Draw site' }).click();
  // About 15 px from the centre: ~140 m at the fitted zoom, a few hectares.
  for (const [dx, dy] of [[-15, -15], [15, -15], [15, 15], [-15, 15]]) {
    await page.mouse.click(cx + dx, cy + dy);
    await page.waitForTimeout(150);
  }
  await page.getByRole('button', { name: 'Finish' }).click();
}

test('select site → draw polygon → run → results → report', async ({ page }) => {
  await page.goto('/en');

  // 1. Select the site: the only demo state is chosen for us; choose the district and the point.
  const state = page.getByLabel('State');
  await expect(state).not.toHaveValue('');
  await page.getByLabel('District').selectOption({ label: 'Daerah Demo Timur' });
  await page.getByLabel('Latitude').fill(SITE_A.lat);
  await page.getByLabel('Longitude').fill(SITE_A.lon);
  await page.getByRole('button', { name: /Development suitability/ }).click();

  // 2. Draw the polygon on the site form, which zooms to the point.
  await expect(page).toHaveURL(/\/en\/suitability\?a=/);
  await drawSquare(page);
  await expect(page.getByText(/^\d[\d,.]* ha$/).first()).toBeVisible();
  await page.getByLabel('Tourism').check({ force: true });
  await page.getByLabel(/Coastal engineering works/).check();

  // 3. Run.
  await page.getByRole('button', { name: 'Run assessment' }).click();

  // 4. Results: figures from the engine, every tab on the same result.
  await expect(page).toHaveURL(/\/en\/results\?a=/, { timeout: 45_000 });
  await expect(page.getByText('Overall screening outcome', { exact: true })).toBeVisible();
  await expect(page.getByText('Development Suitability Index', { exact: true })).toBeVisible();
  const dsi = await page.locator('[data-fact="dsi-value"]').innerText();
  const query = new URL(page.url()).search;
  await page.getByRole('link', { name: 'DSI scorecard', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/en/results/scorecard' && url.search === query);
  await expect(page.locator('tbody tr').first()).toBeVisible();

  // Switching to Bahasa Melayu keeps the page and the result, without running it again.
  let reran = false;
  page.on('request', (r) => {
    if (r.url().includes('/api/assess')) reran = true;
  });
  await page.getByRole('link', { name: 'Switch to Bahasa Melayu' }).click();
  await expect(page).toHaveURL(/\/ms\/results\/scorecard\?a=/);
  await expect(page.getByText('Kad skor DSI').first()).toBeVisible();
  expect(reran).toBe(false);
  await page.getByRole('link', { name: 'Tukar ke English' }).click();
  await expect(page).toHaveURL(/\/en\/results\/scorecard\?a=/);

  // 5. Open the report: the same result, with the demo banner and the statement.
  await page.getByRole('link', { name: 'Print / save PDF' }).click();
  await expect(page).toHaveURL(/\/en\/report\?a=/);
  const sheet = page.getByRole('article', { name: 'Coastal Development Assessment' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-fact="dsi-value"]')).toHaveText(dsi);
  await expect(sheet.locator('thead [role=note]')).toContainText('DEMO');
  await expect(sheet.getByText(/^This report gives preliminary decision support only/)).toBeVisible();
  await expect(sheet.locator('tfoot')).toContainText('Not planning approval');
  // The map is captured as an image for printing.
  await expect(page.getByTestId('report-map-image')).toBeAttached({ timeout: 30_000 });
  expect(reran).toBe(false);
});
