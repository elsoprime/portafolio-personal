import { expect, test } from '@playwright/test';

// A browser without WebGL: the CSS poster and fallback houses stay, and the hero text is untouched.
test.use({ launchOptions: { args: ['--disable-3d-apis'] } });
test.setTimeout(120_000);

test('shows the CSS fallback and keeps the hero text', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.scene ?? ''), { timeout: 60_000, message: 'html[data-scene] must reach fallback' })
    .toBe('fallback');
  await expect(page.locator('#escena canvas')).toHaveCount(0);
  await expect(page.locator('#escena .fallback .ph')).toHaveCount(4);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('hides the house labels and the scene controls but keeps a usable HUD', async ({ page }) => {
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.scene ?? ''), { timeout: 60_000, message: 'html[data-scene] must reach fallback' })
    .toBe('fallback');
  const bar = page.getByRole('group', { name: 'Controles de la escena' });
  await expect(page.locator('.labels .house-tag')).toHaveCount(4);
  await expect(page.locator('.labels .house-tag').first()).toBeHidden();
  await expect(bar).toBeVisible();
  await expect(bar).toContainText('Ancud, Chiloé');
  await expect(bar.locator('.hud-clock')).toHaveText(/^([01]\d|2[0-3]):[0-5]\d$/);
  await expect(bar.getByRole('slider')).toBeHidden();
  await expect(bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ })).toBeHidden();
  await expect(bar.getByRole('button', { name: /^Calidad/ })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Explorar proyectos →' })).toBeVisible();
});
