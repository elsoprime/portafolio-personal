import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('home renders its main heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1').first()).toBeVisible();
});

test('home has no critical accessibility violations', async ({ page }) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page }).analyze();
  const critical = results.violations.filter((v) => v.impact === 'critical').map((v) => v.id);
  expect(critical).toEqual([]);
});
