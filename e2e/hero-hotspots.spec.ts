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

  for (const [name, hash] of [
    ['Proyectos', '#proyectos'],
    ['Sobre mí', '#sobre-mi'],
    ['Contacto', '#contacto'],
  ] as const) {
    test(`activating ${name} scrolls to its section`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page);
      await page.locator('#hero .labels').getByRole('button', { name: new RegExp(name) }).click();
      await expect(page).toHaveURL(new RegExp(`${hash}$`));
      await expect.poll(async () => (await page.locator(hash).boundingBox())?.y ?? 9999).toBeLessThan(400);
    });
  }

  test('Galería goes to the gallery, or to Sobre mí when there are no photos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    const hasGallery = (await page.locator('#fotos').count()) > 0;
    await page.locator('#hero .labels').getByRole('button', { name: /Galería/ }).click();
    await expect(page).toHaveURL(new RegExp(hasGallery ? '#fotos$' : '#sobre-mi$'));
  });

  test('work from the keyboard and light their label on focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    const spot = page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });
    await spot.focus();
    await expect(spot).toBeFocused();
    await expect(spot.locator('.house-tag')).toHaveCSS('background-color', 'rgb(6, 214, 160)');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#proyectos$/);
  });
});
