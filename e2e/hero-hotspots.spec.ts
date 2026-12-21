import { expect, test } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('house hotspots', () => {
  test('four buttons in house order, each label centred on its house box and inside the viewport', async ({ page }) => {
    await openHero(page);
    const names = [/Proyectos/, /Sobre mí/, /Galería/, /Contacto/];
    const view = page.viewportSize();
    const centres: number[] = [];
    for (const [index, name] of names.entries()) {
      const spot = page.locator('#hero .labels').getByRole('button', { name });
      await expect(spot).toBeVisible();
      await expect(spot).toHaveAttribute('data-house', String(index));
      const box = await spot.boundingBox();
      const label = await spot.locator('.house-tag').boundingBox();
      expect(box).not.toBeNull();
      expect(label).not.toBeNull();
      if (!box || !label || !view) continue;
      const centre = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
      expect(centre.x).toBeGreaterThan(box.x);
      expect(centre.x).toBeLessThan(box.x + box.width);
      expect(centre.y).toBeGreaterThan(box.y);
      expect(centre.y).toBeLessThan(box.y + box.height);
      expect(label.x).toBeGreaterThanOrEqual(0);
      expect(label.x + label.width).toBeLessThanOrEqual(view.width);
      centres.push(centre.x);
    }
    expect(centres).toEqual([...centres].sort((a, b) => a - b));
  });

  for (const name of ['Proyectos', 'Sobre mí', 'Galería', 'Contacto'] as const) {
    test(`activating ${name} enters its house: the dialog opens with that heading`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page);
      await page.locator('#hero .labels').getByRole('button', { name: new RegExp(name) }).click();
      // The red house's interior is the kitchen route (project-kitchen.spec.ts); the others open their panel.
      if (name === 'Proyectos') await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
      else await expect(page.getByRole('dialog', { name })).toBeVisible();
    });
  }

  test('work from the keyboard and light their label on focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    const spot = page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });
    await spot.focus();
    await expect(spot).toBeFocused();
    await expect(spot.locator('.house-tag')).toHaveCSS('background-color', 'rgb(6, 214, 160)');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });
});
