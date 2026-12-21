import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

/**
 * La cocina sureña (S1–S4): the reusable scene component (`ProjectKitchen`). T2b wires the /cocina route and its
 * zoom; this spec pins the scene's own contract where it can be exercised today:
 *  - the data worker (`project-shelf.ts`) decides the repisa from the CMS fields, deterministic (unit-tested);
 *  - the demonstration assignments (?repisa=demo) are development-only and unit-tested end to end;
 *  - the Proyectos panel is unchanged by the scene component (no insertion, no duplicated content).
 * The full-size route behavior (zoom, focus on return, phone sheet) is T2b's and gets its own spec there.
 */

const label = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });

test.describe('cocina scene contract', () => {
  test('the Proyectos panel is unchanged: object list, no kitchen insertion, catalogue reachable from the panel', async ({ page }) => {
    await openHero(page);
    await label(page).click();
    const panel = page.getByRole('dialog', { name: 'Proyectos' });
    await expect(panel).toBeVisible({ timeout: 30_000 });
    // The panel keeps its own body (the object list); the scene is NOT inserted here anymore.
    await expect(panel.locator('.object-card').first()).toContainText(/\S/);
    await expect(panel.locator('.kitchen-scene')).toHaveCount(0);
    // S3, from the panel itself: the full catalogue is one navigation away.
    await expect(panel.getByRole('link', { name: /Ver sección completa|proyectos/i }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(label(page)).toBeFocused();
  });

  test('the kitchen assets are published and the dev demonstration data path is unit-covered', async ({ page }) => {
    // The scene's artwork and sprites must exist for the route mount (T2b); the unit specs pin the data logic.
    for (const asset of ['cocina-960.webp', 'cocina-1672.webp', 'trauco.webp', 'pincoya.webp']) {
      const response = await page.request.get(`/interior/${asset}`);
      expect(response.ok(), asset).toBe(true);
    }
    const plate = await page.request.get('/interior/cocina-960.webp');
    expect(plate.headers()['content-type']).toContain('image/webp');
  });
});
