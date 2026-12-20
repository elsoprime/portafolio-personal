import { expect, test } from '@playwright/test';
import { openReadyHero, settledX } from './hero-helpers';

test.setTimeout(120_000);

test.describe('house labels', () => {
  test('show four buttons over the houses once the scene is ready', async ({ page }) => {
    await openReadyHero(page);
    const names = [/Proyectos/, /Sobre mí/, /Galería/, /Contacto/];
    const hero = await page.locator('#hero').boundingBox();
    const centres: number[] = [];
    for (const name of names) {
      const tag = page.locator('.labels').getByRole('button', { name });
      await expect(tag).toBeVisible();
      const box = await tag.boundingBox();
      expect(box).not.toBeNull();
      if (!box || !hero) continue;
      // Over the scene, between the copy and the HUD: inside the hero and clear of the navbar.
      expect(box.x).toBeGreaterThanOrEqual(hero.x);
      expect(box.x + box.width).toBeLessThanOrEqual(hero.x + hero.width);
      expect(box.y).toBeGreaterThan(hero.y + 40);
      expect(box.y + box.height).toBeLessThan(hero.y + hero.height - 100);
      centres.push(box.x + box.width / 2);
    }
    expect(centres).toEqual([...centres].sort((a, b) => a - b));
    await expect(page.locator('.labels .house-tag').first()).toContainText('Proyectos');
  });

  test('keep following their house while the scene looks around', async ({ page }) => {
    await openReadyHero(page);
    const first = page.locator('.labels .house-tag').first();
    const before = await settledX(page, first);
    await page.locator('#escena .scene-host').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Math.abs(((await first.boundingBox())?.x ?? before) - before)).toBeGreaterThan(1);
  });

  for (const [name, hash] of [
    ['Proyectos', '#proyectos'],
    ['Sobre mí', '#sobre-mi'],
    ['Contacto', '#contacto'],
  ] as const) {
    test(`activating ${name} scrolls to its section`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openReadyHero(page);
      await page.locator('.labels').getByRole('button', { name: new RegExp(name) }).click();
      await expect(page).toHaveURL(new RegExp(`${hash}$`));
      await expect.poll(async () => (await page.locator(hash).boundingBox())?.y ?? 9999).toBeLessThan(400);
    });
  }

  test('Galería goes to the gallery, or to Sobre mí when there are no photos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page);
    const hasGallery = (await page.locator('#fotos').count()) > 0;
    await page.locator('.labels').getByRole('button', { name: /Galería/ }).click();
    await expect(page).toHaveURL(new RegExp(hasGallery ? '#fotos$' : '#sobre-mi$'));
  });

  test('work from the keyboard and light their house on focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page);
    const tag = page.locator('.labels').getByRole('button', { name: /Proyectos/ });
    await tag.focus();
    await expect(tag).toBeFocused();
    await expect(tag).toHaveCSS('background-color', 'rgb(6, 214, 160)');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#proyectos$/);
  });
});

test.describe('camera', () => {
  test('arrow keys on the focused stage look around', async ({ page }) => {
    await openReadyHero(page);
    const stage = page.getByRole('group', { name: /Escena 3D inspirada en Chiloé/ });
    await stage.focus();
    await expect(stage).toBeFocused();
    const first = page.locator('.labels .house-tag').first();
    const before = await settledX(page, first);
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
    // Looking left moves the houses (and their labels) to the right.
    await expect.poll(async () => ((await first.boundingBox())?.x ?? before) - before).toBeGreaterThan(8);
  });

  test('a vertical swipe on the scene is left to the page (touch-action: pan-y)', async ({ page }) => {
    await openReadyHero(page);
    await expect(page.locator('#escena canvas')).toHaveCSS('touch-action', 'pan-y');
  });

  test('dragging looks around, and stops at its limit', async ({ page }) => {
    test.skip(test.info().project.name === 'mobile', 'the drag needs the open sky of the desktop layout');
    await openReadyHero(page);
    const first = page.locator('.labels .house-tag').first();
    const before = await settledX(page, first);
    const drag = async (from: number, to: number): Promise<void> => {
      // Over the open sky, away from the copy and the labels.
      await page.mouse.move(from, 200);
      await page.mouse.down();
      await page.mouse.move(to, 200, { steps: 8 });
      await page.mouse.up();
    };
    await drag(1000, 1400);
    const dragged = await settledX(page, first);
    expect(Math.abs(dragged - before)).toBeGreaterThan(8);
    await drag(1000, 1400);
    expect(Math.abs((await settledX(page, first)) - dragged)).toBeLessThan(1);
  });
});

test.describe('camera with reduced motion', () => {
  test('the stage has no camera controls', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page);
    await expect(page.locator('#escena .scene-host')).not.toHaveAttribute('tabindex', /.*/);
    test.skip(test.info().project.name === 'mobile', 'the drag needs the open sky of the desktop layout');
    const first = page.locator('.labels .house-tag').first();
    const before = await first.boundingBox();
    await page.mouse.move(700, 450);
    await page.mouse.down();
    await page.mouse.move(400, 450, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect((await first.boundingBox())?.x).toBe(before?.x);
  });
});
